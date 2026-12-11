"""기록 서비스 서비스 묶음. 창구(presentation)가 한 객체로 받아 쓰도록 모음."""

from dataclasses import dataclass

from .addition_service import AdditionService
from .archive_service import ArchiveService
from .auth_service import AuthService
from .capture_service import CaptureService
from .compare_service import CompareService
from .confirm_service import ConfirmService
from .health_service import HealthService
from .house_service import HouseService
from .progress_service import ProgressService
from .record_query_service import RecordQueryService


@dataclass(frozen=True)
class RecordServices:
    """기록 서비스 유스케이스 묶음.

    각 서비스는 포트 구현체를 생성자로 주입받으며 직접 만들지 않음. 조립은 app/bootstrap.py가 담당함.
    """

    auth: AuthService
    house: HouseService
    capture: CaptureService
    progress: ProgressService
    confirm: ConfirmService
    addition: AdditionService
    archive: ArchiveService
    compare: CompareService
    query: RecordQueryService
    health: HealthService
