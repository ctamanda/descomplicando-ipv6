/**
 * Lado do leitor na abertura do livro (scripts/abertura.ts). Quando a página
 * veio da capa, o <html> chega com data-abrindo-capa e o livro fica invisível
 * (já montado e paginado por baixo da cena). Aqui o leitor avisa que está
 * pronto ("livro:pronto"); a cena faz o fade cruzado e mostra o livro. Se não
 * houver cena (recarregou no meio, por exemplo), o livro aparece direto.
 */
export function abrirCapaSePedido(livro: HTMLElement) {
  const raiz = document.documentElement;
  if (!raiz.hasAttribute('data-abrindo-capa')) return;
  if (document.querySelector('.abertura')) {
    document.dispatchEvent(new CustomEvent('livro:pronto', { detail: livro }));
    return;
  }
  try {
    sessionStorage.removeItem('ipv6:abrir-capa');
  } catch {}
  delete raiz.dataset.abrindoCapa;
}
