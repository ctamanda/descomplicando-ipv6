/**
 * Correções finais: a dobra do meio no tema escuro (só a linha fina), o leitor
 * invisível atrás do livro durante a abertura no computador, a troca de tema
 * instantânea e por inteiro, e o fim do zoom no celular sem página vazia.
 */
import { expect, test } from '@playwright/test';
import { esperarLivro } from './utilitarios';

const ehCelular = (nome: string) => nome.startsWith('iphone');

test('tema escuro no computador: a dobra entre as duas páginas é só a linha fina, sem sombra em degradê', async ({ page }, info) => {
  test.skip(ehCelular(info.project.name) || !info.project.name.endsWith('escuro'), 'só no computador, tema escuro');
  await page.goto('manual/parte-6/6-1-o-que-e-roteamento/');
  await esperarLivro(page);
  const dobra = await page.locator('[data-livro]').evaluate((el) => {
    const cs = getComputedStyle(el, '::after');
    return { largura: cs.width, imagem: cs.backgroundImage };
  });
  expect(dobra.largura).toBe('1px');
  expect(dobra.imagem).toBe('none');
});

test('abertura no computador: o leitor (moldura, sombra, dobra, bordas, abas) fica invisível até o livro pousar', async ({ page }, info) => {
  test.skip(ehCelular(info.project.name), 'no computador');
  await page.goto('./');
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => {
    const w = window as unknown as { __leitor: { cena: boolean; visivel: boolean }[] };
    w.__leitor = [];
    const t0 = performance.now();
    const passo = () => {
      const cena = !!document.querySelector('.abrindo');
      const livro = document.querySelector('[data-livro]');
      // o leitor aparece se ele (ou a moldura dele) não está escondido
      const visivel = !!livro && getComputedStyle(livro).visibility !== 'hidden';
      w.__leitor.push({ cena, visivel });
      if (performance.now() - t0 < 4000) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  });
  await page.locator('.capa__frente').click();
  await expect(page).toHaveURL(/manual/);
  await esperarLivro(page);
  await expect(page.locator('.abrindo')).toHaveCount(0, { timeout: 6_000 });
  await page.waitForTimeout(300);
  const q = await page.evaluate(() => (window as unknown as { __leitor: { cena: boolean; visivel: boolean }[] }).__leitor);
  const comCena = q.filter((x) => x.cena);
  expect(comCena.length).toBeGreaterThan(20);
  // durante a animação, nenhum quadro com o leitor visível atrás do livro (só no último, quando ele já pousou)
  expect(comCena.slice(0, -2).filter((x) => x.visivel).length, 'quadros com o leitor visível durante a abertura').toBe(0);
  await expect(page.locator('[data-livro]')).toBeVisible();
});

test('celular: a troca de tema é instantânea e por inteiro (sem transições de cor e sem recriar o texto)', async ({ page }, info) => {
  test.skip(!ehCelular(info.project.name), 'no celular');
  await page.goto('manual/parte-1/1-1-o-que-e-uma-rede/');
  await esperarLivro(page);
  await page.evaluate(() => window.scrollTo(0, 400));
  await page.waitForTimeout(300);
  const resultado = await page.evaluate(async () => {
    const raiz = document.documentElement;
    const texto = document.querySelector('[data-livro] [data-texto]')!;
    const primeiro = texto.firstElementChild;
    const cab = document.querySelector('.cabecalho')!;
    const antes = getComputedStyle(cab).transitionDuration;
    let durante = '';
    // no quadro da troca, nenhuma transição (as cores mudam todas juntas)
    const obs = new MutationObserver(() => {
      if (!durante) durante = getComputedStyle(cab).transitionDuration;
    });
    obs.observe(raiz, { attributes: true, attributeFilter: ['data-theme'] });
    let repaginou = false;
    document.addEventListener('livro:pronto', () => (repaginou = true), { once: true });
    (document.querySelector('[data-tema]') as HTMLElement).click();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))));
    obs.disconnect();
    return {
      antes,
      durante,
      depois: getComputedStyle(cab).transitionDuration,
      mesmoTexto: texto.isConnected && texto.firstElementChild === primeiro,
      repaginou,
    };
  });
  expect(resultado.durante.split(',').every((d) => parseFloat(d) === 0), `transições durante a troca: ${resultado.durante}`).toBe(true);
  // depois da troca, as transições voltam como eram
  expect(resultado.depois).toBe(resultado.antes);
  expect(resultado.mesmoTexto, 'o texto do leitor não é recriado').toBe(true);
  expect(resultado.repaginou, 'o leitor não é repaginado').toBe(false);
});

test('celular: no fim do zoom, o leitor de verdade já está pronto por baixo da página do zoom (nenhum quadro vazio)', async ({ page }, info) => {
  test.skip(!ehCelular(info.project.name), 'no celular');
  await page.goto('./');
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => {
    const w = window as unknown as { __fim: { cena: boolean; leitorVisivel: boolean; texto: number }[] };
    w.__fim = [];
    const t0 = performance.now();
    const passo = () => {
      const cena = document.querySelector('.abrindo');
      const livro = document.querySelector('[data-livro]');
      let op = 1;
      for (let e: Element | null = livro?.querySelector('[data-texto]') ?? null; e && e !== document.documentElement; e = e.parentElement) op *= Number(getComputedStyle(e).opacity);
      const leitorVisivel = !!livro && getComputedStyle(livro).visibility !== 'hidden' && op > 0.99;
      // texto do leitor de verdade na tela de leitura
      const texto = livro ? [...livro.querySelectorAll('[data-texto] :is(p, li, h1, h2)')].filter((el) => {
        const r = el.getBoundingClientRect();
        return r.height > 0 && r.bottom > 60 && r.top < innerHeight - 60;
      }).length : 0;
      w.__fim.push({ cena: !!cena, leitorVisivel, texto });
      if (performance.now() - t0 < 5000) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  });
  await page.locator('.capa__frente').click();
  await expect(page).toHaveURL(/manual/);
  await esperarLivro(page);
  await expect(page.locator('.abrindo')).toHaveCount(0, { timeout: 6_000 });
  await page.waitForTimeout(300);
  const q = await page.evaluate(() => (window as unknown as { __fim: { cena: boolean; leitorVisivel: boolean; texto: number }[] }).__fim);
  // a cena só sai depois de alguns quadros com o leitor (com texto) já visível por baixo dela
  const ultimo = q.map((x) => x.cena).lastIndexOf(true);
  expect(ultimo).toBeGreaterThan(0);
  const juntos = q.slice(0, ultimo + 1).reverse().findIndex((x) => !(x.leitorVisivel && x.texto > 0));
  expect(juntos === -1 ? ultimo + 1 : juntos, 'quadros com o leitor pronto por baixo antes de a cena sair').toBeGreaterThanOrEqual(2);
  // depois que a cena sai, o leitor está sempre com texto na tela
  for (const x of q.slice(ultimo + 1)) expect(x.texto, 'leitor sem texto depois da animação').toBeGreaterThan(0);
});
