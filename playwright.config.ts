import { defineConfig } from '@playwright/test'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

if (!process.env.TEST_WORKER_INDEX)
  process.env.BETA_STATE = join(mkdtempSync(join(tmpdir(), 'vl-ui-')), 'v3')
process.env.BETA_MODE = 'local'
const baseURL = 'http://127.0.0.1:4173/vibe-legends-promo/'
export default defineConfig({
  globalTeardown: './tests/teardown.ts',
  testMatch: 'tests/*.spec.ts',
  workers: 1,
  reporter: 'line',
  timeout: 60000,
  use: { baseURL, channel: process.env.CHROME_CHANNEL || 'chrome', trace: 'off', screenshot: 'off' },
  webServer: { command: 'npm run dev', url: baseURL, timeout: 60000 },
})
