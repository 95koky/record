"""전달확인 서비스 API 서버 단독 실행 스크립트. 포트는 SERVER_PORT(기본 8000)."""

import os

import uvicorn

if __name__ == "__main__":
    uvicorn.run(
        "app.presentation.api:create_app",
        factory=True,
        host="0.0.0.0",
        port=int(os.getenv("SERVER_PORT", "8000")),
        workers=1,
        proxy_headers=True,
    )
