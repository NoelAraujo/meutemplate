// filepath: web/src/ui/inspetor-mapa-unip.mts
// Mapa das páginas da UNIP (bloco `pretextuais-unip`).
// Enquanto `ativo` for false, o inspetor usa o formulário antigo deste perfil.
import type { MapaDoPerfil } from './inspetor-mapas.mts';

export const mapaUnip: MapaDoPerfil = {
  perfis: ['tcc-unip'],
  ativo: false,
  html: () => '',
};
