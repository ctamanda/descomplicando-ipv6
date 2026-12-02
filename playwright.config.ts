import { fileURLToPath } from 'node:url';
import { defineConfig, devices, type Project } from '@playwright/test';

/**
 * Testes de caixa preta do site (tests/e2e), contra o `npm run preview`
 * (build de produção): o site como a pessoa usa, em 1920 x 1080, 1366 x 768 e
 * 390 x 844 (celular, com toque), nos temas claro e escuro.
 *
 *   npm run build && npm run test:e2e
 *
 * Relatório HTML em playwright-report/index.html. Capturas de referência
 * (regressão visual) em tests/e2e/__capturas__; para atualizar só quando a
 * mudança visual for intencional: npx playwright test visual --update-snapshots
 *
 * Para testar o site publicado: BASE_URL=https://ctamanda.github.io/descomplicando-ipv6/ npm run test:e2e
 * Chromium já instalado na máquina (opcional): PW_CHROMIUM=/caminho/do/chrome
 */
// Texto desenhado do mesmo jeito em qualquer Linux (local e GitHub): as capturas
// de referência não mudam por causa da máquina (tests/fontconfig.conf)
if (process.platform === 'linux') process.env.FONTCONFIG_FILE = fileURLToPath(new URL('./tests/fontconfig.conf', import.meta.url));

const BASE_URL = process.env.BASE_URL || 'http://localhost:4321/descomplicando-ipv6/';
const externo = !!process.env.BASE_URL;
const chromium = process.env.PW_CHROMIUM ? { launchOptions: { executablePath: process.env.PW_CHROMIUM } } : {};

const tamanhos = [
  { nome: 'desktop-1920', use: { ...devices['Desktop Chrome'], viewport: { width: 1920, height: 1080 } } },
  { nome: 'desktop-1366', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 768 } } },
  // iPhone 13 (390 x 844, toque) simulado no Chromium
  { nome: 'iphone-390', use: { ...devices['iPhone 13'], browserName: 'chromium' as const, defaultBrowserType: 'chromium' as const } },
];
const temas = [
  { nome: 'claro', colorScheme: 'light' as const },
  { nome: 'escuro', colorScheme: 'dark' as const },
];

const projects: Project[] = [];
for (const t of tamanhos) {
  for (const tema of temas) {
    const celular = t.nome.startsWith('iphone');
    projects.push({
      name: `${t.nome}-${tema.nome}`,
      use: { ...t.use, ...chromium, colorScheme: tema.colorScheme },
      // celular.spec.ts: só no celular; o resto roda em todos
      ...(celular ? {} : { testIgnore: 'celular.spec.ts' }),
    });
  }
}

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: 'test-results',
  snapshotPathTemplate: '{testDir}/__capturas__/{testFileName}/{arg}-{projectName}{ext}',
  timeout: 120_000,
  expect: {
    timeout: 10_000,
    toHaveScreenshot: { maxDiffPixelRatio: 0.01, threshold: 0.2, animations: 'disabled', caret: 'hide' },
  },
  fullyParallel: true,
  workers: process.env.CI ? 3 : 4,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { outputFolder: 'playwright-report', open: 'never' }]],
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects,
  webServer: externo
    ? undefined
    : {
        command: 'npm run preview -- --port 4321',
        url: BASE_URL,
        reuseExistingServer: true,
        timeout: 120_000,
      },
});
