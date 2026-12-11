import { defineConfig } from '@playwright/test'

// 시험용 크롬: Playwright 전용 브라우저가 없어 설치된 구글 크롬을 씀(channel: 'chrome').
export default defineConfig({
  testDir: './tests',
  // capture-* 는 화면 캡처 보조(판정 없음). CAPTURE=1 이면 함께 돌림
  testIgnore: process.env.CAPTURE ? [] : /capture-/,
  outputDir: '../.temp/playwright-output',
  timeout: 60000,
  retries: 0,
  workers: 1,
  globalSetup: './tests/global-setup.ts',
  reporter: [['json', { outputFile: '../.temp/test-results.json' }], ['list']],
  use: {
    channel: 'chrome',
    viewport: { width: 390, height: 844 },
    screenshot: 'off',
    launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
    permissions: ['camera'],
  },
})
