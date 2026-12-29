import uvicorn

from app.core.settings import get_settings
from app.core.telemetry import configure_logging
from app.main import create_app

settings = get_settings()
configure_logging(settings)
uvicorn.run(
    create_app(settings), host="0.0.0.0", port=settings.port, log_config=None, access_log=False
)
