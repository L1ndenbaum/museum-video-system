"""对本地分片直传执行验收，保留测试视频以便在页面检查。"""

import argparse
import json
import os
from concurrent.futures import ThreadPoolExecutor
from http.cookiejar import CookieJar
from pathlib import Path
from urllib.request import HTTPCookieProcessor, Request, build_opener, urlopen
from uuid import uuid4


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("video", type=Path, help="用于验收的 MP4 文件")
    parser.add_argument("--origin", default="http://localhost:18080")
    args = parser.parse_args()
    api = build_opener(HTTPCookieProcessor(CookieJar()))

    def post(path: str, body: dict) -> dict:
        request = Request(
            args.origin + "/api/v1" + path,
            data=json.dumps(body).encode(),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with api.open(request, timeout=60) as response:
            envelope = json.load(response)
        assert envelope["code"] == "SUCCESS", envelope
        return envelope["data"]

    if not os.getenv("MUSEUM_SMOKE_USERNAME") or not os.getenv("MUSEUM_SMOKE_PASSWORD"):
        parser.error(
            "请设置本地验收账号 MUSEUM_SMOKE_USERNAME 和 MUSEUM_SMOKE_PASSWORD"
        )
    post(
        "/auth/login",
        {
            "username": os.environ["MUSEUM_SMOKE_USERNAME"],
            "password": os.environ["MUSEUM_SMOKE_PASSWORD"],
        },
    )
    declaration = {
        "request_id": str(uuid4()),
        "filename": args.video.name,
        "size_bytes": args.video.stat().st_size,
        "content_type": "video/mp4",
    }
    state = post("/uploads/multipart/start", declaration)
    body = {"video_id": state["video_id"]}
    with args.video.open("rb") as source:
        for number in range(1, state["part_count"] + 1):
            ticket = post("/uploads/multipart/part", {**body, "part_number": number})
            preflight = Request(
                ticket["url"],
                method="OPTIONS",
                headers={
                    "Origin": args.origin,
                    "Access-Control-Request-Method": "PUT",
                    "Access-Control-Request-Headers": "content-type",
                },
            )
            with urlopen(preflight, timeout=30) as response:
                assert response.headers["Access-Control-Allow-Origin"] == args.origin
            upload = Request(
                ticket["url"],
                method="PUT",
                data=source.read(state["part_size"]),
                headers={**ticket["headers"], "Origin": args.origin},
            )
            with urlopen(upload, timeout=120) as response:
                assert response.status == 200 and response.headers["ETag"]
    resumed = post("/uploads/multipart/start", declaration)
    assert resumed["uploaded_parts"] == list(range(1, state["part_count"] + 1))
    with ThreadPoolExecutor(2) as pool:
        first, second = pool.map(
            lambda _: post("/uploads/multipart/complete", body), range(2)
        )
    assert first == second and first["status"] == "uploaded"
    assert any(
        row["id"] == body["video_id"]
        for row in post("/videos/list", {"limit": 100})["items"]
    )
    print(f"分片直传、恢复清单、并发合并确认和列表通过，video_id={body['video_id']}")


if __name__ == "__main__":
    main()
