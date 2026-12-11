"""PyJWT 기반 서비스 로그인 정보 발급·확인(HS256, 두 서비스가 같은 서명 키를 씀)."""

import uuid

import jwt

from ..application.models import ErrorCode, IssuedToken, RecordError
from ..application.ports import AuthTokenPort, ClockPort

ALGORITHM = "HS256"


class JwtAuthToken(AuthTokenPort):
    """AuthTokenPort를 JWT로 구현함. 클레임은 sub(회원 번호), iat, exp임."""

    def __init__(self, signing_key: str, ttl_seconds: int, clock: ClockPort):
        self.signing_key, self.ttl_seconds, self.clock = signing_key, ttl_seconds, clock

    def issue(self, member_id: str) -> IssuedToken:
        """회원의 로그인 정보를 서명해 발급함. 만료 시각은 서비스 시계 기준임."""
        issued_at = int(self.clock.now().timestamp())
        claims = {"sub": member_id, "iat": issued_at, "exp": issued_at + self.ttl_seconds}
        return IssuedToken(jwt.encode(claims, self.signing_key, algorithm=ALGORITHM), self.ttl_seconds)

    def verify(self, token: str) -> str:
        """서명·만료를 확인하고 회원 번호를 돌려줌. 만료 판단은 서비스 시계를 씀.

        예외: 서명 불일치·만료·모양 오류(exp가 숫자 아님, sub가 UUID 아님)이면 RecordError(UNAUTHENTICATED, 401).
        """
        try:
            claims = jwt.decode(
                token,
                self.signing_key,
                algorithms=[ALGORITHM],
                options={"verify_exp": False, "require": ["sub", "exp"]},
            )
        except jwt.PyJWTError as error:
            raise RecordError(ErrorCode.UNAUTHENTICATED, "다시 로그인해 주세요") from error
        try:
            expired = int(claims["exp"]) <= int(self.clock.now().timestamp())
            member_id = str(uuid.UUID(str(claims["sub"])))
        except (TypeError, ValueError) as error:  # exp가 숫자가 아니거나 sub가 회원 번호(UUID) 모양이 아님
            raise RecordError(ErrorCode.UNAUTHENTICATED, "다시 로그인해 주세요") from error
        if expired:
            raise RecordError(ErrorCode.UNAUTHENTICATED, "다시 로그인해 주세요")
        return member_id
