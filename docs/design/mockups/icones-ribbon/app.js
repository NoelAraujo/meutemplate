(function () {
  'use strict';

  var D = window.MockupDados;
  var I = window.MockupIcones;
  if (!D || !I) return;

  var CHAVE_PREFS = 'meutemplate-icones-ribbon-prefs-v1';
  var CHAVE_FAV = 'meutemplate-icones-ribbon-favoritos-v1';
  var FAV_MAX = 24;

  var ESTILO_ATUAL = {
    '--rb-raio-item': '6px',
    '--rb-raio-grupo': '0px',
    '--rb-item-width': '84px',
    '--rb-item-min': '62px',
    '--rb-item-gap': '2px',
    '--rb-font-label': '"Hanken Grotesk", "Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif',
    '--rb-font-group': '"Hanken Grotesk", "Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif',
    '--rb-label-size': '11.5px',
    '--rb-label-weight': '500',
    '--rb-group-size': '11px',
    '--rb-group-weight': '600',
    '--rb-group-tracking': '0',
    '--rb-group-transform': 'none'
  };

  var MOSTRA = [
    { id: 'template', curto: 'Template' },
    { id: 'texto-literal', curto: 'Texto' },
    { id: 'codigo-latex', curto: 'LaTeX' },
    { id: 'exemplo', curto: 'Exemplo' },
    { id: 'exemplo-atividades', curto: 'Atividades' },
    { id: 'limpar', curto: 'Limpar' },
    { id: 'autor-data', curto: 'Autor-data' },
    { id: 'numerico', curto: 'Numérico' }
  ];

  var CORES_FITA = ['band', 'ink', 'accent', 'selected', 'iconAccent'];

  var ESTADOS_PROVA = [
    { nome: 'Normal', classe: 'estado-normal' },
    { nome: 'Hover', classe: 'estado-hover' },
    { nome: 'Selecionado', classe: 'estado-ativo rb-ativo' },
    { nome: 'Desabilitado', classe: 'estado-desabilitado' },
    { nome: 'Foco de teclado', classe: 'estado-foco' }
  ];

  var TAMANHOS_PROVA = [16, 20, 24, 32];

  var MAPA_ESTILO = {
    '--rb-raio-item': '--ribbon-raio-item',
    '--rb-raio-grupo': '--ribbon-raio-grupo',
    '--rb-item-width': '--ribbon-item-largura',
    '--rb-item-min': '--ribbon-item-altura-min',
    '--rb-item-gap': '--ribbon-item-vao',
    '--rb-font-label': '--ribbon-fonte-rotulo',
    '--rb-font-group': '--ribbon-fonte-grupo',
    '--rb-label-size': '--ribbon-rotulo-tamanho',
    '--rb-label-weight': '--ribbon-rotulo-peso',
    '--rb-group-size': '--ribbon-grupo-tamanho',
    '--rb-group-weight': '--ribbon-grupo-peso',
    '--rb-group-tracking': '--ribbon-grupo-tracking',
    '--rb-group-transform': '--ribbon-grupo-caixa'
  };

  var estado = {
    direcao: 'editorial',
    familia: 'fio',
    tema: 'claro',
    densidade: 'grande',
    antes: true,
    comandoProva: 'template'
  };

  var favoritos = [];
  var pressionados = {};
  var itensPorId = {};
  var grupoDoItem = {};
  var DOM = {};
  var avisoTimer = 0;

  function $(id) { return document.getElementById(id); }

  function h(tag, attrs, filhos) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (key) {
        var value = attrs[key];
        if (value == null || value === false) return;
        if (key === 'class') node.className = value;
        else if (key === 'texto') node.textContent = value;
        else if (key === 'html') node.innerHTML = value;
        else if (key === 'dataset') {
          Object.keys(value).forEach(function (dataKey) { node.dataset[dataKey] = value[dataKey]; });
        } else if (key === 'style') {
          Object.keys(value).forEach(function (styleKey) { node.style.setProperty(styleKey, value[styleKey]); });
        } else if (key === 'hidden') node.hidden = !!value;
        else if (key === 'disabled') node.disabled = !!value;
        else if (key === 'value') node.value = value;
        else if (key === 'checked') node.checked = !!value;
        else node.setAttribute(key, value);
      });
    }
    if (filhos != null) {
      var lista = Array.isArray(filhos) ? filhos : [filhos];
      lista.forEach(function (filho) {
        if (filho == null || filho === false) return;
        node.appendChild(typeof filho === 'object' && filho !== null ? filho : document.createTextNode(String(filho)));
      });
    }
    return node;
  }

  function zeroDois(n) { return n < 10 ? '0' + n : String(n); }

  function kebab(nome) {
    return nome.replace(/[A-Z]/g, function (letra) { return '-' + letra.toLowerCase(); });
  }

  function acharDirecao(id) {
    for (var i = 0; i < D.DIRECOES.length; i++) if (D.DIRECOES[i].id === id) return D.DIRECOES[i];
    return null;
  }

  function lerJson(chave, padrao) {
    try {
      var bruto = window.localStorage.getItem(chave);
      return bruto ? JSON.parse(bruto) : padrao;
    } catch (erro) {
      return padrao;
    }
  }

  function gravarJson(chave, valor) {
    try { window.localStorage.setItem(chave, JSON.stringify(valor)); } catch (erro) { /* armazenamento indisponível */ }
  }

  function normalizarCombo(combo) {
    if (!combo || !acharDirecao(combo.direcao) || !I.FAMILIAS[combo.familia]) return null;
    if (combo.tema !== 'claro' && combo.tema !== 'escuro') return null;
    if (combo.densidade !== 'grande' && combo.densidade !== 'compacta') return null;
    return { direcao: combo.direcao, familia: combo.familia, tema: combo.tema, densidade: combo.densidade };
  }

  function idCombo(combo) {
    return [combo.direcao, combo.familia, combo.tema, combo.densidade].join('|');
  }

  function rotuloCombo(combo) {
    var dir = acharDirecao(combo.direcao);
    var fam = I.FAMILIAS[combo.familia];
    if (!dir || !fam) return '';
    return dir.nome + ' · ' + fam.nome + ' · ' + (combo.tema === 'claro' ? 'claro' : 'escuro') + ' · ' + (combo.densidade === 'grande' ? 'grande' : 'compacto');
  }

  function carregarPreferencias() {
    var salvo = lerJson(CHAVE_PREFS, null);
    if (salvo && typeof salvo === 'object') {
      if (acharDirecao(salvo.direcao)) estado.direcao = salvo.direcao;
      if (I.FAMILIAS[salvo.familia]) estado.familia = salvo.familia;
      if (salvo.tema === 'claro' || salvo.tema === 'escuro') estado.tema = salvo.tema;
      if (salvo.densidade === 'grande' || salvo.densidade === 'compacta') estado.densidade = salvo.densidade;
      if (typeof salvo.antes === 'boolean') estado.antes = salvo.antes;
      if (itensPorId[salvo.comandoProva]) estado.comandoProva = salvo.comandoProva;
    }
    if (!I.FAMILIAS[estado.familia]) estado.familia = acharDirecao(estado.direcao).familiaPadrao;
  }

  function carregarFavoritos() {
    var salvo = lerJson(CHAVE_FAV, []);
    if (!Array.isArray(salvo)) return;
    var vistos = {};
    salvo.forEach(function (item) {
      var combo = normalizarCombo(item);
      if (!combo) return;
      var id = idCombo(combo);
      if (vistos[id]) return;
      vistos[id] = true;
      if (favoritos.length < FAV_MAX) favoritos.push(combo);
    });
  }

  function gravarPreferencias() {
    gravarJson(CHAVE_PREFS, {
      direcao: estado.direcao,
      familia: estado.familia,
      tema: estado.tema,
      densidade: estado.densidade,
      antes: estado.antes,
      comandoProva: estado.comandoProva
    });
  }

  function animarAviso(mensagem) {
    if (!DOM.aviso) return;
    DOM.aviso.textContent = mensagem;
    DOM.aviso.hidden = false;
    DOM.aviso.classList.add('aviso--visivel');
    window.clearTimeout(avisoTimer);
    avisoTimer = window.setTimeout(function () {
      DOM.aviso.classList.remove('aviso--visivel');
      window.setTimeout(function () { DOM.aviso.hidden = true; }, 220);
    }, 2800);
  }

  function tokensDePele(elemento, tokens, estilo) {
    Object.keys(tokens).forEach(function (chave) {
      elemento.style.setProperty('--rb-' + kebab(chave), tokens[chave]);
    });
    Object.keys(estilo).forEach(function (chave) {
      elemento.style.setProperty(chave, estilo[chave]);
    });
  }

  function aplicarTokens(elemento, dir, tema, familiaId) {
    tokensDePele(elemento, dir.tokens[tema], dir.estilo);
    var fam = I.FAMILIAS[familiaId] || I.FAMILIAS.fio;
    elemento.style.setProperty('--rb-icone-familia', '"' + familiaId + '"');
    elemento.style.setProperty('--rb-icone-traco', fam.traco ? fam.traco + 'px' : '0px');
    elemento.style.setProperty('--rb-icone-ponta', fam.ponta || 'round');
    elemento.style.setProperty('--rb-icone-juncao', fam.juncao || 'round');
  }

  function aplicarTokensAtual(elemento, tema) {
    tokensDePele(elemento, D.ATUAL[tema], ESTILO_ATUAL);
  }

  function aplicarFonteLab() {
    var dir = acharDirecao(estado.direcao);
    if (!dir) return;
    var claro = dir.tokens.claro;
    document.documentElement.style.setProperty('--lab-accent', claro.accent);
    document.documentElement.style.setProperty('--lab-accent-ink', claro.onAccent);
  }

  function atualizarEscopos() {
    var dir = acharDirecao(estado.direcao);
    var escopos = document.querySelectorAll('.demo-vivo');
    for (var i = 0; i < escopos.length; i++) {
      aplicarTokens(escopos[i], dir, estado.tema, estado.familia);
      escopos[i].setAttribute('data-direcao', estado.direcao);
      escopos[i].setAttribute('data-tema', estado.tema);
    }
    if (DOM.faixaAntes) {
      aplicarTokensAtual(DOM.faixaAntes, estado.tema);
      DOM.faixaAntes.setAttribute('data-tema', estado.tema);
      DOM.faixaAntes.setAttribute('data-densidade', estado.densidade);
    }
    if (DOM.faixaDepois) DOM.faixaDepois.setAttribute('data-densidade', estado.densidade);
  }

  function montarMapas() {
    D.RIBBON.grupos.forEach(function (grupo) {
      grupo.itens.forEach(function (item) {
        itensPorId[item.id] = item;
        grupoDoItem[item.id] = grupo.titulo;
        if (item.tipo === 'toggle' || item.tipo === 'radio') pressionados[item.id] = !!item.inicial;
      });
    });
  }

  function popularSeletores() {
    DOM.selDirecao.replaceChildren();
    D.DIRECOES.forEach(function (dir) {
      DOM.selDirecao.appendChild(h('option', { value: dir.id, texto: dir.nome }));
    });
    DOM.selFamilia.replaceChildren();
    I.ORDEM_FAMILIAS.forEach(function (id) {
      var fam = I.FAMILIAS[id];
      DOM.selFamilia.appendChild(h('option', { value: id, texto: fam.nome + ' — ' + fam.resumo }));
    });
    DOM.selProva.replaceChildren();
    D.RIBBON.grupos.forEach(function (grupo) {
      var grupoOpcoes = h('optgroup', { label: grupo.titulo });
      grupo.itens.forEach(function (item) {
        grupoOpcoes.appendChild(h('option', { value: item.id, texto: item.rotulo }));
      });
      DOM.selProva.appendChild(grupoOpcoes);
    });
  }

  function montarBotaoFaixa(item, ehAtual) {
    var botao = h('button', { type: 'button', class: 'rb-item', dataset: { command: item.id } });
    if (item.perigo) botao.dataset.perigo = 'sim';
    if (item.tituloApp) botao.title = item.tituloApp;
    var ico = h('span', { class: 'rb-icone', 'aria-hidden': 'true' });
    ico.innerHTML = ehAtual ? I.atual(item.atual, 30) : I.icone(item.id, estado.familia, 30);
    botao.appendChild(ico);
    botao.appendChild(h('span', { class: 'rb-rotulo', texto: item.rotulo }));
    if (item.tipo === 'toggle' || item.tipo === 'radio') {
      var ativo = !!pressionados[item.id];
      botao.setAttribute('aria-pressed', ativo ? 'true' : 'false');
      if (ativo) botao.classList.add('rb-ativo');
    }
    return botao;
  }

  function montarFaixa(escopo, prefixo, ehAtual) {
    var faixa = h('div', { class: 'rb-faixa', role: 'region', tabindex: '0' });
    faixa.setAttribute('aria-label', (ehAtual ? 'Ribbon atual' : 'Ribbon com a direção escolhida') + ' — categoria Layout');
    D.RIBBON.grupos.forEach(function (grupo, indice) {
      var secao = h('section', { class: 'rb-grupo', dataset: { grupo: grupo.id } });
      var titulo = h('span', { class: 'rb-grupo-titulo', id: prefixo + '-titulo-' + grupo.id });
      titulo.appendChild(h('span', { class: 'rb-grupo-num', 'aria-hidden': 'true', texto: zeroDois(indice + 1) }));
      titulo.appendChild(h('span', { class: 'rb-grupo-nome', texto: grupo.titulo }));
      var ferramentas = h('div', { class: 'rb-ferramentas' });
      grupo.itens.forEach(function (item) { ferramentas.appendChild(montarBotaoFaixa(item, ehAtual)); });
      secao.setAttribute('aria-labelledby', titulo.id);
      secao.appendChild(titulo);
      secao.appendChild(ferramentas);
      faixa.appendChild(secao);
    });
    escopo.replaceChildren(faixa);
  }

  function montarFaixas() {
    montarFaixa(DOM.faixaAntes, 'antes', true);
    montarFaixa(DOM.faixaDepois, 'depois', false);
  }

  function montarSaltos() {
    DOM.saltos.replaceChildren();
    D.RIBBON.grupos.forEach(function (grupo) {
      var botao = h('button', { type: 'button', class: 'salto', texto: grupo.titulo, title: 'Ir para o grupo ' + grupo.titulo });
      botao.addEventListener('click', function () { rolarParaGrupo(grupo.id); });
      DOM.saltos.appendChild(botao);
    });
  }

  function rolarParaGrupo(id) {
    var faixa = DOM.faixaDepois ? DOM.faixaDepois.querySelector('.rb-faixa') : null;
    if (!faixa) return;
    var grupo = faixa.querySelector('.rb-grupo[data-grupo="' + id + '"]');
    if (!grupo) return;
    var alvo = grupo.getBoundingClientRect().left - faixa.getBoundingClientRect().left + faixa.scrollLeft - 10;
    var suave = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    faixa.scrollTo({ left: Math.max(0, alvo), behavior: suave ? 'smooth' : 'auto' });
  }

  function montarMini(dir, familiaId) {
    var mini = h('div', { class: 'rb-mini', dataset: { direcao: dir.id } });
    mini.setAttribute('aria-hidden', 'true');
    aplicarTokens(mini, dir, 'claro', familiaId);
    var faixa = h('div', { class: 'rb-faixa rb-faixa--mini' });
    var grupo = h('section', { class: 'rb-grupo', dataset: { grupo: 'documento' } });
    var titulo = h('span', { class: 'rb-grupo-titulo' });
    titulo.appendChild(h('span', { class: 'rb-grupo-num', texto: '01' }));
    titulo.appendChild(h('span', { class: 'rb-grupo-nome', texto: 'Documento' }));
    grupo.appendChild(titulo);
    var ferramentas = h('div', { class: 'rb-ferramentas' });
    [
      { id: 'template', rotulo: 'Template' },
      { id: 'texto-literal', rotulo: 'Texto Literal' },
      { id: 'codigo-latex', rotulo: 'Código LaTeX ao lado', ativo: true },
      { id: 'limpar', rotulo: 'Limpar texto' }
    ].forEach(function (item) {
      var botao = h('span', { class: 'rb-item' + (item.ativo ? ' rb-ativo' : '') });
      var ico = h('span', { class: 'rb-icone' });
      ico.innerHTML = I.icone(item.id, familiaId, 24);
      botao.appendChild(ico);
      botao.appendChild(h('span', { class: 'rb-rotulo', texto: item.rotulo }));
      ferramentas.appendChild(botao);
    });
    grupo.appendChild(ferramentas);
    faixa.appendChild(grupo);
    mini.appendChild(faixa);
    return mini;
  }

  function montarCartaoDirecao(dir, indice) {
    var claro = dir.tokens.claro;
    var fam = I.FAMILIAS[dir.familiaPadrao];
    var cartao = h('article', { class: 'direcao-card', dataset: { direcaoCard: dir.id } });
    cartao.style.setProperty('--card-accent', claro.accent);
    cartao.style.setProperty('--card-accent-ink', claro.onAccent);
    cartao.style.setProperty('--card-fundo', claro.band);
    var fita = h('span', { class: 'direcao-fita', 'aria-hidden': 'true' });
    CORES_FITA.forEach(function (chave) {
      var parte = h('i');
      parte.style.background = claro[chave];
      fita.appendChild(parte);
    });
    cartao.appendChild(fita);
    var topo = h('div', { class: 'direcao-topo' });
    topo.appendChild(h('span', { class: 'direcao-num', 'aria-hidden': 'true', texto: zeroDois(indice + 1) }));
    topo.appendChild(h('h3', { class: 'direcao-nome', texto: dir.nome }));
    topo.appendChild(h('span', { class: 'direcao-selo', texto: 'em uso', hidden: true }));
    cartao.appendChild(topo);
    cartao.appendChild(h('p', { class: 'direcao-resumo', texto: dir.resumo }));
    cartao.appendChild(montarMini(dir, dir.familiaPadrao));
    var detalhes = h('dl', { class: 'direcao-detalhes' });
    [
      ['Ícones', fam.nome + ' · ' + fam.resumo.toLowerCase()],
      ['Voz', dir.voz],
      ['Ativo', dir.ativo]
    ].forEach(function (par) {
      var linha = h('div', { class: 'direcao-detalhe' });
      linha.appendChild(h('dt', { texto: par[0] }));
      linha.appendChild(h('dd', { texto: par[1] }));
      detalhes.appendChild(linha);
    });
    cartao.appendChild(detalhes);
    var rodape = h('div', { class: 'direcao-rodape' });
    var botao = h('button', { type: 'button', class: 'botao botao--experimentar', texto: 'Experimentar', 'aria-label': 'Experimentar a direção ' + dir.nome, dataset: { experimentar: dir.id } });
    rodape.appendChild(botao);
    cartao.appendChild(rodape);
    return cartao;
  }

  function montarCartaoMistura() {
    var cartao = h('article', { class: 'direcao-card direcao-card--mistura' });
    cartao.appendChild(h('p', { class: 'direcao-num', 'aria-hidden': 'true', texto: '+' }));
    cartao.appendChild(h('h3', { class: 'direcao-nome', texto: 'Misture à vontade' }));
    cartao.appendChild(h('p', { class: 'direcao-resumo', texto: 'A direção define o clima inteiro. A família de ícones é escolha à parte: use a sugerida ou cruze com outra.' }));
    var fileira = h('div', { class: 'mistura-fileira' });
    I.ORDEM_FAMILIAS.forEach(function (id) {
      var item = h('span', { class: 'mistura-item', title: 'Família ' + I.FAMILIAS[id].nome + ' no comando Template' });
      var ico = h('span', { class: 'mistura-icone' });
      ico.innerHTML = I.icone('template', id, 24);
      item.appendChild(ico);
      item.appendChild(h('span', { class: 'mistura-nome', texto: I.FAMILIAS[id].nome }));
      fileira.appendChild(item);
    });
    cartao.appendChild(fileira);
    cartao.appendChild(h('a', { class: 'link-seta', href: '#bibliotecas', texto: 'Ver as cinco famílias ↓' }));
    return cartao;
  }

  function montarCartoesDirecao() {
    DOM.direcoesGrade.replaceChildren();
    D.DIRECOES.forEach(function (dir, indice) { DOM.direcoesGrade.appendChild(montarCartaoDirecao(dir, indice)); });
    DOM.direcoesGrade.appendChild(montarCartaoMistura());
  }

  function montarTabelaFamilias() {
    var tabela = DOM.tabelaFamilias;
    tabela.replaceChildren();
    tabela.appendChild(h('caption', { class: 'sr-only', texto: 'Os mesmos oito comandos do print em cada uma das cinco famílias de ícones' }));
    var cabecalho = h('thead');
    var linhaCabecalho = h('tr');
    linhaCabecalho.appendChild(h('th', { scope: 'col', texto: 'Família' }));
    MOSTRA.forEach(function (item) {
      var rotulo = itensPorId[item.id] ? itensPorId[item.id].rotulo : item.id;
      linhaCabecalho.appendChild(h('th', { scope: 'col', title: rotulo, class: 'tabela-familias-col' }, h('abbr', { title: rotulo, texto: item.curto })));
    });
    cabecalho.appendChild(linhaCabecalho);
    tabela.appendChild(cabecalho);
    var corpo = h('tbody');
    I.ORDEM_FAMILIAS.forEach(function (idFamilia) {
      var familia = I.FAMILIAS[idFamilia];
      var linha = h('tr', { dataset: { familia: idFamilia } });
      var cabeca = h('th', { scope: 'row', class: 'familia-celula' });
      var nomeLinha = h('div', { class: 'familia-nome-linha' });
      nomeLinha.appendChild(h('span', { class: 'familia-nome', texto: familia.nome }));
      nomeLinha.appendChild(h('span', { class: 'familia-selo familia-selo--sugerida', texto: 'sugerida', hidden: true }));
      nomeLinha.appendChild(h('span', { class: 'familia-selo familia-selo--uso', texto: 'em uso', hidden: true }));
      cabeca.appendChild(nomeLinha);
      cabeca.appendChild(h('p', { class: 'familia-resumo', texto: familia.resumo }));
      var usar = h('button', { type: 'button', class: 'botao-mini', texto: 'Usar', 'aria-pressed': 'false', dataset: { usarFamilia: idFamilia } });
      usar.addEventListener('click', function () { definirEstado({ familia: idFamilia }); });
      cabeca.appendChild(usar);
      linha.appendChild(cabeca);
      MOSTRA.forEach(function (item) {
        var celula = h('td', { title: familia.nome + ' · ' + (itensPorId[item.id] ? itensPorId[item.id].rotulo : item.id) });
        var icone = h('span', { class: 'icone-familia', 'aria-hidden': 'true' });
        icone.innerHTML = I.icone(item.id, idFamilia, 28);
        celula.appendChild(icone);
        linha.appendChild(celula);
      });
      corpo.appendChild(linha);
    });
    tabela.appendChild(corpo);
  }

  function montarInventario() {
    DOM.inventarioGrade.replaceChildren();
    var categorias = D.INVENTARIO.slice().sort(function (a, b) {
      return (b.destaque ? 1 : 0) - (a.destaque ? 1 : 0);
    });
    categorias.forEach(function (categoria) {
      var detalhes = h('details', { class: 'inventario-item' + (categoria.destaque ? ' inventario-item--destaque' : '') });
      if (categoria.destaque) detalhes.open = true;
      var totalGrupos = categoria.grupos.length;
      var totalItens = 0;
      categoria.grupos.forEach(function (grupo) { totalItens += grupo.itens.length; });
      var resumo = h('summary', { class: 'inventario-sumario' });
      resumo.appendChild(h('span', { class: 'inventario-categoria', texto: categoria.categoria }));
      resumo.appendChild(h('span', { class: 'inventario-contagem', texto: totalGrupos + ' grupos · ' + totalItens + ' itens' }));
      if (categoria.destaque) resumo.appendChild(h('span', { class: 'inventario-selo', texto: 'recorte' }));
      detalhes.appendChild(resumo);
      if (categoria.nota) detalhes.appendChild(h('p', { class: 'inventario-nota', texto: categoria.nota }));
      var corpo = h('div', { class: 'inventario-corpo' });
      categoria.grupos.forEach(function (grupo) {
        var bloco = h('div', { class: 'inventario-grupo' });
        var tituloGrupo = h('h4', { class: 'inventario-grupo-titulo' });
        tituloGrupo.appendChild(h('span', { texto: grupo.titulo }));
        if (grupo.condicional) tituloGrupo.appendChild(h('span', { class: 'inventario-grupo-selo', texto: 'condicional' }));
        bloco.appendChild(tituloGrupo);
        if (grupo.nota) bloco.appendChild(h('p', { class: 'inventario-grupo-nota', texto: grupo.nota }));
        var lista = h('ul', { class: 'inventario-itens' });
        grupo.itens.forEach(function (texto) { lista.appendChild(h('li', { texto: texto })); });
        bloco.appendChild(lista);
        corpo.appendChild(bloco);
      });
      detalhes.appendChild(corpo);
      DOM.inventarioGrade.appendChild(detalhes);
    });
  }

  function familiaSugeridaDaDirecao() {
    return acharDirecao(estado.direcao).familiaPadrao;
  }

  function atualizarSeletores() {
    DOM.selDirecao.value = estado.direcao;
    DOM.selFamilia.value = estado.familia;
    DOM.selProva.value = estado.comandoProva;
    var botoesTema = document.querySelectorAll('[data-tema-opcao]');
    for (var i = 0; i < botoesTema.length; i++) {
      botoesTema[i].setAttribute('aria-pressed', botoesTema[i].getAttribute('data-tema-opcao') === estado.tema ? 'true' : 'false');
    }
    var botoesDensidade = document.querySelectorAll('[data-densidade-opcao]');
    for (var j = 0; j < botoesDensidade.length; j++) {
      botoesDensidade[j].setAttribute('aria-pressed', botoesDensidade[j].getAttribute('data-densidade-opcao') === estado.densidade ? 'true' : 'false');
    }
  }

  function atualizarCabecalhos() {
    var dir = acharDirecao(estado.direcao);
    var fam = I.FAMILIAS[estado.familia];
    var sugerida = I.FAMILIAS[dir.familiaPadrao];
    DOM.comboNome.textContent = dir.nome + ' · ' + fam.nome;
    DOM.comboEtiqueta.textContent = (estado.tema === 'claro' ? 'Tema claro' : 'Tema escuro') + ' · ' + (estado.densidade === 'grande' ? 'faixa grande' : 'faixa compacta');
    DOM.depoisDesc.textContent = dir.resumo;
    DOM.depoisNota.textContent = 'Ativo: ' + dir.ativo + '. Foco: anel de 2 px em ' + dir.tokens[estado.tema].focus + '. Ícones: ' + fam.nome + ' — ' + fam.resumo.toLowerCase() + '.';
    DOM.familiaDica.textContent = estado.familia === dir.familiaPadrao
      ? 'Sugerida por ' + dir.rotulo + ': ' + sugerida.nome + ' — em uso. Trocar a direção aplica a sugerida; depois você pode escolher outra.'
      : 'Sugerida por ' + dir.rotulo + ': ' + sugerida.nome + '. Em uso: ' + fam.nome + '. Trocar a direção volta à sugerida.';
    if (DOM.provaNota) {
      DOM.provaNota.textContent = 'Selecionado combina fundo, marca e peso — nunca só a cor. Desabilitado baixa a opacidade. O foco usa anel de 2 px com recuo de 2 px.';
    }
  }

  function atualizarCartoesDirecao() {
    var cartoes = document.querySelectorAll('.direcao-card[data-direcao-card]');
    for (var i = 0; i < cartoes.length; i++) {
      var cartao = cartoes[i];
      var ativo = cartao.getAttribute('data-direcao-card') === estado.direcao;
      cartao.classList.toggle('esta-em-uso', ativo);
      var selo = cartao.querySelector('.direcao-selo');
      if (selo) selo.hidden = !ativo;
    }
  }

  function atualizarTabelaFamilias() {
    var sugerida = familiaSugeridaDaDirecao();
    var linhas = DOM.tabelaFamilias.querySelectorAll('tbody tr');
    for (var i = 0; i < linhas.length; i++) {
      var linha = linhas[i];
      var id = linha.getAttribute('data-familia');
      var emUso = id === estado.familia;
      var ehSugerida = id === sugerida;
      linha.classList.toggle('esta-em-uso', emUso);
      var seloSugerida = linha.querySelector('.familia-selo--sugerida');
      var seloUso = linha.querySelector('.familia-selo--uso');
      if (seloSugerida) seloSugerida.hidden = !ehSugerida;
      if (seloUso) seloUso.hidden = !emUso;
      var botao = linha.querySelector('[data-usar-familia]');
      if (botao) {
        botao.textContent = emUso ? 'Em uso' : 'Usar';
        botao.setAttribute('aria-pressed', emUso ? 'true' : 'false');
      }
    }
  }

  function atualizarIconesVivo() {
    var botoes = document.querySelectorAll('#faixa-depois-escopo .rb-item[data-command]');
    for (var i = 0; i < botoes.length; i++) {
      var botao = botoes[i];
      var ico = botao.querySelector('.rb-icone');
      if (ico) ico.innerHTML = I.icone(botao.getAttribute('data-command'), estado.familia, 30);
    }
  }

  function atualizarProva() {
    var item = itensPorId[estado.comandoProva] || itensPorId.template;
    var dir = acharDirecao(estado.direcao);
    var fam = I.FAMILIAS[estado.familia];
    DOM.provaFicha.replaceChildren();
    var grande = h('div', { class: 'ficha-icone' });
    var iconeGrande = h('span', { class: 'ficha-icone-grande', 'aria-hidden': 'true' });
    iconeGrande.innerHTML = I.icone(item.id, estado.familia, 88);
    grande.appendChild(iconeGrande);
    var info = h('div', { class: 'ficha-info' });
    info.appendChild(h('span', { class: 'ficha-tag', texto: grupoDoItem[item.id] || 'Layout' }));
    info.appendChild(h('h4', { class: 'ficha-titulo', texto: item.rotulo }));
    info.appendChild(h('p', { class: 'ficha-meta', texto: fam.nome + ' · ' + dir.rotulo + ' · ' + (estado.tema === 'claro' ? 'claro' : 'escuro') }));
    info.appendChild(h('p', { class: 'ficha-desc', texto: fam.descricao }));
    DOM.provaFicha.appendChild(grande);
    DOM.provaFicha.appendChild(info);

    var tabela = h('table', { class: 'matriz-estados' });
    tabela.appendChild(h('caption', { class: 'sr-only', texto: 'O ícone ' + item.rotulo + ' em cinco estados e quatro tamanhos' }));
    var cabecalho = h('thead');
    var linhaCabecalho = h('tr');
    linhaCabecalho.appendChild(h('th', { scope: 'col', texto: 'Estado' }));
    TAMANHOS_PROVA.forEach(function (tamanho) {
      linhaCabecalho.appendChild(h('th', { scope: 'col', texto: tamanho + ' px' }));
    });
    cabecalho.appendChild(linhaCabecalho);
    tabela.appendChild(cabecalho);
    var corpo = h('tbody');
    ESTADOS_PROVA.forEach(function (estadoProva) {
      var linha = h('tr');
      linha.appendChild(h('th', { scope: 'row', texto: estadoProva.nome }));
      TAMANHOS_PROVA.forEach(function (tamanho) {
        var celula = h('td');
        var amostra = h('span', { class: 'rb-amostra ' + estadoProva.classe, 'aria-hidden': 'true', title: estadoProva.nome + ' · ' + tamanho + ' px' });
        amostra.innerHTML = I.icone(item.id, estado.familia, tamanho);
        celula.appendChild(amostra);
        linha.appendChild(celula);
      });
      corpo.appendChild(linha);
    });
    tabela.appendChild(corpo);
    DOM.provaMatriz.replaceChildren(tabela);
  }

  function canalLinear(valor) {
    var c = valor / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }

  function luminancia(hex) {
    var limpo = String(hex).replace('#', '');
    if (limpo.length === 3) limpo = limpo.charAt(0) + limpo.charAt(0) + limpo.charAt(1) + limpo.charAt(1) + limpo.charAt(2) + limpo.charAt(2);
    var r = parseInt(limpo.slice(0, 2), 16);
    var g = parseInt(limpo.slice(2, 4), 16);
    var b = parseInt(limpo.slice(4, 6), 16);
    return 0.2126 * canalLinear(r) + 0.7152 * canalLinear(g) + 0.0722 * canalLinear(b);
  }

  function contraste(a, b) {
    var la = luminancia(a);
    var lb = luminancia(b);
    var claro = Math.max(la, lb);
    var escuro = Math.min(la, lb);
    return (claro + 0.05) / (escuro + 0.05);
  }

  function razaoFormatada(valor) {
    return valor.toFixed(2).replace('.', ',') + ':1';
  }

  function renderPaletas() {
    var dir = acharDirecao(estado.direcao);
    DOM.paletas.replaceChildren();
    ['claro', 'escuro'].forEach(function (tema) {
      var tokens = dir.tokens[tema];
      var cartao = h('section', { class: 'paleta' + (estado.tema === tema ? ' esta-em-uso' : '') });
      var topo = h('div', { class: 'paleta-topo' });
      topo.appendChild(h('h3', { class: 'paleta-titulo', texto: tema === 'claro' ? 'Claro' : 'Escuro' }));
      if (estado.tema === tema) topo.appendChild(h('span', { class: 'paleta-selo', texto: 'em uso' }));
      cartao.appendChild(topo);
      var amostras = h('div', { class: 'paleta-amostras' });
      D.AMOSTRAS.forEach(function (chave) {
        var swatch = h('div', { class: 'swatch', title: '--rb-' + kebab(chave) + ': ' + tokens[chave] });
        var cor = h('span', { class: 'swatch-cor', 'aria-hidden': 'true' });
        cor.style.background = tokens[chave];
        swatch.appendChild(cor);
        swatch.appendChild(h('span', { class: 'swatch-nome', texto: D.TOKEN_NOMES[chave] }));
        swatch.appendChild(h('code', { class: 'swatch-hex', texto: tokens[chave].toUpperCase() }));
        amostras.appendChild(swatch);
      });
      cartao.appendChild(amostras);
      var lista = h('div', { class: 'lista-contraste' });
      D.PARES_CONTRASTE.forEach(function (par) {
        var razao = contraste(tokens[par.frente], tokens[par.fundo]);
        var passou = razao >= par.minimo;
        var selo = 'falha';
        if (passou) selo = par.minimo >= 4.5 ? (razao >= 7 ? 'AAA' : 'AA') : 'AA UI';
        var linha = h('div', { class: 'contraste' });
        linha.title = 'Mínimo ' + String(par.minimo).replace('.', ',') + ':1 · ' + par.frente + ' sobre ' + par.fundo;
        linha.appendChild(h('span', { class: 'contraste-nome', texto: par.nome }));
        linha.appendChild(h('span', { class: 'contraste-ratio', texto: razaoFormatada(razao) }));
        linha.appendChild(h('span', { class: 'contraste-selo' + (passou ? ' ok' : ' falha'), texto: selo }));
        lista.appendChild(linha);
      });
      cartao.appendChild(lista);
      DOM.paletas.appendChild(cartao);
    });
  }

  function gerarCodigoTokens() {
    var dir = acharDirecao(estado.direcao);
    var fam = I.FAMILIAS[estado.familia];
    var linhas = [];
    linhas.push('/* meutemplate · ribbon — direção ' + dir.nome + ' com ícones ' + fam.nome + '.');
    linhas.push('   Tokens de referência do laboratório. O editor de Aparência grava');
    linhas.push('   --editor-* em style inline; para fixar a direção como padrão, transforme-a');
    linhas.push('   em preset em frontend/src/ui/aparencia-editor-modelo.mts. */');
    linhas.push('');
    ['claro', 'escuro'].forEach(function (tema) {
      var t = dir.tokens[tema];
      linhas.push(tema === 'claro' ? ':root {' : ':root[data-tema="escuro"] {');
      linhas.push('  --editor-title: ' + t.title + ';');
      linhas.push('  --editor-title-text: ' + t.titleText + ';');
      linhas.push('  --editor-ribbon: ' + t.band + ';');
      linhas.push('  --editor-panel: ' + t.groupBg + ';');
      linhas.push('  --editor-canvas: ' + t.canvas + ';');
      linhas.push('  --editor-text: ' + t.ink + ';');
      linhas.push('  --editor-muted: ' + t.muted + ';');
      linhas.push('  --editor-border: ' + t.line + ';');
      linhas.push('  --editor-accent: ' + t.accent + ';');
      linhas.push('  --editor-on-accent: ' + t.onAccent + ';');
      linhas.push('  --editor-selected: ' + t.selected + ';');
      linhas.push('');
      linhas.push('  /* tokens novos do ribbon */');
      linhas.push('  --ribbon-ativo-fundo: ' + t.selected + ';');
      linhas.push('  --ribbon-ativo-tinta: ' + t.selectedInk + ';');
      linhas.push('  --ribbon-hover: ' + t.hover + ';');
      linhas.push('  --ribbon-perigo: ' + t.danger + ';');
      linhas.push('  --ribbon-foco: ' + t.focus + ';');
      linhas.push('  --ribbon-duotone: ' + t.iconAccent + ';');
      linhas.push('}');
      linhas.push('');
    });
    linhas.push(':root {');
    linhas.push('  /* família de ícones e medidas (não mudam com o tema) */');
    linhas.push('  --ribbon-icone-familia: "' + estado.familia + '";');
    if (fam.traco) {
      linhas.push('  --ribbon-icone-traco: ' + fam.traco + 'px;');
      linhas.push('  --ribbon-icone-ponta: ' + fam.ponta + ';');
      linhas.push('  --ribbon-icone-juncao: ' + fam.juncao + ';');
    } else {
      linhas.push('  /* ' + fam.nome + ': silhueta preenchida com recortes (não usa traço) */');
    }
    Object.keys(MAPA_ESTILO).forEach(function (chave) {
      linhas.push('  ' + MAPA_ESTILO[chave] + ': ' + dir.estilo[chave] + ';');
    });
    linhas.push('  /* ativo: ' + dir.ativo + ' */');
    linhas.push('}');
    DOM.tokensCodigo.textContent = linhas.join('\n');
  }

  function atualizarFavoritosUI() {
    var atual = { direcao: estado.direcao, familia: estado.familia, tema: estado.tema, densidade: estado.densidade };
    var idAtual = idCombo(atual);
    var salvo = favoritos.some(function (combo) { return idCombo(combo) === idAtual; });
    if (DOM.btnFavoritar) {
      DOM.btnFavoritar.setAttribute('aria-pressed', salvo ? 'true' : 'false');
      DOM.btnFavoritar.title = salvo ? 'Clique para remover esta combinação dos favoritos' : 'Guardar esta combinação no navegador';
      if (DOM.btnFavoritarTexto) DOM.btnFavoritarTexto.textContent = salvo ? 'Combinação salva' : 'Favoritar combinação';
    }
    DOM.favoritas.replaceChildren();
    if (!favoritos.length) {
      DOM.favoritas.hidden = true;
      return;
    }
    DOM.favoritas.hidden = false;
    DOM.favoritas.appendChild(h('span', { class: 'favoritas-rotulo', texto: 'Combinações' }));
    var fileira = h('span', { class: 'favoritas-chips' });
    favoritos.forEach(function (combo) {
      var rotulo = rotuloCombo(combo);
      var chip = h('span', { class: 'favorita-chip' + (idCombo(combo) === idAtual ? ' esta-em-uso' : '') });
      var restaurar = h('button', { type: 'button', class: 'favorita-restaurar', texto: rotulo, title: 'Restaurar esta combinação' });
      restaurar.addEventListener('click', function () {
        definirEstado({ direcao: combo.direcao, familia: combo.familia, tema: combo.tema, densidade: combo.densidade });
      });
      var remover = h('button', { type: 'button', class: 'favorita-remover', texto: '×', 'aria-label': 'Remover ' + rotulo + ' dos favoritos', title: 'Remover dos favoritos' });
      remover.addEventListener('click', function () {
        var id = idCombo(combo);
        favoritos = favoritos.filter(function (outro) { return idCombo(outro) !== id; });
        gravarJson(CHAVE_FAV, favoritos);
        atualizarFavoritosUI();
        animarAviso('Combinação removida dos favoritos.');
      });
      chip.appendChild(restaurar);
      chip.appendChild(remover);
      fileira.appendChild(chip);
    });
    DOM.favoritas.appendChild(fileira);
  }

  function atualizarAntesUI() {
    if (!DOM.corpoAntes) return;
    DOM.corpoAntes.hidden = !estado.antes;
    DOM.btnAntes.setAttribute('aria-expanded', estado.antes ? 'true' : 'false');
    DOM.btnAntes.textContent = estado.antes ? 'Ocultar o antes' : 'Mostrar o antes';
  }

  function atualizarTudo() {
    aplicarFonteLab();
    atualizarEscopos();
    atualizarIconesVivo();
    atualizarSeletores();
    atualizarCabecalhos();
    atualizarCartoesDirecao();
    atualizarTabelaFamilias();
    atualizarProva();
    renderPaletas();
    gerarCodigoTokens();
    atualizarFavoritosUI();
    atualizarAntesUI();
  }

  function definirEstado(mudancas) {
    if (mudancas) Object.keys(mudancas).forEach(function (chave) { estado[chave] = mudancas[chave]; });
    if (!acharDirecao(estado.direcao)) estado.direcao = 'editorial';
    if (!I.FAMILIAS[estado.familia]) estado.familia = acharDirecao(estado.direcao).familiaPadrao;
    if (estado.tema !== 'escuro') estado.tema = 'claro';
    if (estado.densidade !== 'compacta') estado.densidade = 'grande';
    if (!itensPorId[estado.comandoProva]) estado.comandoProva = 'template';
    estado.antes = !!estado.antes;
    atualizarTudo();
    gravarPreferencias();
  }

  function alternarFavorito() {
    var atual = { direcao: estado.direcao, familia: estado.familia, tema: estado.tema, densidade: estado.densidade };
    var id = idCombo(atual);
    var indice = -1;
    for (var i = 0; i < favoritos.length; i++) {
      if (idCombo(favoritos[i]) === id) { indice = i; break; }
    }
    if (indice >= 0) {
      favoritos.splice(indice, 1);
      animarAviso('Combinação removida dos favoritos.');
    } else {
      if (favoritos.length >= FAV_MAX) favoritos.shift();
      favoritos.push(atual);
      animarAviso('Combinação salva nos favoritos.');
    }
    gravarJson(CHAVE_FAV, favoritos);
    atualizarFavoritosUI();
  }

  function copiarTokens() {
    var texto = DOM.tokensCodigo.textContent;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(texto).then(function () {
        animarAviso('Tokens CSS copiados.');
      }, function () {
        copiarComAreaDeTransferencia(texto);
      });
    } else {
      copiarComAreaDeTransferencia(texto);
    }
  }

  function copiarComAreaDeTransferencia(texto) {
    var area = document.createElement('textarea');
    area.value = texto;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (erro) { ok = false; }
    document.body.removeChild(area);
    animarAviso(ok ? 'Tokens CSS copiados.' : 'Não foi possível copiar; selecione o texto do bloco.');
  }

  function baixarTokens() {
    var blob = new Blob([DOM.tokensCodigo.textContent], { type: 'text/css;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var link = h('a', { href: url, download: 'meutemplate-ribbon-' + estado.direcao + '-' + estado.familia + '.css' });
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1200);
    animarAviso('Arquivo CSS gerado com os tokens da combinação.');
  }

  function rolarAtePalco() {
    var palco = $('palco');
    if (!palco) return;
    var topo = palco.getBoundingClientRect().top + window.scrollY - 10;
    if (window.scrollY > topo + 30) {
      var suave = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: Math.max(0, topo), behavior: suave ? 'smooth' : 'auto' });
    }
  }

  function manipularCliqueFaixa(evento) {
    var origem = evento.target;
    if (!origem || !origem.closest) return;
    var botao = origem.closest('.rb-item[data-command]');
    if (!botao || botao.disabled) return;
    var id = botao.getAttribute('data-command');
    var item = itensPorId[id];
    if (!item) return;
    if (item.tipo === 'acao') {
      DOM.status.textContent = item.rotulo + ': o editor ' + item.fala;
      return;
    }
    if (item.tipo === 'toggle') {
      pressionados[id] = !pressionados[id];
      sincronizarBotoes(id);
      DOM.status.textContent = item.rotulo + ': ' + (pressionados[id] ? 'ligado.' : 'desligado.');
      return;
    }
    if (item.tipo === 'radio') {
      D.RIBBON.grupos.forEach(function (grupo) {
        grupo.itens.forEach(function (outro) {
          if (outro.tipo === 'radio' && outro.radio === item.radio) {
            pressionados[outro.id] = outro.id === id;
            sincronizarBotoes(outro.id);
          }
        });
      });
      DOM.status.textContent = item.rotulo + ': selecionado.';
    }
  }

  function sincronizarBotoes(id) {
    var botoes = document.querySelectorAll('[data-command="' + id + '"]');
    for (var i = 0; i < botoes.length; i++) {
      var botao = botoes[i];
      if (!botao.hasAttribute('aria-pressed')) continue;
      var ativo = !!pressionados[id];
      botao.setAttribute('aria-pressed', ativo ? 'true' : 'false');
      botao.classList.toggle('rb-ativo', ativo);
    }
  }

  function ligarEventos() {
    DOM.selDirecao.addEventListener('change', function () {
      var dir = acharDirecao(DOM.selDirecao.value);
      if (!dir) return;
      definirEstado({ direcao: dir.id, familia: dir.familiaPadrao });
    });
    DOM.selFamilia.addEventListener('change', function () {
      var id = DOM.selFamilia.value;
      if (!I.FAMILIAS[id]) return;
      definirEstado({ familia: id });
    });
    DOM.selProva.addEventListener('change', function () {
      var id = DOM.selProva.value;
      if (!itensPorId[id]) return;
      definirEstado({ comandoProva: id });
    });
    document.querySelectorAll('[data-tema-opcao]').forEach(function (botao) {
      botao.addEventListener('click', function () {
        var tema = botao.getAttribute('data-tema-opcao');
        if (tema === 'claro' || tema === 'escuro') definirEstado({ tema: tema });
      });
    });
    document.querySelectorAll('[data-densidade-opcao]').forEach(function (botao) {
      botao.addEventListener('click', function () {
        var densidade = botao.getAttribute('data-densidade-opcao');
        if (densidade === 'grande' || densidade === 'compacta') definirEstado({ densidade: densidade });
      });
    });
    DOM.btnFavoritar.addEventListener('click', alternarFavorito);
    document.querySelectorAll('.js-copiar-tokens').forEach(function (botao) { botao.addEventListener('click', copiarTokens); });
    document.querySelectorAll('.js-baixar-tokens').forEach(function (botao) { botao.addEventListener('click', baixarTokens); });
    DOM.btnAntes.addEventListener('click', function () { definirEstado({ antes: !estado.antes }); });
    DOM.faixaAntes.addEventListener('click', manipularCliqueFaixa);
    DOM.faixaDepois.addEventListener('click', manipularCliqueFaixa);
    DOM.direcoesGrade.addEventListener('click', function (evento) {
      var origem = evento.target;
      if (!origem || !origem.closest) return;
      var botao = origem.closest('[data-experimentar]');
      if (!botao) return;
      var dir = acharDirecao(botao.getAttribute('data-experimentar'));
      if (!dir) return;
      definirEstado({ direcao: dir.id, familia: dir.familiaPadrao });
      rolarAtePalco();
    });
  }

  function cacheDom() {
    DOM.selDirecao = $('sel-direcao');
    DOM.selFamilia = $('sel-familia');
    DOM.selProva = $('sel-prova');
    DOM.familiaDica = $('familia-dica');
    DOM.btnFavoritar = $('btn-favoritar');
    DOM.btnFavoritarTexto = $('btn-favoritar-texto');
    DOM.favoritas = $('favoritas');
    DOM.favoritasChips = $('favoritas-chips');
    DOM.btnAntes = $('btn-antes');
    DOM.corpoAntes = $('corpo-antes');
    DOM.faixaAntes = $('faixa-antes-escopo');
    DOM.faixaDepois = $('faixa-depois-escopo');
    DOM.comboNome = $('combo-nome');
    DOM.comboEtiqueta = $('combo-etiqueta');
    DOM.depoisDesc = $('depois-desc');
    DOM.depoisNota = $('depois-nota');
    DOM.saltos = $('saltos');
    DOM.status = $('palco-status');
    DOM.direcoesGrade = $('direcoes-grade');
    DOM.tabelaFamilias = $('tabela-familias');
    DOM.provaFicha = $('prova-ficha');
    DOM.provaMatriz = $('prova-matriz');
    DOM.provaNota = $('prova-nota');
    DOM.paletas = $('paletas');
    DOM.tokensCodigo = $('tokens-codigo');
    DOM.inventarioGrade = $('inventario-grade');
    DOM.aviso = $('aviso');
  }

  function iniciar() {
    cacheDom();
    montarMapas();
    carregarPreferencias();
    carregarFavoritos();
    popularSeletores();
    montarFaixas();
    montarSaltos();
    montarCartoesDirecao();
    montarTabelaFamilias();
    montarInventario();
    ligarEventos();
    atualizarTudo();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
