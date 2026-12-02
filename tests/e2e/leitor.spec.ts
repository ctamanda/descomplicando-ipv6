/**
 * Leitor em forma de livro: nada cortado, conteúdo completo, barra de páginas
 * no computador e deslizar no celular.
 */
import { expect, test } from '@playwright/test';
import {
  PALAVRA,
  SECAO_COMUM,
  irParaSecao,
  palavrasDaFonte,
  percorrerViradas,
  secoesDaFonte,
  semMovimento,
  verificarViradaAtual,
} from './utilitarios';

const secoes = secoesDaFonte();
const ehCelular = (nome: string) => nome.startsWith('iphone');

test('o manual tem 40 seções', () => {
  expect(secoes).toHaveLength(40);
});

test.describe('nada cortado e conteúdo completo', () => {
  for (const secao of secoes) {
    test(`${secao.numero} ${secao.titulo}`, async ({ page }, info) => {
      test.skip(ehCelular(info.project.name), 'no celular a leitura é corrida (celular.spec.ts)');
      await semMovimento(page);
      await irParaSecao(page, secao.url);

      // 1. Com os gabaritos fechados (como a seção abre)
      const problemas: string[] = [];
      const viradas = await percorrerViradas(page, (v) => problemas.push(...v.problemas));
      expect(viradas, 'a seção tem páginas').toBeGreaterThan(0);
      expect(problemas, `elementos fora da página em ${secao.numero}`).toEqual([]);

      // 2. Com todos os gabaritos abertos: tudo à vista, e nada cortado também
      // (de volta à seção: a última dupla dela pode já ser da seção seguinte)
      await irParaSecao(page, secao.url);
      const abertos = await page.evaluate(() => {
        const d = [...document.querySelectorAll<HTMLDetailsElement>('[data-texto] details:not([open])')];
        d.forEach((x) => (x.open = true));
        return d.length;
      });
      if (abertos) await page.waitForTimeout(400);
      const textos: string[] = [];
      const problemasAbertos: string[] = [];
      await percorrerViradas(page, (v) => {
        problemasAbertos.push(...v.problemas);
        textos.push(v.texto);
      });
      expect(problemasAbertos, `elementos fora da página com gabaritos abertos em ${secao.numero}`).toEqual([]);

      const visiveis = (textos.join(' ').match(PALAVRA) ?? []).length;
      const fonte = palavrasDaFonte(secao.corpo);
      const diferenca = Math.abs(visiveis - fonte) / fonte;
      expect(diferenca, `palavras visíveis ${visiveis}, na fonte ${fonte}`).toBeLessThanOrEqual(0.01);
    });
  }
});

test.describe('barra inferior', () => {
  test('no computador, sem barra de páginas: indicador à esquerda, setas à direita e número da página no alto, como num livro impresso', async ({ page }, info) => {
    test.skip(ehCelular(info.project.name), 'só no computador');
    await semMovimento(page);
    await irParaSecao(page, 'manual/parte-3/3-8-endereco-link-local-por-que-toda-interface-tem-um/');
    expect(await page.locator('[data-regua], input[type="range"]').count(), 'sem controle deslizante').toBe(0);
    await expect(page.locator('.controles__sumario')).toBeHidden();
    const status = (await page.locator('[data-status]').boundingBox())!;
    const setas = (await page.locator('.controles__setas').boundingBox())!;
    const largura = page.viewportSize()!.width;
    expect(status.x).toBeLessThan(largura / 3);
    expect(setas.x + setas.width).toBeGreaterThan(largura - largura / 6);
    // numeração contínua do livro inteiro: "pág. X de N" (N aparece quando o livro todo estiver contado)
    await expect(page.locator('[data-status-paginas]')).toHaveText(/^pág\. \d+ de \d+$/, { timeout: 15_000 });

    // como um livro impresso: sem linha de progresso no alto; o número da página fica no alto, no canto de fora
    await expect(page.locator('.livro__progresso')).toBeHidden();
    const num = (await page.locator('.livro__num--dir').boundingBox())!;
    const livro = (await page.locator('[data-livro]').boundingBox())!;
    expect(num.y - livro.y).toBeLessThan(60);
  });
});

test.describe('virar páginas', () => {
  test('do fim de uma seção, a próxima seta vira a folha para a seção seguinte (sem recarregar), e voltar leva à última da anterior', async ({ page }, info) => {
    test.skip(ehCelular(info.project.name), 'no celular a leitura é corrida (celular.spec.ts)');
    await semMovimento(page);
    await irParaSecao(page, SECAO_COMUM);
    await page.evaluate(() => ((window as unknown as { semRecarregar: boolean }).semRecarregar = true));
    const secao = await page.evaluate(() => location.pathname);
    const ultima = await page.evaluate((e) => document.querySelectorAll(`.livro__paginas[data-entrada="${e}"] .pagina`).length - 1, secao);
    await page.keyboard.press('End');
    await expect(page.locator(`.pagina[data-entrada="${secao}"][data-k="${ultima}"]`)).toHaveAttribute('data-visivel', '');
    const viradaFim = Number(await page.locator('[data-livro]').getAttribute('data-virada'));
    // avança até a seção seguinte aparecer (na mesma dupla ou na próxima)
    for (let i = 0; i < 2 && !/2-3-diferencas/.test(page.url()); i++) await page.locator('[data-virar="proxima"]').click();
    await expect(page).toHaveURL(/2-3-diferencas/);
    const seguinte = await page.evaluate(() => location.pathname);
    await expect(page.locator(`.pagina[data-entrada="${seguinte}"][data-k="0"]`)).toHaveAttribute('data-visivel', '');
    for (let i = 0; i < 2 && !/2-2-por-que/.test(page.url()); i++) await page.locator('[data-virar="anterior"]').click();
    await expect(page).toHaveURL(/2-2-por-que/);
    // de volta à 2.2: a dupla da última página dela (ou, se essa dupla já mostra o começo
    // da 2.3 e por isso é da 2.3, a dupla logo antes)
    const viradaVolta = Number(await page.locator('[data-livro]').getAttribute('data-virada'));
    expect(viradaVolta).toBeLessThanOrEqual(viradaFim);
    expect(viradaVolta).toBeGreaterThanOrEqual(viradaFim - 1);
    expect(await page.evaluate(() => (window as unknown as { semRecarregar?: boolean }).semRecarregar), 'a página não recarregou').toBe(true);
  });

  test('ao mudar o tamanho da janela, repagina e continua no mesmo trecho', async ({ page }, info) => {
    test.skip(ehCelular(info.project.name), 'janela redimensionável só no computador');
    await semMovimento(page);
    await irParaSecao(page, 'manual/parte-3/3-8-endereco-link-local-por-que-toda-interface-tem-um/');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    const antes = await verificarViradaAtual(page);
    const trecho = antes.texto.slice(0, 60);
    await page.setViewportSize({ width: 900, height: 700 });
    await page.waitForTimeout(600);
    const depois = await verificarViradaAtual(page);
    expect(depois.problemas).toEqual([]);
    // o começo do trecho que estava sendo lido continua na página aberta
    const palavras = trecho.match(PALAVRA)!.slice(1, 4).join(' ');
    expect((depois.texto.match(PALAVRA) ?? []).join(' ')).toContain(palavras);
  });
});

test('no fim de cada seção, o botão "Marcar como lida" aparece (inclusive quando a seção seguinte não está na mesma dupla)', async ({ page }, info) => {
  test.skip(info.project.name.startsWith('iphone'), 'no celular: celular.spec.ts');
  await semMovimento(page);
  for (const url of ['manual/parte-4/4-7-exercicios-de-interpretacao-e-calculo/', SECAO_COMUM]) {
    await irParaSecao(page, url);
    await page.keyboard.press('End');
    const botao = page.locator(`.pagina[data-visivel] [data-marcar-lida]`).first();
    await expect(botao).toBeVisible();
    await expect(botao).toHaveClass(/pronto/);
  }
});
