"""카카오 로그인 어댑터. 인가 코드를 토큰으로 교환하고 사용자 확인으로 계정 구분 번호를 얻음(EXT-01)."""

import logging

import httpx

from ..application.models import ErrorCode, RecordError
from ..application.ports import IdentityProviderPort

logger = logging.getLogger(__name__)

LOGIN_REQUIRED_MESSAGE = "로그인해야 기록을 시작할 수 있어요"
UNAVAILABLE_MESSAGE = "잠시 뒤 다시 시도해 주세요"


class KakaoIdentityGateway(IdentityProviderPort):
    """IdentityProviderPort를 카카오 HTTP API로 구현함.

    호출마다 시간 제한(KAKAO_TIMEOUT_SECONDS)을 두며 카카오 토큰은 저장하지 않음. 이름·전화번호는 요청하지 않음.
    """

    def __init__(
        self,
        client: httpx.Client,
        client_id: str,
        client_secret: str,
        web_redirect_uri: str,
        token_url: str,
        user_url: str,
    ):
        self.client = client
        self.client_id, self.client_secret = client_id, client_secret
        self.web_redirect_uri, self.token_url, self.user_url = web_redirect_uri, token_url, user_url

    def exchange_app_code(self, authorization_code: str, redirect_uri: str) -> str:
        """앱 로그인 인가 코드를 계정 구분 번호로 바꿈."""
        return self._exchange(authorization_code, redirect_uri)

    def exchange_web_code(self, code: str) -> str:
        """임대인 웹 로그인 인증 코드를 계정 구분 번호로 바꿈(돌아올 주소는 서버 설정값)."""
        return self._exchange(code, self.web_redirect_uri)

    def _exchange(self, code: str, redirect_uri: str) -> str:
        """토큰 교환 → 사용자 확인 순서로 호출함.

        예외: 4xx(틀린·쓰인·만료된 코드)는 KAKAO_AUTH_FAILED, 시간 초과·5xx·네트워크 오류·설정 누락은 IDP_UNAVAILABLE.
        """
        if not self.client_id or not self.client_secret or not redirect_uri:
            logger.error("카카오 로그인 설정이 비어 있음")
            raise RecordError(ErrorCode.IDP_UNAVAILABLE, UNAVAILABLE_MESSAGE)
        try:
            token_response = self.client.post(
                self.token_url,
                data={
                    "grant_type": "authorization_code",
                    "client_id": self.client_id,
                    "client_secret": self.client_secret,
                    "redirect_uri": redirect_uri,
                    "code": code,
                },
            )
            self._raise_for_status(token_response)
            access_token = token_response.json().get("access_token")
            if not access_token:
                raise RecordError(ErrorCode.KAKAO_AUTH_FAILED, LOGIN_REQUIRED_MESSAGE)
            user_response = self.client.get(self.user_url, headers={"Authorization": f"Bearer {access_token}"})
            self._raise_for_status(user_response)
            account_id = user_response.json().get("id")
        except (httpx.TimeoutException, httpx.TransportError, ValueError) as error:
            logger.warning("카카오 호출 실패: %s", type(error).__name__)
            raise RecordError(ErrorCode.IDP_UNAVAILABLE, UNAVAILABLE_MESSAGE) from error
        if account_id is None:
            raise RecordError(ErrorCode.KAKAO_AUTH_FAILED, LOGIN_REQUIRED_MESSAGE)
        return str(account_id)

    @staticmethod
    def _raise_for_status(response: httpx.Response) -> None:
        """카카오 응답 상태를 오류 코드로 바꿈. 응답 본문 원문은 로그에 남기지 않음."""
        if response.status_code >= 500:
            raise RecordError(ErrorCode.IDP_UNAVAILABLE, UNAVAILABLE_MESSAGE)
        if response.status_code >= 400:
            raise RecordError(ErrorCode.KAKAO_AUTH_FAILED, LOGIN_REQUIRED_MESSAGE)
