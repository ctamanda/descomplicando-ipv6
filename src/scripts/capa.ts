/**
 * A abertura do livro acontece na página inicial (scripts/abertura.ts). Aqui só
 * fica a garantia de que o livro aparece: se alguma página antiga pediu para
 * esperar a capa (atributo data-abrindo-capa no <html>), ele é retirado.
 */
export function abrirCapaSePedido(_livro: HTMLElement) {
  try {
    sessionStorage.removeItem('ipv6:abrir-capa');
  } catch {}
  delete document.documentElement.dataset.abrindoCapa;
}
