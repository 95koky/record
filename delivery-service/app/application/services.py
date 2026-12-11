"""전달확인 서비스 비즈니스 흐름 묶음."""

from dataclasses import dataclass

from .link_service import LinkService
from .member_auth_service import MemberAuthService
from .response_service import ResponseService
from .status_service import StatusService
from .viewer_service import ViewerService


@dataclass(frozen=True)
class DeliveryServices:
    """전달확인 서비스 유스케이스 묶음.

    각 서비스는 포트 구현체를 생성자로 주입받으며 직접 생성하지 않음. 조립은 app/bootstrap.py가 담당함.
    """

    auth: MemberAuthService
    link: LinkService
    viewer: ViewerService
    status: StatusService
    response: ResponseService
