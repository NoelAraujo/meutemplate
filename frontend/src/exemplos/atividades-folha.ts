// Exemplo de Atividades — folha de exercícios sobre o ciclo da água.
// Texto 100% original e dados didáticos; nenhuma imagem ou referência externa.
export interface BlocoExemploAtividade {
  id: string;
  tipo: string;
  coluna?: 'texto' | 'nota';
  dados: Record<string, unknown>;
}

export interface DocumentoExemploAtividades {
  blocks: BlocoExemploAtividade[];
  literal: false;
  nocite: false;
  estilo: { id: 'artbook'; versao: 1 };
  metadadosAcademicos: Record<string, unknown>;
}

/**
 * A folha de atividade tem UMA página por modelo, com lacunas no texto,
 * caixas de resposta e gabarito do professor (campo `resposta`).
 * O conteúdo de cada folha são os blocos comuns que vêm depois dela; `_area`
 * escolhe a área declarada pelo modelo.
 */
export function exemploAtividades(): DocumentoExemploAtividades {
  let sequencia = 0;
  const bloco = (tipo: string, dados: Record<string, unknown>): BlocoExemploAtividade => ({
    id: `atv-${String(++sequencia).padStart(2, '0')}`,
    tipo,
    dados,
  });
  const folha = (titulo: string, subtitulo: string, modelo: string, papel: string, densidade = 'normal') =>
    bloco('folha', { titulo, subtitulo, modelo, papel, densidade, cabecalho: true });
  const exercicio = (titulo: string, area: string) =>
    bloco('exercicio-titulo', { titulo, ...(area ? { _area: area } : {}) });
  const par = (texto: string, area: string, extra: Record<string, unknown> = {}) =>
    bloco('paragrafo', { texto, _papel: 'enunciado', ...(area ? { _area: area } : {}), ...extra });
  const resposta = (dados: Record<string, unknown>, area: string) =>
    bloco('espaco-resposta', { rotulo: 'Resposta', linhas: '3', estilo: 'linhas', ...dados, ...(area ? { _area: area } : {}) });

  const blocks: BlocoExemploAtividade[] = [
    // 1 · caixas: uma área única, com as lacunas no meio do texto.
    folha('Ciclo da água: mudanças de estado', 'Leia as frases e complete as lacunas.', 'caixas', 'branco'),
    exercicio('As mudanças de estado', 'a'),
    par('O calor do Sol faz a água líquida {{evaporar}} e passar para o estado gasoso. Esse vapor sobe, esfria e se condensa em pequenas {{gotículas}} que formam as nuvens.', 'a'),
    resposta({
      linhas: '3',
      rotuloFlutuante: true,
      papel: 'pautado',
      resposta: 'evaporar; gotículas',
    }, 'a'),
    par('Quando as gotículas das nuvens crescem e ficam pesadas, elas caem sobre a superfície. Esse retorno da água é a {{precipitação|letras|40}}.', 'a'),
    resposta({
      linhas: '2',
      estilo: 'caixa',
      papel: 'branco',
      resposta: 'precipitação',
    }, 'a'),

    // 2 · colunas: duas colunas independentes (a esquerda e b direita).
    folha('Evaporação e condensação', 'Responda nas duas colunas.', 'colunas', 'pautado', 'compacta'),
    exercicio('Complete a coluna esquerda', 'a'),
    par('A passagem da água do estado líquido para o gasoso chama-se {{evaporação|letras|40}}. Quando o vapor esfria, ocorre a {{condensação|letras|32}}.', 'a'),
    resposta({
      linhas: '3',
      alturaMm: 28,
      papel: 'pautado',
      resposta: 'evaporação; condensação',
    }, 'a'),
    exercicio('Explique na coluna direita', 'b'),
    par('Por que as nuvens não caem como uma peneira sobre a superfície? Escreva uma hipótese curta.', 'b'),
    resposta({
      linhas: '4',
      papel: 'pautado',
      resposta: 'As gotículas são muito pequenas e ficam sustentadas pelas correntes de ar; só caem quando crescem e formam gotas maiores.',
    }, 'b'),

    // 3 · leitura: texto à esquerda e atividades à direita.
    folha('O caminho da água pelo solo', 'Leia o texto e responda às questões.', 'leitura', 'branco'),
    par('A chuva que chega ao solo nem sempre corre para os rios. Parte dela se infiltra pelos poros da terra e abastece os lençóis subterrâneos; outra parte escorre pela superfície. A vegetação também devolve vapor à atmosfera pela transpiração das folhas.', 'a'),
    par('Esse vaivém entre solo, rios, plantas e atmosfera forma o {{ciclo da água|40}}.', 'a'),
    exercicio('Duas respostas lado a lado', 'b'),
    par('Dê um exemplo de água que se infiltra e outro de água que escorre pela superfície.', 'b'),
    resposta({
      rotulo: 'Infiltração',
      linhas: '3',
      rotuloFlutuante: true,
      lado: 'sim',
      rotuloLado: 'Escoamento',
      resposta: 'Lençol subterrâneo',
      respostaLado: 'Rio ou enxurrada',
    }, 'b'),

    // 4 · investigação: matriz 2×2 (hipótese, procedimento, registro, conclusão).
    folha('Investigando a chuva', 'Registre hipótese, procedimento, observação e conclusão.', 'investigacao', 'quadriculado', 'compacta'),
    par('Hipótese: se o vapor de água esfriar sobre uma superfície fria, ele formará {{gotículas}} de água líquida.', 'a'),
    par('Procedimento: coloque gelo em um copo e observe a parte externa depois de alguns minutos. Desenhe o que viu.', 'b'),
    resposta({
      rotulo: 'Desenho da montagem',
      linhas: '2',
      desenho: true,
      alturaMm: 35,
      resposta: 'Copo com gelo e gotículas na face externa.',
    }, 'b'),
    par('Registro: anote o que apareceu na parte de fora do copo.', 'c'),
    resposta({
      rotulo: 'Registro',
      linhas: '3',
      estilo: 'quadriculado',
      papel: 'quadriculado',
      resposta: 'Gotículas de água na superfície externa do copo.',
    }, 'c'),
    par('Conclusão: o vapor do ar encontrou uma superfície fria e passou por uma {{mudança de estado}}.', 'd'),
    resposta({
      rotulo: 'Conclusão',
      linhas: '2',
      resposta: 'Condensação: passagem do estado gasoso para o líquido.',
    }, 'd'),

    // 5 · mista: texto e lacunas à esquerda, esquema/tabela à direita, largura total abaixo.
    folha('Síntese do ciclo da água', 'Complete as lacunas e organize a síntese.', 'mista', 'branco'),
    exercicio('As três etapas', 'a'),
    par('A água {{evapora|letras|30}} com o calor, forma {{nuvens}} ao condensar e volta ao solo pela {{precipitação|40}}.', 'a'),
    bloco('tabela', {
      legenda: 'Mudanças de estado da água.',
      credito: 'Autoria Própria',
      nota: '',
      etiqueta: 'tab:estados',
      listrada: true,
      _area: 'b',
      tabela: {
        linhas: [
          ['De', 'Para', 'Nome'],
          ['Líquido', 'Gasoso', 'Evaporação'],
          ['Gasoso', 'Líquido', 'Condensação'],
        ],
      },
    }),
    par('Explique em uma frase como a energia do Sol movimenta a água entre os estados.', 'c'),
    resposta({
      linhas: '3',
      papel: 'branco',
      resposta: 'O Sol fornece energia para evaporar a água; ao esfriar, o vapor condensa e retorna como chuva.',
    }, 'c'),
  ];

  return {
    blocks,
    literal: false,
    nocite: false,
    estilo: { id: 'artbook', versao: 1 },
    metadadosAcademicos: {},
  };
}
