/**
 * Grava o folhear entre partes (abas e sumário), para frente e para trás, no
 * computador (1920 x 1080, abas) e no celular deitado (844 x 390, sumário), e
 * extrai os quadros.
 *
 *   node scripts/gravar-folhear.mjs <pasta>
 *
 * Saída: capturas/<pasta>/videos/folhear-(computador ou celular).webm e os quadros (24 por segundo).
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, renameSync } from 'node:fs';

const [, , pasta = 'agora'] = process.argv;
const { chromium } = await import(process.env.PW_VIDEO || 'playwright');
const BASE = process.env.BASE_URL || 'http://localhost:4321/descomplicando-ipv6/';
const dir = `capturas/${pasta}/videos`;
mkdirSync(dir, { recursive: true });
const pronto = (p) => p.waitForFunction(() => document.querySelector('[data-livro]')?.dataset.pronto === 'true');
const contado = (p) => p.waitForFunction(() => / de \d+$/.test(document.querySelector('[data-status-paginas]')?.textContent ?? ''), null, { timeout: 30000 });

const b = await chromium.launch();
for (const [nome, tam] of [['computador', { width: 1920, height: 1080 }], ['celular-deitado', { width: 844, height: 390 }]]) {
  const tmp = `${dir}/tmp-folhear-${nome}`;
  const ctx = await b.newContext({ viewport: tam, recordVideo: { dir: tmp, size: tam }, ...(nome.startsWith('celular') ? { isMobile: true, hasTouch: true } : {}) });
  const p = await ctx.newPage();
  await p.goto(BASE + 'manual/parte-1/');
  await pronto(p);
  await contado(p);
  await p.waitForTimeout(800);
  if (nome === 'computador') {
    // para frente: Parte 1 -> Parte 4 (aba); para trás: Parte 4 -> Parte 2 (aba)
    await p.locator('.aba[data-aba="parte-4"]').click();
    await p.waitForTimeout(1600);
    await p.locator('.aba[data-aba="parte-2"]').click();
    await p.waitForTimeout(1600);
  } else {
    // pelo sumário (gaveta): para frente até a 5.1, para trás até a 2.1
    const ir = async (href) => {
      await p.locator('[data-abrir-gaveta]').first().click();
      const sec = p.locator(`#gaveta details:has(a[href*="${href}"])`);
      if ((await sec.getAttribute('open')) === null) await sec.locator('summary').first().click();
      await p.locator(`#gaveta a[href*="${href}"]`).click();
      await p.waitForTimeout(1600);
    };
    await ir('5-1-icmpv6');
    await ir('2-1-o-que-e-ipv6');
  }
  await ctx.close();
  const [arq] = readdirSync(tmp);
  const video = `${dir}/folhear-${nome}.webm`;
  renameSync(`${tmp}/${arq}`, video);
  const quadros = `${dir}/quadros-folhear-${nome}`;
  mkdirSync(quadros, { recursive: true });
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', video, '-vf', 'fps=24', `${quadros}/%03d.png`]);
}
await b.close();
console.log(`vídeos em ${dir}/`);
