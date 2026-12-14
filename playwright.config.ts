import { defineConfig } from '@playwright/test';

// Local: the built site (`vite preview`) with /api/projects answered by the tests from mocked GitHub data.
// LIVE_URL=https://… runs only the @smoke tests against the deployed site (real GitHub data): Vercel requests are a
// budget (CLAUDE.md). LIVE_FULL=1 runs every live part, only when the owner asks.
const live = process.env.LIVE_URL;
// E2E_PORT: another port when 4190 is taken (another project's preview uses it too); a busy port fails, never reused blindly.
const port = Number(process.env.E2E_PORT || 4190);

export default defineConfig({
  testDir: 'e2e',
  grep: live && !process.env.LIVE_FULL ? /@smoke/ : undefined,
  retries: 0,
  timeout: 30_000,
  use: { baseURL: live || `http://localhost:${port}`, viewport: { width: 1440, height: 900 }, colorScheme: 'dark' },
  webServer: live ? undefined : { command: port === 4190 ? 'npm run build && npm run preview' : `npm run build && npx vite preview --port ${port} --strictPort`, url: `http://localhost:${port}`, reuseExistingServer: !process.env.CI && port === 4190, timeout: 120_000 },
});
