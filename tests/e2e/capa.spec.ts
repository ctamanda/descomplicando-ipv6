/** Capa: centralizada (no computador, ao lado da abertura), abre como um livro e mostra a primeira página. */
import { expect, test, type Page } from '@playwright/test';
import { coletarErros, esperarLivro } from './utilitarios';

test('a capa fica no centro da área abaixo do cabeçalho', async ({ page }) => {
  await page.goto('./');
  await page.waitForLoadState('networkidle');
  const capa = (await page.locator('.capa__frente').boundingBox())!;
  const cabecalho = (await page.locator('.cabecalho').boundingBox())!;
  const largura = await page.evaluate(() => document.documentElement.clientWidth);
  const alturaTela = await page.evaluate(() => window.visualViewport?.height ?? window.innerHeight);
  const centroX = capa.x + capa.width / 2;
  if (largura >= 1024) {
    // computador: a capa à esquerda e a abertura à direita, tudo na primeira tela
    const titulo = (await page.locator('.inicio__titulo').boundingBox())!;
    expect(centroX, 'capa na metade esquerda').toBeLessThan(largura / 2);
    expect(titulo.x, 'título à direita da capa').toBeGreaterThan(capa.x + capa.width);
    expect(titulo.y + titulo.height, 'título na primeira tela').toBeLessThanOrEqual(alturaTela);
    await expect(page.locator('.inicio__numeros')).toBeVisible();
    await expect(page.locator('[data-continuar]')).toBeInViewport();
  } else {
    expect(Math.abs(centroX - largura / 2), 'centro horizontal').toBeLessThanOrEqual(2);
  }
  // a capa (com a dica embaixo) cabe e fica no meio da área visível abaixo do cabeçalho
  const topoArea = cabecalho.y + cabecalho.height;
  expect(capa.y).toBeGreaterThanOrEqual(topoArea);
  expect(capa.y + capa.height).toBeLessThanOrEqual(alturaTela);
  const folgaCima = capa.y - topoArea;
  const folgaBaixo = alturaTela - (capa.y + capa.height);
  expect(Math.abs(folgaCima - folgaBaixo), 'centro vertical (a dica fica embaixo)').toBeLessThanOrEqual(60);
});

/** Amostra, a cada quadro, a caixa do livro da cena e a do leitor (e a opacidade de cada um). */
async function amostrar(page: Page) {
  await page.evaluate(() => {
    const t0 = performance.now();
    const w = window as unknown as { __amostras: object[] };
    w.__amostras = [];
    const caixa = (el: Element) => {
      const r = el.getBoundingClientRect();
      return [r.left, r.top, r.width, r.height].map((v) => Math.round(v * 10) / 10);
    };
    const passo = () => {
      const cena = document.querySelector('.abrindo');
      const livroCena = document.querySelector('.abrindo__livro');
      const leitor = document.querySelector('[data-livro]');
      w.__amostras.push({
        t: performance.now() - t0,
        cena: livroCena ? caixa(livroCena) : null,
        // todas as animações do livro da cena já terminaram (aberto e parado)?
        parado: !!livroCena && [livroCena, ...livroCena.querySelectorAll('*')].every((el) => el.getAnimations().every((a) => a.playState === 'finished')),
        opCena: cena ? Number(getComputedStyle(cena).opacity) : 0,
        leitor: leitor ? caixa(leitor) : null,
        opLeitor: leitor ? Number(getComputedStyle(leitor).opacity) : 0,
        // texto na tela: o da cena (cópia do leitor) e o do leitor de verdade, já com a opacidade de quem está por fora
        tintaCena: cena && cena.querySelector('.abrindo__copia') ? 1 : 0,
        // tipografia da cópia na cena e do leitor de verdade (devem ser iguais: sem salto no fim)
        fonteCena: (() => {
          const p = cena?.querySelector('.abrindo__copia .pagina p');
          if (!p) return '';
          const cs = getComputedStyle(p);
          return `${cs.fontFamily}|${cs.fontSize}|${cs.lineHeight}|${cs.color}`;
        })(),
        fonteLeitor: (() => {
          const p = document.querySelector('[data-livro] [data-texto] .pagina[data-visivel] p');
          if (!p) return '';
          const cs = getComputedStyle(p);
          return `${cs.fontFamily}|${cs.fontSize}|${cs.lineHeight}|${cs.color}`;
        })(),
        folhas: cena ? cena.querySelectorAll('.abrindo__folha:not(.abrindo__folha--capa):not(.abrindo__folha--direita)').length : 0,
        espessura: cena ? cena.querySelectorAll('.abrindo__borda').length : 0,
        agora: performance.now(),
        // as folhas lisas: a cor do papel (a de uma página do leitor)
        corFolha: (() => {
          const f = cena?.querySelector('.abrindo__folha:not(.abrindo__folha--capa) .abrindo__face--frente');
          return f ? getComputedStyle(f).backgroundColor : '';
        })(),
        // todas as folhas juntas (o livro inteiro, como aparece na tela) e a página da direita
        folhasCaixa: (() => {
          const rs = cena ? [...cena.querySelectorAll('.abrindo__folha')].map((el) => el.getBoundingClientRect()) : [];
          if (!rs.length) return null;
          return [Math.min(...rs.map((r) => r.left)), Math.min(...rs.map((r) => r.top)), Math.max(...rs.map((r) => r.right)), Math.max(...rs.map((r) => r.bottom))];
        })(),
        direita: (() => {
          const d = cena?.querySelector('.abrindo__folha--direita');
          return d ? caixa(d) : null;
        })(),
        tintaLeitor: (() => {
          const t = document.querySelector('[data-livro] [data-texto]');
          if (!t || getComputedStyle(t).visibility === 'hidden') return 0;
          let op = 1;
          for (let el: Element | null = t; el && el !== document.documentElement; el = el.parentElement) op *= Number(getComputedStyle(el).opacity);
          return op;
        })(),
      });
      if (performance.now() - t0 < 3000) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  });
}
type Amostra = { t: number; cena: number[] | null; parado: boolean; opCena: number; leitor: number[] | null; opLeitor: number; tintaCena: number; tintaLeitor: number; fonteCena: string; fonteLeitor: string; folhas: number; espessura: number; agora: number; corFolha: string; folhasCaixa: number[] | null; direita: number[] | null };

test('ao clicar, o livro tomba, se levanta, abre e folheia até o meio e termina exatamente sobre a dupla do leitor', async ({ page }, info) => {
  test.skip(info.project.name.startsWith('iphone'), 'no celular: celular.spec.ts (capa no celular)');
  const erros = coletarErros(page);
  await page.goto('./');
  await page.waitForLoadState('networkidle');
  await amostrar(page);
  await page.locator('.capa__frente').click();
  await expect(page.locator('.abrindo')).toHaveCount(1, { timeout: 3_000 });
  await expect(page).toHaveURL(/\/manual\/$/);
  await expect(page.locator('.abrindo')).toHaveCount(0, { timeout: 5_000 });
  await page.waitForTimeout(3_100);
  const amostras: Amostra[] = await page.evaluate(() => (window as unknown as { __amostras: Amostra[] }).__amostras);
  const com = amostras.filter((a) => a.cena);
  // cerca de 2,1 s, como no protótipo (mais a espera, se o leitor ainda não estiver pronto)
  const marcas = await page.evaluate(() => Object.fromEntries(['capa:clique', 'capa:fim'].map((n) => [n, performance.getEntriesByName(n)[0]?.startTime ?? NaN])));
  expect(marcas['capa:fim'] - marcas['capa:clique']).toBeGreaterThanOrEqual(2100);
  expect(marcas['capa:fim'] - marcas['capa:clique']).toBeLessThan(3200); // folga para máquina carregada
  // livro com espessura (borda das folhas embaixo) e as folhas lisas que passam até o meio (5, além da capa)
  expect(Math.max(...com.map((a) => a.espessura))).toBe(1);
  expect(Math.max(...com.map((a) => a.folhas))).toBe(5);
  // as folhas têm a cor do papel do tema (no escuro, nunca brancas: sem clarão)
  const papel = await page.evaluate(() => {
    const d = document.createElement('div');
    d.style.background = 'var(--pagina)';
    document.body.append(d);
    const c = getComputedStyle(d).backgroundColor;
    d.remove();
    return c;
  });
  for (const a of com.filter((x) => x.corFolha)) expect(a.corFolha).toBe(papel);
  if (info.project.name.endsWith('escuro')) expect(papel).not.toBe('rgb(255, 255, 255)');
  // em todos os quadros, o livro inteiro dentro da tela
  const tela = page.viewportSize()!;
  for (const a of com.filter((x) => x.folhasCaixa)) {
    const [esq, topo, dir, baixo] = a.folhasCaixa!;
    expect(esq >= -1 && topo >= -1 && dir <= tela.width + 1 && baixo <= tela.height + 1, `livro fora da tela em ${Math.round(a.agora - marcas['capa:clique'])} ms`).toBe(true);
  }
  // em movimento, o formato da capa (mais alto que largo) num tamanho moderado (até 60% da altura da tela)
  const emMovimento = com.filter((x) => x.direita && x.agora - marcas['capa:clique'] > 450 && x.agora - marcas['capa:clique'] < 1300);
  expect(emMovimento.length).toBeGreaterThan(5);
  for (const a of emMovimento) {
    const [, , largura, altura] = a.direita!;
    expect(altura, `formato em ${Math.round(a.agora - marcas['capa:clique'])} ms`).toBeGreaterThan(largura);
    expect(altura / tela.height, `tamanho em ${Math.round(a.agora - marcas['capa:clique'])} ms`).toBeLessThanOrEqual(0.62);
  }
  // nunca dois textos ao mesmo tempo: o leitor de verdade só aparece quando a cena sai
  for (const a of amostras) expect(Math.min(a.tintaCena, a.tintaLeitor), `textos sobrepostos em ${Math.round(a.t)} ms`).toBe(0);
  // a cópia do leitor na cena tem a mesma fonte, tamanho, entrelinha e cor do leitor
  const comFonte = amostras.filter((a) => a.fonteCena && a.fonteLeitor);
  expect(comFonte.length).toBeGreaterThan(0);
  for (const a of comFonte) expect(a.fonteCena).toBe(a.fonteLeitor);
  // sem tela vazia: depois do clique, sempre a cena ou o leitor
  for (const a of amostras.filter((x) => x.t > com[0].t)) expect(a.opCena > 0.9 || a.tintaLeitor > 0.9, `quadro vazio em ${Math.round(a.t)} ms`).toBe(true);
  // sem zoom e sem pulo no fim: o último quadro da cena coincide com a dupla do leitor
  const fim = com.at(-1)!;
  const leitor = fim.leitor!;
  for (let i = 0; i < 4; i++) expect(Math.abs(fim.cena![i] - leitor[i]), `coordenada ${i}`).toBeLessThanOrEqual(1);
  await esperarLivro(page);
  await expect(page.locator('html')).not.toHaveAttribute('data-abrindo-capa', '');
  await expect(page.locator('[data-livro]')).toBeVisible();
  await expect(page.locator('.pagina[data-pagina="1"]')).toHaveAttribute('data-visivel', '');
  // recarregar não passa pela capa de novo
  await page.reload();
  await esperarLivro(page);
  await expect(page.locator('.abrindo')).toHaveCount(0);
  expect(erros).toEqual([]);
});

test('com movimento reduzido, só um fade da capa para o leitor', async ({ page }, info) => {
  test.skip(info.project.name.startsWith('iphone'), 'no celular: celular.spec.ts (capa no celular)');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await page.waitForLoadState('networkidle');
  await page.locator('.capa__frente').click();
  expect(await page.locator('.abrindo__livro').count()).toBe(0);
  await expect(page).toHaveURL(/\/manual\/$/);
  await esperarLivro(page);
  await expect(page.locator('.abrindo')).toHaveCount(0, { timeout: 3_000 });
  await expect(page.locator('.pagina[data-pagina="1"]')).toHaveAttribute('data-visivel', '');
});

test('"Continuar de onde parei": o livro abre e o leitor aparece na página salva', async ({ page }) => {
  await page.goto('manual/parte-2/2-2-por-que-o-ipv6-surgiu/');
  await esperarLivro(page);
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(900);
  await page.goto('./');
  await page.waitForLoadState('networkidle');
  await expect(page.locator('[data-continuar]')).toHaveText('Continuar de onde parei');
  await page.locator('[data-continuar]').click();
  await expect(page).toHaveURL(/2-2-por-que/);
  await expect(page.locator('.abrindo')).toHaveCount(0, { timeout: 4_000 });
  await esperarLivro(page);
  // a página salva (a segunda da seção), não a primeira
  const visiveis = await page.locator('.pagina[data-visivel]').evaluateAll((ps) => ps.map((p) => `${(p as HTMLElement).dataset.entrada}#${(p as HTMLElement).dataset.k}`));
  if (page.viewportSize()!.width >= 768) expect(visiveis.some((v) => /2-2-por-que.*#[1-9]/.test(v)), visiveis.join(' ')).toBe(true);
});
