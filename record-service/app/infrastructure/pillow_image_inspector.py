"""Pillow 기반 사진 검사 어댑터. 파일 종류(JPEG·PNG)와 위치값(EXIF GPS) 유무를 확인함."""

import io

from PIL import Image, UnidentifiedImageError

from ..application.models import ImageInfo
from ..application.ports import ImageInspectorPort

GPS_IFD_TAG = 0x8825  # EXIF의 위치값(GPS) 정보 묶음 태그
SUPPORTED_FORMATS = {"JPEG": "image/jpeg", "PNG": "image/png"}


class PillowImageInspector(ImageInspectorPort):
    """ImageInspectorPort를 Pillow로 구현함. 파일 이름·헤더 선언이 아니라 실제 내용으로 판단함."""

    def inspect(self, content: bytes) -> ImageInfo:
        """내용을 열어 종류와 위치값 유무를 돌려줌. 열 수 없거나 지원하지 않는 형식이면 media_type이 None."""
        try:
            with Image.open(io.BytesIO(content)) as image:
                media_type = SUPPORTED_FORMATS.get(image.format or "")
                if media_type is None:
                    return ImageInfo(media_type=None, has_location=False)
                gps = image.getexif().get_ifd(GPS_IFD_TAG)
                return ImageInfo(media_type=media_type, has_location=bool(gps))
        except UnidentifiedImageError, OSError, ValueError:
            return ImageInfo(media_type=None, has_location=False)
