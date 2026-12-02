/**
 * Grava a abertura da capa (clique e "Continuar de onde parei") no computador
 * (1920 x 1080) e no celular (390 x 844) e extrai os quadros.
 *
 *   node scripts/gravar-capa.mjs <pasta>
 *
 * Saída: capturas/<pasta>/videos/*.webm e quadros/*.png (12 por segundo).
 * Precisa de ffmpeg e do Playwright com gravação de vídeo (PW_VIDEO=caminho do pacote, opcional).
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, renameSync } from 'node:fs';

const [, , pasta = 'agora'] = process.argv;
const { chromium, devices } = await import(process.env.PW_VIDEO || 'playwright');
const BASE = process.env.BASE_URL || 'http://localhost:4321/descomplicando-ipv6/';
const dir = `capturas/${pasta}/videos`;
mkdirSync(dir, { recursive: true });

const casos = [
  ['computador', { viewport: { width: 1920, height: 1080 } }],
  ['celular', { ...devices['iPhone 13'], deviceScaleFactor: 1 }],
];
const b = await chromium.launch();
for (const [nome, opcoes] of casos) {
  for (const modo of ['capa', 'continuar']) {
    const tmp = `${dir}/tmp-${nome}-${modo}`;
    const tam = opcoes.viewport ?? { width: 390, height: 664 };
    const ctx = await b.newContext({ ...opcoes, recordVideo: { dir: tmp, size: tam } });
    const p = await ctx.newPage();
    if (modo === 'continuar') {
      // uma visita antes, para haver onde parar (e as contagens de páginas guardadas)
      await p.goto(BASE + 'manual/parte-4/4-3-como-interpretar-um-64/');
      await p.waitForFunction(() => document.querySelector('[data-livro]')?.dataset.pronto === 'true');
      await p.waitForTimeout(2500);
    }
    await p.goto(BASE);
    await p.waitForLoadState('networkidle');
    await p.waitForTimeout(600);
    if (modo === 'capa') await p.locator('.capa__frente').click();
    else await p.locator('[data-continuar]').click();
    await p.waitForFunction(() => !document.querySelector('.abrindo') && !document.documentElement.hasAttribute('data-abrindo-capa'), null, { timeout: 15000 });
    await p.waitForTimeout(700);
    await ctx.close();
    const [arq] = readdirSync(tmp);
    const video = `${dir}/${nome}-${modo}.webm`;
    renameSync(`${tmp}/${arq}`, video);
    const quadros = `${dir}/quadros-${nome}-${modo}`;
    mkdirSync(quadros, { recursive: true });
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', video, '-vf', 'fps=12', `${quadros}/%03d.png`]);
  }
}
await b.close();
console.log(`vídeos em ${dir}/`);
