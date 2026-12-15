import { CATALOGO, tipoPorNome, type CampoCatalogo, type TipoCatalogo } from '../blocks/catalogo.mts';
import { normalizarPrancha } from '../blocks/prancha.mts';
import { PAPEIS } from '../material.mts';
import { TIPOS_DE_FIGURA } from '../math/figuras-opcoes.mts';
import { analisarBibTeX, dadosDaEntradaBibTeX } from '../bibtex.mts';
import { citacoes, type AvisoCitacao } from './citacoes.mts';
import type { Extraido } from './extrair.mts';

export interface ProblemaNormalizacao {
  codigo: string;
  posicao: number;
  id?: string;
  mensagem: string;
  paraIA: string;
}

export interface BlocoNormalizado {
  id: string;
  tipo: string;
  dados: Record<string, unknown>;
  coluna?: string;
}

export interface ContextoNormalizacao {
  perfil: string;
  novoId: () => string;
  idsDoTrecho?: Iterable<string>;
  idsForaDoTrecho?: Iterable<string>;
  imagensDoProjeto?: Iterable<string>;
  chavesDeReferencia?: Iterable<string>;
  catalogo?: readonly TipoCatalogo[];
}

export interface Normalizado {
  blocos: BlocoNormalizado[];
  reparos: ProblemaNormalizacao[];
  erros: ProblemaNormalizacao[];
  avisos: Array<ProblemaNormalizacao | AvisoCitacao>;
}

const ehObjeto = (valor: unknown): valor is Record<string, unknown> => !!valor
  && typeof valor === 'object' && !Array.isArray(valor);
const texto = (valor: unknown): string => String(valor ?? '').trim();
const colunaPadrao = (tipo: string): string => ['citacao', 'nota-lateral'].includes(tipo) ? 'nota' : 'texto';

/**
 * Marcações que o schema injeta em todo bloco comum (`ia/schema.mts`):
 * material do aluno/professor e área da folha de atividade. Elas NÃO são
 * campos do catálogo, mas o arquivo as carrega — a IA que edita um projeto de
 * atividade devolve os mesmos blocos, e aqui elas precisam sobreviver ao
 * vaivém em vez de virarem "campo desconhecido".
 */
const MARCACOES_DO_BLOCO: readonly CampoCatalogo[] = [
  { chave: '_oculto', tipo: 'booleano', obrigatorio: false, descricao: 'O bloco não aparece na folha nem na impressão.' },
  { chave: '_papel', tipo: 'texto', obrigatorio: false, valores: PAPEIS, descricao: 'Categoria do bloco no material do aluno/professor.' },
  { chave: '_grupo', tipo: 'texto', obrigatorio: false, descricao: 'Grupo de exercício a que o bloco pertence.' },
  { chave: '_area', tipo: 'texto', obrigatorio: false, valores: ['a', 'b', 'c', 'd'], descricao: 'Área da folha de atividade em que o bloco entra.' },
];

/** Repara chaves, tipos, ids e dados dos blocos antes de qualquer aplicação. */
export function normalizar(extraido: Extraido, contexto: ContextoNormalizacao): Normalizado {
  const saida: Normalizado = { blocos: [], reparos: [], erros: [], avisos: [] };
  const tipos = contexto.catalogo ?? CATALOGO;
  const tiposPorNome = (nome: string): TipoCatalogo | null => {
    if (tipos === CATALOGO) return tipoPorNome(nome);
    const normalizado = semAcentos(nome);
    return tipos.find((tipo) => [tipo.tipo, tipo.chaveCurta, tipo.nome, ...tipo.aliases]
      .some((opcao) => opcao && semAcentos(opcao) === normalizado)) ?? null;
  };
  const vistos = new Set<string>();
  /** id → o bloco como chegou, para reconhecer a MESMA linha repetida. */
  const assinaturas = new Map<string, string>();
  const idsTrecho = new Set(contexto.idsDoTrecho ?? []);
  const idsFora = new Set(contexto.idsForaDoTrecho ?? []);
  let conteudoOriginalAntesDoPrimeiroCapitulo: { posicao: number; id: string } | null = null;
  let posicaoPrimeiroCapituloNovoDepoisDoConteudo: number | null = null;
  let viuCapitulo = false;
  for (const [indice, candidato] of extraido.objetos.entries()) {
    const posicao = indice + 1;
    if (!ehObjeto(candidato.valor)) {
      problema(saida.erros, 'N3-tipo-invalido', posicao, 'O bloco não é um objeto JSON.', 'Envie cada bloco como um objeto JSON.');
      continue;
    }
    let cru = candidato.valor;
    const tiposEmbrulhados = Object.keys(cru).filter((chave) => tiposPorNome(chave));
    if (tiposEmbrulhados.length === 1) {
      const invólucro = tiposEmbrulhados[0];
      const interno = cru[invólucro];
      if (ehObjeto(interno) && typeof interno.tipo === 'string' && tiposPorNome(interno.tipo)
        && ('dados' in interno || 'd' in interno)) {
        cru = { ...interno, ...(!('id' in interno) && 'id' in cru ? { id: cru.id } : {}) };
        problema(saida.reparos, 'N19-bloco-embrulhado', posicao,
          'Um bloco válido estava dentro de um invólucro de tipo e foi recuperado.',
          'Envie o bloco diretamente, sem a chave externa com o nome de um tipo.');
      }
    }
    const mistura = ['i', 'T', 'd', 'C'].some((chave) => chave in cru)
      && ['id', 'tipo', 'dados', 'coluna'].some((chave) => chave in cru);
    const idRecebido = 'id' in cru ? cru.id : cru.i;
    const nomeRecebido = 'tipo' in cru ? cru.tipo : cru.T;
    const dadosRecebidos = 'dados' in cru ? cru.dados : cru.d;
    const colunaRecebida = 'coluna' in cru ? cru.coluna : cru.C;
    const tipo = typeof nomeRecebido === 'string' ? tiposPorNome(nomeRecebido) : null;
    if (!tipo) {
      problema(saida.erros, 'N3-tipo-desconhecido', posicao,
        `O tipo do bloco ${posicao} não existe.`, `Use um destes tipos: ${tipos.map(({ tipo: nome }) => nome).join(', ')}.`);
      continue;
    }
    if (tipo.perfis && !tipo.perfis.includes(contexto.perfil)) {
      problema(saida.erros, 'N12-perfil', posicao, `O tipo ${tipo.tipo} não pertence ao perfil atual.`, `Remova o bloco ${tipo.tipo} ou use um tipo disponível no perfil ${contexto.perfil}.`);
      continue;
    }
    // A mesma linha duas vezes (mesmo id, mesmo conteúdo) é cópia, não bloco
    // novo: renomear o id deixava o parágrafo repetido no documento.
    const assinatura = JSON.stringify([tipo.tipo, dadosRecebidos ?? null, colunaRecebida ?? null]);
    const idCru = typeof idRecebido === 'string' ? idRecebido.trim() : '';
    if (idCru && assinaturas.get(idCru) === assinatura) {
      problema(saida.reparos, 'N20-bloco-repetido', posicao, `O bloco ${idCru} aparecia duas vezes, idêntico; a cópia foi descartada.`,
        'Não repita um bloco: para revisar, altere a linha dele em vez de escrever outra.', idCru);
      continue;
    }
    if (idCru && !assinaturas.has(idCru)) assinaturas.set(idCru, assinatura);
    if (mistura) problema(saida.reparos, 'N1-chaves-misturadas', posicao, 'As chaves curtas e legíveis foram misturadas; usei as chaves legíveis.', 'Escolha só um formato de chaves: id/tipo/dados/coluna ou i/T/d/C.');
    // No formato do arquivo ("T"), a chave curta É o nome certo, não um apelido.
    const chaveCurtaNoArquivo = !('tipo' in cru) && nomeRecebido === tipo.chaveCurta;
    if (nomeRecebido !== tipo.tipo && !chaveCurtaNoArquivo) problema(saida.reparos, 'N2-alias', posicao, `O tipo foi normalizado para ${tipo.tipo}.`, `Use o nome de tipo ${tipo.tipo}.`);

    const dadosOriginais = ehObjeto(dadosRecebidos) ? dadosRecebidos : {};
    const usaTextoComoTitulo = ['capitulo', 'secao', 'subsecao', 'subsubsecao', 'subsubsubsecao'].includes(tipo.tipo)
      && typeof dadosOriginais.texto === 'string' && !('titulo' in dadosOriginais);
    const dadosCru = usaTextoComoTitulo
      ? { ...dadosOriginais, titulo: dadosOriginais.texto }
      : dadosOriginais;
    if (usaTextoComoTitulo) delete dadosCru.texto;
    if (!ehObjeto(dadosRecebidos)) problema(saida.reparos, 'N1-dados', posicao, 'Os dados ausentes ou inválidos foram substituídos por defaults.', 'Envie os campos do bloco dentro de um objeto "dados".');
    let id = typeof idRecebido === 'string' ? idRecebido.trim() : '';
    const idInventado = !!id && idsTrecho.size > 0 && !idsTrecho.has(id) && !idsFora.has(id);
    if (!id || vistos.has(id) || idsFora.has(id) || idInventado) {
      const anterior = id;
      id = proximoId(contexto.novoId, vistos, idsFora, idsTrecho);
      const codigo = !anterior ? 'N4-id-ausente'
        : idsFora.has(anterior) ? 'N6-id-fora-do-trecho'
        : vistos.has(anterior) ? 'N5-id-duplicado'
        : 'N16-id-inventado';
      const destino = codigo === 'N6-id-fora-do-trecho' ? saida.avisos : saida.reparos;
      const paraIA = codigo === 'N16-id-inventado'
        ? 'Omita o id dos blocos novos; o editor atribui ids únicos.'
        : `Deixe o editor atribuir um id único ao bloco ${posicao}.`;
      problema(destino, codigo, posicao, `O id do bloco foi substituído por ${id}.`, paraIA, id);
    }
    vistos.add(id);

    if (usaTextoComoTitulo) {
      problema(saida.reparos, 'N17-texto-como-titulo', posicao,
        `O campo texto foi convertido em titulo no bloco ${tipo.tipo}.`,
        `Use dados.titulo para o bloco ${tipo.tipo}.`, id);
    }

    const dados: Record<string, unknown> = structuredClone(tipo.defaults);
    for (const campo of tipo.campos) {
      if (campo.obrigatorio && !(campo.chave in dadosCru)) {
        problema(saida.reparos, 'N7-default', posicao, `O campo ${campo.chave} estava ausente; usei o valor padrão de ${tipo.tipo}.`, `Inclua o campo ${campo.chave} em ${tipo.tipo}, ou deixe o editor usar o padrão.`, id);
      }
    }
    for (const [chave, valor] of Object.entries(dadosCru)) {
      if (chave === '_posTextual') {
        if (contexto.perfil !== 'tcc-unip' || tipo.tipo.startsWith('pretextuais-') || !posTextualValido(valor)) {
          problema(saida.erros, 'N27-pos-textual', posicao,
            'O destino de apêndice ou anexo é inválido para este bloco.',
            'Use _posTextual apenas em blocos de conteúdo do TCC UNIP, com id, campo, grupo, letra e tipoElemento coerentes com o apêndice ou anexo.', id);
        } else {
          dados[chave] = structuredClone(valor);
        }
        continue;
      }
      const campo = tipo.campos.find((item) => item.chave === chave)
        ?? (tipo.tipo.startsWith('pretextuais-') ? undefined : MARCACOES_DO_BLOCO.find((item) => item.chave === chave));
      if (!campo) {
        problema(saida.reparos, 'N8-campo-desconhecido', posicao, `O campo ${chave} não existe em ${tipo.tipo} e foi removido.`, `Remova o campo ${chave} de ${tipo.tipo}.`, id);
        continue;
      }
      const convertido = converter(valor, campo);
      if (!convertido.ok) {
        const instrucao = campo.valores?.length
          ? `Use em ${chave} um destes valores: ${campo.valores.join(', ')}.`
          : `Envie ${chave} como ${campo.tipo} no bloco ${id}.`;
        problema(saida.erros, 'N9-campo-invalido', posicao, `O campo ${chave} de ${tipo.tipo} não pôde ser convertido.`, instrucao, id);
        continue;
      }
      if (convertido.reparado) problema(saida.reparos, 'N9-coercao', posicao, `O campo ${chave} foi convertido para o formato esperado.`, `Envie ${chave} no formato ${campo.tipo}.`, id);
      const modo = modoLatex(campo);
      if (modo && typeof convertido.valor === 'string') {
        let valorTexto = convertido.valor;
        const comDecimal = virgulaDecimalLatex(valorTexto, modo);
        if (comDecimal !== valorTexto) {
          problema(saida.reparos, 'N23-virgula-decimal', posicao, `Um número decimal em ${chave} ganhou a vírgula entre chaves ({,}), que não abre espaço na fórmula.`,
            'Em LaTeX, escreva decimais com a vírgula entre chaves: 0{,}8.', id);
          valorTexto = comDecimal;
        }
        const restaurado = restaurarBarrasLatex(valorTexto, modo);
        if (restaurado !== valorTexto) {
          problema(saida.reparos, 'N21-barra-latex', posicao, `Uma barra invertida do LaTeX em ${chave} tinha virado caractere de controle e foi restaurada.`,
            'Em JSON, escreva cada barra invertida do LaTeX como duas ("\\\\frac{a}{b}").', id);
          valorTexto = restaurado;
        }
        convertido.valor = valorTexto;
      }
      dados[chave] = convertido.valor;
    }
    if (saida.erros.some((item) => item.posicao === posicao)) continue;

    const coluna = typeof colunaRecebida === 'string' && ['texto', 'nota'].includes(colunaRecebida)
      ? colunaRecebida : colunaPadrao(tipo.tipo);
    if (colunaRecebida !== undefined && coluna !== colunaRecebida) {
      problema(saida.reparos, 'N10-coluna', posicao, 'A coluna inválida foi substituída pela coluna padrão.', `Use a coluna ${coluna} para ${tipo.tipo}.`, id);
    }
    // O motor de gráficos só desenha UMA igualdade com números: com igualdades
    // encadeadas ou unidade em \\text, a figura sai vazia. Só avisa: a equação
    // é também a legenda, e mudá-la é decisão de quem escreve.
    if (tipo.tipo === 'equacao' && ehObjeto(dados.figura)) {
      const latex = texto(dados.latex);
      if ((latex.match(/=/gu) ?? []).length > 1 || /\\text\b/u.test(latex)) {
        problema(saida.avisos, 'N25-figura-sem-grafico', posicao, 'A equação marcada como figura tem mais de uma igualdade ou unidade em \\text, e o gráfico não será desenhado.',
          'Para virar gráfico, use uma só igualdade com números no lugar das letras e sem unidade: M(x) = 10x(5-x).', id);
      }
    }
    // O template escreve "APÊNDICE A –" sozinho: um título que já começa com
    // "Apêndice A:" sai repetido ("APÊNDICE A – APÊNDICE A: …").
    for (const campo of CAMPOS_DE_TITULO_POS_TEXTUAL) {
      const titulo = dados[campo];
      if (typeof titulo !== 'string') continue;
      const limpo = titulo.replace(PREFIXO_POS_TEXTUAL, '');
      if (limpo !== titulo && limpo.trim()) {
        dados[campo] = limpo;
        problema(saida.reparos, 'N26-titulo-pos-textual', posicao, `O título em ${campo} trazia "Apêndice/Anexo X", que o template já escreve; o prefixo foi tirado.`,
          'Escreva só o título do apêndice ou anexo, sem "Apêndice A" na frente.', id);
      }
    }
    if (tipo.tipo === 'referencia') {
      const alinhada = alinharReferencia(dados);
      if (alinhada) {
        Object.assign(dados, alinhada);
        problema(saida.reparos, 'N24-referencia', posicao, `Os dados da referência ${texto(dados.chave)} foram refeitos a partir do BibTeX, com a mesma chave que o texto cita.`,
          'Use a mesma chave no BibTeX (@book{chave, …}) e em d.chave, e derive autor, titulo, ano e detalhes do BibTeX.', id);
      }
    }
    if (tipo.tipo === 'figura') {
      const imagem = texto(dados.imagem);
      const imagens = new Set(contexto.imagensDoProjeto ?? []);
      if (imagem && !imagemExistentePermitida(imagem, imagens)) {
        dados.imagem = '';
        problema(saida.avisos, 'N11-imagem-ausente', posicao, 'A imagem não existe no projeto e foi removida do bloco.', 'A IA não pode criar imagens; escolha um arquivo que já esteja no projeto.', id);
      }
    }
    if (tipo.tipo === 'prancha') {
      if (dados.linhas !== undefined && !Array.isArray(dados.linhas)) {
        problema(saida.erros, 'N14-prancha', posicao, 'As linhas da prancha têm formato inválido.', 'Envie "linhas" como uma lista de células de figura e código.', id);
        continue;
      }
      for (const linha of dados.linhas as Array<Record<string, unknown>>) {
        const figura = linha && ehObjeto(linha.figura) ? linha.figura : null;
        if (figura?.tipo !== 'grafico') continue;
        const config = ehObjeto(figura.grafico) ? figura.grafico : {};
        if (config.tipo !== undefined && !TIPOS_DE_FIGURA.includes(String(config.tipo))) {
          problema(saida.avisos, 'N26-grafico-tipo', posicao, 'O tipo do gráfico da subfigura é desconhecido; será usado o mapa de contorno.',
            `Use um tipo de figura da lista permitida, como contour_map para z = x^2-y^2.`, id);
        }
        const latex = typeof figura.equacaoLatex === 'string' ? figura.equacaoLatex : '';
        if ((latex.match(/=/gu) ?? []).length > 1 || /\\text\b/u.test(latex)) {
          problema(saida.avisos, 'N25-figura-sem-grafico', posicao, 'A equação da subfigura tem mais de uma igualdade ou unidade em \\text; o gráfico pode não ser desenhado.',
            'Use uma expressão plotável, por exemplo z = x^2-y^2 para contour_map, sem encadear igualdades nem incluir unidade.', id);
        }
      }
      const normalizada = normalizarPrancha({ id, tipo: tipo.tipo, dados });
      Object.assign(dados, normalizada.dados);
      if (!Array.isArray(dados.linhas)) {
        problema(saida.erros, 'N14-prancha', posicao, 'Não foi possível reparar a prancha.', 'Envie a prancha com "linhas" como lista.', id);
        continue;
      }
      let pranchaInvalida = false;
      for (const linha of dados.linhas) {
        if (!ehObjeto(linha)) { pranchaInvalida = true; break; }
        if (typeof linha.id !== 'string' || !linha.id) linha.id = `l${proximoId(contexto.novoId, new Set(), vistos, idsFora).slice(1)}`;
        if (linha.figura !== null && linha.figura !== undefined && !ehObjeto(linha.figura)) pranchaInvalida = true;
        if (linha.codigo !== null && linha.codigo !== undefined && !ehObjeto(linha.codigo)) pranchaInvalida = true;
        if (ehObjeto(linha.figura) && typeof linha.figura.imagem === 'string' && linha.figura.imagem) {
          const imagem = linha.figura.imagem;
          const imagens = new Set(contexto.imagensDoProjeto ?? []);
          if (!imagemExistentePermitida(imagem, imagens)) {
            linha.figura.imagem = '';
            problema(saida.avisos, 'N11-imagem-ausente', posicao, 'Uma imagem da prancha não existe no projeto e foi removida.', 'A IA não pode criar imagens; escolha um arquivo que já esteja no projeto.', id);
          }
        }
      }
      if (pranchaInvalida) {
        problema(saida.erros, 'N14-prancha', posicao, 'Uma ou mais linhas da prancha têm formato inválido.', 'Cada linha deve conter um id e dados de figura ou código.', id);
        continue;
      }
    }
    const idOriginal = typeof idRecebido === 'string' ? idRecebido.trim() : '';
    const blocoOriginalDoTrecho = !!idOriginal && idsTrecho.has(idOriginal);
    if (tipo.tipo === 'capitulo') {
      if (!viuCapitulo && !blocoOriginalDoTrecho && conteudoOriginalAntesDoPrimeiroCapitulo) {
        posicaoPrimeiroCapituloNovoDepoisDoConteudo = posicao;
      }
      viuCapitulo = true;
    } else if (!viuCapitulo && blocoOriginalDoTrecho && tipo.tipo !== 'referencia'
      && !tipo.tipo.startsWith('pretextuais-') && !conteudoOriginalAntesDoPrimeiroCapitulo) {
      conteudoOriginalAntesDoPrimeiroCapitulo = { posicao, id: idOriginal };
    }
    // "- item" dentro de um parágrafo (hábito do Markdown) vira um bloco de
    // lista de verdade, entre os pedaços de texto que vinham antes e depois.
    const partes = tipo.tipo === 'paragrafo' && typeof dados.texto === 'string' ? separarListas(dados.texto) : null;
    if (partes) {
      problema(saida.reparos, 'N22-lista-em-paragrafo', posicao, 'Uma lista escrita com marcadores dentro do parágrafo virou um bloco de lista.',
        'Use um bloco lista ("T":"l", um item por linha em "itens") em vez de "- item" dentro de um parágrafo.', id);
      partes.forEach((parte, n) => {
        const idParte = n === 0 ? id : proximoId(contexto.novoId, vistos, idsFora, idsTrecho);
        vistos.add(idParte);
        saida.blocos.push(parte.lista
          ? { id: idParte, tipo: 'lista', dados: { itens: parte.texto, marcada: parte.numerada ? 'nao' : 'sim', ...(dados._posTextual ? { _posTextual: structuredClone(dados._posTextual) } : {}) }, ...(coluna !== colunaPadrao('lista') ? { coluna } : {}) }
          : { id: idParte, tipo: 'paragrafo', dados: { ...dados, texto: parte.texto }, ...(coluna !== colunaPadrao(tipo.tipo) ? { coluna } : {}) });
      });
      continue;
    }
    saida.blocos.push({ id, tipo: tipo.tipo, dados, ...(coluna !== colunaPadrao(tipo.tipo) ? { coluna } : {}) });
  }

  const respostaCortada = extraido.problemas.some(({ codigo }) => codigo === 'cortada');
  if (idsTrecho.size && !respostaCortada) {
    const idsDevolvidos = new Set(saida.blocos.map(({ id }) => id));
    const omitidos = [...idsTrecho].filter((id) => !idsDevolvidos.has(id));
    if (omitidos.length) {
      problema(saida.avisos, 'N18-blocos-omitidos', 0,
        `A resposta omitiu ${omitidos.length} bloco${omitidos.length === 1 ? '' : 's'} original${omitidos.length === 1 ? '' : 'is'}: ${omitidos.join(', ')}.`,
        'Confira se esses blocos devem ser removidos. Devolva os blocos originais que não foram alterados e omita somente os que o pedido manda remover.');
    }
  }

  if (conteudoOriginalAntesDoPrimeiroCapitulo && posicaoPrimeiroCapituloNovoDepoisDoConteudo !== null) {
    problema(saida.erros, 'N15-ordem-estrutura', posicaoPrimeiroCapituloNovoDepoisDoConteudo,
      `O bloco existente ${conteudoOriginalAntesDoPrimeiroCapitulo.id} aparece antes do capítulo novo.`,
      'Coloque o capítulo antes do conteúdo que ele organiza, preservando os ids e a ordem do texto.',
      conteudoOriginalAntesDoPrimeiroCapitulo.id);
  }

  const etiquetas = new Map<string, string>();
  for (const [indice, bloco] of saida.blocos.entries()) {
    const rotulos = ['figura', 'equacao'].includes(bloco.tipo) ? [bloco.dados.etiqueta] : [];
    if (bloco.tipo === 'prancha' && Array.isArray(bloco.dados.linhas)) {
      for (const linha of bloco.dados.linhas) {
        if (ehObjeto(linha) && ehObjeto(linha.figura)) rotulos.push(linha.figura.etiqueta);
      }
    }
    for (const rotulo of rotulos) {
      const etiqueta = typeof rotulo === 'string' ? rotulo.trim() : '';
      if (!etiqueta) continue;
      const anterior = etiquetas.get(etiqueta);
      if (anterior !== undefined) {
        problema(saida.avisos, 'N28-etiqueta-duplicada', indice + 1,
          `Uma etiqueta de referência cruzada do bloco ${bloco.id} já foi usada no bloco ${anterior}.`,
          'Use uma etiqueta diferente para cada figura ou equação, inclusive nas células de prancha; confira qual alvo cada comando ref ou eqref deve citar.', bloco.id);
      } else etiquetas.set(etiqueta, bloco.id);
    }
  }
  saida.avisos.push(...citacoes(saida.blocos, { chavesDeReferencia: contexto.chavesDeReferencia ?? [] }));
  if (extraido.cabecalho) {
    const perfil = ehObjeto(extraido.cabecalho.p) ? extraido.cabecalho.p.id : undefined;
    if (perfil !== undefined && perfil !== contexto.perfil) {
      problema(saida.avisos, 'N13-perfil-ignorado', 0, 'O cabeçalho de outro perfil foi ignorado.', 'O perfil do documento só pode ser alterado no editor.');
    }
  }
  return saida;
}

/**
 * Os escapes de JSON em que um LaTeX de barra simples se transforma: "\frac"
 * chega como form feed + "rac", "\beta" como backspace + "eta", "\theta" como
 * tab, "\rho"/"\ref" como retorno de carro. Com letra logo depois, é LaTeX.
 */
const BARRA_COMIDA: Record<string, string> = { '\u0008': 'b', '\u0009': 't', '\u000b': 'v', '\u000c': 'f', '\u000d': 'r' };
/**
 * "\nabla" chega como quebra de linha + "abla" (o JSON consome o "\n"): só o
 * resto destes comandos é reconhecido — \nabla, \neq, \ne, \nu, \not, \notin,
 * \neg, \newline, \nonumber, \nolimits, \nmid, \nleq, \ngeq, \nexists.
 */
const COMANDOS_COM_N = /\n(?=(?:abla|eq|e|u|ot|otin|eg|ewline|onumber|olimits|mid|leq|geq|exists)(?![A-Za-z]))/gu;
const MATEMATICA = /(\$\$[\s\S]*?\$\$|\$[^$]*\$)/u;

function modoLatex(campo: CampoCatalogo): 'latex' | 'texto' | null {
  if (campo.chave === 'latex') return 'latex';
  return campo.inline ? 'texto' : null;
}

/**
 * Devolve a barra que o JSON "comeu" num comando LaTeX. Num campo de LaTeX vale
 * em todo o texto; num campo de texto, só dentro de $…$ (fora dele, uma quebra
 * de linha seguida de "nu" é só texto) — e o \ref{…}, que vive fora.
 */
export function restaurarBarrasLatex(valor: string, modo: 'latex' | 'texto'): string {
  const consertar = (trecho: string): string => trecho
    .replace(/[\u0008\u0009\u000b\u000c\u000d](?=[A-Za-z])/gu, (c) => `\\${BARRA_COMIDA[c]}`)
    .replace(COMANDOS_COM_N, '\\n');
  if (modo === 'latex') return consertar(valor);
  return valor.split(MATEMATICA)
    .map((parte, i) => (i % 2 ? consertar(parte) : parte.replace(/\u000d(?=ef\{)/gu, '\\r')))
    .join('');
}

/**
 * Vírgula decimal no LaTeX: em "0,8" a vírgula é pontuação e a fórmula sai
 * "0, 8"; "0{,}8" é o número. Fica de fora o que não é decimal: índices
 * ("x_{1,2}") e pares entre parênteses ("(1,2)").
 */
export function virgulaDecimalLatex(valor: string, modo: 'latex' | 'texto'): string {
  const consertar = (trecho: string): string => trecho
    .replace(/(?<![_^]\{[^{}]*)(?<!\(\d*)(\d),(\d)(?!\d*\))/gu, '$1{,}$2');
  if (modo === 'latex') return consertar(valor);
  return valor.split(MATEMATICA).map((parte, i) => (i % 2 ? consertar(parte) : parte)).join('');
}

/** O documento tem LaTeX com barra comida? (abre sem erro, mas a fórmula está estragada) */
export function temBarrasLatexPerdidas(blocos: ReadonlyArray<{ tipo?: string; dados?: Record<string, unknown> | null }>): boolean {
  return blocos.some((bloco) => {
    const tipo = CATALOGO.find((t) => t.tipo === bloco.tipo);
    return !!tipo?.campos.some((campo) => {
      const modo = modoLatex(campo);
      const valor = bloco.dados?.[campo.chave];
      return !!modo && typeof valor === 'string' && restaurarBarrasLatex(valor, modo) !== valor;
    });
  });
}

/**
 * A referência coerente com o próprio BibTeX: a chave do BibTeX passa a ser a
 * de d.chave (é ela que o texto cita; com chaves diferentes, o .bib exportado
 * não acha o \\cite do .tex), e autor, titulo, ano e detalhes saem do BibTeX,
 * como o inspetor faz. Devolve só os campos que mudaram, ou null.
 */
function alinharReferencia(dados: Record<string, unknown>): Record<string, unknown> | null {
  let bibtex = texto(dados.bibtex);
  let entrada = bibtex ? analisarBibTeX(bibtex) : null;
  if (!entrada) return null;
  const chave = texto(dados.chave) || entrada.chave;
  if (entrada.chave !== chave) {
    bibtex = bibtex.replace(/^(\s*@\w+\s*\{)\s*[^,\s]+\s*,/u, `$1${chave},`);
    entrada = analisarBibTeX(bibtex);
    if (!entrada || entrada.chave !== chave) return null;
  }
  const esperado: Record<string, unknown> = { bibtex, ...dadosDaEntradaBibTeX(entrada) };
  const mudou = Object.fromEntries(Object.entries(esperado).filter(([campo, valor]) => dados[campo] !== valor));
  return Object.keys(mudou).length ? mudou : null;
}

const CAMPOS_DE_TITULO_POS_TEXTUAL = ['tituloApendice', 'tituloAnexo', 'tituloApendices', 'tituloAnexos'];
const PREFIXO_POS_TEXTUAL = /^\s*(?:ap[êe]ndices?|anexos?)\s+[A-Z]\b\s*[–—:.-]?\s*/iu;

/** Mesmo contrato de destino declarado no schema e usado pela paginação UNIP. */
function posTextualValido(valor: unknown): valor is Record<string, unknown> {
  if (!ehObjeto(valor)) return false;
  const campos = ['id', 'campo', 'grupo', 'letra', 'tipoElemento', 'marcador'];
  if (Object.keys(valor).some((chave) => !campos.includes(chave))) return false;
  if (!['id', 'grupo'].every((chave) => typeof valor[chave] === 'string' && texto(valor[chave]))) return false;
  if (typeof valor.letra !== 'string' || !/^[A-Z]+$/u.test(valor.letra)) return false;
  if ('marcador' in valor && valor.marcador !== true) return false;
  return (valor.campo === 'conteudoApendice' && valor.tipoElemento === 'apendice')
    || (valor.campo === 'conteudoAnexo' && valor.tipoElemento === 'anexo');
}

/** Um item de lista em Markdown: "- x", "* x", "• x", "1. x" ou "1) x". */
const ITEM_DE_LISTA = /^\s*(?:[-*•]|(\d+)[.)])\s+(.+)$/u;

interface ParteDoParagrafo { lista: boolean; numerada?: boolean; texto: string }

/**
 * Os pedaços de um parágrafo que traz uma lista em Markdown: texto, lista,
 * texto… Só conta como lista uma sequência de DOIS itens ou mais (linhas em
 * branco entre eles valem); uma frase solta que começa com hífen é texto.
 * Devolve null quando não há lista.
 */
function separarListas(texto: string): ParteDoParagrafo[] | null {
  const linhas = texto.split('\n');
  const partes: ParteDoParagrafo[] = [];
  let prosa: string[] = [];
  const fecharProsa = (): void => {
    const pedaco = prosa.join('\n').trim();
    if (pedaco) partes.push({ lista: false, texto: pedaco });
    prosa = [];
  };
  for (let i = 0; i < linhas.length;) {
    const itens: Array<{ texto: string; numero: boolean }> = [];
    let j = i;
    while (j < linhas.length) {
      const item = linhas[j].match(ITEM_DE_LISTA);
      if (item) { itens.push({ texto: item[2].trim(), numero: !!item[1] }); j += 1; continue; }
      const proxima = linhas.slice(j).find((linha) => linha.trim());
      if (!linhas[j].trim() && itens.length && proxima && ITEM_DE_LISTA.test(proxima)) { j += 1; continue; }
      break;
    }
    if (itens.length >= 2) {
      fecharProsa();
      partes.push({ lista: true, numerada: itens.every(({ numero }) => numero), texto: itens.map((item) => item.texto).join('\n') });
      i = j;
    } else {
      prosa.push(linhas[i]);
      i += 1;
    }
  }
  if (!partes.some(({ lista }) => lista)) return null;
  fecharProsa();
  return partes;
}

function proximoId(gerar: () => string, usados: Set<string>, fora: Set<string>, doTrecho: Set<string>): string {
  for (let tentativa = 0; tentativa < 100; tentativa += 1) {
    const id = gerar();
    if (id && !usados.has(id) && !fora.has(id) && !doTrecho.has(id)) return id;
  }
  throw new Error('O gerador não conseguiu produzir um id único.');
}

function converter(valor: unknown, campo: CampoCatalogo): { ok: boolean; valor?: unknown; reparado?: boolean } {
  if (campo.tipo === 'livre') return { ok: valor !== undefined, valor };
  if (campo.tipo === 'simnao') {
    if (campo.valores?.includes(String(valor))) return { ok: true, valor };
    if (valor === true) return { ok: true, valor: 'sim', reparado: true };
    if (valor === false) return { ok: true, valor: 'nao', reparado: true };
    return { ok: false };
  }
  if (campo.tipo === 'booleano') {
    if (typeof valor === 'boolean') return { ok: true, valor };
    if (valor === 'sim') return { ok: true, valor: true, reparado: true };
    if (valor === 'nao') return { ok: true, valor: false, reparado: true };
    return { ok: false };
  }
  if (campo.tipo === 'numero') return typeof valor === 'number' && Number.isFinite(valor)
    ? { ok: true, valor } : { ok: false };
  if (campo.tipo === 'tabela') {
    const matrizDireta = Array.isArray(valor);
    const linhasOriginais = matrizDireta ? valor : ehObjeto(valor) ? valor.linhas : undefined;
    if (!Array.isArray(linhasOriginais) || !linhasOriginais.every((linha) => Array.isArray(linha))) return { ok: false };
    const celulas = linhasOriginais.flat();
    if (celulas.some((celula) => celula !== null && typeof celula !== 'string'
      && typeof celula !== 'number' && typeof celula !== 'boolean')) return { ok: false };
    const largura = Math.max(0, ...linhasOriginais.map((linha) => linha.length));
    const linhas = linhasOriginais.map((linha) => linha.map(texto));
    let reparado = matrizDireta || celulas.some((celula) => celula !== null && typeof celula !== 'string');
    for (const linha of linhas) while (linha.length < largura) { linha.push(''); reparado = true; }
    return { ok: true, valor: { linhas }, reparado };
  }
  if (campo.tipo === 'linhas') return Array.isArray(valor) ? { ok: true, valor: structuredClone(valor) } : { ok: false };
  if (typeof valor === 'string') {
    if (campo.valores?.length && !campo.valores.includes(valor)) return { ok: false };
    return { ok: true, valor };
  }
  if (typeof valor === 'number' && Number.isFinite(valor)) return { ok: true, valor: String(valor), reparado: true };
  if (Array.isArray(valor) && valor.every((item) => typeof item === 'string')) return { ok: true, valor: valor.join('\n\n'), reparado: true };
  return { ok: false };
}

function problema(destino: ProblemaNormalizacao[], codigo: string, posicao: number,
  mensagem: string, paraIA: string, id?: string): void {
  destino.push({ codigo, posicao, ...(id ? { id } : {}), mensagem, paraIA });
}

function semAcentos(valor: string): string { return valor.normalize('NFD').replace(/[\u0300-\u036f]/gu, '').toLocaleLowerCase('pt-BR').trim(); }
function caminhoImagemRelativo(valor: string): boolean { return !/^(?:[a-z]+:|\/|\\)/iu.test(valor) && !valor.split(/[\\/]/).includes('..'); }
function imagemExistentePermitida(valor: string, imagens: ReadonlySet<string>): boolean {
  if (!imagens.has(valor)) return false;
  if (caminhoImagemRelativo(valor)) return true;
  // Exemplos e recursos empacotados pelo bundler podem usar URL absoluta. Ela
  // só é preservada se já existia no documento; respostas não podem inventá-la.
  try {
    const url = new URL(valor);
    if (!['http:', 'https:', 'file:'].includes(url.protocol) || url.username || url.password) return false;
    return !decodeURIComponent(url.pathname).split('/').includes('..');
  } catch {
    return false;
  }
}
