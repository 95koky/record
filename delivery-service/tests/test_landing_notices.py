"""임대인 첫 화면 고정 문구 시험. PRD FR-17 확정 6줄(②~⑤)과 글자 그대로 같은지 확인."""

from app.domain import landing_rules as lr


def test_첫_화면_글_4줄은_PRD_확정_문구와_같음():
    assert lr.SENDER_LABEL == "새로 입주한 분이 보냈어요"
    assert lr.MEANING_NOTICE == "입주 날 집 상태를 같이 봐 두면, 퇴거 때 같은 사진을 보고 이야기할 수 있어요"
    assert lr.LANDLORD_NOTICE == "확인 버튼은 받아 보았다는 뜻이에요. 내용에 동의한다는 뜻이 아니에요"
    assert lr.BINDING_NOTICE == (
        "이 기록은 처음 로그인한 카카오 계정 1개에서만 열려요. 기록을 받으실 분의 계정으로 로그인해 주세요. "
        "보내신 분은 앱의 '집주인 화면으로 보기'에서 확인할 수 있어요"
    )
    assert lr.LOGIN_GUIDE == "로그인은 카카오 계정 기준이며, 방증은 실제 집주인인지 확인하지 않아요"


def test_법적_증거력을_약속하는_말은_없음():
    notices = (lr.MEANING_NOTICE, lr.LANDLORD_NOTICE, lr.BINDING_NOTICE, lr.LOGIN_GUIDE)
    for text in notices:
        assert "증거" not in text and "법적" not in text
