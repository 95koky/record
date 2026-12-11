"""사진 저장소(Amazon S3) 어댑터. 이의 사진 저장과 짧은 기한 읽기 주소 서명을 맡음."""

import logging
from datetime import datetime
from typing import Any

from botocore.exceptions import BotoCoreError, ClientError

from ..application.models import DeliveryError, ErrorCode, PhotoReadUrl, StoredObjectionPhoto
from ..application.ports import PhotoStoragePort
from ..domain.link_rules import new_id

logger = logging.getLogger(__name__)

_EXTENSIONS = {"image/jpeg": "jpg", "image/heic": "heic", "image/png": "png"}


class ObjectPhotoStorage(PhotoStoragePort):
    """PhotoStoragePort를 S3 호환 객체 저장소로 구현함. 클라이언트는 bootstrap이 시간 제한을 정해 만들어 넘김."""

    def __init__(self, client: Any, bucket: str):
        self.client = client
        self.bucket = bucket

    def save_objection_photo(self, link_id: str, content: bytes, content_type: str) -> StoredObjectionPhoto:
        """이의 사진을 `dlv/{링크 번호}/{새 번호}.{확장자}` 키로 저장함. 키마다 새 번호라 덮어쓰지 않음.

        예외: 저장소 오류·시간 초과 시 PHOTO_STORE_FAILED(503)임.
        부수효과: 버킷에 객체 1개 기록.
        """
        media_type = content_type.split(";")[0].strip().lower()
        key = f"dlv/{link_id}/{new_id()}.{_EXTENSIONS.get(media_type, 'bin')}"
        try:
            self.client.put_object(Bucket=self.bucket, Key=key, Body=content, ContentType=media_type)
        except (BotoCoreError, ClientError) as error:
            logger.warning("이의 사진 저장 실패: %s", type(error).__name__)
            raise DeliveryError(ErrorCode.PHOTO_STORE_FAILED, "잠시 뒤 다시 시도해 주세요") from error
        return StoredObjectionPhoto(photo_key=key)

    def issue_read_url(self, key: str, ttl_seconds: int, expires_at: datetime) -> PhotoReadUrl:
        """키에 서명한 읽기 주소를 만듦. 서명은 로컬 계산이라 저장소를 호출하지 않음.

        예외: 자격 증명이 없는 등 서명하지 못하면 DEPENDENCY_UNAVAILABLE(503)임.
        """
        try:
            url = self.client.generate_presigned_url(
                "get_object", Params={"Bucket": self.bucket, "Key": key}, ExpiresIn=ttl_seconds
            )
        except (BotoCoreError, ClientError) as error:
            logger.warning("읽기 주소 서명 실패: %s", type(error).__name__)
            raise DeliveryError(ErrorCode.DEPENDENCY_UNAVAILABLE, "잠시 뒤 다시 시도해 주세요") from error
        return PhotoReadUrl(url=url, expiresAt=expires_at)
