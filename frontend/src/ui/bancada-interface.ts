import { montarRibbonEditor, type RibbonEditor } from './ribbon-editor.ts';
import { montarAparenciaEditor } from './aparencia-editor.ts';
import { iniciarBancadaLayout } from './bancada-layout.ts';

type ModoBarra = 'convencional' | 'ribbon-compacto' | 'ribbon-grande';

const CHAVE_MENU_MODO = 'meutemplate-menu-modo-v1';
const CHAVE_RIBBON_TAMANHO = 'meutemplate-ribbon-tamanho';

const OPCOES_MODO: ReadonlyArray<{ modo: ModoBarra; id: string; valorId: string }> = [
  { modo: 'convencional', id: 'barra-modo-convencional', valorId: 'valor-barra-modo-convencional' },
  { modo: 'ribbon-compacto', id: 'barra-modo-ribbon-compacto', valorId: 'valor-barra-modo-ribbon-compacto' },
  { modo: 'ribbon-grande', id: 'barra-modo-ribbon-grande', valorId: 'valor-barra-modo-ribbon-grande' },
];

let iniciada = false;
let ribbon: RibbonEditor | null = null;

function lerModoSalvo(): ModoBarra {
  try {
    if (localStorage.getItem(CHAVE_MENU_MODO) === 'convencional') return 'convencional';
    return localStorage.getItem(CHAVE_RIBBON_TAMANHO) === 'grande' ? 'ribbon-grande' : 'ribbon-compacto';
  } catch {
    return 'ribbon-compacto';
  }
}

function sincronizarControlesModo(modo: ModoBarra): void {
  for (const op of OPCOES_MODO) {
    const ativo = op.modo === modo;
    const botao = document.getElementById(op.id) as HTMLButtonElement | null;
    const valor = document.getElementById(op.valorId);
    if (botao) {
      botao.setAttribute('aria-checked', String(ativo));
      botao.setAttribute('aria-pressed', String(ativo));
    }
    if (valor) valor.textContent = ativo ? 'ativo' : '—';
  }
}

function aplicarModoBarra(modo: ModoBarra, salvar: boolean): void {
  const convencional = modo === 'convencional';
  document.documentElement.dataset.menuModo = convencional ? 'convencional' : 'ribbon';
  sincronizarControlesModo(modo);

  if (salvar) {
    try {
      localStorage.setItem(CHAVE_MENU_MODO, convencional ? 'convencional' : 'ribbon');
      if (!convencional) {
        localStorage.setItem(CHAVE_RIBBON_TAMANHO, modo === 'ribbon-grande' ? 'grande' : 'compacto');
      }
    } catch {
      /* armazenamento indisponível */
    }
  }

  const tabInserir = document.getElementById('tab-inserir') as HTMLButtonElement | null;
  if (convencional) {
    ribbon?.destruir();
    ribbon = null;
    document.getElementById('ribbon-carregando')?.remove();
    document.querySelector('.barra .ribbon-categorias')?.remove();
    if (tabInserir) {
      tabInserir.hidden = false;
      tabInserir.tabIndex = 0;
    }
  } else {
    if (tabInserir) {
      const inserirAberto = tabInserir.getAttribute('aria-selected') === 'true';
      tabInserir.hidden = true;
      tabInserir.tabIndex = -1;
      if (inserirAberto) document.getElementById('tab-sumario')?.click();
    }
    const tamanho: 'grande' | 'compacto' = modo === 'ribbon-grande' ? 'grande' : 'compacto';
    if (!ribbon) {
      ribbon = montarRibbonEditor();
    }
    document.dispatchEvent(new CustomEvent('meutemplate:definir-ribbon-tamanho', { detail: tamanho }));
  }
}

/** Monta só depois dos menus, paleta, inspetor e comandos originais estarem ligados. */
export function iniciarInterfaceBancada(): void {
  if (iniciada) return;
  montarAparenciaEditor(document.getElementById('aba-aparencia') ?? undefined);
  iniciarBancadaLayout();
  aplicarModoBarra(lerModoSalvo(), false);

  for (const op of OPCOES_MODO) {
    document.getElementById(op.id)?.addEventListener('click', () => {
      aplicarModoBarra(op.modo, true);
    });
  }
  document.addEventListener('meutemplate:ribbon-tamanho', (e) => {
    if (document.documentElement.dataset.menuModo === 'convencional') return;
    const tamanho = (e as CustomEvent<'grande' | 'compacto'>).detail;
    sincronizarControlesModo(tamanho === 'grande' ? 'ribbon-grande' : 'ribbon-compacto');
  });
  iniciada = true;
}
