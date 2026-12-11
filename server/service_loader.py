"""두 서비스의 `app` 패키지를 서로 다른 이름으로 불러옴(부록 A-7).

두 서비스의 최상위 패키지 이름이 모두 `app`이라 그대로 import하면 이름이 겹침. 서비스 안쪽 import는 모두 상대 경로라서
패키지를 별칭(`record_app`, `delivery_app`)으로 등록하면 그대로 풀림. 서비스 소스는 고치지 않음.
"""

import importlib
import importlib.util
import sys
from pathlib import Path
from types import ModuleType

ROOT = Path(__file__).resolve().parent.parent
RECORD_ALIAS = "record_app"
DELIVERY_ALIAS = "delivery_app"
RECORD_DIR = ROOT / "record-service"
DELIVERY_DIR = ROOT / "delivery-service"


def load_service_package(alias: str, service_dir: Path) -> ModuleType:
    """서비스 폴더의 `app` 패키지를 `alias` 이름으로 등록해 돌려줌. 이미 등록돼 있으면 그대로 돌려줌."""
    loaded = sys.modules.get(alias)
    if loaded is not None:
        return loaded
    package_dir = service_dir / "app"
    init_file = package_dir / "__init__.py"
    if not init_file.is_file():
        raise FileNotFoundError(f"서비스 패키지를 찾을 수 없음: {init_file}")
    spec = importlib.util.spec_from_file_location(alias, init_file, submodule_search_locations=[str(package_dir)])
    if spec is None or spec.loader is None:
        raise ImportError(f"서비스 패키지를 불러올 수 없음: {init_file}")
    module = importlib.util.module_from_spec(spec)
    sys.modules[alias] = module  # 하위 모듈의 상대 import가 풀리도록 실행 전에 등록
    try:
        spec.loader.exec_module(module)
    except BaseException:
        sys.modules.pop(alias, None)
        raise
    return module


def import_service_module(alias: str, service_dir: Path, name: str) -> ModuleType:
    """별칭 패키지 아래 모듈(예: `bootstrap`, `presentation.api`)을 불러옴."""
    load_service_package(alias, service_dir)
    return importlib.import_module(f"{alias}.{name}")
