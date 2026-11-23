import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir: './client/e2e',
  fullyParallel: false,
  workers: 1,
  reporter: [['list'], ['json', {outputFile: 'test-results/browser-results.json'}]],
  use: {baseURL: 'http://127.0.0.1:5317', trace: 'retain-on-failure', channel: process.env.E2E_BROWSER || 'msedge'},
  projects: [{name: 'desktop', use: {...devices['Desktop Chrome'], viewport: {width: 1440, height: 1000}}}, {name: 'mobile', use: {...devices['iPhone 13'], defaultBrowserType: 'chromium', viewport: {width: 390, height: 844}}}],
  webServer: [
    {command: 'npm run mail:dev -w server', url: 'http://127.0.0.1:8025/api/v1/info', reuseExistingServer: true, timeout: 30000},
    {command: 'npm run start -w server', url: 'http://127.0.0.1:5317/api/health', env: {PORT: '5317', CLIENT_ORIGIN: 'http://127.0.0.1:5317', PUBLIC_APP_URL: 'http://127.0.0.1:5317', MAIL_MODE: 'local', MAIL_FROM: 'no-reply@ulamify.test', SMTP_HOST: '127.0.0.1', SMTP_PORT: '1025'}, reuseExistingServer: false, timeout: 30000},
  ],
});
