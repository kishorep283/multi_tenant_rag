
import re

from pgvector.django import CosineDistance
from django.contrib.postgres.search import (
    SearchVector,
    SearchQuery,
    SearchRank,
)

from rag.models import DocumentChunk
from asgiref.sync import sync_to_async
from rag.services.embedding import embed_query
from rag.services.llm import (
    generate_queries,
    reciprocal_rank_fusion_multiple,
)
from rag.services.reranker import rerank_results
import time

def retrieve_single_query(search_query_text, company_id, department):

    timings = {}

    # 1. Embedding generation
    start = time.perf_counter()

    query_embedding = embed_query(search_query_text)

    timings["embedding_ms"] = round(
        (time.perf_counter() - start) * 1000, 2
    )

    base_queryset = DocumentChunk.objects.filter(
        company_id=company_id,
        metadata__department=department,
    )

    # 2. Vector search
    start = time.perf_counter()

    vector_chunks = (
        base_queryset
        .filter(embedding__isnull=False)
        .annotate(
            distance=CosineDistance("embedding", query_embedding)
        )
        .order_by("distance")[:10]
    )

    vector_results = [
        {
            "id": chunk.id,
            "parent_id": chunk.parent_id,
            "source_filename": chunk.source_filename,
            "content": chunk.content,
            "metadata": chunk.metadata,
            "distance": float(chunk.distance),
        }
        for chunk in vector_chunks
    ]

    timings["vector_search_ms"] = round(
        (time.perf_counter() - start) * 1000, 2
    )

    # 3. Keyword search
    start = time.perf_counter()

    search_vector = SearchVector("content", config="english")
    search_terms = re.findall(r"\w+", search_query_text)

    keyword_results = []

    if search_terms:
        search_query = SearchQuery(
            search_terms[0],
            config="english",
        )

        for term in search_terms[1:]:
            search_query |= SearchQuery(term, config="english")

        keyword_chunks = (
            base_queryset
            .annotate(
                search=search_vector,
                rank=SearchRank(search_vector, search_query),
            )
            .filter(search=search_query)
            .order_by("-rank")[:10]
        )

        keyword_results = [
            {
                "id": chunk.id,
                "parent_id": chunk.parent_id,
                "source_filename": chunk.source_filename,
                "content": chunk.content,
                "metadata": chunk.metadata,
                "keyword_score": float(chunk.rank),
            }
            for chunk in keyword_chunks
        ]

    timings["keyword_search_ms"] = round(
        (time.perf_counter() - start) * 1000, 2
    )

    return vector_results, keyword_results, timings

def merge_search_results(rankings, score_field, descending=False):
    """
    Merge duplicate chunks across multiple search rankings.
    Keep the best score for each chunk.
    """
    merged = {}

    for ranking in rankings:
        for result in ranking:
            chunk_id = result["id"]

            if chunk_id not in merged:
                merged[chunk_id] = dict(result)
                continue

            current_score = merged[chunk_id].get(score_field)
            new_score = result.get(score_field)

            if current_score is None or new_score is None:
                continue

            if descending:
                merged[chunk_id][score_field] = max(
                    current_score, new_score
                )
            else:
                merged[chunk_id][score_field] = min(
                    current_score, new_score
                )

    return sorted(
        merged.values(),
        key=lambda item: item.get(score_field, 0),
        reverse=descending,
    )


async def retrieve_chunks(query, company, department,async_client, top_k=5):

    timings = {}
    total_start = time.perf_counter()

    # 1. Generate original + alternative queries
    start = time.perf_counter()

    queries = await generate_queries(query,async_client)

    queries = list(dict.fromkeys(
        q.strip() for q in queries if q and q.strip()
    ))

    timings["query_generation_ms"] = round(
        (time.perf_counter() - start) * 1000, 2
    )

    vector_rankings = []
    keyword_rankings = []
    query_timings = []

    # 2. Embedding + vector search + keyword search
    for search_query_text in queries:

        vector_results, keyword_results, single_query_timings = (
            await sync_to_async(
                retrieve_single_query,
                thread_sensitive=True,
            )(
                search_query_text,
                company.id,
                department,
            )
        )

        vector_rankings.append(vector_results)
        keyword_rankings.append(keyword_results)

        query_timings.append({
            "query": search_query_text,
            **single_query_timings,
        })

    timings["per_query_timings"] = query_timings

    timings["search_total_ms"] = round(
        sum(
            item["embedding_ms"]
            + item["vector_search_ms"]
            + item["keyword_search_ms"]
            for item in query_timings
        ),
        2,
    )

    # 3. Merge vector and keyword results
    start = time.perf_counter()

    vector_results = merge_search_results(
        vector_rankings,
        score_field="distance",
    )

    keyword_results = merge_search_results(
        keyword_rankings,
        score_field="keyword_score",
        descending=True,
    )

    timings["result_merging_ms"] = round(
        (time.perf_counter() - start) * 1000, 2
    )

    # 4. Reciprocal Rank Fusion
    start = time.perf_counter()

    all_rankings = vector_rankings + keyword_rankings

    hybrid_results = reciprocal_rank_fusion_multiple(
        all_rankings
    )

    timings["rrf_ms"] = round(
        (time.perf_counter() - start) * 1000, 2
    )

    # 5. Cross-encoder reranking
    start = time.perf_counter()

    reranked_results = await sync_to_async(
        rerank_results,
        thread_sensitive=True,
    )(
        query,
        hybrid_results,
        top_k=top_k,
    )

    timings["reranking_ms"] = round(
        (time.perf_counter() - start) * 1000, 2
    )

    # 6. Total retrieval time
    timings["total_retrieval_ms"] = round(
        (time.perf_counter() - total_start) * 1000, 2
    )

    return {
        "vector_results": vector_results,
        "keyword_results": keyword_results,
        "hybrid_results": hybrid_results,
        "reranked_results": reranked_results,
        "timings": timings,
    }