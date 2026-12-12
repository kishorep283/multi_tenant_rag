import hashlib
from pathlib import Path

import pymupdf
from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.postgres.search import SearchQuery, SearchRank, SearchVector
from django.db import transaction
from langchain_community.document_loaders import PyMuPDFLoader
from pgvector.django import CosineDistance
from rest_framework import generics, status
from rest_framework.authentication import SessionAuthentication, TokenAuthentication
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from rag.services.parent_retrieval import retrieve_parent_documents
from .models import Company, Document, DocumentChunk, DocumentParent, UserProfile
from .serializers import CompanySerializer, UserCreateSerializer,DocumentListSerializer
from .services.chunker import chunk_documents
from .services.cleaner import clean_documents
from .services.embedding import embed_documents, embed_query
from .services.llm import generate_answer, reciprocal_rank_fusion
from .services.pipeline import PipelineError, process_document
from .services.reranker import rerank_results
from django.db import transaction
from rag.tasks import ingest_document
from rag.services.retrieval import retrieve_chunks
from accounts.permissions import CanManageCompanyDocuments
from rag.services.context_builder import build_context
from rag.services.context_compression import compress_documents
from rag.services.observability import StageTimer,generate_request_id
import logging
from accounts.permissions import IsOwnerOrSubadmin
from django.db.models import Count, Q
from asgiref.sync import async_to_sync
from rag.services.query_pipeline import run_rag_pipeline
from rag.services.observability import generate_request_id
import logging

from django.db import transaction
from django.utils import timezone

from rag.models import RAGJob
from rag.tasks import process_rag_job
from django.shortcuts import get_object_or_404

logger = logging.getLogger(__name__)
def load_pdf(file_path: str | Path):
    """Load a PDF into LangChain documents, one document per page."""
    return PyMuPDFLoader(str(file_path)).load()


class PDFUploadView(APIView):
    """Receive a PDF, securely validate tenant ownership, and process document chunks."""

    authentication_classes = [TokenAuthentication, SessionAuthentication]
    permission_classes = [CanManageCompanyDocuments]

    def post(self, request, *args, **kwargs):
        # 1. Resolve tenant ownership from UserProfile
        if not hasattr(request.user, "profile") or request.user.profile.company is None:
            return Response(
                {"detail": "Authenticated user has no associated company profile."},
                status=status.HTTP_403_FORBIDDEN,
            )

        company = request.user.profile.company

        # 2. Extract and validate required metadata
        department = request.data.get("department")
        document_type = request.data.get("document_type")

        if not department:
            return Response(
                {"detail": "The 'department' field is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not document_type:
            return Response(
                {"detail": "The 'document_type' field is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # 3. Validate uploaded file
        uploaded_file = request.FILES.get("file")
        if uploaded_file is None:
            return Response(
                {"detail": "Upload a PDF using the 'file' field."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not uploaded_file.name.lower().endswith(".pdf"):
            return Response(
                {"detail": "Only PDF files are supported."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        max_size = getattr(settings, "MAX_UPLOAD_SIZE_BYTES", 15 * 1024 * 1024)
        if uploaded_file.size > max_size:
            return Response(
                {
                    "detail": f"File size exceeds the maximum allowed limit ({max_size // (1024 * 1024)}MB)."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Read first bytes to verify %PDF- signature and compute hash
        sha256 = hashlib.sha256()
        header = None
        for chunk in uploaded_file.chunks():
            if header is None:
                header = chunk[:5]
            sha256.update(chunk)
        file_hash = sha256.hexdigest()

        if not header or not header.startswith(b"%PDF-"):
            return Response(
                {"detail": "Invalid PDF file signature."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        uploaded_file.seek(0)

        # Validate parseability with PyMuPDF
        try:
            pdf_bytes = uploaded_file.read()
            uploaded_file.seek(0)
            doc_test = pymupdf.open(stream=pdf_bytes, filetype="pdf")
            if doc_test.page_count == 0:
                doc_test.close()
                return Response(
                    {"detail": "The uploaded PDF contains no readable pages."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            doc_test.close()
        except Exception:
            uploaded_file.seek(0)
            return Response(
                {"detail": "The uploaded file could not be parsed as a valid PDF."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # 4. Create Document record in PROCESSING status and persist file
        document = Document.objects.create(
            company=company,
            uploaded_by=request.user,
            original_filename=uploaded_file.name,
            file=uploaded_file,
            file_hash=file_hash,
            status=Document.Status.PROCESSING,
            metadata={
                "department": department,
                "document_type": document_type,
            },
        )

        # 5. Schedule ingestion after the Document record is committed
        transaction.on_commit(
            lambda: ingest_document.delay(document.id)
        )

        return Response(
            {
                "document_id": document.id,
                "status": document.status,
                "filename": uploaded_file.name,
                "department": department,
                "document_type": document_type,
                "detail": "Document uploaded successfully. Ingestion has been queued.",
            },
            status=status.HTTP_202_ACCEPTED,
        )




class ChunksRetrieveView(APIView):

    authentication_classes = [
        TokenAuthentication,
        SessionAuthentication,
    ]

    permission_classes = [IsAuthenticated]

    def get(self, request, *args, **kwargs):

        # 1. Resolve tenant
        if (
            not hasattr(request.user, "profile")
            or request.user.profile.company is None
        ):
            return Response(
                {
                    "detail": (
                        "Authenticated user has no associated "
                        "company profile."
                    )
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        company = request.user.profile.company

        # 2. Validate query parameters
        department = request.query_params.get("department")
        query = request.query_params.get("query")

        if not department:
            return Response(
                {"detail": "The 'department' query parameter is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not query:
            return Response(
                {"detail": "The 'query' query parameter is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # 3. Generate request ID
        request_id = generate_request_id()

        # 4. Execute complete RAG pipeline
        result = async_to_sync(run_rag_pipeline)(
            query=query,
            company=company,
            department=department,
            request_id=request_id,
        )

        # 5. Return API response
        return Response({
            "query": query,
            "department": department,
            "answer": result["answer"],
            "observability": result["observability"],
            "reranked_results": result["reranked_results"],
            "parent_documents": result["parent_documents"],
            "sources": result["sources"],
        })

class RerankerTestView(APIView):

    def post(self, request, *args, **kwargs):

        query = request.data.get("query")
        results = request.data.get("results")

        if not query:
            return Response(
                {"detail": "The 'query' field is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not results:
            return Response(
                {"detail": "The 'results' field is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        reranked_results = rerank_results(
            query=query,
            results=results,
            top_k=5,
        )

        return Response(
            {
                "query": query,
                "reranked_results": reranked_results,
            },
            status=status.HTTP_200_OK,
        )

class ParentDocumentView(APIView):
    """Retrieve parent documents based on child results."""

    authentication_classes = [TokenAuthentication, SessionAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request, *args, **kwargs):
        # --- Input validation (does not require company context) ---
        child_ids = request.data.get("child_ids")

        if not isinstance(child_ids, list) or not child_ids:
            return Response(
                {
                    "detail": (
                        "Provide a non-empty 'child_ids' list."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        if any(
            isinstance(child_id, bool)
            or not isinstance(child_id, int)
            or child_id <= 0
            for child_id in child_ids
        ):
            return Response(
                {
                    "detail": (
                        "All child IDs must be positive integers."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        # --- Resolve tenant company from authenticated user ---
        if not hasattr(request.user, "profile") or request.user.profile.company is None:
            return Response(
                {"detail": "Authenticated user has no associated company profile."},
                status=status.HTTP_403_FORBIDDEN,
            )
        company = request.user.profile.company

        # Load only child records belonging to this tenant.
        children = DocumentChunk.objects.filter(
            id__in=child_ids, company=company
        ).select_related("parent")

        child_results = [
            {
                "id": child.id,
                "parent_id": child.parent_id,
            }
            for child in children
        ]

        # Retrieve the corresponding unique parent documents.
        parents = retrieve_parent_documents(
            child_results,
            company,
            min_relevance_score=None,
        )

        return Response(
            {
                "requested_child_ids": child_ids,
                "children_found": len(child_results),
                "parents_found": len(parents),
                "parents": parents,
            },
            status=status.HTTP_200_OK,
        )

class CompanyListCreateView(generics.ListCreateAPIView):
    queryset = Company.objects.all().order_by("id")
    serializer_class = CompanySerializer
    permission_classes = [AllowAny]

User = get_user_model()
class UserCreateView(generics.CreateAPIView):
    queryset = User.objects.all()
    serializer_class = UserCreateSerializer
    permission_classes = [AllowAny]

class DocumentStatusView(APIView):

    authentication_classes = [
        TokenAuthentication,
        SessionAuthentication,
    ]

    permission_classes = [IsAuthenticated]

    def get(self, request, document_id):

        company = request.user.profile.company

        document = Document.objects.filter(
            id=document_id,
            company=company
        ).first()

        if document is None:
            return Response(
                {"detail": "Document not found."},
                status=status.HTTP_404_NOT_FOUND
            )

        return Response({
            "document_id": document.id,
            "filename": document.original_filename,
            "status": document.status,
            "department": document.metadata.get("department"),
            "document_type": document.metadata.get("document_type"),
            "error_message": document.error_message,
            "created_at": document.created_at,
        })


class DocumentStatsView(APIView):

    authentication_classes = [
        TokenAuthentication,
        SessionAuthentication,
    ]

    permission_classes = [
        IsAuthenticated,
        IsOwnerOrSubadmin,
    ]

    def get(self, request):

        company = request.user.profile.company

        stats = Document.objects.filter(
            company=company
        ).aggregate(
            total_documents=Count("id"),
            uploaded=Count(
                "id",
                filter=Q(status=Document.Status.UPLOADED)
            ),
            queued=Count(
                "id",
                filter=Q(status=Document.Status.QUEUED)
            ),
            processing=Count(
                "id",
                filter=Q(status=Document.Status.PROCESSING)
            ),
            ready=Count(
                "id",
                filter=Q(status=Document.Status.READY)
            ),
            failed=Count(
                "id",
                filter=Q(status=Document.Status.FAILED)
            ),
        )

        return Response(stats)

class DocumentListView(generics.ListAPIView):
    authentication_classes = [
        TokenAuthentication,
        SessionAuthentication,
    ]

    permission_classes = [
        IsAuthenticated,
        IsOwnerOrSubadmin,
    ]

    serializer_class = DocumentListSerializer

    def get_queryset(self):
        company = self.request.user.profile.company

        return (
            Document.objects
            .filter(company=company)
            .select_related("uploaded_by")
            .order_by("-created_at")
        )



class RAGJobCreateView(APIView):

    authentication_classes = [
        TokenAuthentication,
        SessionAuthentication,
    ]

    permission_classes = [IsAuthenticated]

    def get(self, request, *args, **kwargs):

        # 1. Resolve tenant
        if (
            not hasattr(request.user, "profile")
            or request.user.profile.company is None
        ):
            return Response(
                {
                    "detail": (
                        "Authenticated user has no associated "
                        "company profile."
                    )
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        company = request.user.profile.company

        # 2. Retrieve only this user's jobs within their company
        jobs = (
            RAGJob.objects
            .filter(
                user=request.user,
                company=company,
            )
            .order_by("-created_at")[:50]
        )

        # 3. Serialize job history
        job_data = [
            {
                "job_id": str(job.id),
                "query": job.query,
                "department": job.department,
                "status": job.status,
                "answer": job.answer,
                "sources": job.sources,
                "observability": job.observability,
                "error_message": job.error_message,
                "created_at": job.created_at,
                "started_at": job.started_at,
                "completed_at": job.completed_at,
            }
            for job in jobs
        ]

        return Response(
            {
                "count": len(job_data),
                "jobs": job_data,
            },
            status=status.HTTP_200_OK,
        )

    def post(self, request, *args, **kwargs):

        # 1. Resolve tenant
        if (
            not hasattr(request.user, "profile")
            or request.user.profile.company is None
        ):
            return Response(
                {
                    "detail": (
                        "Authenticated user has no associated "
                        "company profile."
                    )
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        company = request.user.profile.company

        # 2. Validate request data
        query = request.data.get("query")
        department = request.data.get("department")

        if not isinstance(query, str) or not query.strip():
            return Response(
                {"detail": "A valid 'query' field is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not isinstance(department, str) or not department.strip():
            return Response(
                {"detail": "A valid 'department' field is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        query = query.strip()
        department = department.strip()

        if len(department) > 100:
            return Response(
                {"detail": "Department cannot exceed 100 characters."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # 3. Create persistent job record
        with transaction.atomic():
            job = RAGJob.objects.create(
                user=request.user,
                company=company,
                query=query,
                department=department,
                status=RAGJob.Status.QUEUED,
            )

        # 4. Dispatch job to Celery
        try:
            celery_result = process_rag_job.delay(str(job.id))

            job.celery_task_id = celery_result.id
            job.save(update_fields=["celery_task_id", "updated_at"])

        except Exception:
            logger.exception(
                "Failed to enqueue RAG job %s",
                job.id,
            )

            RAGJob.objects.filter(
                pk=job.id,
                status=RAGJob.Status.QUEUED,
            ).update(
                status=RAGJob.Status.FAILED,
                error_message="Unable to enqueue RAG job.",
                completed_at=timezone.now(),
            )

            return Response(
                {
                    "job_id": str(job.id),
                    "status": RAGJob.Status.FAILED,
                    "detail": "Unable to start RAG processing.",
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        # 5. Return immediately without waiting for RAG execution
        return Response(
            {
                "job_id": str(job.id),
                "status": RAGJob.Status.QUEUED,
                "message": "RAG job submitted successfully.",
            },
            status=status.HTTP_202_ACCEPTED,
        )



class RAGJobStatusView(APIView):
    authentication_classes = [
        TokenAuthentication,
        SessionAuthentication,
    ]
    permission_classes = [IsAuthenticated]

    def get(self, request, job_id):
        company = request.user.profile.company

        job = get_object_or_404(
            RAGJob,
            id=job_id,
            user=request.user,
            company=company,
        )

        return Response({
            "job_id": str(job.id),
            "status": job.status,
            "query": job.query,
            "department": job.department,
            "answer": job.answer,
            "sources": job.sources,
            "observability": job.observability,
            "error_message": job.error_message,
            "created_at": job.created_at,
            "started_at": job.started_at,
            "completed_at": job.completed_at,
        }, status=status.HTTP_200_OK)
