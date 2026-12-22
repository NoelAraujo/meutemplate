// filepath: web/src/ui/inspetor-mapa-usp.mts
// Mapa das páginas da USP IFSC (bloco `pretextuais-usp-ifsc`).
// Enquanto `ativo` for false, o inspetor usa o formulário antigo deste perfil.
import type { MapaDoPerfil } from './inspetor-mapas.mts';

export const mapaUsp: MapaDoPerfil = {
  perfis: ['usp-ifsc', 'usp-ifsc-en'],
  ativo: false,
  html: () => '',
};
