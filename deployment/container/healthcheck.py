"""서버 컨테이너 상태 확인. /health가 200 또는 503이면 프로세스가 살아 있다고 봄(0), 그 밖이나 무응답이면 실패(1)."""

import os
import sys
import urllib.error
import urllib.request

url = f"http://127.0.0.1:{os.environ.get('SERVER_PORT', '8000')}/health"
try:
    urllib.request.urlopen(url, timeout=3)
except urllib.error.HTTPError as error:
    sys.exit(0 if error.code == 503 else 1)
except OSError:
    sys.exit(1)
sys.exit(0)
