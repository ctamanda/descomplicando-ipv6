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
  test('no computador, sem barra de páginas: indicador à esquerda, setas à direita e linha de progresso no alto do livro', async ({ page }, info) => {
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
    await expect(page.locator('[data-status-paginas]')).toHaveText(/^pág\. 1 de \d+$/);

    // linha de 3 px no topo da moldura, na cor da parte, que avança com as páginas
    const linha = page.locator('.livro__progresso');
    const caixa = (await linha.boundingBox())!;
    const livro = (await page.locator('[data-livro]').boundingBox())!;
    expect(caixa.height).toBe(3);
    expect(Math.abs(caixa.y - livro.y)).toBeLessThanOrEqual(1);
    const fracao = () => page.locator('[data-progresso]').evaluate((el) => Number(getComputedStyle(el).getPropertyValue('--fracao')));
    const antes = await fracao();
    await page.keyboard.press('ArrowRight');
    await expect.poll(fracao).toBeGreaterThan(antes);
    await page.keyboard.press('End');
    await expect.poll(fracao).toBe(1);
    expect(await page.locator('[data-progresso]').evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(242, 183, 5)');
  });
});

test.describe('virar páginas', () => {
  test('do fim de uma seção, a próxima seta leva à primeira página da seção seguinte, e voltar leva à última da anterior', async ({ page }, info) => {
    test.skip(ehCelular(info.project.name), 'no celular a leitura é corrida (celular.spec.ts)');
    await semMovimento(page);
    await irParaSecao(page, SECAO_COMUM);
    await page.keyboard.press('End');
    const total = await page.locator('.pagina').count();
    await expect(page.locator(`.pagina[data-pagina="${total}"]`)).toHaveAttribute('data-visivel', '');
    await page.locator('[data-virar="proxima"]').click();
    await page.waitForURL(/2-3-diferencas/);
    await irParaSecao(page, page.url());
    await expect(page.locator('.pagina[data-pagina="1"]')).toHaveAttribute('data-visivel', '');
    await page.locator('[data-virar="anterior"]').click();
    await page.waitForURL(/2-2-por-que/);
    await expect(page.locator('[data-livro]')).toHaveAttribute('data-pronto', 'true');
    const totalAnterior = await page.locator('.pagina').count();
    await expect(page.locator(`.pagina[data-pagina="${totalAnterior}"]`)).toHaveAttribute('data-visivel', '');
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
