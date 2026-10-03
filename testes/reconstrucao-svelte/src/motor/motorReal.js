/**
 * Acesso compartilhado ao motor Vanilla real.
 *
 * O `state.js` do editor é um módulo-singleton: qualquer instância de
 * `MotorVanillaAdapter` enxerga o mesmo `st.doc`. Este módulo devolve sempre a
 * mesma instância do adaptador para que serviços (persistência, exportação)
 * e componentes (EditorFolhaReal) conversem com o mesmo documento, montado ou
 * não num container.
 *
 * O import é dinâmico: o motor (~900 KB com CSS e blocos) só entra no bundle
 * quando alguém realmente o pede.
 */
let motor = null;
let promessa = null;

export function obterMotor() {
  if (!promessa) {
    promessa = import('./adapterVanilla.js').then(({ MotorVanillaAdapter }) => {
      motor = new MotorVanillaAdapter();
      return motor;
    });
  }
  return promessa;
}
