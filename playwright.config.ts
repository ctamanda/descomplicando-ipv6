import { defineConfig, devices } from '@playwright/test';

/**
 * Testes de ponta a ponta do site, contra o `npm run preview` (build de produção).
 * Para testar o site publicado: BASE_URL=https://ctamanda.github.io/descomplicando-ipv6/ npm run test:e2e
 */
const BASE_URL = process.env.BASE_URL || 'http://localhost:4321/descomplicando-ipv6/';
const externo = !!process.env.BASE_URL;
// Chromium já instalado na máquina (opcional): PW_CHROMIUM=/caminho/do/chrome npm run test:e2e
const chromium = process.env.PW_CHROMIUM ? { launchOptions: { executablePath: process.env.PW_CHROMIUM } } : {};
const iphone13 = devices['iPhone 13'];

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
      use: { ...devices['Desktop Chrome'], ...chromium, viewport: { width: 1920, height: 1080 } },
      testIgnore: 'celular.spec.ts',
    },
    {
      name: 'desktop-1366',
      use: { ...devices['Desktop Chrome'], ...chromium, viewport: { width: 1366, height: 768 } },
      testIgnore: 'celular.spec.ts',
    },
    {
      name: 'iphone-13',
      use: { ...iphone13 },
      testIgnore: 'celular.spec.ts',
    },
    {
      // Leitor no celular (tests/celular.spec.ts): o iPhone 13 simulado no Chromium,
      // em pé (390 x 844) e deitado (844 x 390), com toque
      name: 'iphone-13-chromium',
      use: { ...iphone13, ...chromium, browserName: 'chromium', defaultBrowserType: 'chromium' },
      testMatch: 'celular.spec.ts',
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
