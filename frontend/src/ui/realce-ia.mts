import { comparar, type BlocoComparavel } from '../ia/comparar.mts';

let ids = new Set<string>();
let ate = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

/** Pisca o bloco inteiro após aplicar IA ou recarregar uma edição externa. */
export function realcarAlteracoesIA(antes: readonly BlocoComparavel[], depois: readonly BlocoComparavel[]): void {
  if (typeof document === 'undefined') return;
  const diferencas = comparar(antes, depois);
  const alterados = [...diferencas.alterados.map((bloco) => bloco.id), ...diferencas.adicionados];
  if (!alterados.length) return;
  clearTimeout(timer);
  document.querySelectorAll('.piscando-ia').forEach((el) => el.classList.remove('piscando-ia'));
  ids = new Set(alterados);
  ate = Date.now() + 1800;
  pintarRealceIA();
  timer = setTimeout(() => {
    ids.clear();
    pintarRealceIA();
  }, 1800);
}

/** Reaplica nos nós atuais se a paginação redesenhar durante a piscada. */
export function pintarRealceIA(): void {
  if (typeof document === 'undefined') return;
  const paginas = document.getElementById('paginas');
  if (!paginas) return;
  if (Date.now() >= ate) ids.clear();
  for (const el of paginas.querySelectorAll<HTMLElement>('[data-id][data-nome]')) {
    const id = el.dataset.id!;
    let dentroDoMesmoBloco = false;
    for (let pai = el.parentElement; pai && pai !== paginas; pai = pai.parentElement) {
      if (pai.dataset.id === id) { dentroDoMesmoBloco = true; break; }
    }
    el.classList.toggle('piscando-ia', ids.has(id) && !dentroDoMesmoBloco);
  }
}
