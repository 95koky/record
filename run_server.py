"""서버 1개(기록 서비스 + 전달확인 서비스) 실행 스크립트. 포트는 SERVER_PORT(기본 8000)."""

import uvicorn

from server.settings import load_server_settings

if __name__ == "__main__":
    settings = load_server_settings()
    uvicorn.run(
        "server.compose:create_app",
        factory=True,
        host=settings.server_host,
        port=settings.server_port,
        workers=1,
        proxy_headers=True,
    )
