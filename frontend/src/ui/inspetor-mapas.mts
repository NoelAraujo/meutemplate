// filepath: web/src/ui/inspetor-mapas.mts
// Registro dos mapas das páginas por perfil. Perfil com mapa `ativo` troca o
// formulário antigo de pré-textuais pelo mapa e esconde as métricas soltas
// (resumo, siglas, símbolos), que passam a viver no mapa e nas subtelas.
import type { BlocoInspetor } from './inspetor-campos.mts';
import type { ContextoDosPretextuais } from './inspetor-pretextuais.mts';
import { mapaIta } from './inspetor-mapa-ita.mts';
import { mapaUnip } from './inspetor-mapa-unip.mts';
import { mapaUnifesp } from './inspetor-mapa-unifesp.mts';
import { mapaUsp } from './inspetor-mapa-usp.mts';

export interface MapaDoPerfil {
  perfis: readonly string[];
  ativo: boolean;
  html(b: BlocoInspetor, contexto: ContextoDosPretextuais): string;
}

const MAPAS: readonly MapaDoPerfil[] = [mapaIta, mapaUnip, mapaUnifesp, mapaUsp];

export function mapaDoPerfil(perfil: string): MapaDoPerfil | null {
  return MAPAS.find((m) => m.ativo && m.perfis.includes(perfil)) ?? null;
}
