import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv, type ProxyOptions } from 'vite'
import react from '@vitejs/plugin-react'

const TARGETS = ['tenant', 'landlord'] as const
type Target = (typeof TARGETS)[number]

// 전달확인 서비스(DLV)가 맡는 경로. 부록 B-1의 개발 프록시 분기표와 같다. 나머지는 기록 서비스(REC)
const DELIVERY_PATHS = '^/api/(records/[^/]+/(share-link|deliveries|landlord-status|landlord-preview)|links/)'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, fileURLToPath(new URL('..', import.meta.url)), '')
  const target = (process.env.VITE_TARGET ?? env.VITE_TARGET ?? 'tenant') as Target
  if (!TARGETS.includes(target)) {
    throw new Error(`VITE_TARGET 은 tenant 또는 landlord 여야 합니다 (현재 '${target}')`)
  }

  const mockMode = (env.API_MODE ?? 'mock') === 'mock'
  const recordPort = env.PRISM_RECORD_PORT ?? '4010'
  const deliveryPort = env.PRISM_DELIVERY_PORT ?? '4011'
  const serverPort = env.SERVER_PORT ?? '8000'
  const devPort = Number(
    target === 'tenant' ? (env.FRONTEND_PORT ?? 3000) : (env.LANDLORD_FRONTEND_PORT ?? 3001),
  )

  // Prism 은 /api 접두어를 모른다(경로가 /records/... 로 열림). 그래서 Mock 일 때만 /api 를 떼고 보낸다.
  const stripApi = (path: string) => path.replace(/^\/api/, '')
  const proxy: Record<string, ProxyOptions> = mockMode
    ? {
        [DELIVERY_PATHS]: {
          target: `http://localhost:${deliveryPort}`,
          changeOrigin: true,
          rewrite: stripApi,
        },
        '/api': {
          target: `http://localhost:${recordPort}`,
          changeOrigin: true,
          rewrite: stripApi,
        },
      }
    : {
        '/api': { target: `http://localhost:${serverPort}`, changeOrigin: true },
      }

  return {
    // 두 진입점의 개발 서버를 동시에 켜도 의존성 캐시가 부딪치지 않게 따로 둔다
    cacheDir: `node_modules/.vite-${target}`,
    plugins: [react()],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
        // 진입점은 빌드 때 하나만 고른다(main.tsx 안에 조건 분기를 두지 않음). 임대인 번들에는 임차인 쪽 코드가 들어가지 않는다.
        '@entry': fileURLToPath(new URL(`./src/entry/${target}.tsx`, import.meta.url)),
      },
    },
    define: {
      'import.meta.env.VITE_TARGET': JSON.stringify(target),
    },
    build: {
      outDir: `dist/${target}`,
      emptyOutDir: true,
    },
    server: {
      port: devPort,
      strictPort: true,
      proxy,
    },
    preview: { port: devPort, proxy },
  }
})
