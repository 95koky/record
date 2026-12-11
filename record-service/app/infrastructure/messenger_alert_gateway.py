"""팀 메신저(Slack 받는 웹훅) 실패 알림 어댑터(EXT-03). 응답을 막지 않고 실패해도 재전송하지 않음."""

import logging
from concurrent.futures import ThreadPoolExecutor

import httpx

from ..application.ports import AlertPort

logger = logging.getLogger(__name__)


class MessengerAlertGateway(AlertPort):
    """AlertPort를 웹훅 POST로 구현함. 별도 스레드에서 보내며 어떤 실패도 호출한 흐름으로 올리지 않음.

    웹훅 주소가 없으면 전송하지 않고 로그만 남김(로컬 개발). 알림 문구에는 개인정보·링크 값을 넣지 않음.
    """

    def __init__(self, client: httpx.Client, webhook_url: str | None):
        self.client, self.webhook_url = client, webhook_url
        self.executor = ThreadPoolExecutor(max_workers=2, thread_name_prefix="alert")

    def notify_failure(self, kind: str, trace_id: str, summary: str) -> None:
        """실패 알림 1건을 비동기로 보냄(재전송 없음)."""
        if not self.webhook_url:
            logger.warning("실패 알림(웹훅 미설정, 로그만): kind=%s trace=%s", kind, trace_id)
            return
        self.executor.submit(self._post, f"[방증] {kind} trace={trace_id} {summary}")

    def _post(self, text: str) -> None:
        """웹훅으로 한 번 보냄. 실패는 로그로만 남김."""
        try:
            response = self.client.post(str(self.webhook_url), json={"text": text})
            if response.status_code >= 400:
                logger.warning("실패 알림 전송 거절: status=%s", response.status_code)
        except httpx.HTTPError as error:
            logger.warning("실패 알림 전송 실패: %s", type(error).__name__)
