/**
 * Nenhum link quebrado: percorre o site inteiro a partir da página inicial
 * (todas as páginas, imagens, arquivos e âncoras internas) e nenhum erro no
 * console em nenhuma página.
 */
import { expect, test } from '@playwright/test';
import { coletarErros, esperarLivro } from './utilitarios';

const so = (nome: string) => nome !== 'desktop-1366-claro';
/** Âncoras tratadas pelo leitor (não são ids). */
const ANCORAS_DO_LEITOR = new Set(['ultima-pagina', 'continuar']);

test('nenhum link interno quebrado (páginas, imagens, arquivos e âncoras)', async ({ request, baseURL }, info) => {
  test.skip(so(info.project.name), 'o site é o mesmo em qualquer tela: basta uma vez');
  test.setTimeout(300_000);
  const base = new URL(baseURL!);
  const visitadas = new Map<string, string>(); // caminho -> HTML
  const status = new Map<string, number>();
  const ancoras: { de: string; caminho: string; id: string }[] = [];
  const fila = [base.pathname];
  while (fila.length) {
    const caminho = fila.shift()!;
    if (visitadas.has(caminho)) continue;
    const r = await request.get(new URL(caminho, base).href);
    status.set(caminho, r.status());
    const tipo = r.headers()['content-type'] ?? '';
    if (!r.ok() || !tipo.includes('text/html')) {
      visitadas.set(caminho, '');
      continue;
    }
    const html = await r.text();
    visitadas.set(caminho, html);
    for (const m of html.matchAll(/\s(?:href|src)="([^"]+)"/g)) {
      const valor = m[1].replace(/&amp;/g, '&');
      if (/^(mailto:|tel:|javascript:|data:)/.test(valor)) continue;
      const alvo = new URL(valor, new URL(caminho, base));
      if (alvo.origin !== base.origin || !alvo.pathname.startsWith(base.pathname)) continue;
      if (alvo.hash.length > 1 && !ANCORAS_DO_LEITOR.has(decodeURIComponent(alvo.hash.slice(1)))) {
        ancoras.push({ de: caminho, caminho: alvo.pathname, id: decodeURIComponent(alvo.hash.slice(1)) });
      }
      if (!visitadas.has(alvo.pathname) && !fila.includes(alvo.pathname)) fila.push(alvo.pathname);
    }
    // srcset: cada imagem da lista
    for (const m of html.matchAll(/\ssrcset="([^"]+)"/g)) {
      for (const item of m[1].split(',')) {
        const url = item.trim().split(/\s+/)[0];
        if (!url) continue;
        const alvo = new URL(url, new URL(caminho, base));
        if (alvo.origin === base.origin && !visitadas.has(alvo.pathname) && !fila.includes(alvo.pathname)) fila.push(alvo.pathname);
      }
    }
  }
  const quebrados = [...status].filter(([, s]) => s >= 400).map(([c, s]) => `${s} ${c}`);
  expect(quebrados).toEqual([]);
  const paginas = [...visitadas].filter(([, h]) => h).length;
  expect(paginas, 'páginas do site encontradas').toBeGreaterThan(50);
  const semAlvo = ancoras.filter((a) => {
    const html = visitadas.get(a.caminho);
    return html !== undefined && html !== '' && !html.includes(`id="${a.id}"`);
  });
  expect(semAlvo.map((a) => `${a.de} -> ${a.caminho}#${a.id}`)).toEqual([]);
});

test('nenhum erro no console nas páginas do site', async ({ page }, info) => {
  test.skip(so(info.project.name) && !info.project.name.startsWith('iphone-390-claro'), 'computador e celular, tema claro');
  test.setTimeout(300_000);
  const erros = coletarErros(page);
  for (const url of ['./', 'manual/', 'sobre/', 'manual/parte-1/', 'manual/parte-3/3-5-representacao-e-abreviacao-de-enderecos/', 'exercicios/', 'quiz/', 'glossario/', 'download/', 'referencias/']) {
    await page.goto(url);
    await esperarLivro(page);
  }
  expect(erros).toEqual([]);
});
