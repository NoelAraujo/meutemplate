// filepath: web/src/exemplo.js
// ============================================================================
// EXEMPLO — a Aula 01 do projeto, transcrita para o modelo de blocos.
//
// Serve para duas coisas:
//   1. mostrar o editor cheio (e o quanto a folha se parece com o livro);
//   2. permitir conferir a fidelidade contra o `main.pdf`, que é gerado pelo
//      próprio artbook.cls: as primeiras páginas daqui devem bater com as
//      primeiras páginas do PDF (mesma grade, mesmo fólio, mesmos vãos).
//
// O texto é o de `aulas/01-modelo-paralelo.tex`, sem a tabela e sem o
// diagrama TikZ — nenhum dos dois tem bloco no editor ainda (ver README).
// ============================================================================

import { COLUNA, CREDITO_PADRAO, TIPO_BLOCO } from './constants.ts';
import type { TipoBloco } from './constants.ts';

type BlocoAula = {
  id: string;
  tipo: TipoBloco;
  coluna?: (typeof COLUNA)[keyof typeof COLUNA];
  dados: Record<string, unknown>;
};

let n = 0;
const id = () => `ex${String(++n).padStart(3, '0')}`;
const par = (texto: string): BlocoAula => ({ id: id(), tipo: TIPO_BLOCO.PARAGRAFO, dados: { texto } });
const sec = (titulo: string): BlocoAula => ({ id: id(), tipo: TIPO_BLOCO.SECAO, dados: { titulo } });
const nota = (titulo: string, corpo: string): BlocoAula => ({ id: id(), tipo: TIPO_BLOCO.NOTA_LATERAL, dados: { titulo, corpo } });
// No .tex o mesmo ambiente serve nas duas colunas: antes do \gridmid ele vai
// para a margem; depois, fica ancorado no ponto do texto. Estas são do corpo.
const notaCorpo = (titulo: string, corpo: string): BlocoAula => ({ id: id(), tipo: TIPO_BLOCO.NOTA_LATERAL, coluna: COLUNA.TEXTO, dados: { titulo, corpo } });
const codigo = (linguagem: string, texto: string, titulo = ''): BlocoAula => ({
  id: id(), tipo: TIPO_BLOCO.CODIGO,
  dados: { linguagem, titulo, credito: CREDITO_PADRAO, quebra: 'sim', codigo: texto },
});

export function exemploAula01(): BlocoAula[] {
  n = 0;
  const blocos: BlocoAula[] = [
    { id: id(), tipo: TIPO_BLOCO.CAPITULO, dados: { numero: 'Aula 01', prefixo: '01', titulo: 'O que pode ser feito ao mesmo tempo?' } },

    nota('O problema',
      'Você comprou um computador com vários núcleos para os seus projetos de engenharia. Como transformar essa capacidade em menos tempo esperando um cálculo terminar?'),
    nota('Ao terminar esta aula',
      'Você deve conseguir explicar por que as quatro simulações apresentadas podem começar juntas e por que a decisão final precisa esperar seus resultados.'),
    nota('Para participar',
      'Papel, lápis e uma dupla. Vamos acompanhar uma receita de cálculo já pronta e organizar sua execução. Os tempos usados são exemplos didáticos.'),

    par('Você acabou de comprar um computador gamer com oito núcleos. Além de jogar, quer usá-lo nos projetos da faculdade. No primeiro trabalho, sua equipe precisa comparar quatro desenhos de um dissipador: a peça metálica que ajuda a retirar calor do processador. A pergunta de engenharia é concreta: sob as mesmas condições de uso, qual desenho mantém a menor temperatura máxima?'),
    par('O programa simula cada desenho e devolve uma temperatura~No exemplo, cada simulação leva dez minutos; é só um número para raciocinar~. Você o executa, sai para tomar café e volta: ele ainda está calculando. Ter pago por uma máquina com vários núcleos faz você esperar que ela termine mais depressa. Para entender o que pode melhorar, vamos abrir a receita desse programa.'),

    sec('Quatro projetos e uma espera'),
    par('Chame os desenhos de A, B, C e D. Os quatro já estão definidos antes de começar. Para cada um, a simulação recebe o desenho do dissipador, a potência térmica do processador e a temperatura ambiente. Ao terminar, guarda a temperatura máxima prevista em um resultado próprio, identificado pela letra do projeto.'),
    par('Neste exemplo, o programa faz A, depois B, depois C e depois D. Só então compara as quatro temperaturas. Suponha, para raciocinar, que cada simulação leve dez minutos. A etapa das simulações ocupa quarenta minutos quando elas são feitas uma de cada vez.'),
    notaCorpo('Faça uma previsão',
      'Se a máquina pudesse executar as quatro simulações ao mesmo tempo, o que permitiria começar B antes de A terminar? Escreva uma hipótese e converse com sua dupla. Guarde a resposta para conferir durante a aula.'),
    par('A pista está nos dados que B precisa receber. Vamos olhar para eles antes de decidir como repartir o trabalho.'),

    sec('B precisa do resultado de A?'),
    par('Para simular B, precisamos do desenho B e das condições de uso. Tudo isso já está disponível. O resultado de A não entra nessa lista. Portanto, B pode começar mesmo que A ainda esteja sendo calculado.'),
    par('Aqui, TA significa apenas *temperatura obtida para A*, e assim por diante. As condições de uso são as mesmas para os quatro projetos e permanecem fixas durante os cálculos. Compartilhar esses dados de entrada não obriga uma simulação a esperar pela outra: todas podem consultá-los. Cada simulação também guarda seu resultado separadamente.'),
    par('Acompanhamos o caso B. Agora, explique o caso C para sua dupla: **quais dados C precisa receber e quais deles só ficariam prontos depois de A ou B?** Neste exemplo, nenhum depende dessas duas simulações.'),

    sec('Organize o trabalho'),
    par('Desenhe quatro faixas no papel, uma para cada recurso de cálculo disponível. Escreva A, B, C e D em quatro cartões. Primeiro, coloque todos em uma única faixa, um depois do outro: essa é a organização que levou quarenta minutos.'),
    par('Agora distribua os cartões pelas quatro faixas. Uma faixa recebe A, outra recebe B, e assim por diante. Todos podem começar juntos, porque os dados necessários já estão disponíveis. Ao concluir seu cartão, cada faixa entrega o resultado com a identificação do projeto.'),
    par('No nosso modelo de tempo, suponha que cada simulação continue levando dez minutos mesmo quando as quatro são executadas juntas. Assim, os quatro resultados ficam prontos ao fim de dez minutos. O trabalho realizado continua sendo o mesmo: quatro simulações completas. O que mudou foi a organização desse trabalho no tempo.'),
    notaCorpo('Confira sua previsão',
      'B pôde começar porque já tinha todos os dados de que precisava. Terminar B antes de A também não altera o resultado de nenhum dos dois. Reveja sua hipótese da abertura e acrescente essa justificativa.'),
    par('Os dez minutos representam uma situação ideal para visualizar a ideia. Numa máquina real, executar vários cálculos juntos pode alterar a duração de cada um, e organizar a execução também tem custo. O tempo obtido precisa ser medido. Por enquanto, a conclusão que os dados permitem é que *essas quatro simulações podem acontecer ao mesmo tempo*.'),

    sec('O que o algoritmo permitiu'),
    par('A receita que organiza os dados, os cálculos e a entrega dos resultados é o ==algoritmo==. Ao examiná-la, encontramos quatro simulações que não precisam dos resultados umas das outras. Nesse trecho, elas são ==independentes==.'),
    par('Executá-las uma de cada vez é uma organização ==sequencial==. Executá-las ao mesmo tempo é uma organização ==paralela==. A possibilidade de paralelismo apareceu quando identificamos que uma simulação podia começar sem esperar outra terminar.'),
    codigo('Julia', `# As quatro simulações não trocam resultados entre si:
# cada tarefa recebe só o desenho e as condições de uso.
tempos = Vector{Float64}(undef, 4)

@threads for i in 1:4
    tempos[i] = simula_dissipador(desenhos[i], condicoes)
end

# A decisão final precisa dos QUATRO resultados.
melhor = argmin(tempos)`, 'Simulações independentes'),

    sec('A decisão final ainda precisa esperar'),
    par('Imagine que A e B terminaram, mas C e D ainda estão calculando. Já é possível concluir qual dos quatro desenhos apresentou a menor temperatura? Ainda não: um dos resultados que faltam pode mudar a escolha.'),
    par('Podemos comparar os resultados que já chegaram, mas a *decisão final entre os quatro projetos* precisa de todos eles. Essa espera faz parte da receita.'),
    par('Volte ao computador que você comprou. Mais núcleos dão capacidade para executar mais trabalho ao mesmo tempo. Para aproveitá-los, precisamos de trabalho que o algoritmo permita distribuir e de um programa que faça essa distribuição. Essa relação entre a organização do cálculo e os recursos da máquina é o ponto de partida da computação de alto desempenho. Backus, no artigo clássico de 1978, já apontava essa separação como o caminho para usar máquinas paralelas sem reescrever o programa a cada geração de hardware.'),

    sec('Explique a escolha'),
    par('Sem consultar o texto, responda individualmente às três perguntas abaixo. Use os dados do exemplo na sua justificativa.'),
    {
      id: id(), tipo: TIPO_BLOCO.LISTA,
      dados: {
        marcada: 'nao',
        itens: [
          'Por que é possível simular B enquanto A ainda está sendo calculado?',
          'Quais resultados ainda faltam para a decisão final se apenas A e B terminaram?',
          'Um colega afirma: *Comprei oito núcleos; agora o programa fará essas simulações ao mesmo tempo.* O que ainda precisa acontecer no programa para isso ser verdade?',
        ].join('\n'),
      },
    },
    par('Depois, compare as respostas com sua dupla. Procurem uma explicação que mencione os dados de entrada e a organização da execução.'),
    notaCorpo('Conferência',
      'B pode começar porque seu desenho e suas condições de uso já estão disponíveis, e seu cálculo não usa o resultado de A. A decisão final ainda precisa dos resultados de C e D. Para aproveitar vários núcleos, o programa precisa distribuir essas simulações independentes e reunir seus resultados antes de concluir a escolha.'),
    par('Se você consegue apontar essas relações no desenho, atingiu o objetivo desta aula. A pergunta que vamos levar para os próximos problemas é: **qual parte do cálculo já tem tudo de que precisa para começar?**'),
  ];
  return blocos;
}
