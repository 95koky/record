import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from '@/App'
import { landlordRoutes } from '@/router/landlordRoutes'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App routes={landlordRoutes} />
  </StrictMode>,
)
