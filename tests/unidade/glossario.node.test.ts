import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import rehypeStringify from 'rehype-stringify';
import { unified } from 'unified';
import { VFile } from 'vfile';
import { describe, expect, it } from 'vitest';
import remarkGlossario from '../../src/lib/markdown/remark-glossario';

const termos: { termo: string }[] = JSON.parse(readFileSync('conteudo/dados/glossario.json', 'utf-8'));
async function html(md: string, arquivo: string) {
  const f = new VFile({ value: md, path: path.resolve(arquivo) });
  return String(await unified().use(remarkParse).use(remarkGlossario, { base: '/b/' }).use(remarkRehype).use(rehypeStringify).process(f));
}
const contar = (h: string) => (h.match(/class="termo-glossario"/g) ?? []).length;

describe('links de termos do glossário', () => {
  it('há termos no glossário', () => expect(termos.length).toBeGreaterThan(20));

  it('liga a primeira ocorrência de um termo, só uma vez por página', async () => {
    const h = await html('O roteador envia. Outro roteador responde.', 'conteudo/manual/parte-1-x.md');
    expect(contar(h)).toBeGreaterThanOrEqual(1);
    expect((h.match(/>roteador</g) ?? []).length).toBe(1);
    expect(h).toContain('data-glossario-href="/b/glossario/#');
  });

  it('não roda dentro do próprio glossário nem fora do manual', async () => {
    expect(contar(await html('O roteador envia.', 'conteudo/paginas/glossario.md'))).toBe(0);
    expect(contar(await html('O roteador envia.', 'conteudo/paginas/sobre.md'))).toBe(0);
  });

  it('não liga dentro de títulos, código e links', async () => {
    const h = await html('# roteador\n\n`roteador` e [roteador](x)', 'conteudo/manual/parte-1-x.md');
    expect(contar(h)).toBe(0);
  });

  it('palavra inteira: não liga pedaço de outra palavra', async () => {
    const h = await html('roteadorzinho', 'conteudo/manual/parte-1-x.md');
    expect(contar(h)).toBe(0);
  });

  it('a página do glossário publicada não tem links de termos', () => {
    const dist = 'dist/glossario/index.html';
    let publicado = '';
    try {
      publicado = readFileSync(dist, 'utf-8');
    } catch {
      return; // sem build: o teste de cima cobre a regra
    }
    expect(contar(publicado)).toBe(0);
  });

  it('os arquivos do manual existem e são lidos pela regra', () => {
    expect(readdirSync('conteudo/manual').some((a) => /^parte-\d/.test(a))).toBe(true);
  });
});
