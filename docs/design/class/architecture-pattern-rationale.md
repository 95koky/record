# 설계 아키텍처 패턴 근거

- 단계: 설계 Phase 2 / Step 3-3 (클래스 설계) / 작성일: 2026-12-11 / 작성: 아키(소프트웨어 아키텍트)  
- 원칙: 질문 없이 BACKEND_STACK에 따라 고정 바인딩함(`common-principles.md` 백엔드 스택별 참조 표준)

| 서비스 | 설계 아키텍처 패턴 | 근거 (한 줄) |
|--------|------------------|-------------|
| record-service | Layered Architecture (DIP) | BACKEND_STACK = Python/FastAPI라 고정이며, 카카오·사진 저장소·DB를 포트 뒤로 숨겨 가짜로 시험 가능(`python-layered-architecture-guide.md` §1·§2) |
| delivery-service | Layered Architecture (DIP) | 같은 스택 고정이며, 기록 읽기를 쓰는 쪽 소유 포트(RecordReaderPort)로 두어 칸막이와 받기만 규칙을 구조로 지킴(§2 규칙 1, NFR-17) |
| AI 서비스 | 해당 없음 | MVP AI 없음, Phase 3 확장 자리(만들면 스택과 무관하게 Python/FastAPI + Layered (DIP)) |

- 참조 표준: `python-layered-architecture-guide.md`, `python-comment-guide.md`, `sample-클래스설계서-python.puml`.  
  Java 전용 참조(`standard_package_structure.md`, `sample-클래스설계서.puml`, `java-*.md`)는 쓰지 않음  
- Clean Architecture를 고르지 않은 이유: Python 스택은 선택지가 없음. 덧붙여 2인 팀·3일 일정에서  
  계층 4개 + 조립 지점 1개가 포트·어댑터 분리에 충분함
