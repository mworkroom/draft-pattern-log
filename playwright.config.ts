import { defineConfig } from '@playwright/test'
const port = Number(process.env.SOP_QA_PORT ?? 5196)
const baseURL = 'http://127.0.0.1:' + port + '/draft-pattern-log/'

export default defineConfig({
  testDir: './tests',
  use: {
    baseURL,
    browserName: 'chromium',
    channel: 'chrome',
    viewport: { width: 1280, height: 900 },
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run dev -- --port ' + port + ' --strictPort',
    url: baseURL,
    env: { VITE_SUPABASE_URL: 'https://workspace-qa.example.test', VITE_SUPABASE_PUBLISHABLE_KEY: 'qa-publishable-key' },
    reuseExistingServer: true,
    timeout: 30_000,
  },
})
