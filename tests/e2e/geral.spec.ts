/** Verificações gerais: travessão, erros no console, contraste nos dois temas. */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { coletarErros, esperarLivro, secoesDaFonte } from './utilitarios';

function arquivos(pasta: string, ext: RegExp): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const p = path.join(pasta, nome);
    return statSync(p).isDirectory() ? arquivos(p, ext) : ext.test(nome) ? [p] : [];
  });
}

test('nenhum travessão (—) no HTML gerado', async ({}, info) => {
  test.skip(info.project.name !== 'desktop-1366-claro', 'basta uma vez');
  test.skip(!existsSync('dist'), 'rode npm run build antes');
  const comTravessao = arquivos('dist', /\.(html|js)$/).filter((f) => readFileSync(f, 'utf-8').includes('—'));
  expect(comTravessao).toEqual([]);
});

const PAGINAS = [
  './',
  'manual/',
  'sobre/',
  ...[1, 2, 3, 4, 5, 6].map((n) => `manual/parte-${n}/`),
  ...secoesDaFonte().map((s) => s.url),
  'exercicios/',
  'quiz/',
  'glossario/',
  'download/',
  'referencias/',
];

test('nenhum erro no console em nenhuma página', async ({ page }) => {
  test.setTimeout(300_000);
  const erros = coletarErros(page);
  const porPagina: string[] = [];
  for (const url of PAGINAS) {
    const antes = erros.length;
    const resposta = await page.goto(url);
    expect(resposta?.status(), url).toBeLessThan(400);
    await esperarLivro(page);
    if (erros.length > antes) porPagina.push(`${url}: ${erros.slice(antes).join(' | ')}`);
  }
  expect(porPagina).toEqual([]);
});

/** Contraste do texto contra o fundo efetivo (WCAG): 4,5:1, ou 3:1 para texto grande. */
function contrastesRuins(page: Page) {
  return page.evaluate(() => {
    const rgb = (c: string) => {
      const m = c.match(/[\d.]+/g)!.map(Number);
      // color-mix() aparece como "color(srgb 0.93 0.94 0.95)", com valores de 0 a 1
      if (c.startsWith('color(srgb')) return { r: m[0] * 255, g: m[1] * 255, b: m[2] * 255, a: m.length > 3 ? m[3] : 1 };
      return { r: m[0], g: m[1], b: m[2], a: m.length > 3 ? m[3] : 1 };
    };
    const lum = ({ r, g, b }: { r: number; g: number; b: number }) => {
      const f = (v: number) => {
        v /= 255;
        return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const fundo = (el: Element | null) => {
      const camadas: ReturnType<typeof rgb>[] = [];
      for (let a = el; a; a = a.parentElement) {
        const c = rgb(getComputedStyle(a).backgroundColor);
        if (c.a > 0) {
          camadas.push(c);
          if (c.a >= 1) break;
        }
      }
      let cor = { r: 255, g: 255, b: 255 };
      for (const c of camadas.reverse()) cor = { r: c.r * c.a + cor.r * (1 - c.a), g: c.g * c.a + cor.g * (1 - c.a), b: c.b * c.a + cor.b * (1 - c.a) };
      return cor;
    };
    const ruins: string[] = [];
    const vistos = new Set<Element>();
    const andar = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = andar.nextNode(); n; n = andar.nextNode()) {
      const el = n.parentElement!;
      if (!n.textContent!.trim() || vistos.has(el)) continue;
      vistos.add(el);
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      if (cs.visibility === 'hidden' || r.width === 0 || r.height === 0 || Number(cs.opacity) === 0) continue;
      if (r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue; // só o que está na tela
      if (el.closest('.visualmente-oculto, .pular-link, .livro__viradas, [inert], .aba__titulo, dialog:not([open]), svg')) continue;
      if (el.closest('details:not([open])') && !el.closest('summary')) continue;
      if (el.closest(':disabled')) continue; // controles desabilitados ficam fora da regra (WCAG 1.4.3)
      const cor = rgb(cs.color);
      const f = fundo(el);
      const [a, b] = [lum(cor), lum(f)].sort((x, y) => y - x);
      const razao = (a + 0.05) / (b + 0.05);
      const tamanho = parseFloat(cs.fontSize);
      const grande = tamanho >= 24 || (tamanho >= 18.66 && Number(cs.fontWeight) >= 700);
      if (razao < (grande ? 3 : 4.5)) ruins.push(`${el.tagName.toLowerCase()}.${el.className} "${n.textContent!.trim().slice(0, 30)}" ${razao.toFixed(2)}`);
    }
    return ruins;
  });
}

for (const tema of ['claro', 'escuro'] as const) {
  test(`contraste do texto no tema ${tema}`, async ({ page }, info) => {
    test.setTimeout(180_000);
    await page.addInitScript((t) => localStorage.setItem('ipv6:tema', t), tema);
    const ruins: string[] = [];
    for (const url of ['./', 'manual/', secoesDaFonte()[1].url, secoesDaFonte()[11].url, 'exercicios/', 'quiz/', 'glossario/', 'download/']) {
      await page.goto(url);
      await esperarLivro(page);
      await expect(page.locator('html')).toHaveAttribute('data-theme', tema);
      ruins.push(...(await contrastesRuins(page)).map((r) => `${url} ${r}`));
      if (url === 'quiz/') {
        await page.locator('[data-iniciar="quiz"]').click();
        await page.locator('.alternativa').first().click();
        ruins.push(...(await contrastesRuins(page)).map((r) => `${url} (questão) ${r}`));
      }
      if (url === 'exercicios/') {
        await page.locator('.exercicios__resumo').first().click();
        await page.waitForTimeout(600);
        ruins.push(...(await contrastesRuins(page)).map((r) => `${url} (aberto) ${r}`));
      }
    }
    await page.screenshot({ path: `capturas/.resultados/contraste-${tema}-${info.project.name}.png` });
    expect(ruins).toEqual([]);
  });
}
