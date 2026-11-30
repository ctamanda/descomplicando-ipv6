import { defineConfig, devices } from '@playwright/test';

/**
 * Testes de ponta a ponta do site, contra o `npm run preview` (build de produção).
 * Para testar o site publicado: BASE_URL=https://ctamanda.github.io/descomplicando-ipv6/ npm run test:e2e
 */
const BASE_URL = process.env.BASE_URL || 'http://localhost:4321/descomplicando-ipv6/';
const externo = !!process.env.BASE_URL;

export default defineConfig({
  testDir: 'tests',
  outputDir: 'capturas/.resultados',
  timeout: 120_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // O site respeita a preferência do sistema; os testes fixam o tema claro e
    // ligam o escuro quando precisam
    colorScheme: 'light',
  },
  projects: [
    {
      name: 'desktop-1920',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1920, height: 1080 } },
    },
    {
      name: 'desktop-1366',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 768 } },
    },
    {
      name: 'iphone-13',
      use: { ...devices['iPhone 13'] },
    },
  ],
  webServer: externo
    ? undefined
    : {
        command: 'npm run preview -- --port 4321',
        url: BASE_URL,
        reuseExistingServer: true,
        timeout: 120_000,
      },
});
