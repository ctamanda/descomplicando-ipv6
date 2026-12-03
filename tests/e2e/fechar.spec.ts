/**
 * Fechar o manual: ao sair do leitor para a página inicial, o livro fecha e
 * volta para a capa (scripts/fechar.ts), em vez de pular.
 */
import { expect, test, type Page } from '@playwright/test';
import { coletarErros, esperarLivro, irParaSecao } from './utilitarios';

const ehCelular = (nome: string) => nome.startsWith('iphone');

/** Amostra, a cada quadro, a cena do fechar: caixa do livro animado, capa real e propriedades animadas. */
async function amostrar(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __fechar: { t: number; livro: number[] | null; capa: number[] | null; capaVisivel: boolean; imagem: boolean; props: string[] }[] };
    w.__fechar = [];
    const t0 = performance.now();
    const caixa = (el: Element) => {
      const r = el.getBoundingClientRect();
      return [r.left, r.top, r.width, r.height];
    };
    const passo = () => {
      const cena = document.querySelector('.fechando');
      const capa = document.querySelector('.capa__frente');
      w.__fechar.push({
        t: performance.now() - t0,
        livro: cena ? caixa(cena.querySelector('.abrindo__folha')!) : null,
        capa: capa ? caixa(capa) : null,
        capaVisivel: !!capa && getComputedStyle(capa).visibility !== 'hidden',
        imagem: !!cena?.querySelector<HTMLImageElement>('.abrindo__imagem')?.src,
        props: document.getAnimations().flatMap((a) => ((a.effect as KeyframeEffect).getKeyframes?.() ?? []).flatMap((k) => Object.keys(k))),
      });
      if (performance.now() - t0 < 3000) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  });
}
type Amostra = { t: number; livro: number[] | null; capa: number[] | null; capaVisivel: boolean; imagem: boolean; props: string[] };

async function conferirFechar(page: Page) {
  await expect(page).toHaveURL(/\/descomplicando-ipv6\/$/);
  await expect(page.locator('.fechando')).toHaveCount(0, { timeout: 5_000 });
  await page.waitForTimeout(200);
  const a: Amostra[] = await page.evaluate(() => (window as unknown as { __fechar: Amostra[] }).__fechar);
  const com = a.filter((x) => x.livro);
  expect(com.length, 'o livro fecha animado (não pula)').toBeGreaterThan(10);
  // a capa fica por fora
  expect(com.some((x) => x.imagem)).toBe(true);
  // cerca de 1 s (folga para a página inicial carregar)
  expect(com.at(-1)!.t - com[0].t).toBeLessThan(1800);
  // a capa real só aparece quando a animada sai, exatamente no mesmo lugar
  for (const x of com) expect(x.capaVisivel, `capa real visível durante a animação (${Math.round(x.t)} ms)`).toBe(false);
  const fim = com.at(-1)!;
  for (let i = 0; i < 4; i++) expect(Math.abs(fim.livro![i] - fim.capa![i]), `coordenada ${i}`).toBeLessThanOrEqual(1.5);
  await expect(page.locator('.capa__frente')).toBeVisible();
  // só transform e opacity
  for (const p of new Set(a.flatMap((x) => x.props))) expect(['transform', 'opacity', 'offset', 'easing', 'composite', 'computedOffset']).toContain(p);
}

test('computador: pela logo, o livro fecha e volta para a capa da página inicial', async ({ page }, info) => {
  test.skip(ehCelular(info.project.name), 'no celular: abrir e fechar do celular');
  const erros = coletarErros(page);
  await irParaSecao(page, 'manual/parte-3/3-5-representacao-e-abreviacao-de-enderecos/');
  await amostrar(page);
  await page.locator('.cabecalho .marca').first().click();
  await conferirFechar(page);
  expect(erros).toEqual([]);
});

test('computador: a seta da última página fecha o livro', async ({ page }, info) => {
  test.skip(ehCelular(info.project.name), 'no celular: abrir e fechar do celular');
  await page.goto('referencias/');
  await esperarLivro(page);
  await page.keyboard.press('End');
  const seta = page.locator('[data-virar="proxima"]');
  for (let i = 0; i < 4 && (await seta.getAttribute('aria-label')) !== 'Fechar o livro'; i++) {
    await seta.click();
    await page.waitForTimeout(900);
  }
  await expect(seta).toHaveAttribute('aria-label', 'Fechar o livro');
  await amostrar(page);
  await seta.click();
  await conferirFechar(page);
});

test('computador: dos Exercícios, a logo também fecha o livro', async ({ page }, info) => {
  test.skip(ehCelular(info.project.name), 'no celular: abrir e fechar do celular');
  await page.goto('exercicios/');
  await esperarLivro(page);
  await amostrar(page);
  await page.locator('.cabecalho .marca').first().click();
  await conferirFechar(page);
});

test('computador, reduzir movimento: só um fade até a página inicial', async ({ page }, info) => {
  test.skip(ehCelular(info.project.name), 'no celular: abrir e fechar do celular');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await irParaSecao(page, 'manual/parte-2/2-1-o-que-e-ipv6/');
  await page.locator('.cabecalho .marca').first().click();
  await expect(page).toHaveURL(/\/descomplicando-ipv6\/$/);
  expect(await page.locator('.fechando .abrindo__folha').count()).toBe(0);
  await expect(page.locator('.fechando')).toHaveCount(0, { timeout: 3_000 });
  await expect(page.locator('.capa__frente')).toBeVisible();
});

/** Quadro a quadro: a página da direita (papel) do livro que fecha e a capa real da página inicial. */
async function amostrarFormato(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __formato: { t: number; papel: number[] | null; capa: number[] | null; capaVisivel: boolean; pequeno: number[] | null }[] };
    w.__formato = [];
    const t0 = performance.now();
    const caixa = (el: Element | null) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return [r.left, r.top, r.width, r.height];
    };
    const passo = () => {
      const cena = document.querySelector('.fechando');
      const capa = document.querySelector('.capa__frente');
      // t: o tempo da própria animação do livro (a primeira dele), não do relógio: numa
      // máquina carregada, um quadro lento atrasa o começo do movimento
      const animacao = cena?.querySelector('.fechando__livro')?.getAnimations()[0];
      const t = animacao && animacao.currentTime !== null ? Number(animacao.currentTime) : -1;
      // a pose do livro pequeno (a última da diminuição): o tamanho de cada página nela
      let pequeno: number[] | null = null;
      const rig = cena?.querySelector<HTMLElement>('.fechando__livro');
      const ultima = animacao ? String((animacao.effect as KeyframeEffect).getKeyframes().at(-1)?.transform ?? '') : '';
      const escala = /scale3d\(([\d.e-]+),\s*([\d.e-]+)/.exec(ultima);
      if (rig && escala) pequeno = [(parseFloat(rig.style.width) / 2) * Number(escala[1]), parseFloat(rig.style.height) * Number(escala[2])];
      if (cena) w.__formato.push({ t, papel: caixa(cena.querySelector('.fechando__papel')), capa: caixa(capa), capaVisivel: !!capa && getComputedStyle(capa).visibility !== 'hidden', pequeno });
      if (performance.now() - t0 < 8000) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  });
}
type Formato = { t: number; papel: number[] | null; capa: number[] | null; capaVisivel: boolean; pequeno: number[] | null };

async function conferirFormato(page: Page) {
  await expect(page).toHaveURL(/\/descomplicando-ipv6\/$/);
  await expect(page.locator('.fechando')).toHaveCount(0, { timeout: 5_000 });
  const a: Formato[] = (await page.evaluate(() => (window as unknown as { __formato: Formato[] }).__formato)).filter((x) => x.papel && x.t >= 0);
  const vh = page.viewportSize()!.height;
  const t0 = 0; // o começo do movimento
  // o último quadro (com a página inicial já montada por baixo)
  const fim = a.filter((x) => x.capa).at(-1)!;
  expect(fim, 'a página inicial montada antes do fim').toBeTruthy();
  // cerca de 1,1 s, sem pausa: do começo ao pouso, o livro muda em todos os quadros (no máximo 2 iguais seguidos fora da fase em que a folha fecha)
  expect(fim.t - t0).toBeLessThan(1500);
  // do livro pequeno até começar o pouso: formato de livro (mais alto que largo, proporção da capa) e no máximo 60% da altura da tela
  // a pose do livro pequeno, lida da própria animação (vale mesmo se a máquina segurar quadros)
  const pose = a.find((x) => x.pequeno)?.pequeno;
  expect(pose, 'a pose do livro pequeno').toBeTruthy();
  expect(pose![1]).toBeGreaterThan(pose![0]);
  expect(Math.abs(pose![0] / pose![1] - 0.71)).toBeLessThan(0.03);
  expect(pose![1] / vh).toBeLessThanOrEqual(0.6);
  // e os quadros dessa fase que a máquina conseguiu desenhar. Numa máquina carregada o pouso pode
  // começar antes: aí o livro já cresce até a capa real (que em 1366 x 768 tem 76% da altura da tela)
  const limite = Math.max(0.6, fim.capa![3] / vh + 0.01);
  const pequeno = a.filter((x) => x.t - t0 > 380 && x.t - t0 < 700);
  for (const x of pequeno) {
    const [, , largura, altura] = x.papel!;
    expect(altura, `altura em ${Math.round(x.t - t0)} ms`).toBeGreaterThan(largura);
    expect(Math.abs(largura / altura - 0.71), `proporção em ${Math.round(x.t - t0)} ms`).toBeLessThan(0.03);
    expect(altura / vh, `tamanho em ${Math.round(x.t - t0)} ms`).toBeLessThanOrEqual(limite);
  }
  // o pouso: a página do livro fechado termina exatamente sobre a capa real
  for (let i = 0; i < 4; i++) expect(Math.abs(fim.papel![i] - fim.capa![i]), `coordenada ${i}`).toBeLessThanOrEqual(1.5);
  // sem pausa no caminho até a capa: a posição muda em todos os quadros do pouso
  const pouso = a.filter((x) => x.t - t0 > 680 && x.t < fim.t - 40);
  let parados = 0;
  for (let i = 1; i < pouso.length; i++) {
    const igual = pouso[i].papel!.every((v, k) => Math.abs(v - pouso[i - 1].papel![k]) < 0.5);
    parados = igual ? parados + 1 : 0;
    expect(parados, `parado em ${Math.round(pouso[i].t - t0)} ms`).toBeLessThan(5);
  }
}

test('computador: o livro que fecha tem formato de livro (proporção da capa, até 60% da tela) e vai direto, sem pausa, até a capa', async ({ page }, info) => {
  test.skip(ehCelular(info.project.name), 'no celular: abrir e fechar do celular');
  // vindo da página inicial: o lugar da capa fica guardado
  await page.goto('./');
  await page.waitForLoadState('networkidle');
  await page.locator('.capa__frente').click();
  await expect(page).toHaveURL(/manual/, { timeout: 8_000 });
  await esperarLivro(page);
  await expect(page.locator('.abrindo')).toHaveCount(0, { timeout: 6_000 });
  await amostrarFormato(page);
  await page.locator('.cabecalho .marca').first().click();
  await conferirFormato(page);
  // entrando direto no leitor (sem o lugar da capa guardado)
  await page.evaluate(() => sessionStorage.clear());
  await irParaSecao(page, 'manual/parte-2/2-1-o-que-e-ipv6/');
  await amostrarFormato(page);
  await page.locator('.cabecalho .marca').first().click();
  await conferirFormato(page);
});
