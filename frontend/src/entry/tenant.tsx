import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from '@/App'
import { restoreSession, syncStoredSessionWithAuth } from '@/features/auth/restoreSession'
import { tenantRoutes } from '@/router/tenantRoutes'

// 기기에 보관된 로그인 정보를 먼저 되살린 뒤 화면을 그린다(로그인 가드가 먼저 돌아 시작 화면으로 튕기지 않게)
syncStoredSessionWithAuth()
void restoreSession()
  .catch(() => false)
  .then(() => {
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <App routes={tenantRoutes} />
      </StrictMode>,
    )
  })
