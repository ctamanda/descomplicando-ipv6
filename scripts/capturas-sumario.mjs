/**
 * Capturas de todas as páginas do Sumário do leitor, para comparar antes e depois.
 *
 *   node scripts/capturas-sumario.mjs <pasta>
 *
 * Salva em capturas/<pasta>/<tela>-<tema>/pagina-<n>.png: computador em
 * 1920 x 1080, 1920 x 940 (1080 menos a barra do navegador), 1366 x 768;
 * celular deitado (844 x 390) e em pé (390 x 844); temas claro e escuro.
 * Contra o `npm run preview`. Chromium da máquina: PW_CHROMIUM=/caminho/do/chrome
 */
import { mkdirSync } from 'node:fs';
import { chromium, devices } from 'playwright';

const [, , pasta = 'agora'] = process.argv;
const BASE = process.env.BASE_URL || 'http://localhost:4321/descomplicando-ipv6/';
const executablePath = process.env.PW_CHROMIUM;

const telas = [
  ['1920x1080', { viewport: { width: 1920, height: 1080 } }],
  ['1920x940', { viewport: { width: 1920, height: 940 } }],
  ['1366x768', { viewport: { width: 1366, height: 768 } }],
  ['celular-deitado', { ...devices['iPhone 13'], viewport: { width: 844, height: 390 } }],
  ['celular-em-pe', { ...devices['iPhone 13'] }],
];

const b = await chromium.launch(executablePath ? { executablePath } : {});
for (const [nome, opcoes] of telas) {
  for (const tema of ['claro', 'escuro']) {
    const dir = `capturas/${pasta}/${nome}-${tema}`;
    mkdirSync(dir, { recursive: true });
    const ctx = await b.newContext({ ...opcoes, colorScheme: tema === 'claro' ? 'light' : 'dark', reducedMotion: 'reduce' });
    const p = await ctx.newPage();
    await p.goto(BASE + 'manual/');
    await p.waitForSelector('[data-livro][data-pronto="true"]');
    await p.waitForTimeout(500);
    if (nome === 'celular-em-pe') {
      await p.screenshot({ path: `${dir}/pagina-1.png`, fullPage: true });
    } else {
      // dupla por dupla (ou página por página), enquanto for o Sumário
      for (let n = 1; n <= 30; n++) {
        await p.screenshot({ path: `${dir}/pagina-${n}.png` });
        await p.locator('[data-virar="proxima"]').click();
        await p.waitForTimeout(400);
        const noSumario = await p.evaluate(() => [...document.querySelectorAll('.pagina[data-visivel]')].some((x) => x.querySelector('.toc')));
        if (!noSumario) break;
      }
    }
    await ctx.close();
  }
  console.log(nome);
}
await b.close();
