import { montarFundos } from './ambientes/painel.ts';
import { CHAVE_APARENCIA, CHAVES_CORES, NOMES_CORES, TOKENS_CORES, TEMAS_EDITOR, aparenciaPadrao, corValida, cssDaAparencia, importarAparencia, lerAparenciaSalva, serializarAparenciaLocal, temaDaPaleta, temaDoPerfil, aparenciaDoPerfil, coresEscurasDoTema } from './aparencia-editor-modelo.mts';
import type { AparenciaEditor, ChaveCor, PaletaEditor } from './aparencia-editor-modelo.mts';

export interface PainelAparenciaEditor {
  elemento: HTMLElement; abrir(): void; fechar(): void; alternar(): void; destruir(): void;
}
let painelMontado: PainelAparenciaEditor | null = null;
/** Satélite da bancada. Não importa app/dom nem modifica o documento/paginador. */
export function montarAparenciaEditor(host?: HTMLElement): PainelAparenciaEditor {
  if (painelMontado) return painelMontado;
  const pai = host ?? document.querySelector<HTMLElement>('.app');
  if (!pai) throw new Error('Aparência: contêiner .app não encontrado.');
  const abort = new AbortController(); const { signal } = abort;
  let destruido = false; let focoAnterior: HTMLElement | null = null; let estado = aparenciaPadrao();
  try { estado = lerAparenciaSalva(localStorage.getItem(CHAVE_APARENCIA)); } catch { /* Preferências locais opcionais. */ }
  const historico: AparenciaEditor[] = []; let edicaoAtiva: string | null = null; const raiz = document.documentElement;
  const chaveClara = CHAVE_APARENCIA + '-clara';
  let ultimoTema = raiz.getAttribute('data-tema') ?? 'claro';
  let coresClaras: PaletaEditor = { ...estado.colors };
  if (ultimoTema === 'escuro') {
    try { const salvo = localStorage.getItem(chaveClara); coresClaras = salvo ? lerAparenciaSalva(salvo).colors : { ...aparenciaPadrao().colors }; }
    catch { coresClaras = { ...aparenciaPadrao().colors }; }
  }
  function guardarCoresClaras(): void {
    try { localStorage.setItem(chaveClara, JSON.stringify({ ...estado, colors: coresClaras })); } catch { /* Mesma tolerância do salvamento principal. */ }
  }
  function preferenciaExplicita(): void {
    coresClaras = { ...estado.colors }; guardarCoresClaras();
    if (raiz.getAttribute('data-tema') === 'escuro') {
      const toggle = document.getElementById('tema');
      if (toggle instanceof HTMLElement) toggle.click();
    }
  }
  const painel = document.createElement('aside'); painel.id = 'aparencia-editor'; painel.className = 'aparencia-editor'; painel.hidden = true; painel.setAttribute('aria-label', 'Aparência');
  painel.innerHTML = `
    <div class="aparencia-editor-topo"><h2 tabindex="-1">Aparência</h2><button type="button" data-aparencia="fechar" aria-label="Fechar Aparência" title="Fechar Aparência"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 6-6 6 6 6"/></svg></button></div>
    <div class="aparencia-vistas" role="group" aria-label="Personalizar aparência">
      <button type="button" data-vista-aparencia="cores" aria-controls="aparencia-cores" aria-pressed="true">Cores</button>
      <button type="button" data-vista-aparencia="fundos" aria-controls="aparencia-fundos" aria-pressed="false">Fundos</button>
    </div>
    <section id="aparencia-fundos" hidden></section>
    <section id="aparencia-cores">
    <p class="aparencia-editor-intro">Ao trocar de template, o tema da instituição é ativado. Depois, escolha outro tema ou personalize as cores.</p>
    <label class="aparencia-editor-rotulo" for="aparencia-editor-tema">Tema da interface</label><select id="aparencia-editor-tema"><option value="personalizado" disabled>Personalizado</option></select>
    <div class="aparencia-editor-galeria" aria-label="Prévias dos temas"></div>
    <p class="aparencia-editor-fontes">A aparência da interface não altera a formatação das folhas.</p>
    <details class="aparencia-editor-ajustes" open><summary>Ajustar cores</summary><div class="aparencia-editor-cores"></div></details><div class="aparencia-editor-raios"></div>
    <div class="aparencia-editor-acoes"><button type="button" data-aparencia="desfazer">Desfazer alteração</button><button type="button" data-aparencia="json">Exportar paleta JSON</button><button type="button" data-aparencia="css">Exportar cores CSS</button><button type="button" data-aparencia="importar">Importar paleta JSON</button><button type="button" data-aparencia="restaurar">Restaurar cores e cantos</button></div>
    <input class="aparencia-editor-arquivo" type="file" accept="application/json,.json" hidden><p class="aparencia-editor-status" role="status" aria-live="polite"></p></section>`;
  const incorporado = pai.id === 'aba-aparencia';
  if (incorporado) { painel.classList.add('aparencia-editor-incorporada'); painel.hidden = false; }
  pai.append(painel);
  const el = <T extends HTMLElement>(seletor: string): T => {
    const node = painel.querySelector<T>(seletor); if (!node) throw new Error(`Aparência: elemento ${seletor} não encontrado.`); return node;
  };
  montarFundos(painel, signal);
  const seletor = el<HTMLSelectElement>('#aparencia-editor-tema'), galeria = el<HTMLDivElement>('#aparencia-cores .aparencia-editor-galeria');
  const cores = el<HTMLDivElement>('.aparencia-editor-cores'), status = el<HTMLParagraphElement>('#aparencia-cores .aparencia-editor-status');
  const arquivo = el<HTMLInputElement>('.aparencia-editor-arquivo'), desfazer = el<HTMLButtonElement>('[data-aparencia="desfazer"]');
  const controles = new Map<ChaveCor, { cor: HTMLInputElement; hex: HTMLInputElement }>();
  const controlesRaio = new Map<'cardRadius' | 'pageRadius', { input: HTMLInputElement; output: HTMLOutputElement }>();
  const miniaturas = new Map<string, HTMLButtonElement>();
  for (const tema of TEMAS_EDITOR) {
    const option = document.createElement('option'); option.value = tema.id; option.textContent = tema.nome; seletor.append(option);
    const button = document.createElement('button'); button.type = 'button'; button.className = 'aparencia-editor-tema'; button.dataset.tema = tema.id; button.setAttribute('aria-label', `Aplicar tema ${tema.nome}`);
    button.innerHTML = '<span class="aparencia-editor-mini" aria-hidden="true"><span class="aparencia-editor-mini-topo"></span><span class="aparencia-editor-mini-ribbon"><i></i><i></i><i></i></span><span class="aparencia-editor-mini-papel"></span></span><span class="aparencia-editor-tema-nome"></span><span class="aparencia-editor-amostras" aria-hidden="true"></span>';
    button.style.setProperty('--mini-fundo', tema.colors.canvas); button.style.setProperty('--mini-barra', tema.colors.title); button.style.setProperty('--mini-acento', tema.colors.accent);
    button.querySelector<HTMLElement>('.aparencia-editor-tema-nome')!.textContent = tema.nome;
    for (const color of [tema.colors.canvas, tema.colors.accent, tema.colors.selected, tema.colors.ribbon]) { const swatch = document.createElement('i'); swatch.style.backgroundColor = color; button.querySelector('.aparencia-editor-amostras')!.append(swatch); }
    button.addEventListener('click', () => aplicarTema(tema.id), { signal });
    galeria.append(button); miniaturas.set(tema.id, button);
  }
  for (const key of CHAVES_CORES) {
    const row = document.createElement('div'); row.className = 'aparencia-editor-cor'; const label = document.createElement('label'); label.htmlFor = `aparencia-cor-${key}`; label.textContent = NOMES_CORES[key];
    const cor = document.createElement('input'); cor.type = 'color'; cor.id = label.htmlFor; cor.setAttribute('aria-label', NOMES_CORES[key]);
    const hex = document.createElement('input'); hex.type = 'text'; hex.maxLength = 7; hex.spellcheck = false; hex.setAttribute('aria-label', `Código hexadecimal: ${NOMES_CORES[key]}`);
    cor.addEventListener('input', () => alterarCor(key, cor.value), { signal });
    for (const input of [cor, hex]) { input.addEventListener('blur', () => { edicaoAtiva = null; }, { signal }); input.addEventListener('change', () => { edicaoAtiva = null; }, { signal }); }
    hex.addEventListener('input', () => { if (corValida(hex.value)) alterarCor(key, hex.value); }, { signal });
    hex.addEventListener('change', () => { const valido = corValida(hex.value); hex.setAttribute('aria-invalid', String(!valido)); if (valido) alterarCor(key, hex.value); else avisar('Use # seguido de seis caracteres, por exemplo #5267D8.', true); }, { signal });
    row.append(label, cor, hex); cores.append(row); controles.set(key, { cor, hex });
  }
  for (const [key, nome] of [['cardRadius', 'Arredondamento dos cartões'], ['pageRadius', 'Arredondamento das páginas']] as const) {
    const row = document.createElement('div'); row.className = 'aparencia-editor-raio'; const label = document.createElement('label'); label.htmlFor = `aparencia-${key}`; label.textContent = nome;
    const output = document.createElement('output'); output.htmlFor = label.htmlFor; const input = document.createElement('input'); input.type = 'range'; input.min = '0'; input.max = '16'; input.step = '1'; input.id = label.htmlFor;
    const hint = document.createElement('p'); hint.textContent = key === 'pageRadius' ? '0 px deixa os cantos retos. A impressão mantém o formato original do papel.' : '0 px deixa os cantos retos.';
    input.addEventListener('input', () => { const valor = Number(input.value); if (estado[key] === valor) return; lembrar(key); estado = { ...estado, [key]: valor }; aplicar(); }, { signal });
    input.addEventListener('change', () => { edicaoAtiva = null; }, { signal });
    input.addEventListener('blur', () => { edicaoAtiva = null; }, { signal });
    label.append(output); row.append(label, input, hint); el('.aparencia-editor-raios').append(row); controlesRaio.set(key, { input, output });
  }
  function avisar(mensagem: string, erro = false): void { status.textContent = mensagem; status.classList.toggle('aparencia-editor-status-erro', erro); }
  function lembrar(grupo?: string): void { if (grupo && grupo === edicaoAtiva) return; edicaoAtiva = grupo ?? null; historico.push({ ...estado, colors: { ...estado.colors } }); if (historico.length > 60) historico.shift(); }
  function aplicar(salvar = true): void {
    for (const key of CHAVES_CORES) raiz.style.setProperty(TOKENS_CORES[key], estado.colors[key]);
    raiz.style.setProperty('--editor-raio-cards', `${estado.cardRadius}px`); raiz.style.setProperty('--editor-raio-paginas', `${estado.pageRadius}px`);
    const tema = temaDoPerfil(raiz.dataset.perfilDocumento);
    raiz.dataset.temaInstitucional = tema.id;
    const escolhido = temaDaPaleta(estado.colors);
    seletor.value = escolhido ?? 'personalizado';
    miniaturas.forEach((preview, id) => preview.setAttribute('aria-pressed', String(id === escolhido)));
    controles.forEach((inputs, key) => { inputs.cor.value = estado.colors[key]; if (document.activeElement !== inputs.hex) { inputs.hex.value = estado.colors[key].toUpperCase(); inputs.hex.removeAttribute('aria-invalid'); } });
    controlesRaio.forEach((control, key) => { control.input.value = String(estado[key]); control.output.value = `${estado[key]} px`; }); desfazer.disabled = historico.length === 0;
    if (salvar) { try { localStorage.setItem(CHAVE_APARENCIA, serializarAparenciaLocal(estado)); avisar('Aparência salva neste navegador.'); } catch { avisar('Prévia aplicada. O navegador não permitiu salvar as preferências.'); } }
    document.dispatchEvent(new CustomEvent('meutemplate:aparencia-alterada', { detail: { ...estado, colors: { ...estado.colors } } }));
  }
  function alterarCor(key: ChaveCor, valor: string): void { if (!corValida(valor) || estado.colors[key] === valor.toLowerCase()) return; lembrar(key); estado = { ...estado, colors: { ...estado.colors, [key]: valor.toLowerCase() } }; preferenciaExplicita(); aplicar(); }

  function aplicarTema(id: string): void {
    const tema = TEMAS_EDITOR.find(item => item.id === id);
    if (!tema) return;
    lembrar(); estado = { ...estado, colors: { ...tema.colors } };
    preferenciaExplicita(); aplicar();
  }
  function baixar(nome: string, conteudo: string, tipo: string): void { const url = URL.createObjectURL(new Blob([conteudo], { type: tipo })); const link = document.createElement('a'); link.href = url; link.download = nome; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
  function aberto(): boolean {
    return incorporado ? !pai!.hidden && raiz.dataset.painelEsq !== 'recolhido' : !painel.hidden;
  }
  function sincronizarVisibilidade(): void {
    if (aberto()) raiz.setAttribute('data-aparencia-aberta', 'sim');
    else raiz.removeAttribute('data-aparencia-aberta');
  }
  function abrir(): void {
    focoAnterior = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (incorporado) {
      if (!aberto()) document.getElementById('tab-aparencia')?.click();
    } else painel.hidden = false;
    sincronizarVisibilidade();
    const botaoFechar = el<HTMLButtonElement>('[data-aparencia="fechar"]');
    (botaoFechar.getClientRects().length ? botaoFechar : el<HTMLElement>('.aparencia-editor-topo h2')).focus();
  }
  function fechar(): void {
    if (incorporado) {
      if (aberto()) document.getElementById('recolher-painel-esq')?.click();
    } else painel.hidden = true;
    sincronizarVisibilidade();
    if (focoAnterior?.isConnected) focoAnterior.focus();
  }
  const visibilidade = new MutationObserver(sincronizarVisibilidade);
  if (incorporado) {
    visibilidade.observe(pai, { attributes: true, attributeFilter: ['hidden'] });
    visibilidade.observe(raiz, { attributes: true, attributeFilter: ['data-painel-esq'] });
    sincronizarVisibilidade();
  }
  seletor.addEventListener('change', () => aplicarTema(seletor.value), { signal });
  painel.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar(); } }, { signal });
  painel.addEventListener('click', e => {
    const action = (e.target instanceof Element ? e.target.closest<HTMLElement>('[data-aparencia]') : null)?.dataset.aparencia;
    if (action === 'fechar') fechar();
    if (action === 'desfazer') { edicaoAtiva = null; const anterior = historico.pop(); if (anterior) { estado = anterior; preferenciaExplicita(); aplicar(); } }
    if (action === 'restaurar') { lembrar(); estado = aparenciaDoPerfil(aparenciaPadrao(), raiz.dataset.perfilDocumento); preferenciaExplicita(); aplicar(); }
    if (action === 'json') baixar('meutemplate-aparencia.json', JSON.stringify(estado, null, 2), 'application/json');
    if (action === 'css') baixar('meutemplate-aparencia.css', cssDaAparencia(estado), 'text/css');
    if (action === 'importar') arquivo.click();
  }, { signal });
  arquivo.addEventListener('change', async () => {
    const file = arquivo.files?.[0]; if (!file) return;
    try { if (file.size > 100_000) throw new Error('O arquivo é grande demais. Importe uma paleta JSON de até 100 KB.'); const proxima = importarAparencia(await file.text(), estado); if (destruido) return; lembrar(); estado = proxima; preferenciaExplicita(); aplicar(); avisar('Paleta importada e salva neste navegador.'); }
    catch (erro) { if (!destruido) avisar(erro instanceof SyntaxError ? 'JSON inválido. Escolha um arquivo exportado em Aparência.' : erro instanceof Error ? erro.message : 'Não foi possível importar a paleta.', true); }
    arquivo.value = '';
  }, { signal });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && aberto()) { e.preventDefault(); fechar(); } }, { signal });
  document.addEventListener('meutemplate:aparencia-abrir', abrir, { signal }); document.addEventListener('meutemplate:aparencia-fechar', fechar, { signal });
  const observarTema = new MutationObserver(() => {
    const atual = raiz.getAttribute('data-tema') ?? 'claro';
    if (atual === ultimoTema) return;
    ultimoTema = atual;
    if (atual === 'escuro') {
      coresClaras = { ...estado.colors }; guardarCoresClaras();
      estado = { ...estado, colors: coresEscurasDoTema(TEMAS_EDITOR.find(t => t.id === temaDaPaleta(coresClaras)) ?? temaDoPerfil(raiz.dataset.perfilDocumento)) };
    } else estado = { ...estado, colors: { ...coresClaras } };
    aplicar();
  });
  observarTema.observe(raiz, { attributes: true, attributeFilter: ['data-tema'] });
  function acompanharPerfil(): void {
    const perfil = raiz.dataset.perfilDocumento;
    if (!perfil) return;
    const base = ultimoTema === 'escuro' ? { ...estado, colors: coresClaras } : estado;
    const proxima = aparenciaDoPerfil(base, perfil);
    if (proxima === base) return;
    estado = proxima;
    coresClaras = { ...estado.colors }; guardarCoresClaras();
    if (raiz.getAttribute('data-tema') === 'escuro') {
      estado = { ...estado, colors: coresEscurasDoTema(TEMAS_EDITOR.find(t => t.id === temaDaPaleta(coresClaras)) ?? TEMAS_EDITOR[0]) };
    }
    historico.length = 0;
    aplicar();
  }
  const observarPerfil = new MutationObserver(acompanharPerfil);
  observarPerfil.observe(raiz, { attributes: true, attributeFilter: ['data-perfil-documento'] });
  acompanharPerfil();
  aplicar(false); avisar('Escolha um tema ou personalize as cores.');
  const api: PainelAparenciaEditor = { elemento: painel, abrir, fechar, alternar: () => aberto() ? fechar() : abrir(), destruir: () => { destruido = true; abort.abort(); observarTema.disconnect(); observarPerfil.disconnect(); visibilidade.disconnect(); painel.remove(); raiz.removeAttribute('data-aparencia-aberta'); painelMontado = null; } };
  painelMontado = api; return api;
}
