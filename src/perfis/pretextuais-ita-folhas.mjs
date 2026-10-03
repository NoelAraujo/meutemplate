// Composição das quatro primeiras folhas, a partir das medidas do Modelo_TG.pdf.
// Todos os valores do trabalho continuam sendo editados no bloco pré-textual.
export function htmlFolhasIniciaisIta({ autores, dados, ed, autoresHTML, autoresCapaHTML }) {
  const titulo = () => ed('titulo', dados.titulo || '', 'Título do Trabalho de Graduação');
  const curso = () => ed('curso', dados.curso || '', 'Curso de Engenharia [nome do curso]');
  const ano = () => ed('ano', dados.ano || '', '20XX', { unica: true });
  const autor = (i) => ed(`autores.${i}`, autores[i], 'Nome completo do(a) autor(a)', { unica: true });
  const nomes = () => autores.map((_, i) => autor(i)).join('; ');
  const orientador = () => ed('orientador', dados.orientador || '', 'Titulação e nome completo do(a) orientador(a)');
  const coorientador = () => ed('coorientador', dados.coorientador || '', 'Nome completo do(a) coorientador(a)');
  const folhas = () => ed('folhas', dados.folhas || '', '[número de folhas]', { unica: true });
  const assinatura = (nome, papel) => `<div class="bloco-assinatura"><div class="linha-assinatura" aria-hidden="true"></div><p>${nome}</p><p>${papel}</p></div>`;
  const assinaturas = autores.map((_, i) => assinatura(autor(i), 'Autor(a)'));
  assinaturas.push(assinatura(orientador(), 'Orientador(a)'));
  if (dados.coorientador) assinaturas.push(assinatura(coorientador(), 'Co-orientador(a)'));

  return {
    capa: `<header>Instituto Tecnológico de Aeronáutica</header>
      <img class="marca-ita" src="mockup-tcc/sections/ita-logo.png" alt="Marca do ITA">
      <div class="autores autores-capa">${autoresCapaHTML}</div>
      <h1>${titulo()}</h1><p class="tipo-trabalho">Trabalho de Graduação</p>
      <p class="ano-capa">${ano()}</p><footer>${curso()}</footer>`,
    rosto: `<div class="autores">${autoresHTML}</div><h1>${titulo()}</h1>
      <div class="orientadores"><p>Orientador(a)</p><p>${orientador()}</p>
      <div class="coorientadores"><p>Co-orientador(a)</p><p>${coorientador()}</p></div></div>
      <p class="curso-rosto">${curso()}</p>
      <footer><p>São José dos Campos</p><p>Instituto Tecnológico de Aeronáutica</p><p class="ano-rosto">${ano()}</p></footer>`,
    ficha: `<h1>Dados Internacionais de Catalogação-na-Publicação (CIP)<br>Divisão de Informação e Documentação</h1>
      <section class="caixa-cip"><p>${autor(0)}.<br>${titulo()} / ${nomes()}. — São José dos Campos, ${ano()}.<br>
      ${folhas()} f.<br>Trabalho de Graduação — ${curso()} — Instituto Tecnológico de Aeronáutica, ${ano()}.<br>
      Orientador(a): ${orientador()}. Co-orientador(a): ${coorientador()}.</p>
      <p class="assuntos-cip">${ed('assuntosCip', dados.assuntosCip || '', '1. [Palavra-chave 1]. 2. [Palavra-chave 2]. 3. [Palavra-chave 3].')} Instituto Tecnológico de Aeronáutica. Título.</p></section>
      <section class="referencia-cip"><h2>REFERÊNCIA BIBLIOGRÁFICA</h2><p>${nomes()}. <b>${titulo()}.</b> ${ano()}. ${folhas()} f. Trabalho de Graduação — ${curso()} — Instituto Tecnológico de Aeronáutica, São José dos Campos, ${ano()}.</p></section>
      <section class="cessao-cip"><h2>CESSÃO DE DIREITOS</h2>
      <p><span class="rotulo-cip">NOME DO(S) AUTOR(ES):</span> ${nomes()}</p>
      <p><span class="rotulo-cip">TÍTULO DO TRABALHO:</span> ${titulo()}</p>
      <p><span class="rotulo-cip">TIPO DO TRABALHO/ANO:</span> Graduação / ${ano()}</p></section>
      <p class="texto-direitos">É concedida ao Instituto Tecnológico de Aeronáutica permissão para reproduzir cópias deste trabalho de graduação e para emprestar ou vender cópias somente para propósitos acadêmicos e científicos. O(s) autor(es) reserva(m) outros direitos de publicação e nenhuma parte deste trabalho de graduação pode ser reproduzida sem a autorização do(s) autor(es).</p>
      <div class="autores-direitos">${autores.map((_, i) => `<div><div class="linha-assinatura" aria-hidden="true"></div><p>${autor(i)}<br>${ed(`enderecoAutor${i + 1}`, dados[`enderecoAutor${i + 1}`] || '', 'Endereço do(a) autor(a)')}<br>${ed(`localAutor${i + 1}`, dados[`localAutor${i + 1}`] || '', 'XXXXX-XXX, Cidade - UF')}</p></div>`).join('')}</div>`,
    aprovacao: `<h1>${titulo()}</h1><p class="descricao-aprovacao">Essa publicação foi aceita como Relatório Final de Trabalho de Graduação.</p>
      <div class="assinaturas assinaturas-${assinaturas.length}">${assinaturas.join('')}</div>
      <footer>São José dos Campos, ${ed('dataAprovacao', dados.dataAprovacao || '', 'XX de [mês]', { unica: true })} de ${ano()}</footer>`,
  };
}
