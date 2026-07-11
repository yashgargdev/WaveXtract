"""
WaveXtract — Main FastAPI Application
Entry point for the server. Serves the API and static frontend files.
"""

import logging
import sys
from pathlib import Path

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware

from backend.routes import router as api_router
from backend import settings

# ---------------------------------------------------------------------------
# Logging setup
# ---------------------------------------------------------------------------
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(name)s] %(levelname)s: %(message)s",
    handlers=[logging.StreamHandler(sys.stdout)],
)
logger = logging.getLogger("wavextract")

# ---------------------------------------------------------------------------
# App creation
# ---------------------------------------------------------------------------
app = FastAPI(
    title="WaveXtract",
    description="YouTube Video & Audio Downloader",
    version="1.0.0",
)

# CORS — only allow localhost
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:8811", "http://127.0.0.1:8811"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# Mount API routes
# ---------------------------------------------------------------------------
app.include_router(api_router)

# ---------------------------------------------------------------------------
# Serve frontend static files
# ---------------------------------------------------------------------------
FRONTEND_DIR = Path(__file__).resolve().parent.parent / "frontend"

# Mount static directories
app.mount("/css", StaticFiles(directory=str(FRONTEND_DIR / "css")), name="css")
app.mount("/js", StaticFiles(directory=str(FRONTEND_DIR / "js")), name="js")
app.mount("/assets", StaticFiles(directory=str(FRONTEND_DIR / "assets")), name="assets")


@app.get("/")
async def serve_index():
    """Serve the main SPA HTML page."""
    return FileResponse(str(FRONTEND_DIR / "index.html"))


@app.get("/favicon.ico")
async def favicon():
    """Serve favicon."""
    favicon_path = FRONTEND_DIR / "assets" / "favicon.ico"
    if favicon_path.exists():
        return FileResponse(str(favicon_path))
    return FileResponse(str(FRONTEND_DIR / "index.html"))


# ---------------------------------------------------------------------------
# Startup / shutdown events
# ---------------------------------------------------------------------------

@app.on_event("startup")
async def on_startup():
    """Run on server startup."""
    logger.info("=" * 60)
    logger.info("  WaveXtract — YouTube Downloader")
    logger.info("  Running at http://localhost:8811")
    logger.info("=" * 60)

    # Ensure downloads directory exists
    dl_dir = settings.ensure_download_dir()
    logger.info(f"  Download directory: {dl_dir}")

    # Check dependencies
    from backend.downloader import check_dependencies
    deps = check_dependencies()
    logger.info(f"  yt-dlp version: {deps['yt_dlp_version']}")
    logger.info(f"  FFmpeg available: {deps['ffmpeg']}")
    logger.info(f"  MKVMerge available: {deps['mkvmerge']}")

    if not deps["ffmpeg"]:
        logger.warning(
            "  ⚠ FFmpeg not found! Video merging and format conversion will fail."
        )
        logger.warning(
            "  Install FFmpeg: https://www.gyan.dev/ffmpeg/builds/"
        )

    logger.info("=" * 60)


@app.on_event("shutdown")
async def on_shutdown():
    """Clean up on server shutdown."""
    from backend.queue_manager import queue_manager
    queue_manager.shutdown()
    logger.info("WaveXtract server shut down.")
