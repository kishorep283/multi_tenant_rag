from django.urls import path
from rest_framework.authtoken.views import obtain_auth_token

from .views import (
    ChunksRetrieveView,
    CompanyListCreateView,
    PDFUploadView,
    ParentDocumentView,
    RAGJobCreateView,
    RAGJobStatusView,
    RerankerTestView,
    UserCreateView,
    DocumentStatusView,
    DocumentStatsView,
    DocumentListView
)


urlpatterns = [
    path("auth/token/", obtain_auth_token, name="api-token-auth"),
    path("documents/upload/", PDFUploadView.as_view(), name="documents-upload"),
    path("documents/retrieve/", ChunksRetrieveView.as_view(), name="documents-retrieve"),
    # path("documents/reranker", RerankerTestView.as_view(), name="documents-retrieve-by-id"),
    path("documents/parent", ParentDocumentView.as_view(), name="documents-parent"),
    # path("companies/", CompanyListCreateView.as_view(), name="companies"),
    # path("users/create/", UserCreateView.as_view(), name="users-create"),
    path("documents/<int:document_id>/status/", DocumentStatusView.as_view(), name="document-status"),
    path("documents/stats/", DocumentStatsView.as_view(), name="document-stats"),
    path("documents/", DocumentListView.as_view(), name="documents-list"),
    path("jobs/",RAGJobCreateView.as_view(),name="rag-job-create"),
    path("jobs/<uuid:job_id>/",RAGJobStatusView.as_view(),name="rag-job-status"),
]

