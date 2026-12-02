/**
 * Busca e letras do glossário. Ouvintes no documento (uma vez só): funcionam
 * também quando o glossário entra no leitor sem recarregar a página
 * (leitor contínuo, scripts/livro.ts).
 */
export const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Verbetes que combinam com a busca: primeiro pelo nome (e sinônimos); se nenhum nome combinar, pela definição. */
export function buscar<T extends { termo: string; definicao: string }>(termos: T[], busca: string) {
  const q = semAcento(busca.trim());
  if (!q) return { achados: termos, peloNome: termos, naDefinicao: [] as T[], q };
  const peloNome = termos.filter((t) => semAcento(t.termo).includes(q));
  const naDefinicao = peloNome.length ? [] : termos.filter((t) => semAcento(t.definicao).includes(q));
  return { achados: peloNome.length ? peloNome : naDefinicao, peloNome, naDefinicao, q };
}

export function mensagem(valor: string, peloNome: number, naDefinicao: number) {
  if (!valor.trim()) return '';
  if (peloNome) return `${peloNome} ${peloNome === 1 ? 'termo encontrado' : 'termos encontrados'}.`;
  if (naDefinicao) return `Nenhum termo se chama "${valor.trim()}". ${naDefinicao === 1 ? 'Esta definição cita' : 'Estas definições citam'} a palavra:`;
  return `Nenhum termo encontrado para "${valor.trim()}".`;
}

/** Aplica a busca do campo `busca` aos verbetes do texto do livro e pede nova paginação. */
export function filtrar(busca: HTMLInputElement) {
  // Só os verbetes do texto real (as cópias da animação de folhear ficam de fora)
  const texto = busca.closest<HTMLElement>('[data-texto]') ?? document.body;
  const termos = [...texto.querySelectorAll<HTMLElement>('[data-termo]')];
  const { achados, peloNome, naDefinicao, q } = buscar(
    termos.map((el) => ({ el, termo: el.dataset.termo!, definicao: el.dataset.definicao! })),
    busca.value,
  );
  const visiveis = new Set(achados.map((a) => a.el));
  termos.forEach((t) => (t.hidden = !visiveis.has(t)));
  // Buscando, a introdução sai e os resultados começam logo abaixo da busca
  texto.querySelectorAll<HTMLElement>('[data-intro]').forEach((el) => (el.hidden = !!q));
  texto.querySelectorAll<HTMLElement>('[data-grupo]').forEach((g) => (g.hidden = !g.querySelector('[data-termo]:not([hidden])')));
  texto.querySelectorAll<HTMLElement>('[data-letra]').forEach((a) => {
    const grupo = texto.querySelector(`#${CSS.escape(a.dataset.letra!)}`)?.closest<HTMLElement>('[data-grupo]');
    a.hidden = !!grupo?.hidden;
  });
  texto.querySelectorAll<HTMLElement>('[data-aviso]').forEach((el) => (el.textContent = mensagem(busca.value, peloNome.length, naDefinicao.length)));
  // O livro recalcula as páginas (a lista mudou de tamanho) e volta à primeira
  texto.dispatchEvent(new Event('livro:atualizar', { bubbles: true }));
  busca.focus({ preventScroll: true });
}

/** Destaca o verbete `id` (vindo de um link do texto do manual); limpa a busca se ele estiver escondido. */
export function destacarVerbete(id: string) {
  const texto = document.querySelector<HTMLElement>('[data-texto]') ?? document.body;
  texto.querySelectorAll('.verbete.destaque').forEach((el) => el.classList.remove('destaque'));
  let alvo = texto.querySelector<HTMLElement>(`#${CSS.escape(id)}`);
  if (!alvo?.classList.contains('verbete')) return;
  if (alvo.hidden) {
    const busca = texto.querySelector<HTMLInputElement>('[data-glossario] [data-busca]');
    if (busca) {
      busca.value = '';
      filtrar(busca);
    }
    alvo = texto.querySelector<HTMLElement>(`#${CSS.escape(id)}`);
  }
  if (!alvo) return;
  alvo.classList.add('destaque');
  window.setTimeout(() => alvo!.classList.remove('destaque'), 2000);
}

let ligado = false;
export function ligarGlossario() {
  if (ligado) return;
  ligado = true;
  document.addEventListener('input', (e) => {
    const busca = (e.target as Element).closest?.<HTMLInputElement>('[data-glossario] [data-busca]');
    if (busca) filtrar(busca);
  });
}
