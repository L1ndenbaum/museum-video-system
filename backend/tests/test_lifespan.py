import asyncio
import traceback
from unittest.mock import AsyncMock

import pytest
from dishka import AsyncContainer

from museum.app import create_app
from museum.shared.config.settings import Settings


@pytest.mark.parametrize("operation", ["get", "close"])
def test_lifespan_releases_resources_and_does_not_expose_failure_payload(operation):
    async def run():
        container = AsyncMock(spec=AsyncContainer)
        getattr(container, operation).side_effect = RuntimeError("secret-lifecycle-payload")
        app = create_app(Settings(), container)
        with pytest.raises(RuntimeError) as error:
            async with app.router.lifespan_context(app):
                pass
        assert "secret-lifecycle-payload" not in "".join(traceback.format_exception(error.value))
        container.close.assert_awaited_once()

    asyncio.run(run())
