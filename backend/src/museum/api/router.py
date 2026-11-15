from fastapi import APIRouter

from museum.api.system import router as system_router
from museum.modules.accounts.routes import router as account_router
from museum.modules.analysis.routes import router as analysis_router
from museum.modules.qa.routes import router as qa_router
from museum.modules.videos.routes import router as video_router
from museum.shared.http.contracts import ErrorEnvelope

router = APIRouter(
    prefix="/api/v1",
    responses={
        status: {"model": ErrorEnvelope} for status in (400, 401, 403, 404, 409, 413, 422, 500, 503)
    },
)
router.include_router(system_router)
router.include_router(account_router)
router.include_router(video_router)
router.include_router(analysis_router)
router.include_router(qa_router)
