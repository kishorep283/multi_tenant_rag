
from asgiref.sync import sync_to_async
from django.conf import settings
from openai import AsyncOpenAI

from rag.services.retrieval import retrieve_chunks
from rag.services.parent_retrieval import retrieve_parent_documents
from rag.services.context_compression import compress_documents
from rag.services.context_builder import build_context
from rag.services.llm import generate_answer
from rag.services.observability import StageTimer


async def run_rag_pipeline(
    query,
    company,
    department,
    request_id,
):
    """
    Execute the complete RAG query lifecycle.

    A new AsyncOpenAI client is created for each pipeline execution.
    The same client is shared across query generation, document
    compression, and answer generation.

    The client is closed before this async execution finishes.
    """

    async with AsyncOpenAI(
        base_url="https://openrouter.ai/api/v1",
        api_key=settings.OPENROUTER_API_KEY,
        timeout=30.0,
    ) as async_client:

        return await _run_rag_pipeline(
            query=query,
            company=company,
            department=department,
            request_id=request_id,
            async_client=async_client,
        )


async def _run_rag_pipeline(
    query,
    company,
    department,
    request_id,
    async_client,
):
    """
    Orchestrate the complete RAG query lifecycle.

    Stages:
    1. Hybrid retrieval and reranking
    2. Parent document retrieval
    3. Context compression
    4. Context building
    5. Answer generation
    """

    # Initialize request-specific timer
    timer = StageTimer()
    total_start = timer.start()

    # Stage 1: Retrieve and rerank relevant child chunks
    stage_start = timer.start()

    retrieval_results = await retrieve_chunks(
        query=query,
        company=company,
        department=department,
        async_client=async_client,
        top_k=5,
    )

    timer.stop("retrieval", stage_start)

    reranked_results = retrieval_results["reranked_results"]

    # Stage 2: Retrieve parent documents
    stage_start = timer.start()

    parent_documents = await sync_to_async(
        retrieve_parent_documents,
        thread_sensitive=True,
    )(
        reranked_results,
        company,
    )

    timer.stop("parent_retrieval", stage_start)

    # Stage 3: Compress parent documents
    stage_start = timer.start()

    compressed_documents = await compress_documents(
        question=query,
        parent_documents=parent_documents,
        async_client=async_client,
    )

    timer.stop("compression", stage_start)

    # Stage 4: Build final context
    stage_start = timer.start()

    context, context_tokens, used_documents = build_context(
        compressed_documents
    )

    timer.stop("context_building", stage_start)

    # Stage 5: Generate final answer
    stage_start = timer.start()

    answer = await generate_answer(
        query,
        context,
        async_client,
    )

    timer.stop("answer_generation", stage_start)

    # Total pipeline latency
    total_latency = timer.stop(
        "total_latency",
        total_start,
    )

    return {
        "answer": answer,
        "retrieval_results": retrieval_results,
        "reranked_results": reranked_results,
        "parent_documents": parent_documents,
        "compressed_documents": compressed_documents,
        "context_tokens": context_tokens,
        "sources": used_documents,
        "observability": {
            "request_id": request_id,
            "stages": timer.stages,
            "retrieval_details": retrieval_results["timings"],
            "total_latency_ms": total_latency,
        },
    }
