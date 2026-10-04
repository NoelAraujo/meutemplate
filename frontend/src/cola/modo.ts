// filepath: web/src/cola/modo.ts
// Modo global de escrita. A interface liga-o ao entrar numa sala e desliga-o
// ao sair; persistência no servidor e desfazer por snapshot consultam o mesmo
// sinal para não divergir em relação ao modo da tela.

let colaborativo = false;

export const noModoColaborativo = (): boolean => colaborativo;

export function definirModoColaborativo(ativo: unknown): boolean {
    colaborativo = !!ativo;
    return colaborativo;
}
