// Valores persistidos separados do nome, sem alterar textos de projetos antigos.
export const TITULACOES_ORIENTADOR = [
  { valor: '', label: 'Sem titulação automática', masculino: '', feminino: '' },
  { valor: 'professor', label: 'Professor / Professora', masculino: 'Prof.', feminino: 'Profa.' },
  { valor: 'especialista', label: 'Especialista', masculino: 'Prof. Esp.', feminino: 'Profa. Esp.' },
  { valor: 'mestre', label: 'Mestrado', masculino: 'Prof. Me.', feminino: 'Profa. Ma.' },
  { valor: 'doutor', label: 'Doutorado', masculino: 'Prof. Dr.', feminino: 'Profa. Dra.' },
];

export function apresentacaoOrientador(dados: {
  orientacaoPessoa?: string;
  orientadorGenero?: string;
  coorientadorGenero?: string;
  orientadorTitulacao?: string;
  coorientadorTitulacao?: string;
} = {}) {
  const genero = dados.orientacaoPessoa === 'coorientador'
    ? (dados.coorientadorGenero === 'feminino' ? 'feminino' : 'masculino')
    : (dados.orientadorGenero === 'feminino' ? 'feminino' : 'masculino');
  const titulo = TITULACOES_ORIENTADOR.find(t => t.valor === (dados.orientacaoPessoa === 'coorientador' ? dados.coorientadorTitulacao : dados.orientadorTitulacao));
  const pessoa = genero === 'feminino' ? 'feminino' : 'masculino';
  const sujeito = dados.orientacaoPessoa === 'coorientador' ? 'coorientador' : 'orientador';
  const prefixo = sujeito === 'coorientador' ? (pessoa === 'feminino' ? 'Co-orientadora' : 'Co-orientador') : (pessoa === 'feminino' ? 'Orientadora' : 'Orientador');
  const tituloPessoa = titulo?.[pessoa] || '';
  return { papel: prefixo, titulo: tituloPessoa, nomeCampo: sujeito, rotulo: sujeito === 'coorientador' ? 'Co-orientador(a)' : prefixo };
}
