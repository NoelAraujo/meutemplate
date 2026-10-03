import htmlEditor from '../../../../frontend/index.html?raw';
import '../../../../frontend/css/artbook.css';
import '../../../../frontend/css/ui.css';
import '../../../../frontend/css/inspetor.css';
import '../../../../frontend/vendor/mathlive/mathlive-static.css';
import academicoUrl from '../../../../frontend/css/academico.css?url';
import itaUrl from '../../../../frontend/css/tg-ita.css?url';

// O HTML e os módulos são os mesmos do editor principal. Svelte controla a
// montagem; o runtime existente controla seus nós e o documento. Nunca montar
// o adaptador mínimo ou a folha demonstrativa sobre este mesmo estado.
const PONTO_DE_MONTAGEM_DA_CONTA = 'conta-editor-svelte';

/** Corpo do index.html original, sem scripts e com o encaixe da conta. */
function extrairMarkupDoEditor(htmlCompleto) {
  const corpo = htmlCompleto.match(/<body[^>]*>([\s\S]*)<\/body>/i)[1];
  return corpo
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace('</header>', `<div id="${PONTO_DE_MONTAGEM_DA_CONTA}"></div></header>`);
}

export const markupEditor = extrairMarkupDoEditor(htmlEditor);

async function carregarCssPerfil(caminho, url) {
  let link = document.querySelector(`link[data-perfil-css="${caminho}"]`);
  if (link?.dataset.carregado === 'sim') return;
  if (!link) {
    link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = url;
    link.dataset.perfilCss = caminho;
  }
  await new Promise((resolve, reject) => {
    link.onload = () => { link.dataset.carregado = 'sim'; resolve(); };
    link.onerror = () => { link.remove(); reject(new Error(`Não foi possível carregar ${caminho}`)); };
    document.head.append(link);
  });
}

let boot;
export function iniciarEditorCompleto() {
  // O runtime atual tem handlers globais: sua montagem é única durante a
  // vida da aplicação. Abrir menus/modais nunca remonta o editor.
  return boot ||= (async () => {
    await Promise.all([
      carregarCssPerfil('css/academico.css', academicoUrl),
      carregarCssPerfil('css/tg-ita.css', itaUrl),
    ]);
    await import('../../../../frontend/src/bancada.js');
    await import('../../../../frontend/src/app.js');
    await import('../../../../frontend/src/ui/menus-barra.mjs');
    await import('../../../../frontend/src/ui/navegador-paginas.mjs');
    await import('../../../../frontend/src/ui/figura-plot.mjs');
    // As três abas são montadas pelo shell Svelte (incluindo Inspetor).
    await import('../../../../frontend/src/ui/empilhar-pretextuais.mjs');
    await import('../../../../frontend/src/ui/tooltip-campos.mjs');
    await import('../../../../frontend/src/ui/comodidades-campos.mjs');
  })();
}
