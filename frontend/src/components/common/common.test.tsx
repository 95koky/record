import { describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { useState } from 'react'
import { useUiStore } from '@/store'
import { AppBar, Button, Chip, Dialog, Icon, Loading, Note, PhotoFailureNotice, PhotoFailureScope, PhotoImage, Sheet, Switch, TabBar, TextArea, ToastHost } from '.'
import { PHOTO_FAILURE_SETTLE_MS } from './PhotoFailure'

describe('Button', () => {
  it('처리 중에는 눌러도 반응하지 않고 aria-busy 가 켜진다', async () => {
    const onClick = vi.fn()
    render(<Button loading onClick={onClick}>보내기</Button>)
    const button = screen.getByRole('button', { name: '보내기' })
    expect(button).toHaveAttribute('aria-busy', 'true')
    await userEvent.click(button)
    expect(onClick).not.toHaveBeenCalled()
  })

  it('꺼진 버튼은 disabled 로 알려진다', () => {
    render(<Button disabled>다음</Button>)
    expect(screen.getByRole('button', { name: '다음' })).toBeDisabled()
  })
})

describe('Icon', () => {
  it('이름이 없으면 읽기 프로그램이 건너뛴다', () => {
    const { container } = render(<Icon name="check" />)
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  })
})

describe('Chip · Note', () => {
  it('칩은 글자를 함께 보여 준다', () => {
    render(<Chip tone="ok" icon="check">흠 없음</Chip>)
    expect(screen.getByText('흠 없음')).toBeInTheDocument()
  })
  it('live 안내는 alert 역할이다', () => {
    render(<Note live tone="danger">열 수 없어요</Note>)
    expect(screen.getByRole('alert')).toHaveTextContent('열 수 없어요')
  })
})

describe('AppBar · TabBar', () => {
  it('뒤로 가기 버튼에 이름이 있다', async () => {
    const onBack = vi.fn()
    render(<AppBar title="추가 기록" onBack={onBack} />)
    await userEvent.click(screen.getByRole('button', { name: '뒤로' }))
    expect(onBack).toHaveBeenCalled()
  })
  it('탭은 홈·기록·내 정보 순서이고 현재 화면을 표시한다', () => {
    render(
      <MemoryRouter initialEntries={['/archive']}>
        <TabBar />
      </MemoryRouter>,
    )
    const links = screen.getAllByRole('link')
    expect(links.map((a) => a.textContent)).toEqual(['홈', '기록', '내 정보'])
    expect(screen.getByRole('link', { name: '기록' })).toHaveAttribute('aria-current', 'page')
  })
})

describe('Switch · TextArea', () => {
  it('스위치는 switch 역할과 켜짐 상태를 갖고 누르면 바뀐다', async () => {
    function Host() {
      const [on, setOn] = useState(false)
      return <Switch checked={on} onChange={setOn} label="퇴거 알림" />
    }
    render(<Host />)
    const toggle = screen.getByRole('switch', { name: '퇴거 알림' })
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    await userEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-checked', 'true')
  })
  it('글자 수를 세고 최대 글자 수를 넘기지 않는다', async () => {
    function Host() {
      const [text, setText] = useState('')
      return <TextArea label="의견" value={text} onChange={setText} maxLength={5} />
    }
    render(<Host />)
    await userEvent.type(screen.getByLabelText('의견'), '가나다라마바사')
    expect(screen.getByText('5/5')).toBeInTheDocument()
  })
})

describe('Sheet · Dialog', () => {
  it('시트는 제목으로 이름 붙은 대화상자이고 Esc 로 닫히며 포커스가 돌아온다', async () => {
    function Host() {
      const [open, setOpen] = useState(false)
      return (
        <>
          <button onClick={() => setOpen(true)}>열기</button>
          {open ? (
            <Sheet title="먼저 볼 곳" onClose={() => setOpen(false)}>
              <button>안쪽 버튼</button>
            </Sheet>
          ) : null}
        </>
      )
    }
    render(<Host />)
    const opener = screen.getByRole('button', { name: '열기' })
    await userEvent.click(opener)
    const sheet = screen.getByRole('dialog', { name: '먼저 볼 곳' })
    expect(sheet).toHaveAttribute('aria-modal', 'true')
    expect(screen.getByRole('button', { name: '안쪽 버튼' })).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(opener).toHaveFocus()
  })
  it('대화상자 Tab 은 창 안에서만 돈다', async () => {
    render(
      <Dialog title="탈퇴할까요?" onClose={() => {}} actions={<><button>취소</button><button>탈퇴</button></>} />,
    )
    expect(screen.getByRole('alertdialog', { name: '탈퇴할까요?' })).toBeInTheDocument()
    await userEvent.tab()
    expect(screen.getByRole('button', { name: '탈퇴' })).toHaveFocus()
    await userEvent.tab()
    expect(screen.getByRole('button', { name: '취소' })).toHaveFocus()
  })
})

describe('ToastHost · Loading · PhotoImage', () => {
  it('토스트를 보여 주고 시간이 지나면 지운다', () => {
    vi.useFakeTimers()
    render(<ToastHost />)
    act(() => useUiStore.getState().showToast('보냈다고 남겼어요'))
    expect(screen.getByText('보냈다고 남겼어요')).toBeInTheDocument()
    act(() => {
      vi.advanceTimersByTime(3000)
    })
    expect(screen.queryByText('보냈다고 남겼어요')).not.toBeInTheDocument()
    vi.useRealTimers()
  })
  it('로딩은 status 역할이다', () => {
    render(<Loading text="확정하는 중이에요" />)
    expect(screen.getByRole('status')).toHaveTextContent('확정하는 중이에요')
  })
  it('스코프 밖에서 사진을 못 불러오면 칸에 안내 글이 나온다', () => {
    render(<PhotoImage src={null} alt="현관 전체" />)
    expect(screen.getByRole('img', { name: /현관 전체.*불러오지 못했어요/ })).toBeInTheDocument()
    expect(screen.getByText('사진을 불러오지 못했어요')).toBeInTheDocument()
  })
  it('스코프 안에서는 칸에 글자 없이 그림만 나오고 접근성 이름은 남는다', () => {
    render(
      <PhotoFailureScope>
        <PhotoImage src={null} alt="현관 전체" />
      </PhotoFailureScope>,
    )
    expect(screen.getByRole('img', { name: /현관 전체.*불러오지 못했어요/ })).toBeInTheDocument()
    expect(screen.queryByText('사진을 불러오지 못했어요')).not.toBeInTheDocument()
  })
  it('스코프 안이어도 showText 면 큰 사진 칸에는 안내 글이 나온다', () => {
    render(
      <PhotoFailureScope>
        <PhotoImage src={null} alt="현관 전체" showText />
      </PhotoFailureScope>,
    )
    expect(screen.getByText('사진을 불러오지 못했어요')).toBeInTheDocument()
  })
  it('못 불러온 사진이 여럿이어도 안내는 한 번만 나온다', async () => {
    vi.useFakeTimers()
    render(
      <PhotoFailureScope>
        <PhotoFailureNotice />
        <PhotoImage src={null} alt="현관 전체" />
        <PhotoImage src={null} alt="거실 전체" />
        <PhotoImage src={null} alt="욕실 전체" />
      </PhotoFailureScope>,
    )
    await act(async () => {
      vi.advanceTimersByTime(PHOTO_FAILURE_SETTLE_MS + 50)
    })
    expect(screen.getAllByText(/사진 \d장을 불러오지 못했어요/)).toHaveLength(1)
    expect(screen.getByText(/사진 3장을 불러오지 못했어요/)).toBeInTheDocument()
    vi.useRealTimers()
  })
  it('SP2-05 실패가 늘어나는 중에는 숫자를 보여 주지 않고 멈춘 뒤 마지막 숫자만 보여 준다', async () => {
    vi.useFakeTimers()
    function Probe() {
      const [n, setN] = useState(1)
      return (
        <PhotoFailureScope>
          <PhotoFailureNotice />
          {Array.from({ length: n }, (_, i) => (
            <PhotoImage key={i} src={null} alt={`사진 ${i}`} />
          ))}
          <button type="button" onClick={() => setN((v) => v + 1)}>하나 더</button>
        </PhotoFailureScope>
      )
    }
    render(<Probe />)
    await act(async () => {
      vi.advanceTimersByTime(300)
    })
    expect(screen.queryByText(/불러오지 못했어요\./)).not.toBeInTheDocument()
    await act(async () => {
      screen.getByRole('button', { name: '하나 더' }).click()
      vi.advanceTimersByTime(300)
    })
    expect(screen.queryByText(/불러오지 못했어요\./)).not.toBeInTheDocument()
    await act(async () => {
      vi.advanceTimersByTime(PHOTO_FAILURE_SETTLE_MS)
    })
    expect(screen.getByText(/사진 2장을 불러오지 못했어요/)).toBeInTheDocument()
    expect(screen.queryByText(/사진 1장을 불러오지 못했어요/)).not.toBeInTheDocument()
    vi.useRealTimers()
  })
})
