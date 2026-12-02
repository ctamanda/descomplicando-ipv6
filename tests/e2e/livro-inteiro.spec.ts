/**
 * O manual inteiro, página por página, do Sumário às Referências, como a
 * pessoa lê: pelas setas. Em cada dupla (ou tela, no celular):
 *  - nenhum texto, título ou figura sobreposto a outro;
 *  - nada cortado no fim da página nem além da largura da tela;
 *  - nenhuma página vazia por engano;
 *  - numeração correta e contínua; cada parte, apêndice e as Referências começam
 *    na página da esquerda de uma dupla nova; nunca duas partes na mesma dupla;
 *    página em branco só à direita, quando a parte acabou na esquerda.
 * Em cada troca de seção e de parte: sem recarregar a página, sem fade, sem
 * piscar o cabeçalho, as abas e a barra inferior.
 */
import { expect, test, type Page } from '@playwright/test';
import { coletarErros, esperarLivro, semMovimento, verificarTela } from './utilitarios';

const ehCelular = (nome: string) => nome.startsWith('iphone');
/** Entradas que abrem uma parte (Livro.astro): começam na página da esquerda de uma dupla nova. */
const ABREM_PARTE = /\/(manual|sobre|manual\/parte-\d+|glossario|download|referencias)\/$/;

type Moldura = { piscou: string[]; transicoes: number };
const total: Moldura = { piscou: [], transicoes: 0 };

/**
 * Marca o cabeçalho, as abas e a barra e confere, a cada quadro, se algum
 * sumiu, ficou transparente ou foi trocado por outro. Conta também as
 * transições de página do navegador (o fade da troca de página).
 */
async function vigiarMoldura(page: Page) {
  await pararMoldura(page);
  await page.evaluate(() => {
    const w = window as unknown as { moldura?: { piscou: string[]; transicoes: number; ativo: boolean } };
    const m = { piscou: [] as string[], transicoes: 0, ativo: true };
    w.moldura = m;
    const fixos = ['.cabecalho', '.abas', '[data-controles]'].map((s) => document.querySelector<HTMLElement>(s));
    fixos.forEach((el, i) => el && (el.dataset.vigiado = String(i)));
    const doc = document as unknown as { startViewTransition?: (...a: unknown[]) => unknown; __original?: (...a: unknown[]) => unknown };
    doc.__original ??= doc.startViewTransition?.bind(document);
    if (doc.__original) {
      doc.startViewTransition = (...a: unknown[]) => {
        if (m.ativo) m.transicoes++;
        return doc.__original!(...a);
      };
    }
    const olhar = () => {
      if (!m.ativo) return;
      fixos.forEach((el, i) => {
        if (!el) return;
        const cs = getComputedStyle(el);
        const visivel = el.isConnected && cs.visibility !== 'hidden' && Number(cs.opacity) === 1;
        const mesmo = document.querySelector(`[data-vigiado="${i}"]`) === el;
        if (!visivel || !mesmo) m.piscou.push(`${el.className.split(' ')[0]} em ${location.pathname}`);
      });
      requestAnimationFrame(olhar);
    };
    requestAnimationFrame(olhar);
  });
}
/** Para de vigiar (antes de sair para Exercícios e Quiz, que são outras páginas) e soma o que viu. */
async function pararMoldura(page: Page) {
  const m = await page.evaluate(() => {
    const w = window as unknown as { moldura?: { piscou: string[]; transicoes: number; ativo: boolean } };
    if (!w.moldura) return null;
    w.moldura.ativo = false;
    return { piscou: w.moldura.piscou, transicoes: w.moldura.transicoes };
  });
  if (m) {
    total.piscou.push(...m.piscou);
    total.transicoes += m.transicoes;
  }
}
/** A próxima seta sai do leitor (fim da última seção antes dos Exercícios)? */
function proximaSaiDoLeitor(page: Page) {
  return page.evaluate(() => {
    const entradas: { href: string; externa?: boolean }[] = JSON.parse(document.getElementById('livro-entradas')!.textContent!);
    const vis = [...document.querySelectorAll<HTMLElement>('.pagina[data-visivel]')];
    const ultima = vis.at(-1);
    if (!ultima) return false;
    const i = entradas.findIndex((e) => e.href === ultima.dataset.entrada);
    const n = document.querySelectorAll(`.livro__paginas[data-entrada="${ultima.dataset.entrada}"] .pagina`).length;
    return Number(ultima.dataset.k) === n - 1 && !!entradas[i + 1]?.externa;
  });
}

test('o livro inteiro, página por página, do Sumário às Referências', async ({ page }, info) => {
  test.setTimeout(900_000);
  await semMovimento(page);
  const erros = coletarErros(page);
  await page.goto('manual/');
  await esperarLivro(page);
  const problemas: string[] = [];
  const caminhos: string[] = [];
  const celular = ehCelular(info.project.name);

  if (!celular) {
    // o total aparece quando o livro inteiro estiver contado
    await expect(page.locator('[data-status-paginas]')).toHaveText(/ de \d+$/, { timeout: 20_000 });
    const duas = (await page.locator('[data-livro]').getAttribute('data-colunas')) === '2';
    await vigiarMoldura(page);
    let anteriorUltimo = 0;
    let telas = 0;
    for (let passo = 0; passo < 1200; passo++) {
      const onde = await page.evaluate(() => location.pathname);
      if (/\/(exercicios|quiz)\/$/.test(onde)) {
        // Exercícios e Quiz são páginas à parte (rolagem): segue pelas setas
        await esperarLivro(page);
        const tela = await verificarTela(page);
        problemas.push(...tela.problemas.map((p) => `${onde}: ${p}`));
        caminhos.push(onde);
        await pararMoldura(page);
        await page.locator('[data-virar="proxima"]').click();
        await expect(page).toHaveURL((u) => u.pathname !== onde);
        await esperarLivro(page);
        await vigiarMoldura(page);
        continue;
      }
      const tela = await verificarTela(page);
      telas++;
      problemas.push(...tela.problemas.map((p) => `${onde} (virada ${passo}): ${p}`));
      if (!caminhos.includes(onde)) caminhos.push(onde);
      // numeração: na dupla v, a página da esquerda é a 2v e a da direita a 2v+1
      const dupla = await page.evaluate(() => {
        const livro = document.querySelector<HTMLElement>('[data-livro]')!;
        return {
          virada: Number(livro.dataset.virada),
          viradas: Number(livro.dataset.viradas),
          status: document.querySelector('[data-status-paginas]')!.textContent!.trim(),
          num: [document.querySelector('[data-num-esq]')!.textContent!.trim(), document.querySelector('[data-num-dir]')!.textContent!.trim()],
          paginas: [...document.querySelectorAll<HTMLElement>('.pagina[data-visivel]')].map((p) => ({
            numero: Number(p.dataset.pagina),
            esquerda: parseFloat(p.style.left) < 1,
            entrada: p.dataset.entrada!,
            k: Number(p.dataset.k),
          })),
        };
      });
      // numeração: na dupla v, a página da esquerda é a 2v+1 e a da direita a 2v+2
      for (const p of dupla.paginas) {
        const esperado = duas ? 2 * dupla.virada + (p.esquerda ? 1 : 2) : dupla.virada + 1;
        if (p.numero !== esperado) problemas.push(`${onde}: página ${p.numero} no lugar da ${esperado}`);
        // regra 1: parte, apêndice, Referências (e Sumário, Apresentação) começam na ESQUERDA
        if (p.k === 0 && duas && ABREM_PARTE.test(p.entrada) && !p.esquerda) problemas.push(`${p.entrada} começa numa página da direita`);
      }
      if (duas) {
        const info = await page.evaluate((hrefs) => {
          const entradas: { href: string; iniciaParte?: boolean; externa?: boolean }[] = JSON.parse(document.getElementById('livro-entradas')!.textContent!);
          let grupo = '';
          const grupoDe: Record<string, string> = {};
          entradas.forEach((e) => {
            if (e.iniciaParte) grupo = e.href;
            grupoDe[e.href] = grupo;
          });
          return hrefs.map((h) => {
            const i = entradas.findIndex((e) => e.href === h);
            const prox = entradas[i + 1];
            return {
              grupo: grupoDe[h],
              total: document.querySelectorAll(`.livro__paginas[data-entrada="${h}"] .pagina`).length,
              depoisVemParte: !prox || !!prox.iniciaParte || !!prox.externa,
            };
          });
        }, dupla.paginas.map((p) => p.entrada));
        // regra 2: uma parte nunca na mesma dupla que outra
        if (new Set(info.map((x) => x.grupo)).size > 1) problemas.push(`${onde}: duas partes na mesma dupla (${dupla.paginas.map((p) => p.entrada).join(' + ')})`);
        // regra 3: página em branco só à direita, depois da última página de uma parte que acabou na esquerda
        if (dupla.paginas.length === 1) {
          const [p] = dupla.paginas;
          const [x] = info;
          const permitida = p.esquerda && p.k === x.total - 1 && x.depoisVemParte;
          if (!permitida) problemas.push(`${onde}: página em branco não permitida ao lado de ${p.entrada} pág. ${p.k + 1}`);
        }
      }
      const numeros = dupla.paginas.map((p) => p.numero);
      // salto na numeração só por uma página em branco, e só antes do começo de uma parte
      const primeira = dupla.paginas.find((p) => p.numero === Math.min(...numeros));
      const comecaParte = !!primeira && primeira.k === 0 && ABREM_PARTE.test(primeira.entrada);
      if (numeros.length && Math.min(...numeros) !== anteriorUltimo + 1 && !(duas && comecaParte && Math.min(...numeros) === anteriorUltimo + 2)) {
        problemas.push(`${onde}: depois da página ${anteriorUltimo} veio a ${Math.min(...numeros)}`);
      }
      if (numeros.length) anteriorUltimo = Math.max(...numeros);
      const statusNumero = Number(dupla.status.match(/^pág\. (\d+) de \d+$/)?.[1]);
      if (numeros.length && statusNumero !== Math.min(...numeros)) problemas.push(`${onde}: a barra diz "${dupla.status}", a página é ${Math.min(...numeros)}`);
      const impressos = dupla.num.filter(Boolean).map(Number);
      if (impressos.some((n) => !numeros.includes(n))) problemas.push(`${onde}: números impressos ${impressos} diferentes das páginas ${numeros}`);
      if (dupla.virada >= dupla.viradas - 1) break;
      const url = page.url();
      if (await proximaSaiDoLeitor(page)) {
        await pararMoldura(page);
        await page.locator('[data-virar="proxima"]').click();
        await expect(page).toHaveURL((u) => u.pathname !== onde);
        continue;
      }
      await page.locator('[data-virar="proxima"]').click();
      await page.waitForFunction(
        ([v, u]) => location.href !== u || document.querySelector<HTMLElement>('[data-livro]')?.dataset.virada !== v,
        [String(dupla.virada), url] as const,
      );
    }
    expect(telas, 'duplas percorridas').toBeGreaterThan(60);
    await pararMoldura(page);
    expect(total.piscou, 'cabeçalho, abas e barra parados nas trocas de seção').toEqual([]);
    expect(total.transicoes, 'trocas de seção sem transição de página (fade)').toBe(0);
  } else {
    // Celular: leitura corrida. Cada página do livro rolada até o fim, depois a seta "Próxima"
    await vigiarMoldura(page);
    for (let passo = 0; passo < 80; passo++) {
      const onde = await page.evaluate(() => location.pathname);
      caminhos.push(onde);
      const altura = await page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y < altura; y += 700) {
        await page.evaluate((yy) => scrollTo(0, yy), y);
        await page.waitForTimeout(30);
        const tela = await verificarTela(page);
        problemas.push(...tela.problemas.map((p) => `${onde} (y=${y}): ${p}`));
      }
      if (/\/referencias\/$/.test(onde)) break;
      const fora = /\/(exercicios|quiz)\/$/.test(onde);
      const proximaFora = await page.evaluate(() => {
        const entradas: { href: string; externa?: boolean }[] = JSON.parse(document.getElementById('livro-entradas')!.textContent!);
        return !!entradas[entradas.findIndex((e) => e.href === location.pathname) + 1]?.externa;
      });
      if (fora || proximaFora) await pararMoldura(page);
      await page.locator('[data-virar="proxima"]').click();
      await expect(page).toHaveURL((u) => u.pathname !== onde);
      if (fora || /\/(exercicios|quiz)\/$/.test(new URL(page.url()).pathname)) {
        await esperarLivro(page);
        await vigiarMoldura(page);
      } else {
        // sem recarregar: a página nova entra no lugar e começa do alto
        await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
      }
    }
    await pararMoldura(page);
    expect(total.piscou, 'cabeçalho e barra parados nas trocas de seção').toEqual([]);
    expect(total.transicoes, 'trocas de seção sem transição de página (fade)').toBe(0);
  }

  expect(problemas).toEqual([]);
  // do Sumário às Referências, passando por todas as páginas do livro
  const ordem: string[] = JSON.parse((await page.locator('#ordem-livro').textContent())!);
  expect(caminhos).toEqual(ordem.slice(1));
  expect(erros).toEqual([]);
});
