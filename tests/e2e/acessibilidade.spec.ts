/** Acessibilidade (axe-core) nas principais telas: nenhum problema grave ou crítico. */
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { esperarLivro, semMovimento } from './utilitarios';

const TELAS = [
  ['capa', './'],
  ['sumário', 'manual/'],
  ['apresentação', 'sobre/'],
  ['abertura de parte', 'manual/parte-2/'],
  ['seção', 'manual/parte-3/3-5-representacao-e-abreviacao-de-enderecos/'],
  ['exercícios', 'exercicios/'],
  ['quiz', 'quiz/'],
  ['glossário', 'glossario/'],
  ['download', 'download/'],
  ['referências', 'referencias/'],
] as const;

for (const [nome, url] of TELAS) {
  test(`${nome}: sem problemas graves de acessibilidade`, async ({ page }) => {
    await semMovimento(page);
    await page.goto(url);
    await esperarLivro(page);
    const r = await new AxeBuilder({ page })
      // as cópias da animação de folhear são decorativas (aria-hidden e inert)
      .exclude('.livro__viradas')
      .analyze();
    const graves = r.violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => `${v.impact} ${v.id}: ${v.help} (${v.nodes.length}x: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')})`);
    expect(graves).toEqual([]);
  });
}
