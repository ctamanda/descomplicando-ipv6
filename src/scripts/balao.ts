/**
 * Balão de definição dos termos do glossário no texto do manual.
 *
 * Clicar num termo abre um balão com a definição e o link "Ver no glossário"
 * (que leva direto ao verbete). O balão sempre cabe inteiro na tela: abre
 * embaixo do termo e, se não couber, em cima; nunca passa das bordas laterais.
 * Não roda na página do próprio glossário.
 */

const MARGEM = 8; // distância mínima das bordas da tela
const INTERVALO = 8; // entre o termo e o balão
const LARGURA_MAX = 360;

let fecharAberto: ((devolverFoco?: boolean) => void) | null = null;
let ligado = false;

function posicionar(balao: HTMLElement, termo: HTMLElement) {
  const r = termo.getBoundingClientRect();
  const larguraTela = document.documentElement.clientWidth;
  const alturaTela = window.innerHeight;
  const largura = Math.min(LARGURA_MAX, larguraTela - 2 * MARGEM);
  balao.style.width = `${largura}px`;
  balao.style.maxHeight = '';
  balao.style.overflowY = '';

  const altura = balao.offsetHeight;
  const espacoAbaixo = alturaTela - r.bottom - MARGEM - INTERVALO;
  const espacoAcima = r.top - MARGEM - INTERVALO;
  let posicao: 'abaixo' | 'acima' = 'abaixo';
  if (altura <= espacoAbaixo) posicao = 'abaixo';
  else if (altura <= espacoAcima) posicao = 'acima';
  else {
    // não cabe em nenhum lado inteiro: usa o maior e rola por dentro
    posicao = espacoAcima > espacoAbaixo ? 'acima' : 'abaixo';
    balao.style.maxHeight = `${Math.max(80, Math.max(espacoAcima, espacoAbaixo))}px`;
    balao.style.overflowY = 'auto';
  }
  const alturaFinal = balao.offsetHeight;
  const centro = r.left + r.width / 2;
  const esquerda = Math.min(Math.max(MARGEM, centro - largura / 2), larguraTela - MARGEM - largura);
  let topo = posicao === 'abaixo' ? r.bottom + INTERVALO : r.top - INTERVALO - alturaFinal;
  topo = Math.min(Math.max(MARGEM, topo), alturaTela - MARGEM - alturaFinal);
  balao.dataset.posicao = posicao;
  balao.style.left = `${esquerda}px`;
  balao.style.top = `${topo}px`;
  balao.style.setProperty('--seta-esquerda', `${Math.min(Math.max(centro - esquerda, 14), largura - 14)}px`);
}

function abrir(termo: HTMLElement) {
  const definicao = termo.dataset.definicao;
  const href = termo.dataset.glossarioHref;
  if (!definicao || !href) return;

  const balao = document.createElement('div');
  balao.className = 'balao-glossario';
  balao.dataset.balaoGlossario = '';
  balao.setAttribute('role', 'dialog');
  balao.setAttribute('aria-label', `Definição de ${termo.textContent?.trim() ?? 'termo'}`);
  balao.innerHTML = '<strong></strong><p></p><a></a>';
  balao.querySelector('strong')!.textContent = termo.textContent?.trim() ?? '';
  balao.querySelector('p')!.textContent = definicao;
  const link = balao.querySelector('a')!;
  link.href = href;
  link.textContent = 'Ver no glossário';
  document.body.append(balao);
  termo.setAttribute('aria-expanded', 'true');

  const reposicionar = () => posicionar(balao, termo);
  reposicionar();
  link.focus({ preventScroll: true });

  const tecla = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      fechar();
    }
  };
  const fora = (e: Event) => {
    const alvo = e.target as Node;
    if (!balao.contains(alvo) && !termo.contains(alvo)) fechar(false);
  };
  function fechar(devolverFoco = true) {
    balao.remove();
    termo.setAttribute('aria-expanded', 'false');
    if (devolverFoco) termo.focus({ preventScroll: true });
    document.removeEventListener('keydown', tecla);
    document.removeEventListener('pointerdown', fora, true);
    window.removeEventListener('resize', reposicionar);
    window.visualViewport?.removeEventListener('resize', reposicionar);
    if (fecharAberto === fechar) fecharAberto = null;
  }
  fecharAberto = fechar;
  document.addEventListener('keydown', tecla);
  document.addEventListener('pointerdown', fora, true);
  window.addEventListener('resize', reposicionar);
  window.visualViewport?.addEventListener('resize', reposicionar);
}

export function iniciarBalao() {
  if (ligado) return;
  ligado = true;
  document.addEventListener('click', (e) => {
    const termo = (e.target as Element).closest<HTMLElement>('button.termo-glossario');
    if (!termo || termo.closest('[data-glossario]')) return;
    e.preventDefault();
    const mesmo = termo.getAttribute('aria-expanded') === 'true';
    fecharAberto?.(false);
    if (!mesmo) abrir(termo);
  });
  document.addEventListener('livro:virada', () => fecharAberto?.(false));
  document.addEventListener('astro:before-swap', () => fecharAberto?.(false));
}
