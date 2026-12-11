"""카카오 로그인 이동 주소 조립 어댑터. 주소만 만들고 카카오를 호출하지 않음."""

from urllib.parse import urlencode

from ..application.ports import LoginUrlPort


class KakaoLoginUrlBuilder(LoginUrlPort):
    """LoginUrlPort를 카카오 인가 주소 규칙으로 구현함. 돌아오는 곳은 기록 서비스의 웹 로그인 돌아오기 주소임."""

    def __init__(self, authorize_url: str, client_id: str, redirect_uri: str):
        self.authorize_url = authorize_url
        self.client_id = client_id
        self.redirect_uri = redirect_uri

    def build_authorize_url(self, state: str) -> str:
        """client_id·redirect_uri·state를 실은 인가 주소를 만듦. state는 `{링크 값}.{1회용 값}`임."""
        query = urlencode(
            {
                "client_id": self.client_id,
                "redirect_uri": self.redirect_uri,
                "response_type": "code",
                "state": state,
            }
        )
        return f"{self.authorize_url}?{query}"
