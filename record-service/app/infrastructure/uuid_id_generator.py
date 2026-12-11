"""식별자 생성 구현. 같은 종류의 번호는 이 클래스 한 곳에서만 만듦."""

import uuid

from ..application.ports import IdGeneratorPort


class UuidIdGenerator(IdGeneratorPort):
    """UUID v4 기반 식별자 생성기."""

    def new_id(self) -> str:
        """새 UUID v4 문자열."""
        return str(uuid.uuid4())

    def new_trace_id(self) -> str:
        """요청 추적 번호(10자 16진수)."""
        return uuid.uuid4().hex[:10]
