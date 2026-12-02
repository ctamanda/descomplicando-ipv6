/** Paginador num Chromium de verdade: medidas reais de layout. */
import { afterEach, describe, expect, it } from 'vitest';
import { juntar, paginar } from '../../src/scripts/paginador';

const LOREM = 'O IPv6 usa endereços de 128 bits escritos em hexadecimal, em oito grupos separados por dois-pontos, e cada interface pode ter vários endereços ao mesmo tempo. ';

function montar(html: string) {
  const estilo = document.createElement('style');
  estilo.textContent = `
    .pagina{box-sizing:border-box;overflow:hidden;font:16px/1.5 sans-serif;flex:none}
    .faixa{display:flex;gap:20px}
    p,h2,ul,table,pre,figure{margin:0 0 12px}
    img{display:block;max-width:100%}
    table{border-collapse:collapse;width:100%} td,th{border:1px solid #999;padding:4px}
    pre{white-space:pre;font:14px/1.4 monospace}`;
  const fonte = document.createElement('div');
  fonte.innerHTML = html;
  fonte.style.width = '400px';
  fonte.className = 'pagina';
  const faixa = document.createElement('div');
  faixa.className = 'faixa';
  document.body.append(estilo, fonte, faixa);
  return { fonte, faixa, estilo };
}
const limpar: (() => void)[] = [];
afterEach(() => limpar.splice(0).forEach((f) => f()));

function conteudo() {
  const partes: string[] = ['<h2>Endereços</h2>'];
  for (let i = 0; i < 18; i++) partes.push(`<p data-i="${i}">${LOREM.repeat(1 + (i % 4))}</p>`);
  partes.splice(5, 0, '<figure class="figura"><img width="400" height="220" src="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22400%22 height=%22220%22/%3E"><figcaption>Figura 1</figcaption></figure>');
  partes.splice(9, 0, `<div class="tabela"><table><thead><tr><th>Prefixo</th><th>Uso</th></tr></thead><tbody>${'<tr><td>fe80::/10</td><td>link-local</td></tr>'.repeat(14)}</tbody></table></div>`);
  partes.splice(12, 0, `<pre>${'ping -6 2001:db8::1\n'.repeat(12)}</pre>`);
  partes.push('<h2>Fim</h2><ul>' + '<li>item da lista com texto</li>'.repeat(10) + '</ul>');
  return partes.join('');
}

function textoDe(el: Element) {
  const c = el.cloneNode(true) as Element;
  c.querySelectorAll('[data-repetido]').forEach((x) => x.remove());
  return (c.textContent ?? '').replace(/\s+/g, '');
}

describe('paginação', () => {
  for (const altura of [320, 480, 700]) {
    it(`divide em páginas de ${altura}px sem nada passar da altura nem se perder`, () => {
      const { fonte, faixa, estilo } = montar(conteudo());
      limpar.push(() => [fonte, faixa, estilo].forEach((e) => e.remove()));
      const original = textoDe(fonte);
      const paginas = paginar(fonte, faixa, { largura: 400, altura });

      expect(paginas.length).toBeGreaterThan(1);
      expect(fonte.children.length).toBe(0);
      paginas.forEach((p, i) => {
        const pr = p.getBoundingClientRect();
        expect(pr.height, `altura da página ${i + 1}`).toBeCloseTo(altura, 0);
        for (const el of p.querySelectorAll('*')) {
          const r = el.getBoundingClientRect();
          if (!r.height) continue;
          expect(r.bottom, `página ${i + 1}: ${el.tagName} passa da altura`).toBeLessThanOrEqual(pr.bottom + 1);
        }
        expect(textoDe(p).length, `página ${i + 1} vazia`).toBeGreaterThan(0);
      });
      // todo o texto, na mesma ordem
      expect(paginas.map(textoDe).join('')).toBe(original);
      // títulos nunca sozinhos no fim da página
      for (const p of paginas) {
        const ultimo = [...p.children].filter((c) => !c.hasAttribute('data-folga')).at(-1);
        expect(ultimo?.tagName).not.toBe('H2');
      }
      // a figura vai inteira, com a legenda
      const comFigura = paginas.filter((p) => p.querySelector('figure'));
      expect(comFigura).toHaveLength(1);
      expect(comFigura[0].querySelector('figcaption')).not.toBeNull();
    });
  }

  it('juntar devolve tudo ao fluxo e paginar de novo dá o mesmo número de páginas', () => {
    const { fonte, faixa, estilo } = montar(conteudo());
    limpar.push(() => [fonte, faixa, estilo].forEach((e) => e.remove()));
    const original = textoDe(fonte);
    const n = paginar(fonte, faixa, { largura: 400, altura: 480 }).length;
    juntar(fonte, faixa);
    expect(textoDe(fonte)).toBe(original);
    expect(faixa.children.length).toBe(0);
    expect(paginar(fonte, faixa, { largura: 400, altura: 480 }).length).toBe(n);
  });

  it('item de lista não fica no fim da página só com um botão posicionado por cima (marcar como lida)', () => {
    const itens = Array.from({ length: 40 }, (_, i) => `<li style="position:relative;padding-left:30px"><button style="position:absolute;top:0;bottom:0;left:0;width:20px"></button><a href="#">Seção ${i} com um título razoavelmente comprido para quebrar linha às vezes</a></li>`).join('');
    for (const altura of [300, 333, 367, 401, 455]) {
      const { fonte, faixa, estilo } = montar(`<p>${LOREM}</p><ol>${itens}</ol>`);
      const paginas = paginar(fonte, faixa, { largura: 400, altura });
      for (const p of paginas) {
        const pr = p.getBoundingClientRect();
        for (const li of p.querySelectorAll('li')) {
          expect((li.textContent ?? '').trim(), `item vazio na altura ${altura}`).not.toBe('');
          expect(li.getBoundingClientRect().top).toBeLessThanOrEqual(pr.bottom);
        }
      }
      [fonte, faixa, estilo].forEach((e) => e.remove());
    }
  });

  it('numeração: páginas em sequência, uma página para pouco texto', () => {
    const { fonte, faixa, estilo } = montar(`<p>${LOREM}</p>`);
    limpar.push(() => [fonte, faixa, estilo].forEach((e) => e.remove()));
    expect(paginar(fonte, faixa, { largura: 400, altura: 480 })).toHaveLength(1);
  });
});
