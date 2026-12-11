"""JWT 로그인 정보 검사 어댑터. 기록 서비스가 서명한 HS256 토큰을 같은 키로 검사함."""

import uuid

import jwt

from ..application.models import DeliveryError, ErrorCode
from ..application.ports import AccessTokenVerifierPort

ALGORITHM = "HS256"


class JwtAccessTokenVerifier(AccessTokenVerifierPort):
    """AccessTokenVerifierPort를 PyJWT로 구현함. 클레임 sub가 회원 번호(UUID)임."""

    def __init__(self, signing_key: str):
        self.signing_key = signing_key

    def verify(self, token: str) -> str:
        """서명·만료·필수 클레임을 검사해 회원 번호를 돌려줌.

        예외: 서명 불일치·만료·sub 누락·sub가 UUID가 아닌 경우 UNAUTHENTICATED(401)임.
        """
        try:
            claims = jwt.decode(
                token,
                self.signing_key,
                algorithms=[ALGORITHM],  # 허용 알고리즘을 고정해 alg 바꿔치기를 막음
                options={"require": ["sub", "exp"]},
            )
            return str(uuid.UUID(str(claims["sub"])))
        except (jwt.PyJWTError, ValueError) as error:
            raise DeliveryError(ErrorCode.UNAUTHENTICATED, "로그인하지 않아 기록을 볼 수 없어요") from error
