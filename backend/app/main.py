import asyncio
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import Depends, FastAPI, Request
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError
from starlette.middleware.trustedhost import TrustedHostMiddleware

from app.adapters.files import FileStorageError
from app.adapters.search_index import SearchIndexError
from app.api import auth, chat, conversations, costs, documents, notes, settings, summaries
from app.core.security import WebApp, reject_foreign_origin
from app.mcp_server.server import LoginToken, server
from app.orchestrator import answers
from app.services.knowledge import ingestion

WEB_FILES = Path(__file__).parents[2] / "frontend" / "dist"

logging.basicConfig(level=logging.INFO, format="%(levelname)s:     %(name)s %(message)s")

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    worker = asyncio.create_task(ingestion.run())
    yield
    await answers.stop_all()
    worker.cancel()
    await asyncio.gather(worker, return_exceptions=True)  # this also stops a running extraction


app = FastAPI(title="Xinra", lifespan=lifespan, dependencies=[Depends(reject_foreign_origin)])
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1"])
app.include_router(auth.router)
for module in (chat, conversations, costs, documents, notes, settings, summaries):
    app.include_router(module.router, dependencies=[Depends(auth.current_user)])
app.include_router(notes.all_books, dependencies=[Depends(auth.current_user)])
# The dependencies above do not protect MCP tools, so this needs its own login check.
app.mcp(auth=LoginToken()).mount(server)


@app.exception_handler(SQLAlchemyError)
async def database_error(request: Request, error: SQLAlchemyError) -> JSONResponse:
    logger.error("database not available error=%s", type(error).__name__)
    return JSONResponse({"detail": "The database is not available."}, 503)


async def file_storage_error(request: Request, error: Exception) -> JSONResponse:
    logger.error("file storage not available error=%s", type(error).__name__)
    return JSONResponse({"detail": "The file storage is not available."}, 503)


for error_type in FileStorageError:
    app.add_exception_handler(error_type, file_storage_error)


@app.exception_handler(SearchIndexError)
async def search_index_error(request: Request, error: Exception) -> JSONResponse:
    logger.error("search index not available error=%s", type(error).__name__)
    return JSONResponse({"detail": "The search index is not available."}, 503)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


# Keep this last, because "/" matches every path. The folder exists only after a frontend build.
if WEB_FILES.is_dir():
    app.mount("/", WebApp(directory=WEB_FILES, html=True))
