import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

/**
 * Testes de unidade (caixa branca), `npm run test:unidade`:
 *  - "node": Markdown do manual e dados (tests/unidade/*.node.test.ts);
 *  - "navegador": scripts do site num Chromium de verdade, com layout real
 *    (paginação) e localStorage (tests/unidade/*.test.ts).
 * Chromium já instalado na máquina (opcional): PW_CHROMIUM=/caminho/do/chrome
 */
const executablePath = process.env.PW_CHROMIUM;

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'node',
          environment: 'node',
          include: ['tests/unidade/**/*.node.test.ts'],
        },
      },
      {
        test: {
          name: 'navegador',
          include: ['tests/unidade/**/*.test.ts'],
          exclude: ['tests/unidade/**/*.node.test.ts'],
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(executablePath ? { launchOptions: { executablePath } } : {}),
            instances: [{ browser: 'chromium', viewport: { width: 1366, height: 768 } }],
            screenshotFailures: false,
          },
        },
      },
    ],
  },
});
