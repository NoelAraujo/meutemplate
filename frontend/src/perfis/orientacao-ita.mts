export type GeneroOrientacao = 'masculino' | 'feminino';
export type PessoaOrientacao = 'orientador' | 'coorientador';
export type ValorTitulacaoOrientador = '' | 'professor' | 'especialista' | 'mestre' | 'doutor';

export interface TitulacaoOrientador {
  readonly valor: ValorTitulacaoOrientador;
  readonly label: string;
  readonly masculino: string;
  readonly feminino: string;
}

export interface DadosOrientacaoIta {
  orientacaoPessoa?: PessoaOrientacao;
  orientadorGenero?: GeneroOrientacao;
  coorientadorGenero?: GeneroOrientacao;
  orientadorTitulacao?: string;
  coorientadorTitulacao?: string;
  /** Palavra própria do autor para o papel; vazio = a do editor. */
  orientadorVinculo?: string;
  coorientadorVinculo?: string;
}

export interface ApresentacaoOrientador {
  /** O padrão do editor, ou a palavra que o autor escolheu (ex.: "Coorientadora"). */
  papel: string;
  titulo: string;
  nomeCampo: PessoaOrientacao;
  rotulo: string;
}

// Valores persistidos separados do nome, sem alterar textos de projetos antigos.
export const TITULACOES_ORIENTADOR: readonly TitulacaoOrientador[] = [
  { valor: '', label: 'Sem titulação automática', masculino: '', feminino: '' },
  { valor: 'professor', label: 'Professor / Professora', masculino: 'Prof.', feminino: 'Profa.' },
  { valor: 'especialista', label: 'Especialista', masculino: 'Prof. Esp.', feminino: 'Profa. Esp.' },
  { valor: 'mestre', label: 'Mestrado', masculino: 'Prof. Me.', feminino: 'Profa. Ma.' },
  { valor: 'doutor', label: 'Doutorado', masculino: 'Prof. Dr.', feminino: 'Profa. Dra.' },
];

export function apresentacaoOrientador(dados: DadosOrientacaoIta = {}): ApresentacaoOrientador {
  const genero = dados.orientacaoPessoa === 'coorientador'
    ? (dados.coorientadorGenero === 'feminino' ? 'feminino' : 'masculino')
    : (dados.orientadorGenero === 'feminino' ? 'feminino' : 'masculino');
  const valorTitulacao = dados.orientacaoPessoa === 'coorientador'
    ? dados.coorientadorTitulacao
    : dados.orientadorTitulacao;
  const titulo = TITULACOES_ORIENTADOR.find(t => t.valor === valorTitulacao);
  const pessoa = genero === 'feminino' ? 'feminino' : 'masculino';
  const sujeito = dados.orientacaoPessoa === 'coorientador' ? 'coorientador' : 'orientador';
  const prefixo = sujeito === 'coorientador' ? (pessoa === 'feminino' ? 'Co-orientadora' : 'Co-orientador') : (pessoa === 'feminino' ? 'Orientadora' : 'Orientador');
  const tituloPessoa = titulo?.[pessoa] || '';
  const proprio = String((sujeito === 'coorientador' ? dados.coorientadorVinculo : dados.orientadorVinculo) ?? '').trim();
  return { papel: proprio || prefixo, titulo: tituloPessoa, nomeCampo: sujeito, rotulo: sujeito === 'coorientador' ? 'Co-orientador(a)' : (proprio || prefixo) };
}
