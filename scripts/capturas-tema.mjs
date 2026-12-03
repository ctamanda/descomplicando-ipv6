/**
 * Capturas do leitor nos temas claro e escuro, para comparar antes e depois de
 * um ajuste de cores (e mostrar o claro e o escuro lado a lado).
 *
 *   node scripts/capturas-tema.mjs <pasta>
 *
 * Salva em capturas/<pasta>/<tela>-<tema>/<caso>.png: computador em 1920 x 1080
 * e 1366 x 768, celular em pé (390 x 844). Casos: a dupla 149 e 150 (em 1920 x
 * 1080: caixas "Exemplo", "Atenção", "Vamos praticar" e "Lembrar"), a abertura
 * da Parte 1 ("Conceito-chave"), a seção 1.1 ("Você sabia?"), Sumário,
 * Glossário, Exercícios (com um gabarito aberto) e Quiz.
 * Contra o `npm run preview`. Chromium da máquina: PW_CHROMIUM=/caminho/do/chrome
 */
import { mkdirSync } from 'node:fs';
import { chromium, devices } from 'playwright';

const [, , pasta = 'agora'] = process.argv;
const BASE = process.env.BASE_URL || 'http://localhost:4321/descomplicando-ipv6/';
const executablePath = process.env.PW_CHROMIUM;
const pronto = (p) => p.waitForFunction(() => document.querySelector('[data-livro]')?.dataset.pronto === 'true' && !document.querySelector('.abrindo'), null, { timeout: 30000 });

const casos = [
  ['dupla-149-150', async (p, celular) => {
    if (celular) {
      await p.goto(BASE + 'manual/parte-6/6-1-o-que-e-roteamento/');
      await pronto(p);
      return;
    }
    await p.goto(BASE + 'manual/parte-6/6-1-o-que-e-roteamento/');
    await pronto(p);
    // até a dupla com a página 149 (em 1920 x 1080); em outros tamanhos, a segunda dupla da 6.1
    for (let i = 0; i < 6; i++) {
      const tem = await p.evaluate(() => [...document.querySelectorAll('.pagina[data-visivel]')].some((x) => x.dataset.pagina === '149'));
      if (tem) return;
      await p.keyboard.press('ArrowRight');
      await p.waitForTimeout(300);
    }
    await p.goto(BASE + 'manual/parte-6/6-1-o-que-e-roteamento/');
    await pronto(p);
    await p.keyboard.press('ArrowRight');
    await p.waitForTimeout(300);
  }],
  ['conceito-chave', async (p) => {
    await p.goto(BASE + 'manual/parte-1/');
    await pronto(p);
  }],
  ['voce-sabia', async (p) => {
    await p.goto(BASE + 'manual/parte-1/1-1-o-que-e-uma-rede/');
    await pronto(p);
  }],
  ['sumario', async (p) => {
    await p.goto(BASE + 'manual/');
    await pronto(p);
  }],
  ['glossario', async (p) => {
    await p.goto(BASE + 'glossario/');
    await pronto(p);
  }],
  ['exercicios', async (p) => {
    await p.goto(BASE + 'exercicios/');
    await pronto(p);
    const gabarito = p.locator('summary:visible').first();
    if (await gabarito.count()) await gabarito.click();
    await p.waitForTimeout(300);
  }],
  ['quiz', async (p) => {
    await p.goto(BASE + 'quiz/');
    await pronto(p);
  }],
];

const telas = [
  ['1920x1080', { viewport: { width: 1920, height: 1080 } }, false],
  ['1366x768', { viewport: { width: 1366, height: 768 } }, false],
  ['celular-390x844', { ...devices['iPhone 13'] }, true],
];

const b = await chromium.launch(executablePath ? { executablePath } : {});
for (const [nome, opcoes, celular] of telas) {
  for (const tema of ['claro', 'escuro']) {
    const dir = `capturas/${pasta}/${nome}-${tema}`;
    mkdirSync(dir, { recursive: true });
    const ctx = await b.newContext({ ...opcoes, colorScheme: tema === 'claro' ? 'light' : 'dark', reducedMotion: 'reduce' });
    const p = await ctx.newPage();
    for (const [caso, roteiro] of casos) {
      await roteiro(p, celular);
      await p.waitForTimeout(400);
      await p.mouse.move(0, 0);
      await p.screenshot({ path: `${dir}/${caso}.png` });
    }
    await ctx.close();
  }
  console.log(nome);
}
await b.close();
