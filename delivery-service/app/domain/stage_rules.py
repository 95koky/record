"""임대인 상태 6단계 계산 규칙. 저장하지 않고 볼 때 서비스 시계로 계산함."""

from datetime import datetime

from .models import KST, DeliveryLine, LandlordStage, ResponseKind, ResponseLine, StageResult, ViewTotals

# 첫 열람일을 1일째로 세어 이 값째 날 0시부터 '응답 없음'으로 표시함(첫 열람 5일 뒤)
NO_RESPONSE_FROM_DAY = 6


def view_day_number(first_viewed_at: datetime, now: datetime) -> int:
    """첫 열람일을 1일째로 센 오늘의 순번. 24시간 차이가 아니라 한국 날짜 달력으로 셈."""
    return (now.astimezone(KST).date() - first_viewed_at.astimezone(KST).date()).days + 1


def response_key(line: ResponseLine) -> tuple[str, str | None, str | None, str | None]:
    """응답이 가리키는 곳의 묶음 키. 전체는 하나, 항목은 (처음·추가 구분, 추가 기록 번호, 공간)으로 묶음.

    사진 단위 응답은 그 사진이 있는 공간에 합침.
    """
    target = line.target
    if target.scope == "ALL":
        return ("ALL", None, None, None)
    return ("ITEM", target.section, target.addition_id, target.space_code)


def current_responses(responses: list[ResponseLine]) -> list[ResponseLine]:
    """곳마다 가장 나중 응답 한 줄씩만 골라 현재 유효한 응답으로 돌려줌. 시각이 같으면 뒤에 쌓인 줄을 씀."""
    latest: dict[tuple[str, str | None, str | None, str | None], ResponseLine] = {}
    for line in sorted(responses, key=lambda item: item.responded_at):
        latest[response_key(line)] = line
    return list(latest.values())


def compute_stage(
    deliveries: list[DeliveryLine],
    views: ViewTotals,
    responses: list[ResponseLine],
    now: datetime,
) -> StageResult:
    """보냄·열람·응답 줄로 현재 단계를 계산함.

    규칙: 응답이 있으면 공간(대상)마다 가장 나중 응답을 현재 응답으로 보고, 그중 다른 의견이 하나라도 있으면 OBJECTED,
    없으면 ACKNOWLEDGED. 같은 공간에서 이의 뒤에 받아 보았어요가 오면 나중 응답을 따름.
    응답이 없고 열람이 있으면 '보냈어요'가 없어도 열람 상태를 먼저 보임. 응답 없음을 동의로 취급하지 않음.
    """
    if responses:
        current = current_responses(responses)
        objected = any(line.kind is ResponseKind.OBJECTION for line in current)
        return StageResult(LandlordStage.OBJECTED if objected else LandlordStage.ACKNOWLEDGED, None)
    if views.first_viewed_at is not None:
        day_n = view_day_number(views.first_viewed_at, now)
        if day_n >= NO_RESPONSE_FROM_DAY:
            return StageResult(LandlordStage.VIEWED_NO_RESPONSE, None)
        return StageResult(LandlordStage.VIEWED_AWAITING, day_n)
    if deliveries:
        return StageResult(LandlordStage.SENT_NOT_VIEWED, None)
    return StageResult(LandlordStage.NOT_SENT, None)


def status_text(result: StageResult) -> str:
    """카드 문구. 계정 기준으로 쓰고 사람을 단정하거나 동의로 표시하지 않음."""
    stage = result.stage
    if stage is LandlordStage.NOT_SENT:
        return "아직 링크를 보내지 않았어요"
    if stage is LandlordStage.SENT_NOT_VIEWED:
        return "링크를 보냈어요 · 아직 열어 본 계정이 없어요"
    if stage is LandlordStage.VIEWED_AWAITING:
        return f"링크를 연 계정이 열람했어요 · 응답 기다리는 중({result.stage_day_n}일째)"
    if stage is LandlordStage.VIEWED_NO_RESPONSE:
        return "링크를 연 계정이 열람했어요 · 아직 응답이 없어요"
    if stage is LandlordStage.ACKNOWLEDGED:
        return "링크를 연 계정이 받아 보았어요(내용 동의는 아니에요)"
    return "링크를 연 계정이 다른 의견을 남겼어요"
