import { apresentacaoOrientador } from './orientacao-ita.mts';
import type { DadosOrientacaoIta } from './orientacao-ita.mts';
// Composição das quatro primeiras folhas, a partir das medidas do Modelo_TG.pdf.
// Todos os valores do trabalho continuam sendo editados no bloco pré-textual.

export interface OpcoesFormatacaoNome {
  maiusculas?: boolean;
  /** Sobrenome dito pelo autor (pode ser composto); vale mais que a última palavra. */
  sobrenome?: string;
}

/** Callback de campo editável injetado pelo inspetor. */
export type EditorFolha = (
  campo: string,
  valor: string,
  placeholder: string,
  opcoes?: Record<string, unknown>,
) => string;

/** Dados do bloco pré-textual, como o inspetor os entrega. */
export type DadosFolha = Record<string, unknown>;

export interface EntradaFolhasIniciaisIta {
  autores: string[];
  dados: DadosFolha;
  ed: EditorFolha;
  autoresHTML: string;
  autoresCapaHTML: string;
  id?: string;
  temCoorientador?: boolean;
}

export interface EntradaFolhaRegistroIta {
  id?: string;
  dados?: DadosFolha;
  ed?: EditorFolha;
  /** Estilo do resumo quando ele precisa diminuir (`estiloDoResumoNoRegistro`). */
  estiloResumo?: string;
}

const texto = (valor: unknown): string => String(valor ?? '');

export function formatarNomeReferencia(nomeCompleto: unknown, { maiusculas = true, sobrenome: sobrenomeDado = '' }: OpcoesFormatacaoNome = {}): string {
  const limpo = String(nomeCompleto ?? '').trim();
  if (!limpo) return '';
  // O autor disse onde começa o sobrenome (`\author{Felipe}{Marques Sampaio}`): vale mais que a última palavra.
  const dado = String(sobrenomeDado).trim();
  if (dado && !limpo.includes(',') && limpo.length > dado.length && limpo.toLocaleLowerCase('pt-BR').endsWith(` ${dado.toLocaleLowerCase('pt-BR')}`)) {
    return formatarNomeReferencia(`${dado}, ${limpo.slice(0, limpo.length - dado.length).trim()}`, { maiusculas });
  }
  if (limpo.includes(',')) {
    const [sobrenome, ...prenomes] = limpo.split(',');
    const s = sobrenome.trim();
    const p = prenomes.join(',').trim();
    const sFormatado = maiusculas ? s.toUpperCase()
      : s.split(/\s+/u).map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase()).join(' ');
    return p ? `${sFormatado}, ${p}` : sFormatado;
  }
  const partes = limpo.split(/\s+/u);
  if (partes.length === 1) {
    return maiusculas ? partes[0].toUpperCase() : (partes[0][0].toUpperCase() + partes[0].slice(1).toLowerCase());
  }
  const agnomes = new Set(['filho', 'junior', 'júnior', 'neto', 'sobrinho', 'segundo', 'terceiro']);
  let sobrenome = partes[partes.length - 1];
  let prenomes = partes.slice(0, -1);
  if (agnomes.has(sobrenome.toLowerCase()) && partes.length > 2) {
    sobrenome = `${partes[partes.length - 2]} ${sobrenome}`;
    prenomes = partes.slice(0, -2);
  }
  const sobrenomeFinal = maiusculas
    ? sobrenome.toUpperCase()
    : sobrenome.split(/\s+/u).map((p) => p[0].toUpperCase() + p.slice(1).toLowerCase()).join(' ');
  return `${sobrenomeFinal}, ${prenomes.join(' ')}`;
}

export function formatarAutoresReferencia(autores: unknown, { maiusculas = true }: OpcoesFormatacaoNome = {}): string {
  const lista = (Array.isArray(autores) ? autores : [autores])
    .map((a) => String(a ?? '').trim())
    .filter(Boolean);
  if (!lista.length) return '';
  return lista.map((nome) => formatarNomeReferencia(nome, { maiusculas })).join('; ');
}

export function nomeDoCursoSemPrefixo(curso: unknown): string {
  return String(curso ?? '').replace(/^\s*Curso\s+de\s+/iu, '').trim();
}

// Rótulo curto para seletores apertados ("Mecânica-Aeronáutica"); o valor
// gravado e o texto das folhas continuam sendo o nome completo do curso.
export function especializacaoDoCurso(curso: unknown): string {
  return nomeDoCursoSemPrefixo(curso).replace(/^Engenharia\s+(?:de\s+)?/iu, '');
}

export function cursoComPrefixo(curso: unknown): string {
  const c = String(curso ?? '').trim();
  if (!c) return '';
  if (/^curso\s+de\s+/iu.test(c)) return c;
  return `Curso de ${c}`;
}

export function htmlFolhasIniciaisIta({
  autores,
  dados,
  ed,
  autoresHTML,
  autoresCapaHTML,
  id = '',
  temCoorientador = false,
}: EntradaFolhasIniciaisIta): { capa: string; rosto: string; ficha: string; aprovacao: string } {
  const esc = (valor: unknown): string => String(valor ?? '').replace(/[&<>"]/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] ?? c
  ));
  const titulo = (): string => ed('titulo', texto(dados.titulo), 'Título do Trabalho de Graduação');
  const cursoCapaValor = dados.curso ? cursoComPrefixo(dados.curso) : '';
  const cursoRostoValor = dados.curso ? nomeDoCursoSemPrefixo(dados.curso) : '';
  const cursoCapa = (): string => ed('curso', cursoCapaValor, 'Curso de Engenharia [nome do curso]');
  const cursoRosto = (): string => ed('curso', cursoRostoValor, 'Engenharia [nome do curso]');
  const ano = (): string => ed('ano', texto(dados.ano), '20XX', { unica: true });
  const autor = (i: number): string => ed(`autores.${i}`, autores[i], 'Nome completo do(a) autor(a)', { unica: true });
  const nomes = (): string => autores.map((_, i) => autor(i)).join('; ');
  const orientacao = apresentacaoOrientador(dados as DadosOrientacaoIta);
  // "Profa." sai com o "a" elevado, como a ita.cls (`Prof$^a$.`).
  const tratamento = (t: string): string => esc(t).replace(/^Prof(a)\./u, 'Prof<sup>$1</sup>.');
  const instituicaoDe = (papel: 'orientador' | 'coorientador'): string => texto(dados[`${papel}Instituicao`]);
  const comInstituicao = (nome: string, papel: 'orientador' | 'coorientador'): string =>
    (instituicaoDe(papel) ? `${nome} (${esc(instituicaoDe(papel))})` : nome);
  const orientador = (): string => (orientacao.titulo ? `${tratamento(orientacao.titulo)} ` : '')
    + ed('orientador', texto(dados.orientador), `Nome completo ${orientacao.papel === 'Orientadora' ? 'da orientadora' : 'do orientador'}`);
  const dadosCo = { ...dados, orientacaoPessoa: 'coorientador' };
  const coorientacao = apresentacaoOrientador(dadosCo as DadosOrientacaoIta);
  const coorientador = (): string => (coorientacao.titulo ? `${tratamento(coorientacao.titulo)} ` : '')
    + ed('coorientador', texto(dados.coorientador), `Nome completo ${coorientacao.papel === 'Co-orientadora' ? 'da co-orientadora' : 'do co-orientador'}`);
  const folhas = (): string => ed('folhas', texto(dados.folhas), '[número de folhas]', { unica: true });
  const assinatura = (nome: string, papel: string): string => `<div class="bloco-assinatura"><div class="linha-assinatura" aria-hidden="true"></div><p>${nome}</p><p>${papel}</p></div>`;
  const papelAutor = dados.autorGenero === 'feminino' ? 'Autora' : dados.autorGenero === 'masculino' ? 'Autor' : 'Autor(a)';
  // Com a instituição informada a folha de aprovação imprime "Nome (ITA)", sem a titulação.
  const nomeNaAprovacao = (papel: 'orientador' | 'coorientador'): string => (instituicaoDe(papel)
    ? comInstituicao(ed(papel, texto(dados[papel]), 'Nome completo'), papel)
    : (papel === 'orientador' ? orientador() : coorientador()));
  const assinaturas = autores.map((_, i) => assinatura(autor(i), papelAutor));
  assinaturas.push(assinatura(nomeNaAprovacao('orientador'), orientacao.papel));
  if (temCoorientador) assinaturas.push(assinatura(nomeNaAprovacao('coorientador'), coorientacao.papel));
  if (texto(dados.coordenador)) {
    assinaturas.push(assinatura(ed('coordenador', texto(dados.coordenador), 'Nome do coordenador'),
      `Coordenad${dados.coordenadorGenero === 'feminino' ? 'ora' : 'or'} do Curso de ${esc(nomeDoCursoSemPrefixo(dados.curso) || '[curso]')}`));
  }

  const coorientadorHTML = temCoorientador
    ? `<div class="coorientadores"><p>${coorientacao.papel}</p><div class="linha-coorientador"><span>${comInstituicao(coorientador(), 'coorientador')}</span><button type="button" class="pretextual-remover-coorientador" data-pretextual-act="remover-coorientador" data-id="${esc(id)}" aria-label="Remover co-orientador(a)" title="Remover co-orientador(a)">×</button></div></div>`
    : `<div class="coorientadores coorientador-vazio"><button type="button" class="pretextual-adicionar-coorientador" data-pretextual-act="adicionar-coorientador" data-id="${esc(id)}">+ Adicionar co-orientador(a)</button></div>`;

  const autoresRef = (): string => {
    const formatado = formatarAutoresReferencia(autores, { maiusculas: true });
    return formatado ? esc(formatado) : autor(0);
  };
  const autorCip0 = (): string => (autores[0] ? esc(formatarNomeReferencia(autores[0], { maiusculas: false, sobrenome: texto(dados.autorSobrenome) })) : autor(0));
  const cursoLimpo = (): string => esc(nomeDoCursoSemPrefixo(dados.curso || 'Engenharia [nome do curso]'));
  const graduacaoCurso = (): string => {
    const nomeCurso = nomeDoCursoSemPrefixo(dados.curso || '');
    return nomeCurso ? `Graduação em ${esc(nomeCurso)}` : 'Graduação em Engenharia [nome do curso]';
  };

  return {
    // A capa leva a MARCA DA INSTITUIÇÃO, como o modelo oficial que o ITA
    // publica (`4.Modelo_TG.pdf`) — o produto reproduz o modelo, e um modelo
    // com marca sem a marca não é o mesmo modelo. O arquivo e a procedência
    // estão em `frontend/imagens/instituicoes/` (ver o LEIA-ME.md de lá); a
    // posição e o tamanho são os medidos no PDF, na regra `.marca-ita` de
    // `tg-ita.css`.
    capa: `<header>Instituto Tecnológico de Aeronáutica</header>
      <img class="marca-ita" src="imagens/instituicoes/ita-marca.png" alt="Marca do Instituto Tecnológico de Aeronáutica">
      <div class="autores autores-capa">${autoresCapaHTML}</div>
      <h1>${titulo()}</h1><p class="tipo-trabalho">Trabalho de Graduação</p>
      <p class="ano-capa">${ano()}</p><footer>${cursoCapa()}</footer>`,
    rosto: `${texto(dados.cdu) ? `<p class="cdu-rosto">CDU ${ed('cdu', texto(dados.cdu), '681.3', { unica: true })}</p>` : ''}<div class="autores">${autoresHTML}</div><h1>${titulo()}</h1>
      <div class="orientadores"><p>${orientacao.papel}</p><p>${comInstituicao(orientador(), 'orientador')}</p>
      ${coorientadorHTML}</div>
      <p class="curso-rosto">${cursoRosto()}</p>
      <footer><p>São José dos Campos</p><p>Instituto Tecnológico de Aeronáutica</p><p class="ano-rosto">${ano()}</p></footer>`,
    ficha: `<h1>Dados Internacionais de Catalogação-na-Publicação (CIP)<br>Divisão de Informação e Documentação</h1>
      <section class="caixa-cip"><p>${autorCip0()}.<br>${titulo()} / ${nomes()}. — São José dos Campos, ${ano()}.<br>
      ${folhas()} f.<br>Trabalho de Graduação — ${cursoLimpo()} — Instituto Tecnológico de Aeronáutica, ${ano()}.<br>
      ${orientacao.papel}: ${orientador()}.${temCoorientador ? ` ${coorientacao.papel}: ${coorientador()}.` : ''}</p>
      <p class="assuntos-cip">${ed('assuntosCip', texto(dados.assuntosCip), '1. [Palavra-chave 1]. 2. [Palavra-chave 2]. 3. [Palavra-chave 3].')} Instituto Tecnológico de Aeronáutica. Título.</p></section>
      <section class="referencia-cip"><h2>REFERÊNCIA BIBLIOGRÁFICA</h2><p>${autoresRef()}. <b>${titulo()}.</b> ${ano()}. ${folhas()} f. Trabalho de Conclusão de Curso. (${graduacaoCurso()}) – Instituto Tecnológico de Aeronáutica, São José dos Campos, ${ano()}.</p></section>
      <section class="cessao-cip"><h2>CESSÃO DE DIREITOS</h2>
      <p><span class="rotulo-cip">NOME DO(S) AUTOR(ES):</span> ${nomes()}</p>
      <p><span class="rotulo-cip">TÍTULO DO TRABALHO:</span> ${titulo()}</p>
      <p><span class="rotulo-cip">TIPO DO TRABALHO/ANO:</span> Graduação / ${ano()}</p></section>
      <p class="texto-direitos">É concedida ao Instituto Tecnológico de Aeronáutica permissão para reproduzir cópias deste trabalho de graduação e para emprestar ou vender cópias somente para propósitos acadêmicos e científicos. O(s) autor(es) reserva(m) outros direitos de publicação e nenhuma parte deste trabalho de graduação pode ser reproduzida sem a autorização do(s) autor(es).</p>
      <div class="autores-direitos">${autores.map((_, i) => `<div><div class="linha-assinatura" aria-hidden="true"></div><p>${autor(i)}<br>${ed(`enderecoAutor${i + 1}`, texto(dados[`enderecoAutor${i + 1}`]), 'Endereço do(a) autor(a)')}<br>${ed(`localAutor${i + 1}`, texto(dados[`localAutor${i + 1}`]), 'XXXXX-XXX, Cidade - UF')}</p></div>`).join('')}</div>`,
    aprovacao: `<h1>${titulo()}</h1><p class="descricao-aprovacao">Essa publicação foi aceita como Relatório Final de Trabalho de Graduação.</p>
      <div class="assinaturas assinaturas-${assinaturas.length}">${assinaturas.join('')}</div>
      <footer>São José dos Campos, ${ed('dataAprovacao', texto(dados.dataAprovacao), 'XX de [mês]', { unica: true })}${/\d{4}\s*$/u.test(texto(dados.dataAprovacao)) ? '' : ` de ${ano()}`}</footer>`,
  };
}

/**
 * A FOLHA DE REGISTRO DO DOCUMENTO — a última folha do TG, fora da numeração e
 * do sumário. O formulário é o `2.Folha_de_registro_(TG).doc` do modelo do ITA
 * (o arquivo oficial, convertido pelo LibreOffice para conferência): doze campos
 * numa tabela de quatro colunas, cabeçalho e campos 5–12 em `colspan="4"`, e só
 * a linha 1–4 com as quatro células.
 *
 * Geometria e desenho vêm do `mockup-tcc/sections/10-pos-textuais.html` e do
 * `mockup-tcc/skill.md`: folha A4, caixa interna em x 25–184mm / y 38–257mm
 * (159×219mm), rótulos de 8pt, valores de 9–10pt, resumo com passo de 17,3pt,
 * grade preta de .75pt. Quem prova é
 * `testes/retrato-app.py --conferir-registro`.
 *
 * Campos que a Biblioteca preenche (2, 3 e 9) saem com a instrução oficial do
 * formulário; os outros vêm dos dados do trabalho e continuam editáveis na
 * folha, como o resto das páginas do TG.
 */
export function htmlFolhaRegistroIta({ dados = {}, ed = () => '', estiloResumo = '' }: EntradaFolhaRegistroIta): string {
  const esc = (valor: unknown): string => String(valor ?? '').replace(/[&<>"]/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] ?? c
  ));
  const autores = (Array.isArray(dados.autores) ? dados.autores : [])
    .map((a) => String(a ?? '').trim()).filter(Boolean);
  const nomes = autores.length
    ? autores.map((_, i) => ed(`autores.${i}`, autores[i], 'Nome completo do(a) autor(a)', { unica: true })).join('<br>')
    : ed('autores.0', '', 'Nome completo do(a) autor(a)', { unica: true });
  const curso = nomeDoCursoSemPrefixo(dados.curso || '');
  const orientacao = apresentacaoOrientador(dados as DadosOrientacaoIta);
  const temCoorientador = Boolean(String(dados.coorientador || '').trim());
  const coorientacao = apresentacaoOrientador({ ...dados, orientacaoPessoa: 'coorientador' } as DadosOrientacaoIta);
  const tratamento = (t: string): string => esc(t).replace(/^Prof(a)\./u, 'Prof<sup>$1</sup>.');
  const campo = (rotulo: string, conteudo: string, classe = ''): string => (
    `<tr class="${classe}"><td class="campo-registro" colspan="4">`
    + `<strong>${esc(rotulo)}</strong>${conteudo}</td></tr>`
  );
  return `<table class="folha-registro" aria-label="Folha de Registro do Documento">
    <colgroup><col><col><col><col></colgroup>
    <tbody>
      <tr class="registro-cabecalho"><th colspan="4" scope="colgroup">FOLHA DE REGISTRO DO DOCUMENTO
        <small>(ver instruções no capítulo 7)</small></th></tr>
      <tr class="registro-identificacao">
        <td><strong>1. CLASSIFICAÇÃO/TIPO</strong>TC</td>
        <td><strong>2. DATA</strong><em>deixe em branco</em></td>
        <td><strong>3. REGISTRO N°</strong><em>deixe em branco</em></td>
        <td><strong>4. N° DE PÁGINAS</strong>${ed('paginasRegistro', texto(dados.paginasRegistro), 'Número total, da folha de rosto até a última', { unica: true })}</td>
      </tr>
      ${campo('5. TÍTULO E SUBTÍTULO:', `<p>${ed('titulo', texto(dados.titulo), 'Título do Trabalho de Graduação')}</p>`, 'registro-linha-5')}
      ${campo('6. AUTOR(ES):', `<p>${nomes}</p>`, 'registro-linha-6')}
      ${campo('7. INSTITUIÇÃO(ÕES)/ÓRGÃO(S) INTERNO(S)/DIVISÃO(ÕES):', '<p>Instituto Tecnológico de Aeronáutica - ITA</p>', 'registro-linha-7')}
      ${campo('8. PALAVRAS-CHAVE SUGERIDAS PELO AUTOR:', `<p>${ed('palavrasChave', texto(dados.palavrasChave), 'palavra-chave 1. palavra-chave 2.')}</p>`, 'registro-linha-8')}
      ${campo('9. PALAVRAS-CHAVE RESULTANTES DE INDEXAÇÃO:', texto(dados.registroPalavrasResult)
    ? `<p>${ed('registroPalavrasResult', texto(dados.registroPalavrasResult), 'Preenchido pela Biblioteca')}</p>`
    : '<p><em>Solicite o preenchimento dos campos 2, 3 e 9 — envie este formulário para doc.pt@ita.br</em></p>', 'registro-linha-9')}
      ${campo('10. APRESENTAÇÃO:', '<p class="sigilo">'
        + `${ed('registroNacional', texto(dados.registroNacional) || '( X ) Nacional', '( X ) Nacional     ( ) Internacional', { unica: true })}</p>`
        + `<p>ITA, São José dos Campos. Curso de Graduação em ${curso
          ? ed('curso', curso, 'Engenharia [nome do curso]')
          : ed('curso', '', 'Engenharia [nome do curso]')}. `
        + `${esc(orientacao.papel)}: ${orientacao.titulo ? `${tratamento(orientacao.titulo)} ` : ''}`
        + `${ed('orientador', texto(dados.orientador), `Nome completo ${orientacao.papel === 'Orientadora' ? 'da orientadora' : 'do orientador'}`)}`
        + (temCoorientador
          ? `; ${esc(coorientacao.papel.toLocaleLowerCase('pt-BR'))}: ${coorientacao.titulo ? `${tratamento(coorientacao.titulo)} ` : ''}`
            + `${ed('coorientador', texto(dados.coorientador), 'Nome completo do(a) co-orientador(a)')}`
          : '')
        + `. Publicado em ${ed('ano', texto(dados.ano), '20XX', { unica: true })}.</p>`, 'registro-linha-10')}
      ${campo('11. RESUMO:', `<p${estiloResumo ? ` style="${estiloResumo}"` : ''}>${ed('resumo', texto(dados.resumo), 'Reproduza aqui o resumo do Trabalho de Graduação.')}</p>`, 'registro-linha-11 resumo')}
      ${campo('12. GRAU DE SIGILO:', `<p class="sigilo">${ed('registroSigilo', texto(dados.registroSigilo) || '( X ) OSTENSIVO     ( ) RESERVADO     ( ) SECRETO', '( X ) OSTENSIVO   ( ) RESERVADO   ( ) SECRETO', { unica: true })}</p>`, 'registro-linha-12')}
    </tbody>
  </table>`;
}

/**
 * A FOLHA DE REGISTRO DO DOCUMENTO da PÓS-GRADUAÇÃO.
 *
 * É o MESMO formulário do TG — doze campos, com a mesma numeração —, e a prova
 * está no `ita.cls` (`\itaFRD`, l.1216): o `\itaFRD` é chamado na última linha
 * do `tese.tex`, antes do `\end{document}`. O que muda é o desenho: o do TG vem
 * do `2.Folha_de_registro_(TG).doc` (classes `.folha-registro*`), e o da pós vem
 * do `tabularx` do próprio `.cls` — a que o `tese-ita.css` dá forma com
 * `.ita-frd` (medida: `.resumo` de 118 mm é o `\parbox[t][12cm]` do cls; os
 * rótulos numerados são `\scriptsize`, daí os 7,9696 pt de `.rotulo-campo`).
 *
 * A classificação (campo 1) é derivada do tipo do trabalho: o cls imprime `TC`
 * para TG, `DM` para mestrado e `TD` para doutorado.
 */
export function htmlFolhaRegistroTeseIta({ dados = {}, ed = () => '', estiloResumo = '' }: EntradaFolhaRegistroIta): string {
  const esc = (valor: unknown): string => String(valor ?? '').replace(/[&<>"]/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] ?? c
  ));
  const autores = (Array.isArray(dados.autores) ? dados.autores : [])
    .map((a) => String(a ?? '').trim()).filter(Boolean);
  const nomes = autores.length
    ? autores.map((_, i) => ed(`autores.${i}`, autores[i], 'Nome completo do(a) autor(a)', { unica: true })).join('<br>')
    : ed('autores.0', '', 'Nome completo do(a) autor(a)', { unica: true });
  // Campo 1 do cls: TC (TG), DM (mestrado) e TD (doutorado).
  const tipo = String(dados.tipoTrabalho ?? '').toLocaleLowerCase('pt-BR');
  const classificacao = tipo.startsWith('tese') || tipo.includes('doutor') ? 'TD' : 'DM';
  /** O rótulo numerado, que o cls imprime em `\scriptsize`. */
  const rotulo = (texto: string): string => `<span class="rotulo-campo">${esc(texto)}</span>`;
  /**
   * Uma linha de campo: o rótulo em cima e o valor embaixo, como no cls. Cada um
   * pode receber a sua classe — o `.resumo` da altura medida vai no VALOR (é a
   * caixa que o `\parbox[t][12cm]` do cls dimensiona).
   */
  const campo = (texto: string, conteudo: string, classeRotulo = '', classeValor = ''): string => (
    `<tr class="campo${classeRotulo ? ' ' + classeRotulo : ''}"><td colspan="4">${rotulo(texto)}</td></tr>`
    + `<tr class="valor${classeValor ? ' ' + classeValor : ''}"><td colspan="4">${conteudo}</td></tr>`
  );
  return `<div class="ita-frd"><table aria-label="Folha de Registro do Documento">
    <colgroup><col><col><col><col></colgroup>
    <tbody>
      <tr><td class="titulo" colspan="4">FOLHA DE REGISTRO DO DOCUMENTO</td></tr>
      <tr class="cabecalho-campos">
        <td>${rotulo('1. CLASSIFICAÇÃO/TIPO')}</td>
        <td>${rotulo('2. DATA')}</td>
        <td>${rotulo('3. DOCUMENTO Nº')}</td>
        <td>${rotulo('4. Nº DE PÁGINAS')}</td>
      </tr>
      <tr class="valores">
        <td class="classificacao">${classificacao}</td>
        <td class="em-branco"><em>deixe em branco</em></td>
        <td class="em-branco"><em>deixe em branco</em></td>
        <td>${ed('paginasRegistro', texto(dados.paginasRegistro), 'Da folha de rosto à última', { unica: true })}</td>
      </tr>
      ${campo('5. TÍTULO E SUBTÍTULO:', `<p>${ed('titulo', texto(dados.titulo), 'Título da tese ou dissertação')}</p>`)}
      ${campo('6. AUTOR(ES):', `<p>${nomes}</p>`)}
      ${campo('7. INSTITUIÇÃO(ÕES)/ÓRGÃO(S) INTERNO(S)/DIVISÃO(ÕES):',
    `<p>${ed('registroOrgaoInterno', texto(dados.registroOrgaoInterno), 'Instituto Tecnológico de Aeronáutica – ITA')}</p>`)}
      ${campo('8. PALAVRAS-CHAVE SUGERIDAS PELO AUTOR(A):',
    `<p>${ed('palavrasChave', texto(dados.palavrasChave), 'palavra-chave 1. palavra-chave 2.')}</p>`)}
      ${campo('9. PALAVRAS-CHAVE RESULTANTES DE INDEXAÇÃO:',
    `<p>${ed('registroPalavrasResult', texto(dados.registroPalavrasResult), 'Preenchido pela Biblioteca')}</p>`)}
      ${campo('10. APRESENTAÇÃO:',
    `<p class="apresentacao">${ed('registroNacional', texto(dados.registroNacional) || '( X ) Nacional     ( ) Internacional', '( X ) Nacional     ( ) Internacional', { unica: true })}</p>`
    + `<p>${ed('registroApresentacao', texto(dados.registroApresentacao), 'Texto de apresentação do trabalho')}</p>`)}
      ${campo('11. RESUMO:', `<p${estiloResumo ? ` style="${estiloResumo}"` : ''}>${ed('resumo', texto(dados.resumo), 'Reproduza aqui o resumo da tese ou dissertação.')}</p>`, '', 'resumo')}
      ${campo('12. GRAU DE SIGILO:',
    `<p class="grau-sigilo-opcoes">${ed('registroSigilo', texto(dados.registroSigilo) || '( X ) OSTENSIVO     ( ) RESERVADO     ( ) SECRETO', '( X ) OSTENSIVO   ( ) RESERVADO   ( ) SECRETO', { unica: true })}</p>`,
    'grau-sigilo')}
    </tbody>
  </table></div>`;
}
