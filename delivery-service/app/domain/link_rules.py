"""링크 값·1회용 값·돌아올 화면 값 규칙과 식별자 생성."""

import re
import secrets
import uuid

# API 명세의 링크 값 형식(추측 불가 임의 문자 32자 이상 64자 이하)
LINK_TOKEN_PATTERN = re.compile(r"^[A-Za-z0-9_-]{32,64}$")
# 32바이트 난수를 URL 안전 문자로 바꾸면 43자라 형식 범위 안에 들어감
_TOKEN_BYTES = 32
_NONCE_BYTES = 16


def new_id() -> str:
    """새 식별자(UUID v4 문자열)를 만듦. 이 서비스의 모든 식별자는 이 함수로만 만듦."""
    return str(uuid.uuid4())


def is_uuid(value: str) -> bool:
    """UUID 문자열 형식이면 True. 저장소에 잘못된 값이 닿지 않게 앞에서 거름."""
    try:
        uuid.UUID(value)
    except ValueError, AttributeError, TypeError:
        return False
    return True


def generate_link_token() -> str:
    """추측할 수 없는 링크 값을 만듦(암호학적 난수)."""
    return secrets.token_urlsafe(_TOKEN_BYTES)


def is_valid_link_token(token: str) -> bool:
    """링크 값 형식에 맞으면 True."""
    return LINK_TOKEN_PATTERN.fullmatch(token) is not None


def generate_nonce() -> str:
    """로그인 돌아오기에서 대조할 1회용 값을 만듦."""
    return secrets.token_urlsafe(_NONCE_BYTES)


def build_login_state(token: str, nonce: str) -> str:
    """카카오에 실어 보낼 돌아올 화면 값 `{링크 값}.{1회용 값}`을 만듦."""
    return f"{token}.{nonce}"
