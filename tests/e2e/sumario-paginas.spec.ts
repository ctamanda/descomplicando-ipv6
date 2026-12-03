/**
 * Sumário do leitor paginado: nenhum item (visto, número e título) é dividido
 * entre duas páginas, em nenhum tamanho de tela, e os títulos das partes (e o
 * "Apêndices") nunca ficam sozinhos no fim de uma página, separados do que vem
 * logo abaixo deles. Também depois de redimensionar a janela.
 */
import { expect, test, type Page } from '@playwright/test';
import { esperarLivro } from './utilitarios';

/** Problemas de paginação do Sumário: lista vazia quando está tudo certo. */
function problemas(page: Page) {
  return page.evaluate(() => {
    const erros: string[] = [];
    const paginas = [...document.querySelectorAll<HTMLElement>('.pagina')].filter((p) => p.querySelector('.toc'));
    if (!paginas.length) return ['nenhuma página do Sumário'];
    const nome = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
    for (const p of paginas) {
      const onde = `página ${Number(p.dataset.k) + 1}`;
      // itens: nunca um pedaço (continuação) nem um item sem o visto ou sem o título
      for (const item of p.querySelectorAll('.lista-secoes > li, .toc__apendice, .toc__frente')) {
        if (item.hasAttribute('data-cont')) erros.push(`${onde}: continuação de "${nome(item)}"`);
        if (!item.querySelector('a')) erros.push(`${onde}: item sem título ("${nome(item)}")`);
        if (item.closest('.lista-secoes') && !item.querySelector('button.marcar-lida')) erros.push(`${onde}: item sem o visto ("${nome(item)}")`);
      }
      // título da parte: na mesma página, pelo menos a primeira seção dela
      for (const titulo of p.querySelectorAll('.toc__parte-titulo')) {
        if (!titulo.closest('.toc__parte')!.querySelector('.lista-secoes > li')) erros.push(`${onde}: título "${nome(titulo)}" sozinho no fim`);
      }
      // "Apêndices": na mesma página, pelo menos o primeiro apêndice
      for (const grupo of p.querySelectorAll('.toc__grupo')) {
        if (!grupo.nextElementSibling?.matches('.toc__apendice')) erros.push(`${onde}: "Apêndices" sozinho no fim`);
      }
    }
    return erros;
  });
}

async function abrirSumario(page: Page) {
  await page.goto('manual/');
  await esperarLivro(page);
  await expect(page.locator('[data-livro]')).toHaveAttribute('data-modo', 'paginado');
}

const alturas = Array.from({ length: 31 }, (_, i) => 600 + i * 20);

for (const largura of [1366, 1920]) {
  test(`computador ${largura} px: em todas as alturas de 600 a 1200, nenhum item do Sumário dividido entre páginas`, async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop-1920-claro', 'roda uma vez, com o tamanho da janela definido aqui');
    test.setTimeout(240_000);
    const falhas: string[] = [];
    for (const altura of alturas) {
      await page.setViewportSize({ width: largura, height: altura });
      await abrirSumario(page);
      for (const e of await problemas(page)) falhas.push(`${largura} x ${altura}: ${e}`);
    }
    expect(falhas).toEqual([]);
  });
}

test('celular deitado: em várias alturas, nenhum item do Sumário dividido entre páginas', async ({ page }, info) => {
  test.skip(info.project.name !== 'iphone-390-claro', 'roda uma vez, no celular');
  test.setTimeout(180_000);
  const falhas: string[] = [];
  for (const largura of [844, 926]) {
    for (let altura = 360; altura <= 430; altura += 10) {
      await page.setViewportSize({ width: largura, height: altura });
      await abrirSumario(page);
      for (const e of await problemas(page)) falhas.push(`${largura} x ${altura}: ${e}`);
    }
  }
  expect(falhas).toEqual([]);
});

test('redimensionando a janela com o Sumário aberto, nenhum item fica dividido', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1920-claro', 'roda uma vez, com o tamanho da janela definido aqui');
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await abrirSumario(page);
  const falhas: string[] = [];
  const tamanhos = [
    ...alturas.filter((_, i) => i % 2).map((h) => ({ width: 1920, height: h })),
    ...alturas.filter((_, i) => i % 3 === 0).reverse().map((h) => ({ width: 1366, height: h })),
  ];
  for (const tamanho of tamanhos) {
    // as páginas atuais ficam marcadas: depois do novo tamanho, o livro se repagina
    // e as páginas visíveis passam a ser outras, sem a marca
    await page.evaluate(() => document.querySelectorAll('.pagina').forEach((p) => p.setAttribute('data-antiga', '')));
    await page.setViewportSize(tamanho);
    await expect(page.locator('.pagina[data-visivel]:not([data-antiga])').first()).toBeAttached({ timeout: 5_000 });
    await page.waitForTimeout(300);
    for (const e of await problemas(page)) falhas.push(`${tamanho.width} x ${tamanho.height}: ${e}`);
  }
  expect(falhas).toEqual([]);
});
