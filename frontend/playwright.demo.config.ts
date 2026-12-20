import { defineConfig, devices } from '@playwright/test'

/** Records the README demo. Not part of CI: run with `npm run demo:record`. */
export default defineConfig({
  testDir: './demo',
  testMatch: '*.ts',
  timeout: 120_000,
  workers: 1,
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: 'http://localhost:5173',
    viewport: { width: 1000, height: 640 },
    deviceScaleFactor: 2, // sharp screenshots
    colorScheme: 'light',
    permissions: ['clipboard-read', 'clipboard-write'],
    video: { mode: 'on', size: { width: 1000, height: 640 } },
    launchOptions: { slowMo: 120 },
  },
  webServer: [
    {
      command: '.venv/bin/python -m uvicorn app.main:app --port 8000',
      cwd: '../backend',
      url: 'http://localhost:8000/health',
      reuseExistingServer: true,
    },
    {
      // --mode demo: no Vue devtools button in the recording
      command: 'npm run dev -- --mode demo --port 5173 --strictPort',
      url: 'http://localhost:5173',
      reuseExistingServer: false,
    },
  ],
})
