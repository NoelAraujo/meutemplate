// filepath: web/src/ui/inspetor-mapa-unifesp.mts
// Mapa das páginas da Tese UNIFESP (bloco `pretextuais-unifesp`).
// Enquanto `ativo` for false, o inspetor usa o formulário antigo deste perfil.
import type { MapaDoPerfil } from './inspetor-mapas.mts';

export const mapaUnifesp: MapaDoPerfil = {
  perfis: ['tese-unifesp'],
  ativo: false,
  html: () => '',
};
