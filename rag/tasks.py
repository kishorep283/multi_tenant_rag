"""
Celery tasks for the rag app.

Week 1: Contains only a simple health-check / smoke-test task.
         The actual asynchronous ingestion task will be added in Week 2.
"""

from celery import shared_task

from rag.models import Document
from rag.services.pipeline import process_document, PipelineError
import logging
import logging

from asgiref.sync import async_to_sync
from celery import shared_task
from django.db import transaction
from django.utils import timezone

from rag.models import Document, RAGJob
from rag.services.pipeline import process_document, PipelineError
from rag.services.query_pipeline import run_rag_pipeline
logger = logging.getLogger(__name__)

@shared_task(bind=True, name="rag.tasks.health_check")
def health_check(self, payload: str = "ping") -> dict:
    """
    Lightweight smoke-test task.

    Use this to verify that:
    - The Celery worker has started successfully.
    - The worker can connect to the Redis broker.
    - Task serialization (JSON) works end-to-end.
    - Results are stored in the Redis result backend.

    Usage (Django shell or test):
        from rag.tasks import health_check
        result = health_check.delay(payload="hello")
        print(result.get(timeout=10))
        # => {'status': 'ok', 'echo': 'hello', 'worker': '<hostname>'}
    """
    return {
        "status": "ok",
        "echo": payload,
        "worker": self.request.hostname,
    }

@shared_task(bind=True, name="rag.tasks.ingest_document")
def ingest_document(self, document_id: int) -> dict:
    """
    Process a persisted PDF document asynchronously.
    """
    try:
        document = Document.objects.get(pk=document_id)

    except Document.DoesNotExist:
        return {
            "document_id": document_id,
            "status": "NOT_FOUND",
        }

    try:
        result = process_document(document)

        return {
            "document_id": document_id,
            "status": "READY",
            **result,
        }

    except PipelineError:
        logger.exception(
            "Celery ingestion task failed for document %s",
            document_id,
        )
        raise


@shared_task(bind=True, name="rag.tasks.process_rag_job")
def process_rag_job(self, job_id: str) -> dict:
    """
    Execute a persisted RAG query job asynchronously.
    """

    # 1. Fetch the job and prevent duplicate execution.
    with transaction.atomic():
        try:
            job = (
                RAGJob.objects
                .select_for_update()
                .select_related("company")
                .get(pk=job_id)
            )
        except RAGJob.DoesNotExist:
            logger.error("RAG job %s does not exist.", job_id)

            return {
                "job_id": job_id,
                "status": "NOT_FOUND",
            }

        # Only queued jobs should start execution.
        if job.status != RAGJob.Status.QUEUED:
            logger.warning(
                "RAG job %s cannot execute. Current status: %s",
                job_id,
                job.status,
            )

            return {
                "job_id": str(job.id),
                "status": job.status,
            }

        job.status = RAGJob.Status.PROCESSING
        job.started_at = timezone.now()
        job.celery_task_id = self.request.id or ""

        job.save(
            update_fields=[
                "status",
                "started_at",
                "celery_task_id",
                "updated_at",
            ]
        )

    try:
        # 2. Execute the existing asynchronous RAG pipeline.
        result = async_to_sync(run_rag_pipeline)(
            query=job.query,
            company=job.company,
            department=job.department,
            request_id=str(job.id),
        )

        # 3. Persist the final result.
        job.answer = result["answer"]
        job.sources = result["sources"]
        job.observability = result["observability"]

        job.status = RAGJob.Status.COMPLETED
        job.completed_at = timezone.now()
        job.error_message = ""

        job.save(
            update_fields=[
                "answer",
                "sources",
                "observability",
                "status",
                "completed_at",
                "error_message",
                "updated_at",
            ]
        )

        logger.info("RAG job %s completed successfully.", job_id)

        return {
            "job_id": str(job.id),
            "status": job.status,
        }

    except Exception:
        # 4. Record failure and let Celery register the task failure.
        logger.exception("RAG job %s failed.", job_id)

        RAGJob.objects.filter(pk=job_id).update(
            status=RAGJob.Status.FAILED,
            error_message="RAG processing failed. Please try again.",
            completed_at=timezone.now(),
        )

        raise
