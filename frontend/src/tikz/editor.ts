import { TikzEngine } from './engine.ts';
import { prepareTikz } from './preprocess.mts';
import { EXAMPLES } from './examples.mts';

const engine = new TikzEngine();

/** Rasteriza o SVG para que a figura também entre no PDF e no pacote LaTeX. */
export async function pngDoTikz(svg: SVGSVGElement): Promise<File> {
  const copia = svg.cloneNode(true) as SVGSVGElement;
  copia.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  // SVGs usados como imagem não herdam as fontes da página.
  const css = await fetch('https://tikzjax.com/v1/fonts.css');
  if (!css.ok) throw new Error('Não foi possível carregar as fontes do TikZ.');
  let fontes = (await css.text()).split('\n').filter(linha => {
    const familia = linha.match(/font-family:\s*([^;]+);/)?.[1];
    return familia && copia.outerHTML.includes(familia);
  }).join('\n');
  const urls = [...new Set([...fontes.matchAll(/url\(['"]?([^)'"\s]+)['"]?\)/g)].map(m => m[1]))];
  for (const url of urls) {
    const resposta = await fetch(new URL(url, 'https://tikzjax.com/v1/fonts.css'));
    if (!resposta.ok) throw new Error('Não foi possível carregar uma fonte do TikZ.');
    const blob = await resposta.blob();
    const data = await new Promise<string>((resolve, reject) => {
      const leitor = new FileReader();
      leitor.onload = () => resolve(String(leitor.result));
      leitor.onerror = () => reject(new Error('Falha ao ler fonte do TikZ.'));
      leitor.readAsDataURL(blob);
    });
    fontes = fontes.split(url).join(data);
  }
  const estilo = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  estilo.textContent = fontes;
  copia.prepend(estilo);
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copia)], { type: 'image/svg+xml' }));
  try {
    const imagem = new Image();
    imagem.src = url;
    await imagem.decode();
    const canvas = document.createElement('canvas');
    const escala = Math.min(300 / 96, 8192 / Math.max(imagem.naturalWidth, imagem.naturalHeight));
    canvas.width = Math.max(1, Math.ceil(imagem.naturalWidth * escala));
    canvas.height = Math.max(1, Math.ceil(imagem.naturalHeight * escala));
    const contexto = canvas.getContext('2d');
    if (!contexto) throw new Error('Não foi possível gerar a imagem.');
    contexto.drawImage(imagem, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('Falha ao gerar PNG.')), 'image/png'));
    return new File([blob], 'figura-tikz.png', { type: 'image/png' });
  } finally { URL.revokeObjectURL(url); }
}

/**
 * Compila o código e devolve o PNG, sem janela. Usa o mesmo motor do editor:
 * dois motores disputariam o `window.__tikzRun` que o TikZJax instala.
 */
export async function compilarTikzParaPng(codigo: string): Promise<File> {
  const figura = await engine.render(prepareTikz(codigo));
  const svg = figura.querySelector('svg');
  if (!svg) throw new Error('A compilação não gerou uma imagem SVG.');
  return pngDoTikz(svg);
}

export function abrirEditorTikz({ codigo = '', inserir }: {
  codigo?: string;
  inserir: (arquivo: File, codigo: string) => Promise<void> | void;
}): void {
  const dialogo = document.createElement('dialog');
  dialogo.style.cssText = 'width:min(900px,90vw);max-height:90vh;overflow:auto;padding:24px;border-radius:12px';
  dialogo.innerHTML = `<h2>Imagem TikZ</h2>
    <p>Cole o código com \\begin{tikzpicture} e \\end{tikzpicture}. Ctrl+Enter compila.</p>
    <label>Exemplo <select data-exemplo><option value="">Escolher…</option></select></label>
    <label style="display:block;margin-top:12px">Código TikZ
      <textarea data-codigo spellcheck="false" rows="12" style="display:block;width:100%;font-family:monospace"></textarea></label>
    <p><button type="button" data-compilar>Compilar</button> <button type="button" data-inserir disabled>Inserir imagem</button>
    <button type="button" data-fechar>Fechar</button></p>
    <p role="status" aria-live="polite" data-status>Pronto para compilar. O primeiro carregamento pode demorar.</p>
    <div data-previa style="overflow:auto;max-height:40vh;background:white;color:black;padding:16px"></div>`;
  const texto = dialogo.querySelector<HTMLTextAreaElement>('[data-codigo]')!;
  const exemplos = dialogo.querySelector<HTMLSelectElement>('[data-exemplo]')!;
  for (const chave of Object.keys(EXAMPLES)) exemplos.add(new Option(chave, chave));
  texto.value = codigo || EXAMPLES.circle;
  const previa = dialogo.querySelector<HTMLElement>('[data-previa]')!;
  const status = dialogo.querySelector<HTMLElement>('[data-status]')!;
  const compilar = dialogo.querySelector<HTMLButtonElement>('[data-compilar]')!;
  const botaoInserir = dialogo.querySelector<HTMLButtonElement>('[data-inserir]')!;
  let compilado = '';
  let ocupado = false;
  function invalidar() { botaoInserir.disabled = true; }
  async function executar() {
    if (ocupado || !texto.value.trim()) return;
    ocupado = true;
    compilar.disabled = true;
    invalidar();
    const fonte = texto.value;
    status.textContent = 'Compilando TikZ…';
    try {
      const figura = await engine.render(prepareTikz(fonte));
      if (!dialogo.isConnected) return;
      if (!figura?.querySelector('svg')) throw new Error('A compilação não gerou uma imagem SVG.');
      previa.replaceChildren(figura);
      compilado = fonte;
      botaoInserir.disabled = texto.value !== compilado;
      status.textContent = 'Imagem compilada. Clique em Inserir imagem para usá-la no documento.';
    } catch (erro) { status.textContent = `Falha ao compilar: ${erro instanceof Error ? erro.message : String(erro)}`; }
    finally { ocupado = false; compilar.disabled = false; }
  }
  compilar.onclick = executar;
  texto.oninput = invalidar;
  texto.onkeydown = e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); void executar(); } };
  exemplos.onchange = () => {
    const exemplo = EXAMPLES[exemplos.value as keyof typeof EXAMPLES];
    if (exemplo) { texto.value = exemplo; invalidar(); }
  };
  botaoInserir.onclick = async () => {
    const svg = previa.querySelector('svg');
    if (!svg || texto.value !== compilado || ocupado) return;
    ocupado = true;
    botaoInserir.disabled = compilar.disabled = true;
    texto.disabled = exemplos.disabled = true;
    status.textContent = 'Inserindo imagem…';
    try {
      await inserir(await pngDoTikz(svg), compilado);
      dialogo.close();
    } catch (erro) {
      status.textContent = `Falha ao inserir: ${erro instanceof Error ? erro.message : String(erro)}`;
    } finally {
      ocupado = false;
      botaoInserir.disabled = compilar.disabled = false;
      texto.disabled = exemplos.disabled = false;
    }
  };
  dialogo.querySelector<HTMLButtonElement>('[data-fechar]')!.onclick = () => dialogo.close();
  dialogo.onclose = () => dialogo.remove();
  document.body.appendChild(dialogo);
  dialogo.showModal();
  texto.focus();
}
