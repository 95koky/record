"""Amazon S3 사진 저장소 어댑터(EXT-02). 보존 원본과 화면용 작은 사본을 따로 저장하고 읽기 주소를 서명함."""

import io
import logging
import uuid
from typing import Any

from botocore.exceptions import BotoCoreError, ClientError
from PIL import Image, ImageOps

from ..application.models import ErrorCode, RecordError, StoredPhotoKeys
from ..application.ports import PhotoStoragePort

logger = logging.getLogger(__name__)

STORE_FAILED_MESSAGE = "잠시 뒤 다시 시도해 주세요"
THUMBNAIL_QUALITY = 80
NOT_FOUND_CODES = {"404", "NoSuchKey", "NotFound"}


class ObjectPhotoStorage(PhotoStoragePort):
    """PhotoStoragePort를 S3 호환 저장소(boto3)로 구현함.

    원본은 저장 때마다 새 키로 쓰므로 덮어쓰지 않음. 연결·읽기 시간 제한은 boto3 클라이언트 설정(bootstrap)에서 정함.
    자격 증명이 없거나 버킷 이름이 비어 있으면 호출 시점에 PHOTO_STORE_FAILED(503)로 알림(시작을 막지 않음).
    """

    def __init__(self, client: Any, bucket: str, key_prefix: str, thumbnail_max_edge: int):
        self.client, self.bucket = client, bucket
        self.key_prefix, self.thumbnail_max_edge = key_prefix, thumbnail_max_edge

    def save_photo(self, record_id: str, photo_no: str, content: bytes, content_type: str) -> StoredPhotoKeys:
        """원본과 작은 사본(JPEG)을 저장함. 실패하면 PHOTO_STORE_FAILED(503)."""
        self._require_bucket()
        token = uuid.uuid4().hex
        base = f"{self.key_prefix}{record_id}/{photo_no}-{token}"
        keys = StoredPhotoKeys(original_key=f"{base}_orig", thumbnail_key=f"{base}_thumb.jpg")
        thumbnail = self._make_thumbnail(content)
        try:
            self.client.put_object(Bucket=self.bucket, Key=keys.original_key, Body=content, ContentType=content_type)
            self.client.put_object(Bucket=self.bucket, Key=keys.thumbnail_key, Body=thumbnail, ContentType="image/jpeg")
        except (BotoCoreError, ClientError) as error:
            logger.warning("사진 저장 실패: %s", type(error).__name__)
            raise RecordError(ErrorCode.PHOTO_STORE_FAILED, STORE_FAILED_MESSAGE) from error
        return keys

    def find_missing(self, keys: list[str]) -> list[str]:
        """저장소에 없는 키를 찾음(HEAD 요청). 저장소에 닿지 못하면 PHOTO_STORE_FAILED(503)."""
        self._require_bucket()
        missing: list[str] = []
        for key in keys:
            try:
                self.client.head_object(Bucket=self.bucket, Key=key)
            except ClientError as error:
                code = str(error.response.get("Error", {}).get("Code", ""))
                if code in NOT_FOUND_CODES:
                    missing.append(key)
                    continue
                logger.warning("사진 확인 실패: %s", code)
                raise RecordError(ErrorCode.PHOTO_STORE_FAILED, STORE_FAILED_MESSAGE) from error
            except BotoCoreError as error:
                logger.warning("사진 확인 실패: %s", type(error).__name__)
                raise RecordError(ErrorCode.PHOTO_STORE_FAILED, STORE_FAILED_MESSAGE) from error
        return missing

    def issue_read_url(self, key: str, ttl_seconds: int) -> str:
        """짧은 기한 읽기 주소를 서명함(서버를 거치지 않고 앱이 직접 읽음)."""
        self._require_bucket()
        try:
            return str(
                self.client.generate_presigned_url(
                    "get_object", Params={"Bucket": self.bucket, "Key": key}, ExpiresIn=ttl_seconds
                )
            )
        except (BotoCoreError, ClientError) as error:
            logger.warning("읽기 주소 서명 실패: %s", type(error).__name__)
            raise RecordError(ErrorCode.PHOTO_STORE_FAILED, STORE_FAILED_MESSAGE) from error

    def ping(self) -> bool:
        """버킷에 닿는지 확인함(HEAD). 실패하면 False."""
        if not self.bucket:
            return False
        try:
            self.client.head_bucket(Bucket=self.bucket)
        except BotoCoreError, ClientError:
            return False
        return True

    def _require_bucket(self) -> None:
        """버킷 이름이 설정되어 있는지 확인함. 없으면 PHOTO_STORE_FAILED(503)."""
        if not self.bucket:
            logger.error("PHOTO_BUCKET 설정이 비어 있음")
            raise RecordError(ErrorCode.PHOTO_STORE_FAILED, STORE_FAILED_MESSAGE)

    def _make_thumbnail(self, content: bytes) -> bytes:
        """화면용 작은 사본(JPEG)을 만듦. 긴 변을 줄이고 촬영 방향을 반영함. 디코딩 실패는 저장 실패로 취급함."""
        try:
            with Image.open(io.BytesIO(content)) as image:
                image.draft("RGB", (self.thumbnail_max_edge, self.thumbnail_max_edge))
                prepared = ImageOps.exif_transpose(image).convert("RGB")
                prepared.thumbnail((self.thumbnail_max_edge, self.thumbnail_max_edge))
                output = io.BytesIO()
                prepared.save(output, format="JPEG", quality=THUMBNAIL_QUALITY)
                return output.getvalue()
        except (OSError, ValueError) as error:
            logger.warning("작은 사본 만들기 실패: %s", type(error).__name__)
            raise RecordError(ErrorCode.UNSUPPORTED_FILE_TYPE, "사진 파일만 올릴 수 있어요") from error
