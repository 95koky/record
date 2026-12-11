"""로그인 확인 서비스. 요청에서 꺼낸 토큰으로 회원 번호를 알아냄."""

from .models import DeliveryError, ErrorCode
from .ports import AccessTokenVerifierPort


class MemberAuthService:
    """토큰 검사를 포트에 맡겨 회원 번호를 돌려줌. 앱은 Bearer, 임대인 웹은 쿠키로 토큰을 보냄."""

    def __init__(self, verifier: AccessTokenVerifierPort):
        self.verifier = verifier

    def authenticate(self, bearer_token: str | None, cookie_token: str | None) -> str:
        """Bearer 토큰을 먼저, 없으면 쿠키 토큰을 검사해 회원 번호를 돌려줌.

        예외: 둘 다 없거나 검사에 실패하면 UNAUTHENTICATED(401)를 발생시킴.
        """
        token = bearer_token or cookie_token
        if not token:
            raise DeliveryError(ErrorCode.UNAUTHENTICATED, "로그인하지 않아 기록을 볼 수 없어요")
        return self.verifier.verify(token)
