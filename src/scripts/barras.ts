/**
 * Barras do leitor no celular: o cabeçalho do site e a barra inferior
 * (Sumário, indicador e setas) ficam escondidos enquanto a pessoa lê.
 * Um toque no centro da página mostra ou esconde (livro.ts chama alternar).
 * Elas somem sozinhas depois de alguns segundos sem toque e ao virar a página,
 * mas não enquanto o Sumário ou o menu estiverem abertos.
 * O visual (fade) fica em livro.css, pelo atributo data-barras do <html>.
 */

const ESPERA = 4000;

export function criarBarras(signal: AbortSignal) {
  const raiz = document.documentElement;
  let relogio = 0;

  const visiveis = () => raiz.hasAttribute('data-barras');
  const painelAberto = () => !!document.querySelector('dialog[open]');

  function agendar() {
    clearTimeout(relogio);
    relogio = window.setTimeout(() => {
      // com o Sumário ou o menu aberto, espera a pessoa fechar
      if (painelAberto()) return agendar();
      esconder();
    }, ESPERA);
  }

  function mostrar() {
    raiz.setAttribute('data-barras', '');
    agendar();
  }

  function esconder() {
    clearTimeout(relogio);
    // o foco não pode ficar num botão que sumiu
    const foco = document.activeElement;
    if (foco instanceof HTMLElement && foco.closest('.cabecalho, .controles')) foco.blur();
    raiz.removeAttribute('data-barras');
  }

  const alternar = () => (visiveis() ? esconder() : mostrar());

  // Tocar ou usar as barras conta como atividade: o tempo recomeça
  const atividade = (e: Event) => {
    if (visiveis() && (e.target as Element).closest?.('.cabecalho, .controles')) agendar();
  };
  document.addEventListener('pointerdown', atividade, { signal, capture: true });
  document.addEventListener('focusin', atividade, { signal });
  // Navegando com o teclado (Tab), as barras aparecem
  document.addEventListener(
    'focusin',
    (e) => {
      if (!visiveis() && (e.target as Element).closest?.('.cabecalho, .controles')) mostrar();
    },
    { signal },
  );
  document.addEventListener('livro:virada', esconder, { signal });
  signal.addEventListener('abort', () => {
    clearTimeout(relogio);
    raiz.removeAttribute('data-barras');
  });

  raiz.removeAttribute('data-barras');
  return { mostrar, esconder, alternar, visiveis };
}
