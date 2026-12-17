/** Monta os ZIPs dos testes em memória. */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { crc32, deflateRawSync } from 'node:zlib';

/** ZIP com as entradas dadas; `arquivos` é um objeto nome → conteúdo. */
export function criarZip(arquivos, { comprimir = false } = {}) {
  const locais = [];
  const centrais = [];
  let offset = 0;
  for (const [nome, conteudo] of Object.entries(arquivos)) {
    const bruto = Buffer.from(conteudo);
    const dados = comprimir ? deflateRawSync(bruto) : bruto;
    const nomeBuf = Buffer.from(nome);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x800, 6);
    local.writeUInt16LE(comprimir ? 8 : 0, 8);
    local.writeUInt32LE(crc32(bruto), 14);
    local.writeUInt32LE(dados.length, 18);
    local.writeUInt32LE(bruto.length, 22);
    local.writeUInt16LE(nomeBuf.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x800, 8);
    central.writeUInt16LE(comprimir ? 8 : 0, 10);
    central.writeUInt32LE(crc32(bruto), 16);
    central.writeUInt32LE(dados.length, 20);
    central.writeUInt32LE(bruto.length, 24);
    central.writeUInt16LE(nomeBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    locais.push(local, nomeBuf, dados);
    centrais.push(central, nomeBuf);
    offset += 30 + nomeBuf.length + dados.length;
  }
  const diretorio = Buffer.concat(centrais);
  const fim = Buffer.alloc(22);
  fim.writeUInt32LE(0x06054b50, 0);
  fim.writeUInt16LE(Object.keys(arquivos).length, 8);
  fim.writeUInt16LE(Object.keys(arquivos).length, 10);
  fim.writeUInt32LE(diretorio.length, 12);
  fim.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...locais, diretorio, fim]));
}

/** Compacta um projeto do corpus, com caminhos relativos à pasta dele. */
export function zipDoCorpus(projeto) {
  const pasta = join(import.meta.dirname, projeto);
  const arquivos = readdirSync(pasta, { recursive: true, withFileTypes: true }).filter((entrada) => entrada.isFile())
    .map((entrada) => join(entrada.parentPath, entrada.name));
  return criarZip(Object.fromEntries(arquivos.map((arquivo) =>
    [relative(pasta, arquivo).replaceAll('\\', '/'), readFileSync(arquivo)])), { comprimir: true });
}
