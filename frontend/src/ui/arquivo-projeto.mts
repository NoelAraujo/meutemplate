// O projeto num arquivo só (`.meutemplate`): um ZIP com o `projeto.ndjson` e as
// imagens que ele cita, para mandar a outra pessoa ou levar a outro computador.
// Sem DOM: quem chama lê e grava as imagens onde o projeto mora.
import { zipSync, strToU8, strFromU8, type Zippable } from 'fflate';
import { extrairArquivosZip, LIMITES_ZIP } from '../latex/zip.mts';
import { ARQUIVO_PROJETO, PASTA_IMAGENS, imagensCitadas } from './armazem.mts';

export const EXTENSAO_PROJETO = '.meutemplate';
export const EH_ARQUIVO_DE_PROJETO = /\.meutemplate$/iu;

const NOME_SEGURO = /^[A-Za-z0-9][A-Za-z0-9._-]*$/u;

/** `faltando`: imagens citadas que não foram encontradas e ficaram de fora. */
export async function empacotarProjeto(
  texto: string, lerImagem: (nome: string) => Promise<Uint8Array | null>,
): Promise<{ bytes: Uint8Array; faltando: string[] }> {
  const arquivos: Zippable = { [ARQUIVO_PROJETO]: [strToU8(texto), { level: 6 }] };
  const faltando: string[] = [];
  for (const nome of imagensCitadas(texto)) {
    // A citação no fim de uma frase leva o ponto junto.
    const limpo = nome.replace(/\.+$/u, '');
    const dados = await lerImagem(limpo);
    // Foto já é comprimida: entra como está.
    if (dados?.byteLength) arquivos[`${PASTA_IMAGENS}/${limpo}`] = [dados, { level: 0 }];
    else faltando.push(limpo);
  }
  const bytes = zipSync(arquivos);
  if (bytes.byteLength > LIMITES_ZIP.maxZipBytes) {
    throw new Error('O projeto passa de 256 MB e não caberia num arquivo que o editor consiga abrir.');
  }
  return { bytes, faltando };
}

export async function abrirPacote(bytes: Uint8Array): Promise<{ texto: string; imagens: Map<string, Uint8Array> }> {
  const arquivos = await extrairArquivosZip(bytes);
  const projeto = arquivos.get(ARQUIVO_PROJETO);
  if (!projeto) throw new Error(`Este arquivo não é um projeto do MeuTemplate (falta o ${ARQUIVO_PROJETO}).`);
  const imagens = new Map<string, Uint8Array>();
  for (const [caminho, dados] of arquivos) {
    const [pasta, nome, ...resto] = caminho.split('/');
    if (pasta === PASTA_IMAGENS && nome && !resto.length && NOME_SEGURO.test(nome)) imagens.set(nome, dados);
  }
  return { texto: strFromU8(projeto), imagens };
}
