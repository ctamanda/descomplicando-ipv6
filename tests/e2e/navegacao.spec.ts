/**
 * Navegação no livro: sumário, abas, setas, teclado, voltar do navegador e
 * toque. Sempre sem recarregar a página entre as páginas do livro.
 */
import { expect, test, type Page } from '@playwright/test';
import { esperarLivro, semMovimento } from './utilitarios';

const ehCelular = (nome: string) => nome.startsWith('iphone');

/** Marca a janela: se a página recarregar, a marca some. */
async function marcar(page: Page) {
  await page.evaluate(() => ((window as unknown as { semRecarregar: boolean }).semRecarregar = true));
}
const naoRecarregou = (page: Page) => page.evaluate(() => (window as unknown as { semRecarregar?: boolean }).semRecarregar === true);

/** Páginas visíveis: entrada (caminho) e página dentro dela. */
const visiveis = (page: Page) =>
  page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.pagina[data-visivel]')].map((p) => `${p.dataset.entrada}#${p.dataset.k}`));

test('sumário: clicar numa seção folheia rápido até a primeira página dela', async ({ page }, info) => {
  test.skip(ehCelular(info.project.name), 'no celular o sumário troca a página no lugar (teste abaixo)');
  await page.goto('manual/');
  await esperarLivro(page);
  await marcar(page);
  // com animação: várias folhas giram (folhear rápido), não uma só
  // o link pode estar numa das páginas seguintes do sumário
  for (let i = 0; i < 4 && !(await page.locator('.pagina[data-visivel] a[href*="3-5-representacao"]').count()); i++) {
    await page.locator('[data-virar="proxima"]').click();
    await page.waitForTimeout(800);
  }
  await page.evaluate(() => {
    const w = window as unknown as { maxFolhas: number };
    w.maxFolhas = 0;
    const ww = w as unknown as { facesVazias: number };
    ww.facesVazias = 0;
    new MutationObserver(() => {
      w.maxFolhas = Math.max(w.maxFolhas, document.querySelectorAll('.livro__viradas .virada__folha').length);
      // nenhuma face de folha em branco (papel sem texto) durante o folhear
      ww.facesVazias = Math.max(ww.facesVazias, document.querySelectorAll('.livro__viradas .virada__face:not(:has(.virada__copia))').length);
    }).observe(document.body, { childList: true, subtree: true });
  });
  await page.locator('.pagina[data-visivel] a[href*="3-5-representacao"]').first().click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { maxFolhas: number }).maxFolhas), { timeout: 3_000 }).toBeGreaterThan(2);
  await expect(page).toHaveURL(/3-5-representacao/);
  await expect.poll(() => page.locator('.livro__viradas').count(), { timeout: 3_000 }).toBe(0);
  // as folhas que giram mostram páginas com texto, nunca uma folha vazia
  // (só se a própria dupla de destino tiver uma página em branco)
  const duplaCheia = (await page.locator('.pagina[data-visivel]').count()) === 2;
  if (duplaCheia) expect(await page.evaluate(() => (window as unknown as { facesVazias: number }).facesVazias), 'folhas vazias no folhear').toBe(0);
  expect((await visiveis(page)).some((v) => /3-5-representacao.*#0$/.test(v))).toBe(true);
  await expect(page.locator('[data-status]')).toContainText('3.5');
  await expect(page).toHaveTitle(/3\.5/);
  expect(await naoRecarregou(page)).toBe(true);

  // voltar do navegador: de volta ao sumário, sem recarregar
  await page.goBack();
  await expect(page).toHaveURL(/\/manual\/$/);
  await expect.poll(async () => (await visiveis(page)).some((v) => /\/manual\/#/.test(v))).toBe(true);
  expect(await naoRecarregou(page)).toBe(true);
  // e avançar de novo
  await page.goForward();
  await expect(page).toHaveURL(/3-5-representacao/);
  await expect.poll(async () => (await visiveis(page)).some((v) => /3-5-representacao.*#0$/.test(v))).toBe(true);
});

test('abas: cada aba leva à abertura da parte, marca a aba e atualiza a barra', async ({ page }, info) => {
  test.skip(ehCelular(info.project.name), 'as abas aparecem só no computador');
  await semMovimento(page);
  await page.goto('manual/parte-2/');
  await esperarLivro(page);
  await marcar(page);
  for (const n of [4, 1, 6]) {
    await page.locator(`.aba[data-aba="parte-${n}"]`).click();
    await expect(page).toHaveURL(new RegExp(`/manual/parte-${n}/$`));
    await expect(page.locator(`.aba[data-aba="parte-${n}"]`)).toHaveAttribute('aria-current', 'true');
    await expect(page.locator('.aba[aria-current]')).toHaveCount(1);
    await expect(page.locator('[data-status]')).toContainText(`Parte ${n}`);
    expect((await visiveis(page)).some((v) => new RegExp(`/manual/parte-${n}/#0$`).test(v))).toBe(true);
  }
  // Apêndice C (Glossário) e Sumário
  await page.locator('.aba[data-aba="glossario"]').click();
  await expect(page).toHaveURL(/glossario/);
  await expect(page.locator('.pagina[data-visivel] h1')).toContainText('Glossário');
  await page.locator('.aba[data-aba="sumario"]').click();
  await expect(page).toHaveURL(/\/manual\/$/);
  expect(await naoRecarregou(page)).toBe(true);
});

test('setas e teclado: página por página, Home e End na página aberta, e de uma seção para a outra', async ({ page }, info) => {
  test.skip(ehCelular(info.project.name), 'no celular a leitura é corrida');
  await semMovimento(page);
  await page.goto('manual/parte-3/3-3-sistema-hexadecimal/');
  await esperarLivro(page);
  await marcar(page);
  const virada = () => page.locator('[data-livro]').getAttribute('data-virada').then(Number);
  const v0 = await virada();
  await page.keyboard.press('ArrowRight');
  await expect.poll(virada).toBe(v0 + 1);
  await page.keyboard.press('ArrowLeft');
  await expect.poll(virada).toBe(v0);
  await page.locator('[data-virar="proxima"]').click();
  await expect.poll(virada).toBe(v0 + 1);
  await page.locator('[data-virar="anterior"]').click();
  await expect.poll(virada).toBe(v0);
  await page.keyboard.press('End');
  const fim = await virada();
  expect(fim).toBeGreaterThan(v0);
  await page.keyboard.press('Home');
  await expect.poll(virada).toBe(v0);
  // da primeira página, a seta para trás leva à seção anterior (3.2), sem recarregar
  await page.keyboard.press('ArrowLeft');
  await expect(page).toHaveURL(/3-2-os-128-bits/);
  await page.keyboard.press('ArrowRight');
  await expect(page).toHaveURL(/3-3-sistema-hexadecimal/);
  expect(await naoRecarregou(page)).toBe(true);
});

test('virar de uma seção para a outra é a mesma virada de folha (com animação), sem fade', async ({ page }, info) => {
  test.skip(ehCelular(info.project.name), 'no celular a leitura é corrida');
  await page.goto('manual/parte-2/2-1-o-que-e-ipv6/');
  await esperarLivro(page);
  await page.keyboard.press('End');
  await page.waitForTimeout(900);
  await page.evaluate(() => {
    const w = window as unknown as { maxFolhas: number; transicoes: number };
    w.maxFolhas = 0;
    w.transicoes = 0;
    new MutationObserver(() => (w.maxFolhas = Math.max(w.maxFolhas, document.querySelectorAll('.livro__viradas .virada__folha').length))).observe(document.body, { childList: true, subtree: true });
    const doc = document as unknown as { startViewTransition?: (...a: unknown[]) => unknown };
    const original = doc.startViewTransition?.bind(document);
    if (original) doc.startViewTransition = (...a: unknown[]) => (w.transicoes++, original(...a));
  });
  // da última página da 2.1 (com o começo da 2.2 ao lado, ou não), até a página seguinte da 2.2 / 2.3
  const antes = new URL(page.url()).pathname;
  for (let i = 0; i < 3 && new URL(page.url()).pathname === antes; i++) {
    await page.locator('[data-virar="proxima"]').click();
    await page.waitForTimeout(800);
  }
  expect(new URL(page.url()).pathname).not.toBe(antes);
  // a folha girou por cima das páginas; nenhuma transição de página do navegador
  expect(await page.evaluate(() => (window as unknown as { maxFolhas: number }).maxFolhas)).toBeGreaterThan(0);
  expect(await page.evaluate(() => (window as unknown as { transicoes: number }).transicoes)).toBe(0);
});

test('celular: "Próxima" troca a página do livro no lugar, sem recarregar, do alto', async ({ page }, info) => {
  test.skip(!ehCelular(info.project.name), 'só no celular');
  await semMovimento(page);
  await page.goto('manual/parte-1/1-1-o-que-e-uma-rede/');
  await esperarLivro(page);
  await marcar(page);
  await page.evaluate(() => scrollTo(0, 600));
  await page.locator('[data-virar="proxima"]').click();
  await expect(page).toHaveURL(/1-2-como-os-dispositivos/);
  await expect(page.locator('[data-texto] h1')).toContainText('1.2');
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await page.locator('[data-virar="anterior"]').click();
  await expect(page).toHaveURL(/1-1-o-que-e-uma-rede/);
  await expect(page.locator('[data-texto] h1')).toContainText('1.1');
  // sumário (gaveta): leva à seção certa, sem recarregar
  await page.locator('[data-abrir-gaveta]').first().click();
  const parte4 = page.locator('#gaveta details:has(a[href*="4-6-sub-redes"])');
  if (!(await parte4.getAttribute('open').then((v) => v !== null))) await parte4.locator('summary').first().click();
  await page.locator('#gaveta a[href*="4-6-sub-redes"]').click();
  await expect(page).toHaveURL(/4-6-sub-redes/);
  await expect(page.locator('[data-texto] h1')).toContainText('4.6');
  await expect(page.locator('#gaveta')).not.toBeVisible();
  // voltar do navegador
  await page.goBack();
  await expect(page).toHaveURL(/1-1-o-que-e-uma-rede/);
  await expect(page.locator('[data-texto] h1')).toContainText('1.1');
  expect(await naoRecarregou(page)).toBe(true);
});

test('celular deitado (uma página por vez): deslizar o dedo vira a página', async ({ page }, info) => {
  test.skip(!ehCelular(info.project.name), 'só no celular');
  await semMovimento(page);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('manual/parte-2/2-3-diferencas-entre-ipv4-e-ipv6/');
  await esperarLivro(page);
  const virada = () => page.locator('[data-livro]').getAttribute('data-virada').then(Number);
  const v0 = await virada();
  const caixa = (await page.locator('[data-texto]').boundingBox())!;
  const y = caixa.y + caixa.height / 2;
  const deslizar = async (de: number, para: number) => {
    await page.dispatchEvent('[data-texto]', 'pointerdown', { pointerType: 'touch', isPrimary: true, clientX: de, clientY: y });
    await page.dispatchEvent('[data-texto]', 'pointerup', { pointerType: 'touch', isPrimary: true, clientX: para, clientY: y });
  };
  await deslizar(caixa.x + caixa.width * 0.8, caixa.x + caixa.width * 0.2);
  await expect.poll(virada).toBe(v0 + 1);
  await deslizar(caixa.x + caixa.width * 0.2, caixa.x + caixa.width * 0.8);
  await expect.poll(virada).toBe(v0);
});

test('folhear (abas): folhas com páginas reais do caminho, sem repetir origem nem destino, no máximo 6, cada uma por cima da anterior', async ({ page }, info) => {
  test.skip(ehCelular(info.project.name), 'as abas aparecem só no computador');
  await page.goto('manual/parte-1/');
  await esperarLivro(page);
  await expect(page.locator('[data-status-paginas]')).toHaveText(/ de \d+$/, { timeout: 20_000 });
  const pagina = (el: Element | null) => {
    const c = el?.querySelector<HTMLElement>('.virada__copia');
    return c ? `${c.dataset.entrada}#${c.dataset.k}` : '';
  };
  for (const [aba, sentido] of [['parte-4', 'frente'], ['parte-2', 'tras']] as const) {
    const origem = await visiveis(page);
    await page.evaluate((fn) => {
      const w = window as unknown as { folhear: { folhas: { frente: string; verso: string }[]; fixa: string; palco3d: boolean } | null };
      w.folhear = null;
      const ler = new Function('el', `return (${fn})(el)`) as (el: Element | null) => string;
      const obs = new MutationObserver(() => {
        const palco = document.querySelector('.livro__viradas .virada__palco');
        if (!palco || w.folhear) return;
        w.folhear = {
          palco3d: getComputedStyle(palco).transformStyle === 'preserve-3d',
          fixa: ler(palco.querySelector(':scope > .virada__face')),
          folhas: [...palco.querySelectorAll(':scope > .virada__folha')].map((f) => ({ frente: ler(f.querySelector('.virada__frente')), verso: ler(f.querySelector('.virada__verso')) })),
        };
        obs.disconnect();
      });
      obs.observe(document.body, { childList: true, subtree: true });
    }, pagina.toString());
    await page.locator(`.aba[data-aba="${aba}"]`).click();
    await expect.poll(() => page.evaluate(() => !!(window as unknown as { folhear: unknown }).folhear)).toBe(true);
    await expect.poll(() => page.locator('.livro__viradas').count(), { timeout: 4_000 }).toBe(0);
    const destino = await visiveis(page);
    const f = await page.evaluate(() => (window as unknown as { folhear: { folhas: { frente: string; verso: string }[]; fixa: string; palco3d: boolean } }).folhear);
    expect(f.palco3d, 'folhas ordenadas por profundidade (preserve-3d)').toBe(true);
    expect(f.folhas.length).toBeGreaterThan(1);
    expect(f.folhas.length).toBeLessThanOrEqual(6);
    const [oEsq, oDir] = origem;
    const [dEsq, dDir] = destino;
    if (sentido === 'frente') {
      // a esquerda de origem fica parada até a primeira folha cair por cima dela
      expect(f.fixa).toBe(oEsq);
      expect(f.folhas[0].frente).toBe(oDir);
      expect(f.folhas.at(-1)!.verso).toBe(dEsq);
    } else {
      expect(f.fixa).toBe(oDir);
      expect(f.folhas[0].verso).toBe(oEsq);
      expect(f.folhas.at(-1)!.frente).toBe(dDir);
    }
    // cada folha mostra páginas diferentes: nenhuma página aparece em duas folhas
    const todas = f.folhas.flatMap((x) => [x.frente, x.verso]).filter(Boolean);
    expect(new Set(todas).size, todas.join(' ')).toBe(todas.length);
  }
});
