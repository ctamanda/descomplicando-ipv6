/**
 * Grava abrir e fechar o manual, para comparar antes e depois:
 *  - computador 1366 x 768: fechar pela seta da última página (Referências),
 *    pela logo (a partir de uma seção) e a partir dos Exercícios;
 *  - celular 390 x 844: abrir (toque na capa) e fechar pela logo.
 * Temas claro e escuro.
 *
 *   node scripts/gravar-fechar.mjs <pasta>
 *
 * Saída: capturas/<pasta>/videos/<caso>.webm e quadros-<caso>/ (24 por segundo).
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';

const [, , pasta = 'agora'] = process.argv;
const { chromium, devices } = await import(process.env.PW_VIDEO || 'playwright');
const BASE = process.env.BASE_URL || 'http://localhost:4321/descomplicando-ipv6/';
const dir = `capturas/${pasta}/videos`;
mkdirSync(dir, { recursive: true });
const pronto = (p) => p.waitForFunction(() => document.querySelector('[data-livro]')?.dataset.pronto === 'true', null, { timeout: 30000 });
const naCapa = (p) => p.waitForFunction(() => location.pathname.endsWith('/descomplicando-ipv6/') && !document.querySelector('.abrindo, .fechando'), null, { timeout: 15000 });

const casos = [
  ['computador-fechar-seta', 'computador', async (p) => {
    await p.goto(BASE + 'referencias/'); await pronto(p); await p.waitForTimeout(1500);
    await p.keyboard.press('End'); await p.waitForTimeout(800);
    // até a última virada do livro; a seta seguinte fecha o livro
    for (let i = 0; i < 4 && (await p.locator('[data-virar="proxima"]').getAttribute('aria-label')) !== 'Fechar o livro'; i++) {
      await p.locator('[data-virar="proxima"]').click(); await p.waitForTimeout(900);
    }
    await p.locator('[data-virar="proxima"]').click(); await naCapa(p);
  }],
  ['computador-fechar-logo', 'computador', async (p) => {
    await p.goto(BASE + 'manual/parte-3/3-5-representacao-e-abreviacao-de-enderecos/'); await pronto(p); await p.waitForTimeout(1500);
    await p.locator('.cabecalho .marca').first().click(); await naCapa(p);
  }],
  ['computador-fechar-exercicios', 'computador', async (p) => {
    await p.goto(BASE + 'exercicios/'); await pronto(p); await p.waitForTimeout(1200);
    await p.locator('.cabecalho .marca').first().click(); await naCapa(p);
  }],
  ['celular-abrir', 'celular', async (p) => {
    await p.goto(BASE); await p.waitForLoadState('networkidle'); await p.waitForTimeout(800);
    await p.locator('.capa__frente').click();
    await p.waitForFunction(() => !document.querySelector('.abrindo') && !document.documentElement.hasAttribute('data-abrindo-capa'), null, { timeout: 15000 });
  }],
  ['celular-fechar', 'celular', async (p) => {
    await p.goto(BASE + 'manual/'); await pronto(p); await p.waitForTimeout(1500);
    await p.locator('.cabecalho .marca').first().click(); await naCapa(p);
  }],
];

const b = await chromium.launch();
for (const tema of ['claro', 'escuro']) {
  for (const [nome, aparelho, roteiro] of casos) {
    const tam = aparelho === 'computador' ? { width: 1366, height: 768 } : { width: 390, height: 664 };
    const opcoes = aparelho === 'computador' ? { viewport: tam } : { ...devices['iPhone 13'], deviceScaleFactor: 1 };
    const tmp = `${dir}/tmp-${nome}-${tema}`;
    const ctx = await b.newContext({ ...opcoes, colorScheme: tema === 'claro' ? 'light' : 'dark', recordVideo: { dir: tmp, size: tam } });
    const p = await ctx.newPage();
    await roteiro(p);
    await p.waitForTimeout(700);
    await ctx.close();
    const [arq] = readdirSync(tmp);
    const video = `${dir}/${nome}-${tema}.webm`;
    renameSync(`${tmp}/${arq}`, video);
    rmSync(tmp, { recursive: true, force: true });
    const quadros = `${dir}/quadros-${nome}-${tema}`;
    mkdirSync(quadros, { recursive: true });
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', video, '-vf', 'fps=24', `${quadros}/%03d.png`]);
  }
}
await b.close();
console.log(`vídeos em ${dir}/`);
