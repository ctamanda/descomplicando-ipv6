/**
 * Teste rápido (CLAUDE.md): checagem básica do site depois de cada alteração.
 *
 *   node scripts/teste-rapido.mjs
 *
 * Computador (Chromium, 1366 x 768) e celular (iPhone 13, 390 x 844; WebKit se
 * estiver instalado, senão o Chromium simulando o iPhone), temas claro e escuro:
 * o site abre, a capa abre o livro, a página vira, o folhear (Sumário) funciona,
 * o manual fecha e volta para a capa, e nenhum erro aparece no console.
 * Contra o `npm run preview`. Chromium da máquina: PW_CHROMIUM=/caminho/do/chrome
 */
import { chromium, devices, webkit } from 'playwright';

const BASE = process.env.BASE_URL || 'http://localhost:4321/descomplicando-ipv6/';
const executablePath = process.env.PW_CHROMIUM;

const pronto = (p) => p.waitForFunction(() => document.querySelector('[data-livro]')?.dataset.pronto === 'true' && !document.querySelector('.abrindo'), null, { timeout: 30000 });
const naCapa = (p) => p.waitForFunction(() => location.pathname.endsWith('/descomplicando-ipv6/') && !document.querySelector('.abrindo') && getComputedStyle(document.querySelector('.capa__frente')).visibility !== 'hidden', null, { timeout: 15000 });
const visiveis = (p) => p.evaluate(() => [...document.querySelectorAll('.pagina[data-visivel]')].map((x) => `${x.dataset.entrada}#${x.dataset.k}`).join(' '));

async function roteiro(p, celular, passos) {
  const passo = async (nome, f) => {
    try {
      await f();
      passos.push(`ok ${nome}`);
    } catch (e) {
      passos.push(`FALHOU ${nome}: ${String(e).split('\n')[0]}`);
      throw e;
    }
  };
  await passo('o site abre', async () => {
    await p.goto(BASE);
    await p.waitForLoadState('networkidle');
    await p.locator('.capa__frente').waitFor();
  });
  await passo('a capa abre o livro', async () => {
    await p.locator('.capa__frente').click();
    await p.waitForURL(/manual/, { timeout: 10000 });
    await pronto(p);
  });
  await passo('a página vira', async () => {
    const antes = celular ? p.url() : await visiveis(p);
    await p.locator('[data-virar="proxima"]').click();
    await p.waitForTimeout(1200);
    const depois = celular ? p.url() : await visiveis(p);
    if (antes === depois) throw new Error(`continuou em ${antes}`);
  });
  await passo('o folhear pelo Sumário funciona', async () => {
    await p.goto(BASE + 'manual/');
    await pronto(p);
    const link = p.locator('main a[href*="3-5-representacao"]:visible').first();
    if (!celular) {
      for (let i = 0; i < 4 && !(await p.locator('.pagina[data-visivel] a[href*="3-5-representacao"]').count()); i++) {
        await p.locator('[data-virar="proxima"]').click();
        await p.waitForTimeout(900);
      }
      await p.locator('.pagina[data-visivel] a[href*="3-5-representacao"]').first().click();
    } else await link.click();
    await p.waitForURL(/3-5-representacao/, { timeout: 10000 });
    await p.waitForTimeout(1500);
    if (!celular && !/3-5-representacao/.test(await visiveis(p))) throw new Error('a seção 3.5 não apareceu');
  });
  await passo('o manual fecha e volta para a capa', async () => {
    await p.locator('.cabecalho .marca').first().click();
    await naCapa(p);
  });
}

const motores = [['computador', chromium, { viewport: { width: 1366, height: 768 } }, false]];
let celularMotor = 'webkit';
try {
  const w = await webkit.launch();
  await w.close();
} catch {
  celularMotor = 'chromium (WebKit não instalado neste ambiente)';
}
motores.push(['celular', celularMotor === 'webkit' ? webkit : chromium, { ...devices['iPhone 13'] }, true]);

let falhou = false;
for (const [nome, motor, opcoes, celular] of motores) {
  const b = await motor.launch(motor === chromium && executablePath ? { executablePath } : {});
  for (const tema of ['claro', 'escuro']) {
    const ctx = await b.newContext({ ...opcoes, colorScheme: tema === 'claro' ? 'light' : 'dark' });
    const p = await ctx.newPage();
    const erros = [];
    p.on('pageerror', (e) => erros.push(String(e)));
    p.on('console', (m) => m.type() === 'error' && erros.push(m.text()));
    const passos = [];
    try {
      await roteiro(p, celular, passos);
    } catch {
      falhou = true;
    }
    if (erros.length) falhou = true;
    console.log(`${nome} (${celular ? celularMotor : 'chromium'}), tema ${tema}: ${passos.join(' | ')}${erros.length ? ` | ERROS NO CONSOLE: ${erros.join(' ; ')}` : ' | console sem erros'}`);
    await ctx.close();
  }
  await b.close();
}
console.log(falhou ? 'TESTE RÁPIDO: FALHOU' : 'TESTE RÁPIDO: OK');
process.exit(falhou ? 1 : 0);
