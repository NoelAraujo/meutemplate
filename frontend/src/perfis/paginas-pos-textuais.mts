/**
 * O gerador dos apêndices e anexos de cada perfil. A lista da Estrutura e o `.tex` perguntam
 * aqui, para os dois mostrarem os mesmos elementos, na mesma ordem.
 */
import { gerarPaginasPosTextuaisIta } from './pretextuais-ita.mts';
import { gerarPaginasPosTextuaisUnip } from './pretextuais-unip.mts';
import { gerarPaginasPosTextuaisUnifesp } from './pretextuais-tese-unifesp.mts';
import { gerarPaginasPosTextuaisUspIfsc } from './pretextuais-usp-ifsc.mts';

/** O que os geradores têm em comum: um apêndice ou anexo, com o grupo que reúne os blocos dele. */
export interface ElementoPosTextual {
  id: string;
  grupo: string;
  tipoElemento: 'apendice' | 'anexo';
  titulo: string;
  textoTitulo: string;
  texto: string;
  blocoId: string;
  /** `true` no primeiro de cada tipo, que mora no bloco pré-textual. */
  tituloDireto: boolean;
  [campo: string]: unknown;
}

type Gerador = (opcoes: {
  id: string; dados: Record<string, unknown>; blocos: readonly unknown[]; incluirDesativados?: boolean;
}) => ElementoPosTextual[];

const GERADORES = {
  'tcc-unip': gerarPaginasPosTextuaisUnip,
  'tg-ita': gerarPaginasPosTextuaisIta,
  'tese-ita': gerarPaginasPosTextuaisIta,
  'usp-ifsc': gerarPaginasPosTextuaisUspIfsc,
  'usp-ifsc-en': gerarPaginasPosTextuaisUspIfsc,
  'tese-unifesp': gerarPaginasPosTextuaisUnifesp,
} as unknown as Readonly<Record<string, Gerador | undefined>>;

export const geradorPosTextual = (perfil: unknown): Gerador | undefined => GERADORES[String(perfil ?? '')];
