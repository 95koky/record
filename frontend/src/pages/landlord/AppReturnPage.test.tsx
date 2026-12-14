import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { externalNavigation } from '@/lib/navigation'
import AppReturnPage, { buildAppReturnUrl } from './AppReturnPage'

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/app/kakao-callback" element={<AppReturnPage />} />
      </Routes>
    </MemoryRouter>,
  )

afterEach(() => vi.restoreAllMocks())

describe('buildAppReturnUrl', () => {
  it('code·state 를 앱 딥링크로 그대로 넘긴다', () => {
    expect(buildAppReturnUrl('?code=abc&state=s-1')).toBe('bangjeung://kakao-callback?code=abc&state=s-1')
  })

  it('취소(error)도 넘겨 앱이 실패를 알 수 있게 한다', () => {
    expect(buildAppReturnUrl('?error=access_denied&state=s-1')).toBe(
      'bangjeung://kakao-callback?state=s-1&error=access_denied',
    )
  })

  it('앱이 읽지 않는 값은 버리고, 넘길 곳은 앱 주소로 고정이다', () => {
    const url = buildAppReturnUrl('?code=abc&state=s&next=https://evil.example&redirect=x')
    expect(url).toBe('bangjeung://kakao-callback?code=abc&state=s')
  })

  it('code 도 error 도 없으면 넘기지 않는다', () => {
    expect(buildAppReturnUrl('')).toBeNull()
    expect(buildAppReturnUrl('?state=only')).toBeNull()
  })
})

describe('AppReturnPage', () => {
  it('들어오자마자 앱을 열고, 열리지 않을 때 누를 버튼을 보여 준다', () => {
    const go = vi.spyOn(externalNavigation, 'go').mockImplementation(() => undefined)
    renderAt('/app/kakao-callback?code=abc&state=s-1')
    expect(go).toHaveBeenCalledWith('bangjeung://kakao-callback?code=abc&state=s-1')
    expect(screen.getByRole('link', { name: '방증 앱 열기' })).toHaveAttribute(
      'href',
      'bangjeung://kakao-callback?code=abc&state=s-1',
    )
  })

  it('값 없이 들어오면 앱을 열지 않고 안내만 한다', () => {
    const go = vi.spyOn(externalNavigation, 'go').mockImplementation(() => undefined)
    renderAt('/app/kakao-callback')
    expect(go).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { name: '잘못 들어온 주소예요' })).toBeInTheDocument()
  })
})
