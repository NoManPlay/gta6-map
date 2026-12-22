import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4179/gta6-map/';

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  fullyParallel: true,
  use: {
    baseURL,
    browserName: 'chromium',
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
      : {},
    locale: 'en-US',
    hasTouch: true,
  },
  projects: [320, 390].map(width => ({
    name: `mobile-${width}`,
    use: { viewport: { width, height: 844 } },
  })),
  webServer: {
    command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 4179 --strictPort',
    url: baseURL,
    env: { VITE_BASE_PATH: '/gta6-map/' },
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
