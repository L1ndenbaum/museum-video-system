"""对已启动的本地环境执行真实直传验收，保留测试视频以便在页面检查。"""

import argparse
import json
import os
from http.cookiejar import CookieJar
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import HTTPCookieProcessor, Request, build_opener, urlopen


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("video", type=Path, help="用于验收的小型 MP4 文件")
    parser.add_argument("--origin", default="http://localhost:18080")
    args = parser.parse_args()
    content = args.video.read_bytes()

    api = build_opener(HTTPCookieProcessor(CookieJar()))

    def post(path: str, body: dict) -> dict:
        request = Request(
            args.origin + "/api/v1" + path,
            data=json.dumps(body).encode(),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with api.open(request, timeout=30) as response:
            envelope = json.load(response)
        assert set(envelope) == {"code", "message", "data"}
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
    session = post(
        "/uploads/create",
        {
            "filename": args.video.name,
            "content_type": "video/mp4",
            "size_bytes": len(content),
        },
    )
    preflight = Request(
        session["upload_url"],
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
        session["upload_url"],
        data=content,
        headers={**session["headers"], "Origin": args.origin},
        method="PUT",
    )
    with urlopen(upload, timeout=60) as response:
        assert response.status == 200
        assert response.headers["Access-Control-Allow-Origin"] == args.origin
        assert response.headers.get("x-amz-version-id")

    def complete(_: int) -> dict:
        return post("/uploads/complete", {"video_id": session["video_id"]})

    with ThreadPoolExecutor(max_workers=2) as pool:
        first, second = list(pool.map(complete, range(2)))
    assert first == second
    assert first["status"] == "uploaded"
    listed = post("/videos/list", {"limit": 100})
    assert any(video["id"] == session["video_id"] for video in listed["items"])
    print(
        f"验收通过：预检、签名直传、版本号、并发确认、列表。video_id={session['video_id']}"
    )


if __name__ == "__main__":
    main()
