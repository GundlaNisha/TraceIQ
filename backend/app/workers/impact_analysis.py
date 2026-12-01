import logging

from sqlalchemy import func, or_, select
from sqlalchemy.exc import OperationalError

from app.ai.router.dispatcher import dispatch_impact_analysis
from app.db.session import get_worker_session
from app.modules.auth.models.user import User  # noqa: F401
from app.modules.impact.models.impact import AnalysisJob, ImpactResult, JobStatus
from app.modules.indexing.models.index_models import (
    CodeChunk,
    CodeDependency,
    RepositoryFile,
)
from app.modules.repository.models.repo import Repository  # noqa: F401
from app.modules.project.models import ProjectDocument
from app.modules.requirement.models.req import Requirement
from app.modules.retrieval.services.semantic import hybrid_code_search
from app.workers.celery_app import celery_app
from app.workers.runner import run_async

logger = logging.getLogger(__name__)


async def _run_impact_analysis_async(job_id: str):
    async with get_worker_session() as db:
        try:
            # 1. Fetch AnalysisJob
            stmt = select(AnalysisJob).where(AnalysisJob.id == job_id)
            result = await db.execute(stmt)
            job = result.scalar_one_or_none()
            if not job:
                logger.error(f"AnalysisJob {job_id} not found — aborting.")
                return

            # 2. Set status="running", progress=15
            job.status = JobStatus.running
            job.progress = 15
            await db.commit()

            # 3. Fetch Requirement text
            stmt_req = select(Requirement).where(Requirement.id == job.requirement_id)
            result_req = await db.execute(stmt_req)
            req = result_req.scalar_one()

            project_documents: list[dict[str, str]] = []
            if req.project_id:
                latest_document_versions = (
                    select(
                        ProjectDocument.id.label("document_id"),
                        func.row_number()
                        .over(
                            partition_by=ProjectDocument.filename_key,
                            order_by=ProjectDocument.version_number.desc(),
                        )
                        .label("version_rank"),
                    )
                    .where(ProjectDocument.project_id == req.project_id)
                    .subquery()
                )
                docs = await db.execute(
                    select(
                        ProjectDocument.filename,
                        ProjectDocument.version_number,
                        func.substr(ProjectDocument.content, 1, 6000),
                    )
                    .join(
                        latest_document_versions,
                        latest_document_versions.c.document_id == ProjectDocument.id,
                    )
                    .where(latest_document_versions.c.version_rank == 1)
                    .order_by(ProjectDocument.filename_key)
                    .limit(10)
                )
                remaining_chars = 24_000
                for filename, version_number, content in docs.all():
                    if remaining_chars <= 0:
                        break
                    excerpt = content[: min(4_000, remaining_chars)]
                    project_documents.append(
                        {
                            "filename": filename,
                            "version": str(version_number),
                            "content": excerpt,
                        }
                    )
                    remaining_chars -= len(excerpt)

            # 4. Multi-Signal Hybrid Code Search to find seed candidate files (< 15ms)
            search_results = await hybrid_code_search(
                db, req.text, job.repository_id, top_k=10
            )

            seed_files = list({item["file_path"] for item in search_results})
            chunks = [
                {"file_path": item["file_path"], "chunk_text": item["snippet"]}
                for item in search_results
            ]

            # 5. Graph-Augmented RAG: Traverse 1-hop & 2-hop dependencies in Code Graph
            dependencies: list[dict] = []
            if seed_files:
                # Query dependencies where seed file is source OR target
                dep_conditions = []
                for sf in seed_files:
                    # Match exact or suffix
                    dep_conditions.append(CodeDependency.source_file == sf)
                    dep_conditions.append(CodeDependency.target_file == sf)
                    dep_conditions.append(CodeDependency.source_file.ilike(f"%{sf}%"))
                    dep_conditions.append(CodeDependency.target_file.ilike(f"%{sf}%"))

                dep_stmt = (
                    select(CodeDependency)
                    .where(
                        CodeDependency.repository_id == job.repository_id,
                        or_(*dep_conditions),
                    )
                    .limit(50)
                )
                dep_res = await db.execute(dep_stmt)
                for dep in dep_res.scalars().all():
                    dependencies.append(
                        {"source": dep.source_file, "target": dep.target_file}
                    )

                # Fetch 1-hop downstream/upstream chunks if missing
                connected_files = set()
                for d in dependencies:
                    if d["source"] not in seed_files:
                        connected_files.add(d["source"])
                    if d["target"] not in seed_files:
                        connected_files.add(d["target"])

                if connected_files:
                    hop_stmt = (
                        select(CodeChunk, RepositoryFile)
                        .join(RepositoryFile, CodeChunk.file_id == RepositoryFile.id)
                        .where(
                            RepositoryFile.repository_id == job.repository_id,
                            RepositoryFile.file_path.in_(list(connected_files)[:8]),
                        )
                        .limit(8)
                    )
                    hop_res = await db.execute(hop_stmt)
                    for chunk_rec, rf in hop_res.all():
                        chunks.append(
                            {
                                "file_path": rf.file_path,
                                "chunk_text": chunk_rec.chunk_text,
                            }
                        )

            # 6. Set progress=50
            job.progress = 50
            await db.commit()

            # 7. Dispatch Graph-Augmented Impact Analysis to AI
            ai_result = await dispatch_impact_analysis(
                req.text,
                chunks,
                dependencies,
                project_documents,
                cache_scope=str(job.repository_id),
            )

            # 8. Set progress=85
            job.progress = 85
            await db.commit()

            # 9. Insert ImpactResult
            impact_result = ImpactResult(
                job_id=job.id, impacted_files=ai_result.model_dump()
            )
            db.add(impact_result)

            # 10. Set status="completed", progress=100
            job.status = JobStatus.completed
            job.progress = 100
            await db.commit()
            logger.info(
                f"⚡ Graph-Augmented Impact analysis {job_id} completed successfully."
            )

        except Exception:
            logger.exception(f"Impact analysis {job_id} failed")
            await db.rollback()
            try:
                stmt = select(AnalysisJob).where(AnalysisJob.id == job_id)
                result = await db.execute(stmt)
                job = result.scalar_one_or_none()
                if job:
                    job.status = JobStatus.failed
                    await db.commit()
            except Exception as inner_exc:
                logger.error(
                    f"Could not update job {job_id} status to failed: {inner_exc!s}"
                )
            raise


@celery_app.task(
    autoretry_for=(OperationalError,),
    retry_backoff=True,
    retry_backoff_max=60,
    retry_jitter=True,
    max_retries=3,
)
def run_impact_analysis(job_id: str) -> None:
    run_async(_run_impact_analysis_async, job_id)
