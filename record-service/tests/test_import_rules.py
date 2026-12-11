"""서비스 칸막이·상대 import 규칙 점검(계획서 부록 A-7, C-07)."""

import ast
from pathlib import Path

APP_DIR = Path(__file__).resolve().parent.parent / "app"
OTHER_SERVICE_NAMES = {"delivery", "delivery_app", "delivery_service"}


def _imported_modules(path: Path) -> list[tuple[str, int, int]]:
    """파일의 (모듈 경로, 상대 단계, 줄 번호) 목록을 반환함."""
    tree = ast.parse(path.read_text(encoding="utf-8"))
    found: list[tuple[str, int, int]] = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            found += [(alias.name, 0, node.lineno) for alias in node.names]
        elif isinstance(node, ast.ImportFrom):
            found.append((node.module or "", node.level, node.lineno))
    return found


def test_no_import_of_other_service():
    """다른 서비스 패키지를 import하지 않음."""
    violations = []
    for path in APP_DIR.rglob("*.py"):
        for module, _level, line in _imported_modules(path):
            if OTHER_SERVICE_NAMES & set(module.split(".")):
                violations.append(f"{path.name}:{line} {module}")
    assert violations == []


def test_service_internal_imports_are_relative():
    """app 안에서는 `app.` 절대 경로 대신 상대 경로만 씀(루트 조립이 패키지 이름을 바꿔 불러오기 때문)."""
    violations = []
    for path in APP_DIR.rglob("*.py"):
        for module, level, line in _imported_modules(path):
            if level == 0 and module.split(".")[0] == "app":
                violations.append(f"{path.name}:{line} {module}")
    assert violations == []
