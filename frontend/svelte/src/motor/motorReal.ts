/**
 * Acesso compartilhado ao motor Vanilla real.
 *
 * O `state.js` do editor é um módulo-singleton: qualquer instância de
 * `MotorVanillaAdapter` enxerga o mesmo `st.doc`. Este módulo devolve sempre a
 * mesma instância do adaptador para que serviços (persistência, exportação)
 * conversem com o mesmo documento, montado ou não num container.
 *
 * O import é dinâmico: o motor (~900 KB com CSS e blocos) só entra no bundle
 * quando alguém realmente o pede.
 */
let motor = null;
let promessa: Promise<import('./adapterVanilla.ts').MotorVanillaAdapter> | null = null;

export function obterMotor(): Promise<import('./adapterVanilla.ts').MotorVanillaAdapter> {
  if (!promessa) {
    promessa = import('./adapterVanilla.ts').then(({ MotorVanillaAdapter }) => {
      motor = new MotorVanillaAdapter();
      return motor;
    });
  }
  return promessa;
}
