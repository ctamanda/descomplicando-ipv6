/**
 * Capturas de tela para comparar antes e depois de uma mudança (regras do CLAUDE.md).
 *
 *   node scripts/capturas.mjs <pasta> [aberturas|trocas|tudo]
 *
 * Salva em capturas/<pasta>/<projeto>/<tela>.png, em 1920 x 1080, 1366 x 768 e
 * 390 x 844 (iPhone 13), temas claro e escuro, contra o `npm run preview`.
 * Chromium da máquina: PW_CHROMIUM=/caminho/do/chrome
 */
import { mkdirSync } from 'node:fs';
import { chromium, devices } from 'playwright';

const [, , pasta = 'agora', grupo = 'tudo'] = process.argv;
const BASE = process.env.BASE_URL || 'http://localhost:4321/descomplicando-ipv6/';
const executablePath = process.env.PW_CHROMIUM;

const ABERTURAS = [
  ['sumario', 'manual/'],
  ['apresentacao', 'sobre/'],
  ...[1, 2, 3, 4, 5, 6].map((n) => [`parte-${n}`, `manual/parte-${n}/`]),
  ['apendice-a-exercicios', 'exercicios/'],
  ['apendice-b-quiz', 'quiz/'],
  ['apendice-c-glossario', 'glossario/'],
  ['apendice-d-download', 'download/'],
  ['referencias', 'referencias/'],
];
// trocas de seção: a última página de uma seção (End) mostra como a seguinte começa
const TROCAS = [
  ['troca-1-1-para-1-2', 'manual/parte-1/1-1-o-que-e-uma-rede/'],
  ['troca-2-3-para-2-4', 'manual/parte-2/2-3-diferencas-entre-ipv4-e-ipv6/'],
  ['troca-3-4-para-3-5', 'manual/parte-3/3-4-como-ler-um-endereco-ipv6/'],
  ['troca-4-7-para-parte-5', 'manual/parte-4/4-7-exercicios-de-interpretacao-e-calculo/'],
  ['troca-5-2-para-5-3', 'manual/parte-5/5-2-autoconfiguracao-slaac/'],
];
const telas = [...(grupo !== 'trocas' ? ABERTURAS.map((t) => [...t, false]) : []), ...(grupo !== 'aberturas' ? TROCAS.map((t) => [...t, true]) : [])];

const projetos = [
  ['desktop-1920', { viewport: { width: 1920, height: 1080 } }],
  ['desktop-1366', { viewport: { width: 1366, height: 768 } }],
  ['iphone-390', { ...devices['iPhone 13'] }],
];

const navegador = await chromium.launch(executablePath ? { executablePath } : {});
for (const [nome, opcoes] of projetos) {
  for (const tema of ['claro', 'escuro']) {
    const ctx = await navegador.newContext({ ...opcoes, colorScheme: tema === 'claro' ? 'light' : 'dark', reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    const dir = `capturas/${pasta}/${nome}-${tema}`;
    mkdirSync(dir, { recursive: true });
    for (const [tela, url, fim] of telas) {
      await page.goto(BASE + url);
      await page.waitForFunction(() => document.querySelector('[data-livro]')?.dataset.pronto === 'true', null, { timeout: 30_000 });
      // livro inteiro contado (numeração final)
      await page.waitForFunction(() => {
        const s = document.querySelector('[data-status-paginas]');
        return !s || s.closest('[hidden]') || / de \d+$/.test(s.textContent ?? '') || document.querySelector('[data-livro][data-corrido]');
      }, null, { timeout: 30_000 }).catch(() => {});
      if (fim) {
        if (nome.startsWith('iphone')) await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
        else await page.keyboard.press('End');
      }
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${dir}/${tela}.png` });
    }
    await ctx.close();
  }
}
await navegador.close();
console.log(`capturas em capturas/${pasta}/`);
