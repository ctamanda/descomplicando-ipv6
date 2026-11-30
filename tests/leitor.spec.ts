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
    test(`${secao.numero} ${secao.titulo}`, async ({ page }) => {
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

test.describe('barra de páginas', () => {
  test('no computador, o arraste muda a página durante o movimento e o clique na trilha leva à página', async ({ page }, info) => {
    test.skip(ehCelular(info.project.name), 'só no computador');
    await semMovimento(page);
    await irParaSecao(page, 'manual/parte-3/3-8-endereco-link-local-por-que-toda-interface-tem-um/');
    const regua = page.locator('[data-regua]');
    await expect(regua).toBeVisible();
    expect(await regua.getAttribute('type')).toBe('range');
    expect(await regua.getAttribute('min')).toBe('1');
    expect(await regua.getAttribute('step')).toBe('1');
    expect(await regua.getAttribute('title')).toBeNull();
    const total = Number(await regua.getAttribute('max'));
    expect(total).toBe(await page.locator('.pagina').count());
    expect(total).toBeGreaterThan(3);

    const status = page.locator('[data-status-paginas]');
    await expect(status).toHaveText(`pág. 1 de ${total}`);
    const caixa = (await regua.boundingBox())!;
    const y = caixa.y + caixa.height / 2;
    // ponto (thumb) no começo da trilha
    await page.mouse.move(caixa.x + 7, y);
    await page.mouse.down();
    const vistas = new Set<string>();
    for (let i = 1; i <= 10; i++) {
      await page.mouse.move(caixa.x + 7 + ((caixa.width - 14) * i) / 10, y, { steps: 2 });
      vistas.add(await status.textContent() as string);
    }
    // ainda com o botão pressionado, a página já mudou
    const visivelDurante = await page.locator('.pagina[data-visivel]').first().getAttribute('data-pagina');
    expect(Number(visivelDurante)).toBeGreaterThan(1);
    expect(vistas.size, 'o indicador mudou várias vezes durante o arraste').toBeGreaterThan(2);
    await page.mouse.up();
    await expect(status).toHaveText(`pág. ${total} de ${total}`);

    // clique na trilha, a 1/4: vai para a página correspondente
    const alvo = 1 + Math.round(0.25 * (total - 1));
    const x = caixa.x + 7 + (caixa.width - 14) * ((alvo - 1) / (total - 1));
    await page.mouse.click(x, y);
    await expect(status).toHaveText(`pág. ${alvo} de ${total}`);
    const visiveis = await page.locator('.pagina[data-visivel]').evaluateAll((ps) => ps.map((p) => Number((p as HTMLElement).dataset.pagina)));
    expect(visiveis).toContain(alvo);

    // setas do teclado com a régua em foco
    await regua.focus();
    await page.keyboard.press('ArrowRight');
    await expect(status).toHaveText(`pág. ${alvo + 1} de ${total}`);
  });

  test('no celular, a barra de páginas não aparece e a barra inferior fica numa linha', async ({ page }, info) => {
    test.skip(!ehCelular(info.project.name), 'só no celular');
    await irParaSecao(page, SECAO_COMUM);
    const regua = page.locator('[data-regua]');
    if (await regua.count()) {
      expect(await regua.evaluate((el) => getComputedStyle(el).display)).toBe('none');
    }
    const alturas = await page.locator('[data-controles] > *:visible').evaluateAll((els) =>
      els.map((e) => {
        const r = e.getBoundingClientRect();
        return Math.round(r.top + r.height / 2);
      }),
    );
    expect(Math.max(...alturas) - Math.min(...alturas), 'Sumário, indicador e setas na mesma linha').toBeLessThanOrEqual(4);
    await expect(page.locator('.controles__sumario')).toBeVisible();
    await expect(page.locator('[data-virar="anterior"]')).toBeVisible();
    await expect(page.locator('[data-virar="proxima"]')).toBeVisible();
  });
});

test.describe('virar páginas', () => {
  test('no celular, deslizar para a esquerda avança e para a direita volta', async ({ page }, info) => {
    test.skip(!ehCelular(info.project.name), 'só no celular');
    await semMovimento(page);
    await irParaSecao(page, SECAO_COMUM);
    const status = page.locator('[data-status-paginas]');
    await expect(status).toContainText('pág. 1 de');
    const deslizar = (de: number, para: number) =>
      page.evaluate(
        ([de, para]) => {
          const alvo = document.querySelector('.pagina[data-visivel]')!;
          const r = alvo.getBoundingClientRect();
          const y = r.top + r.height / 2;
          const base = { bubbles: true, cancelable: true, pointerType: 'touch', isPrimary: true, pointerId: 7 };
          alvo.dispatchEvent(new PointerEvent('pointerdown', { ...base, clientX: de, clientY: y }));
          alvo.dispatchEvent(new PointerEvent('pointermove', { ...base, clientX: (de + para) / 2, clientY: y }));
          alvo.dispatchEvent(new PointerEvent('pointerup', { ...base, clientX: para, clientY: y }));
        },
        [de, para],
      );
    await deslizar(320, 80);
    await expect(status).toContainText('pág. 2 de');
    await deslizar(320, 80);
    await expect(status).toContainText('pág. 3 de');
    await deslizar(80, 320);
    await expect(status).toContainText('pág. 2 de');
    // movimento curto (abaixo do limiar) não vira
    await deslizar(200, 180);
    await expect(status).toContainText('pág. 2 de');
  });

  test('do fim de uma seção, a próxima seta leva à primeira página da seção seguinte, e voltar leva à última da anterior', async ({ page }) => {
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
