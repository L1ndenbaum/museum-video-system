import uvicorn

from museum.config import Settings
from museum.logging_config import logging_config


def main() -> None:
    settings = Settings()
    uvicorn.run(
        "museum.app:create_app",
        factory=True,
        host="0.0.0.0",
        port=8000,
        proxy_headers=False,
        access_log=False,
        log_config=logging_config(settings),
    )


if __name__ == "__main__":
    main()
