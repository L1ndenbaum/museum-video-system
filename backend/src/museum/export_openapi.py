import argparse
import asyncio
import json
from pathlib import Path

from museum.app import create_app
from museum.shared.config.settings import Settings


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    app = create_app(Settings(environment="local"))
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(
        json.dumps(app.openapi(), ensure_ascii=False, indent=2, sort_keys=True) + "\n",
        encoding="utf-8",
    )
    asyncio.run(app.state.dishka_container.close())


if __name__ == "__main__":
    main()
