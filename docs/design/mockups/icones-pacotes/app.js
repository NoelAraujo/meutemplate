(function () {
  'use strict';

  var D = window.DadosRibbonCores;
  var I = window.IconesRibbon;
  var F = window.PacotesIcones;
  if (!D || !I || !F) return;

  var CHAVE = 'meutemplate-icones-coloridos-v1';
  var DOM = {};
  var estado = { pacote: F.PACOTE_PADRAO, esquema: D.ESQUEMA_PADRAO, comandoProva: D.COMANDO_PROVA_PADRAO };
  var pressionados = {};
  var mapaItens = {};
  var esquemas = {};
  var pacotes = {};
  var itens = [];
  var refsMapa = {};
  var avisoTimer = 0;
  var rolandoJuntos = false;

  var CHROME = {
    fundo: '#ffffff',
    texto: '#262c35',
    suave: '#596574',
    linha: '#dedede',
    acento: '#1456cc',
    selecionado: '#e5efff',
    hover: misturar('#ffffff', '#262c35', 0.07),
    selecao: misturar('#e5efff', '#1456cc', 0.12)
  };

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

  function hexParaRgb(hex) {
    var limpo = String(hex).replace('#', '');
    if (limpo.length === 3) limpo = limpo.charAt(0) + limpo.charAt(0) + limpo.charAt(1) + limpo.charAt(1) + limpo.charAt(2) + limpo.charAt(2);
    return [parseInt(limpo.slice(0, 2), 16), parseInt(limpo.slice(2, 4), 16), parseInt(limpo.slice(4, 6), 16)];
  }

  function rgbParaHex(rgb) {
    return '#' + rgb.map(function (valor) {
      var s = Math.max(0, Math.min(255, Math.round(valor))).toString(16).toUpperCase();
      return s.length < 2 ? '0' + s : s;
    }).join('');
  }

  function misturar(a, b, parteB) {
    var ra = hexParaRgb(a);
    var rb = hexParaRgb(b);
    return rgbParaHex(ra.map(function (valor, i) { return valor * (1 - parteB) + rb[i] * parteB; }));
  }

  function canalLinear(valor) {
    var c = valor / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }

  function luminancia(hex) {
    var rgb = hexParaRgb(hex);
    return 0.2126 * canalLinear(rgb[0]) + 0.7152 * canalLinear(rgb[1]) + 0.0722 * canalLinear(rgb[2]);
  }

  function contraste(a, b) {
    var la = luminancia(a);
    var lb = luminancia(b);
    var claro = Math.max(la, lb);
    var escuro = Math.min(la, lb);
    return (claro + 0.05) / (escuro + 0.05);
  }

  function saturacaoHsl(hex) {
    var rgb = hexParaRgb(hex).map(function (v) { return v / 255; });
    var max = Math.max(rgb[0], rgb[1], rgb[2]);
    var min = Math.min(rgb[0], rgb[1], rgb[2]);
    var l = (max + min) / 2;
    if (max === min) return 0;
    return ((max - min) / (1 - Math.abs(2 * l - 1))) * 100;
  }

  function lab(hex) {
    var rgb = hexParaRgb(hex).map(function (v) {
      var c = v / 255;
      return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    var x = (rgb[0] * 0.4124 + rgb[1] * 0.3576 + rgb[2] * 0.1805) / 0.95047;
    var y = (rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722) / 1.0;
    var z = (rgb[0] * 0.0193 + rgb[1] * 0.1192 + rgb[2] * 0.9505) / 1.08883;
    function f(t) { return t > 0.008856 ? Math.pow(t, 1 / 3) : 7.787 * t + 16 / 116; }
    var fx = f(x);
    var fy = f(y);
    var fz = f(z);
    return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
  }

  function deltaE(a, b) {
    var la = lab(a);
    var lb = lab(b);
    return Math.sqrt(Math.pow(la[0] - lb[0], 2) + Math.pow(la[1] - lb[1], 2) + Math.pow(la[2] - lb[2], 2));
  }

  function fmt(valor, casas) {
    return Number(valor).toFixed(casas).replace('.', ',');
  }

  function fmtContraste(valor, casas) {
    return fmt(valor, casas) + ':1';
  }

  function acharEsquema(id) { return esquemas[id] || null; }

  function acharPacote(id) { return pacotes[id] || null; }

  function tokenDe(id) { return '--ribbon-icone-' + id; }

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

  function carregarPreferencias() {
    var salvo = lerJson(CHAVE, null);
    if (!salvo || typeof salvo !== 'object') return;
    if (pacotes[salvo.pacote]) estado.pacote = salvo.pacote;
    if (esquemas[salvo.esquema]) estado.esquema = salvo.esquema;
    if (mapaItens[salvo.comandoProva]) estado.comandoProva = salvo.comandoProva;
  }

  function gravarPreferencias() {
    gravarJson(CHAVE, { pacote: estado.pacote, esquema: estado.esquema, comandoProva: estado.comandoProva });
  }

  function prepararMapas() {
    D.GRUPOS.forEach(function (grupo) {
      grupo.itens.forEach(function (item) {
        item.grupo = grupo;
        mapaItens[item.id] = item;
        itens.push(item);
        if (item.tipo === 'toggle' || item.tipo === 'radio') pressionados[item.id] = !!item.inicial;
      });
    });
    D.ESQUEMAS.forEach(function (esq) { esquemas[esq.id] = esq; });
    F.PACOTES.forEach(function (fam) { pacotes[fam.id] = fam; });
  }

  function instalarCssEsquemas() {
    var regras = [];
    D.ESQUEMAS.forEach(function (esq) {
      var vars = [];
      itens.forEach(function (item) {
        vars.push('--ribbon-icone-' + item.id + ':' + esq.cores[item.id] + ';');
      });
      regras.push('.com-esquema[data-esquema="' + esq.id + '"]{' + vars.join('') + '}');
    });
    itens.forEach(function (item) {
      regras.push('.com-esquema .icone-cor[data-comando="' + item.id + '"]{color:var(' + tokenDe(item.id) + ',currentColor)}');
    });
    var style = document.createElement('style');
    style.id = 'css-esquemas';
    style.textContent = regras.join(String.fromCharCode(10));
    document.head.appendChild(style);
  }

  function popularSeletores() {
    DOM.selPacote.replaceChildren();
    F.PACOTES.forEach(function (fam) {
      DOM.selPacote.appendChild(h('option', { value: fam.id, texto: fam.nome }));
    });
    DOM.selEsquema.replaceChildren();
    D.ESQUEMAS.forEach(function (esq) {
      DOM.selEsquema.appendChild(h('option', { value: esq.id, texto: esq.nome }));
    });
    DOM.selProva.replaceChildren();
    D.GRUPOS.forEach(function (grupo) {
      var ot = h('optgroup', { label: grupo.titulo });
      grupo.itens.forEach(function (item) { ot.appendChild(h('option', { value: item.id, texto: item.rotulo })); });
      DOM.selProva.appendChild(ot);
    });
    DOM.selPacote.value = estado.pacote;
    DOM.selEsquema.value = estado.esquema;
    DOM.selProva.value = estado.comandoProva;
  }

  function criarIcone(item, classeExtra, pacoteId) {
    var ico = h('span', { class: 'icone-cor' + (classeExtra ? ' ' + classeExtra : ''), dataset: { comando: item.id }, 'aria-hidden': 'true' });
    ico.innerHTML = F.render(pacoteId || estado.pacote, item);
    return ico;
  }

  function montarFaixa(container, comEsquema) {
    var faixa = h('div', { class: 'rb-faixa', role: 'region', tabindex: '0' });
    faixa.setAttribute('aria-label', comEsquema ? 'Ribbon depois, com cores por ícone — categoria Layout' : 'Ribbon antes, monocromático — categoria Layout');
    D.GRUPOS.forEach(function (grupo) {
      var secao = h('section', { class: 'rb-grupo', dataset: { grupo: grupo.id } });
      secao.setAttribute('aria-label', grupo.titulo);
      secao.appendChild(h('span', { class: 'rb-grupo-titulo', texto: grupo.titulo }));
      var ferramentas = h('div', { class: 'rb-ferramentas' });
      grupo.itens.forEach(function (item) {
        var botao = h('button', { type: 'button', class: 'rb-item', dataset: { comando: item.id } });
        if (item.tituloApp) botao.title = item.tituloApp;
        var ico;
        if (comEsquema) ico = criarIcone(item, 'rb-icone');
        else {
          ico = h('span', { class: 'rb-icone', 'aria-hidden': 'true' });
          ico.innerHTML = I.render(item.simbolo);
        }
        botao.appendChild(ico);
        botao.appendChild(h('span', { class: 'rb-rotulo', texto: item.rotulo }));
        if (item.tipo === 'toggle' || item.tipo === 'radio') {
          var ativo = !!pressionados[item.id];
          botao.setAttribute('aria-pressed', ativo ? 'true' : 'false');
          if (ativo) botao.classList.add('rb-ativo');
        }
        ferramentas.appendChild(botao);
      });
      secao.appendChild(ferramentas);
      faixa.appendChild(secao);
    });
    container.replaceChildren(faixa);
  }

  function montarSaltos() {
    DOM.saltos.replaceChildren();
    D.GRUPOS.forEach(function (grupo) {
      var botao = h('button', { type: 'button', class: 'salto', texto: grupo.titulo });
      botao.title = 'Ir para o grupo ' + grupo.titulo;
      botao.addEventListener('click', function () { rolarParaGrupo(grupo.id); });
      DOM.saltos.appendChild(botao);
    });
  }

  function montarEsquemas() {
    var legenda = DOM.esquemasLista.querySelector('legend');
    DOM.esquemasLista.replaceChildren();
    if (legenda) DOM.esquemasLista.appendChild(legenda);
    D.ESQUEMAS.forEach(function (esq) {
      var input = h('input', { class: 'sr-only', type: 'radio', name: 'esquema', value: esq.id });
      var cartao = h('span', { class: 'esquema-cartao' });
      var cabeca = h('span', { class: 'esquema-cabeca' });
      cabeca.appendChild(h('span', { class: 'esquema-nome', texto: esq.nome }));
      cabeca.appendChild(h('span', { class: 'esquema-radio', 'aria-hidden': 'true' }));
      cartao.appendChild(cabeca);
      cartao.appendChild(h('span', { class: 'esquema-texto', texto: esq.resumo }));
      var amostra = h('span', { class: 'esquema-amostra com-esquema', dataset: { esquema: esq.id } });
      if (esq.estilo === 'halo') amostra.dataset.halo = 'sim';
      D.AMOSTRA_ESQUEMA.forEach(function (id) {
        var item = mapaItens[id];
        if (!item) return;
        amostra.appendChild(criarIcone(item, 'esquema-icone'));
      });
      cartao.appendChild(amostra);
      DOM.esquemasLista.appendChild(h('label', { class: 'esquema-opcao' }, [input, cartao]));
    });
  }

  function coberturaDe(pacoteId) {
    var linhas = [];
    var diretos = 0;
    var substituicoes = 0;
    var referencias = 0;
    if (pacoteId === 'atual') {
      itens.forEach(function (item) {
        linhas.push({ comando: item.rotulo, icone: item.simbolo, status: 'referencia', nota: 'SVG atual do app.' });
        referencias++;
      });
    } else {
      var mapa = F.MAPEAMENTOS[pacoteId] || {};
      itens.forEach(function (item) {
        var entrada = mapa[item.id] || { icone: '—', status: 'sem', nota: 'Sem mapeamento.' };
        linhas.push({ comando: item.rotulo, icone: entrada.icone, status: entrada.status, nota: entrada.nota || '' });
        if (entrada.status === 'substituicao') substituicoes++;
        else if (entrada.status === 'direto') diretos++;
      });
    }
    return { linhas: linhas, total: itens.length, diretos: diretos, substituicoes: substituicoes, referencias: referencias };
  }

  function metaPacote(pacote) {
    if (pacote.referencia) return pacote.licenca + ' · referência atual · ' + itens.length + '/19';
    var c = coberturaDe(pacote.id);
    return pacote.licenca + ' · v' + pacote.versao + ' · ' + c.total + '/19 · ' + c.substituicoes + ' substituições';
  }

  function montarPacotes() {
    var legenda = DOM.pacotesLista.querySelector('legend');
    DOM.pacotesLista.replaceChildren();
    if (legenda) DOM.pacotesLista.appendChild(legenda);
    F.PACOTES.forEach(function (fam) {
      var input = h('input', { class: 'sr-only', type: 'radio', name: 'pacote', value: fam.id });
      var cartao = h('span', { class: 'esquema-cartao' });
      var cabeca = h('span', { class: 'esquema-cabeca' });
      cabeca.appendChild(h('span', { class: 'esquema-nome', texto: fam.nome }));
      cabeca.appendChild(h('span', { class: 'esquema-radio', 'aria-hidden': 'true' }));
      cartao.appendChild(cabeca);
      cartao.appendChild(h('span', { class: 'esquema-texto', texto: fam.resumo }));
      cartao.appendChild(h('span', { class: 'esquema-meta', texto: metaPacote(fam) }));
      var amostra = h('span', { class: 'esquema-amostra com-esquema' });
      amostra.setAttribute('data-esquema-vivo', '');
      F.AMOSTRA_PACOTE.forEach(function (id) {
        var item = mapaItens[id];
        if (!item) return;
        amostra.appendChild(criarIcone(item, 'esquema-icone', fam.id));
      });
      cartao.appendChild(amostra);
      DOM.pacotesLista.appendChild(h('label', { class: 'esquema-opcao' }, [input, cartao]));
    });
  }

  function montarMapa() {
    var tabela = DOM.tabelaMapa;
    tabela.replaceChildren();
    tabela.appendChild(h('caption', { class: 'sr-only', texto: 'Os 19 comandos do ribbon com o token de cor e o ícone em quatro tamanhos' }));
    var thead = h('thead');
    var tr = h('tr');
    tr.appendChild(h('th', { scope: 'col', texto: 'Comando' }));
    tr.appendChild(h('th', { scope: 'col', texto: 'Token' }));
    tr.appendChild(h('th', { scope: 'col', texto: 'Cor' }));
    [16, 20, 24, 32].forEach(function (tam) {
      tr.appendChild(h('th', { scope: 'col', class: 'col-tam', texto: tam + ' px' }));
    });
    thead.appendChild(tr);
    tabela.appendChild(thead);
    D.GRUPOS.forEach(function (grupo) {
      var corpo = h('tbody');
      var linhaGrupo = h('tr', { class: 'mapa-grupo' });
      linhaGrupo.appendChild(h('th', { colspan: '7', scope: 'rowgroup', texto: grupo.titulo }));
      corpo.appendChild(linhaGrupo);
      grupo.itens.forEach(function (item) {
        var linha = h('tr');
        var celulaComando = h('th', { scope: 'row', class: 'mapa-comando-celula' });
        var comando = h('div', { class: 'mapa-comando', title: 'Alvo no app: #' + item.appId });
        comando.appendChild(criarIcone(item, 'icone-tam-24'));
        comando.appendChild(h('span', { class: 'mapa-comando-nome', texto: item.rotulo }));
        celulaComando.appendChild(comando);
        linha.appendChild(celulaComando);
        var celulaToken = h('td', { class: 'mapa-token' });
        celulaToken.appendChild(h('code', { texto: tokenDe(item.id) }));
        linha.appendChild(celulaToken);
        var celulaCor = h('td');
        var cor = h('span', { class: 'mapa-cor' });
        var swatch = h('span', { class: 'mapa-swatch', 'aria-hidden': 'true' });
        var hex = h('code', { class: 'mapa-hex' });
        cor.appendChild(swatch);
        cor.appendChild(hex);
        celulaCor.appendChild(cor);
        linha.appendChild(celulaCor);
        [16, 20, 24, 32].forEach(function (tam) {
          var celula = h('td', { class: 'mapa-tam' });
          celula.appendChild(criarIcone(item, 'icone-tam-' + tam));
          linha.appendChild(celula);
        });
        corpo.appendChild(linha);
        refsMapa[item.id] = { swatch: swatch, hex: hex };
      });
      tabela.appendChild(corpo);
    });
  }

  function renderEstados() {
    var item = mapaItens[estado.comandoProva] || mapaItens[D.COMANDO_PROVA_PADRAO];
    if (!item) return;
    DOM.estadosEscopo.replaceChildren();
    var fileira = h('div', { class: 'estados-fileira' });
    [
      { nome: 'Normal', classe: 'estado-normal' },
      { nome: 'Hover', classe: 'estado-hover' },
      { nome: 'Ativo', classe: 'rb-ativo' },
      { nome: 'Foco de teclado', classe: 'estado-foco' },
      { nome: 'Desabilitado', classe: 'estado-desabilitado' }
    ].forEach(function (estadoVisual) {
      var bloco = h('div', { class: 'estado-bloco' });
      var amostra = h('span', { class: 'rb-item ' + estadoVisual.classe, role: 'img' });
      amostra.setAttribute('aria-label', item.rotulo + ', estado ' + estadoVisual.nome.toLowerCase());
      amostra.appendChild(criarIcone(item, 'rb-icone'));
      amostra.appendChild(h('span', { class: 'rb-rotulo', texto: item.rotulo }));
      bloco.appendChild(amostra);
      bloco.appendChild(h('span', { class: 'estado-legenda', texto: estadoVisual.nome }));
      fileira.appendChild(bloco);
    });
    DOM.estadosEscopo.appendChild(fileira);

    var tamanhos = h('div', { class: 'estados-tamanhos' });
    tamanhos.appendChild(h('p', { class: 'estados-tamanhos-titulo', texto: 'O mesmo ícone em quatro tamanhos' }));
    [16, 20, 24, 32].forEach(function (tam) {
      var bloco = h('div', { class: 'tamanho-bloco' });
      var caixa = h('div', { class: 'tamanho-caixa' });
      caixa.appendChild(criarIcone(item, 'icone-tam-' + tam));
      bloco.appendChild(caixa);
      bloco.appendChild(h('span', { class: 'tamanho-legenda', texto: tam + ' px' }));
      tamanhos.appendChild(bloco);
    });
    DOM.estadosEscopo.appendChild(tamanhos);
  }

  function coberturaDado(valor, rotulo, detalhe) {
    var bloco = h('div', { class: 'cobertura-dado' });
    bloco.appendChild(h('span', { class: 'cobertura-numero', texto: valor }));
    bloco.appendChild(h('span', { class: 'cobertura-rotulo', texto: rotulo }));
    if (detalhe) bloco.appendChild(h('span', { class: 'cobertura-detalhe', texto: detalhe }));
    return bloco;
  }

  function atualizarCobertura() {
    if (!DOM.coberturaResumo || !DOM.tabelaCobertura) return;
    var pac = acharPacote(estado.pacote);
    if (!pac) return;
    var c = coberturaDe(pac.id);
    DOM.coberturaPacote.textContent = pac.nome;
    DOM.coberturaResumo.replaceChildren();
    DOM.coberturaResumo.appendChild(coberturaDado(c.total + '/19', 'comandos', 'no recorte'));
    if (pac.referencia) {
      DOM.coberturaResumo.appendChild(coberturaDado('referência', 'conjunto atual', 'linha de base'));
    } else {
      DOM.coberturaResumo.appendChild(coberturaDado(String(c.diretos), 'diretos', 'mapeamentos diretos'));
      DOM.coberturaResumo.appendChild(coberturaDado(String(c.substituicoes), 'substituições', 'declaradas'));
    }
    DOM.coberturaResumo.appendChild(coberturaDado(pac.licenca, 'licença', pac.pacote + ' · v' + pac.versao));

    var tabela = DOM.tabelaCobertura;
    tabela.replaceChildren();
    tabela.appendChild(h('caption', { class: 'sr-only', texto: 'Cobertura dos 19 comandos pelo pacote selecionado' }));
    var thead = h('thead');
    var linhaCab = h('tr');
    ['Comando', 'Ícone no pacote', 'Tipo', 'Observação'].forEach(function (titulo) {
      linhaCab.appendChild(h('th', { scope: 'col', texto: titulo }));
    });
    thead.appendChild(linhaCab);
    tabela.appendChild(thead);
    var tbody = h('tbody');
    c.linhas.forEach(function (linha) {
      var tr = h('tr');
      tr.appendChild(h('th', { scope: 'row', class: 'tabela-comando-celula', texto: linha.comando }));
      var tdIcone = h('td');
      tdIcone.appendChild(h('code', { texto: linha.icone }));
      tr.appendChild(tdIcone);
      var statusLabel = linha.status === 'substituicao' ? 'substituição' : linha.status === 'direto' ? 'direto' : linha.status === 'referencia' ? 'referência' : 'sem';
      var statusClass = linha.status === 'substituicao' ? 'status-tag status-tag--alerta' : linha.status === 'direto' ? 'status-tag status-tag--ok' : 'status-tag status-tag--nota';
      var tdTipo = h('td');
      tdTipo.appendChild(h('span', { class: statusClass, texto: statusLabel }));
      tr.appendChild(tdTipo);
      tr.appendChild(h('td', { texto: linha.nota || '—' }));
      tbody.appendChild(tr);
    });
    tabela.appendChild(tbody);
  }

  function montarLicencas() {
    if (!DOM.tabelaLicencas) return;
    var tabela = DOM.tabelaLicencas;
    tabela.replaceChildren();
    tabela.appendChild(h('caption', { class: 'sr-only', texto: 'Pacotes, versões, licenças e textos locais' }));
    var thead = h('thead');
    var linhaCab = h('tr');
    ['Pacote', 'Versão', 'Licença', 'Estilo(s)', 'Fonte', 'Texto local'].forEach(function (titulo) {
      linhaCab.appendChild(h('th', { scope: 'col', texto: titulo }));
    });
    thead.appendChild(linhaCab);
    tabela.appendChild(thead);
    var tbody = h('tbody');
    F.LICENCAS.forEach(function (lic) {
      var tr = h('tr');
      tr.appendChild(h('th', { scope: 'row', class: 'tabela-comando-celula', texto: lic.nome }));
      tr.appendChild(h('td', {}, [h('code', { texto: lic.versao })]));
      tr.appendChild(h('td', { texto: lic.licenca }));
      tr.appendChild(h('td', { texto: lic.estilos }));
      var tdFonte = h('td');
      tdFonte.appendChild(h('a', { href: lic.fonte, target: '_blank', rel: 'noopener noreferrer', texto: 'repositório' }));
      tr.appendChild(tdFonte);
      var tdArquivo = h('td');
      tdArquivo.appendChild(h('a', { href: lic.arquivo, texto: 'abrir' }));
      tr.appendChild(tdArquivo);
      tbody.appendChild(tr);
    });
    tabela.appendChild(tbody);
  }

  function medirEsquema(esq) {
    var medida = {
      minBranco: { valor: Infinity, item: null },
      minSelecao: { valor: Infinity, item: null },
      minHover: { valor: Infinity, item: null },
      satMedia: 0,
      satMax: 0,
      deltaMin: Infinity,
      unicos: 0
    };
    var cores = [];
    var sats = [];
    itens.forEach(function (item) {
      var cor = esq.cores[item.id];
      var cw = contraste(cor, CHROME.fundo);
      var cs = contraste(cor, CHROME.selecao);
      var ch = contraste(cor, CHROME.hover);
      if (cw < medida.minBranco.valor) { medida.minBranco.valor = cw; medida.minBranco.item = item; }
      if (cs < medida.minSelecao.valor) { medida.minSelecao.valor = cs; medida.minSelecao.item = item; }
      if (ch < medida.minHover.valor) { medida.minHover.valor = ch; medida.minHover.item = item; }
      cores.push(cor);
      sats.push(saturacaoHsl(cor));
    });
    medida.satMedia = sats.reduce(function (a, b) { return a + b; }, 0) / sats.length;
    medida.satMax = Math.max.apply(null, sats);
    medida.unicos = new Set(cores).size;
    for (var i = 0; i < cores.length; i++) {
      for (var j = i + 1; j < cores.length; j++) {
        var d = deltaE(cores[i], cores[j]);
        if (d < medida.deltaMin) medida.deltaMin = d;
      }
    }
    return medida;
  }

  function caixaMetrica(rotulo, valor, detalhe, selo, classeSelo) {
    var caixa = h('div', { class: 'metrica' });
    caixa.appendChild(h('div', { class: 'metrica-rotulo', texto: rotulo }));
    caixa.appendChild(h('div', { class: 'metrica-valor', texto: valor }));
    caixa.appendChild(h('div', { class: 'metrica-detalhe', texto: detalhe }));
    if (selo) caixa.appendChild(h('span', { class: 'metrica-selo ' + (classeSelo || 'metrica-selo--nota'), texto: selo }));
    return caixa;
  }

  function atualizarMapaCores() {
    var esq = acharEsquema(estado.esquema);
    if (!esq) return;
    itens.forEach(function (item) {
      var ref = refsMapa[item.id];
      if (!ref) return;
      var cor = esq.cores[item.id];
      ref.swatch.style.background = cor;
      ref.hex.textContent = cor.toUpperCase();
    });
  }

  function atualizarTokens() {
    var esq = acharEsquema(estado.esquema);
    if (!esq) return;
    var quebra = String.fromCharCode(10);
    var linhas = [];
    linhas.push('/* ' + esq.nome + ' — cores por ícone (meutemplate) */');
    linhas.push('/* Só os SVGs dos ícones usam estas variáveis; o chrome do ribbon */');
    linhas.push('/* continua com os tokens atuais (--editor-text, --ribbon-selecao etc.). */');
    linhas.push('');
    linhas.push(':root {');
    D.GRUPOS.forEach(function (grupo, indiceGrupo) {
      if (indiceGrupo > 0) linhas.push('');
      linhas.push('  /* ' + grupo.titulo + ' */');
      grupo.itens.forEach(function (item) {
        linhas.push('  ' + tokenDe(item.id) + ': ' + esq.cores[item.id].toUpperCase() + '; /* ' + item.rotulo + ' */');
      });
    });
    linhas.push('}');
    DOM.tokensCodigo.textContent = linhas.join(quebra);
  }

  function atualizarVerificacao() {
    var esq = acharEsquema(estado.esquema);
    if (!esq) return;
    var medida = medirEsquema(esq);
    var alvoRepouso = esq.alvo;
    var alvoSelecao = esq.alvo >= 7 ? 4.5 : 3;
    var okRepouso = medida.minBranco.valor >= alvoRepouso;
    var okSelecao = medida.minSelecao.valor >= alvoSelecao;
    DOM.verificacaoMetricas.replaceChildren();
    DOM.verificacaoMetricas.appendChild(caixaMetrica(
      'Contraste mínimo · repouso',
      fmtContraste(medida.minBranco.valor, 2),
      'alvo ' + fmt(alvoRepouso, 1) + ':1 · pior: ' + medida.minBranco.item.rotulo,
      okRepouso ? 'OK' : 'REVISAR',
      okRepouso ? 'metrica-selo--ok' : 'metrica-selo--alerta'
    ));
    DOM.verificacaoMetricas.appendChild(caixaMetrica(
      'Contraste mínimo · seleção',
      fmtContraste(medida.minSelecao.valor, 2),
      'alvo ' + fmt(alvoSelecao, 1) + ':1 · pior: ' + medida.minSelecao.item.rotulo,
      okSelecao ? 'OK' : 'REVISAR',
      okSelecao ? 'metrica-selo--ok' : 'metrica-selo--alerta'
    ));
    DOM.verificacaoMetricas.appendChild(caixaMetrica(
      'Saturação média',
      fmt(medida.satMedia, 1) + '%',
      'máx. ' + fmt(medida.satMax, 1) + '% · HSL',
      'medida',
      'metrica-selo--nota'
    ));
    DOM.verificacaoMetricas.appendChild(caixaMetrica(
      'Cores únicas',
      medida.unicos + '/19',
      'ΔE CIE76 mín. ' + fmt(medida.deltaMin, 1) + ' · hover mín. ' + fmtContraste(medida.minHover.valor, 2),
      'distintas',
      'metrica-selo--ok'
    ));
    DOM.verificacaoMetricas.appendChild(h('p', {
      class: 'verificacao-chrome'
    }, [
      h('strong', { texto: 'Chrome fixo: ' }),
      'texto ' + CHROME.texto + ' sobre branco ' + fmtContraste(contraste(CHROME.texto, CHROME.fundo), 1) +
      ' · rótulo ativo ' + CHROME.acento + ' sobre a pílula ' + CHROME.selecao + ' ' + fmtContraste(contraste(CHROME.acento, CHROME.selecao), 1) +
      ' · foco ' + CHROME.acento + ' sobre branco ' + fmtContraste(contraste(CHROME.acento, CHROME.fundo), 1) + '. Nada disso muda com o esquema.'
    ]));

    var tabela = DOM.tabelaContraste;
    tabela.replaceChildren();
    tabela.appendChild(h('caption', { class: 'sr-only', texto: 'Contraste de cada cor de ícone sobre o branco e sobre a seleção' }));
    var thead = h('thead');
    var linhaCab = h('tr');
    ['Comando', 'Token', 'Cor', 'Contraste no branco', 'Contraste na seleção'].forEach(function (titulo) {
      linhaCab.appendChild(h('th', { scope: 'col', texto: titulo }));
    });
    thead.appendChild(linhaCab);
    tabela.appendChild(thead);
    var tbody = h('tbody');
    itens.forEach(function (item) {
      var cor = esq.cores[item.id];
      var linha = h('tr');
      var th = h('th', { scope: 'row', texto: item.rotulo });
      linha.appendChild(th);
      linha.appendChild(h('td', { texto: tokenDe(item.id) }));
      var tdCor = h('td');
      var sw = h('span', { class: 'celula-swatch' });
      sw.appendChild(h('span', { class: 'mapa-swatch', style: { background: cor }, 'aria-hidden': 'true' }));
      sw.appendChild(h('code', { texto: cor.toUpperCase() }));
      tdCor.appendChild(sw);
      linha.appendChild(tdCor);
      linha.appendChild(h('td', { class: 'celula-contraste', texto: fmtContraste(contraste(cor, CHROME.fundo), 2) }));
      linha.appendChild(h('td', { class: 'celula-contraste', texto: fmtContraste(contraste(cor, CHROME.selecao), 2) }));
      tbody.appendChild(linha);
    });
    tabela.appendChild(tbody);

    var medias = D.ESQUEMAS.map(function (outro) {
      var bloco = medirEsquema(outro);
      return { nome: outro.nome, valor: bloco.satMedia };
    });
    medias.sort(function (a, b) { return a.valor - b.valor; });
    var menor = medias[0];
    var maior = medias[medias.length - 1];
    DOM.guardrails.replaceChildren();
    [
      'Faixa de saturação média dos seis esquemas: ' + fmt(menor.valor, 0) + '% (' + menor.nome + ') a ' + fmt(maior.valor, 0) + '% (' + maior.nome + '). Nenhum usa neon; o contraste mínimo no branco é 4,5:1 (7:1 no Alto contraste).',
      'A cor é redundante: os 19 comandos mantêm o rótulo e o desenho do pacote selecionado; a cor não é o único sinal.',
      'O botão segue neutro: sem preenchimento em repouso, hover cinza, pílula azul e rótulo azul no ativo, anel azul no foco.',
      'No Duotone sutil, o halo usa a própria cor do ícone com 13% de opacidade; o botão continua sem preenchimento colorido.',
      'O chrome não foi tocado: botão 84×62 px, ícone 30 px, rótulo 11,5/13,5 px, Hanken Grotesk.'
    ].forEach(function (texto) { DOM.guardrails.appendChild(h('li', { texto: texto })); });
  }

  function aplicarEsquema(id, salvar) {
    var esq = acharEsquema(id);
    if (!esq) return;
    estado.esquema = id;
    var vivos = document.querySelectorAll('[data-esquema-vivo]');
    for (var i = 0; i < vivos.length; i++) {
      vivos[i].setAttribute('data-esquema', id);
      if (esq.estilo === 'halo') vivos[i].setAttribute('data-halo', 'sim');
      else vivos[i].removeAttribute('data-halo');
    }
    DOM.selEsquema.value = id;
    var radios = DOM.esquemasLista.querySelectorAll('input[name="esquema"]');
    for (var j = 0; j < radios.length; j++) radios[j].checked = radios[j].value === id;
    DOM.esquemaDescricao.textContent = esq.resumo;
    atualizarRotuloDepois();
    atualizarMapaCores();
    atualizarTokens();
    atualizarVerificacao();
    if (salvar) gravarPreferencias();
  }

  function definirEsquema(id) {
    if (!esquemas[id] || id === estado.esquema) {
      if (esquemas[id]) aplicarEsquema(id, true);
      return;
    }
    aplicarEsquema(id, true);
  }

  function atualizarRotuloDepois() {
    var esq = acharEsquema(estado.esquema);
    var fam = acharPacote(estado.pacote);
    if (!esq || !fam) return;
    DOM.rotuloDepois.textContent = 'pacote ' + fam.nome + ' · ' + esq.nome + ' — só os ícones mudam';
  }

  function atualizarIconesPacoteAtual() {
    var wrappers = document.querySelectorAll('#faixa-depois .icone-cor[data-comando], #esquemas-lista .icone-cor[data-comando], #tabela-mapa .icone-cor[data-comando], #estados-escopo .icone-cor[data-comando]');
    for (var i = 0; i < wrappers.length; i++) {
      var wrapper = wrappers[i];
      var item = mapaItens[wrapper.getAttribute('data-comando')];
      if (!item) continue;
      wrapper.innerHTML = F.render(estado.pacote, item);
    }
  }

  function aplicarPacote(id, salvar) {
    var fam = acharPacote(id);
    if (!fam) return;
    estado.pacote = id;
    DOM.selPacote.value = id;
    var radios = DOM.pacotesLista.querySelectorAll('input[name="pacote"]');
    for (var i = 0; i < radios.length; i++) radios[i].checked = radios[i].value === id;
    DOM.pacoteDescricao.textContent = fam.resumo;
    if (DOM.mapaPacote) DOM.mapaPacote.textContent = fam.nome;
    if (DOM.esquemasPacote) DOM.esquemasPacote.textContent = fam.nome;
    atualizarIconesPacoteAtual();
    atualizarCobertura();
    atualizarRotuloDepois();
    if (salvar) gravarPreferencias();
  }

  function definirPacote(id) {
    if (!pacotes[id]) return;
    aplicarPacote(id, true);
  }

  function definirComandoProva(id) {
    if (!mapaItens[id]) return;
    estado.comandoProva = id;
    DOM.selProva.value = id;
    renderEstados();
    gravarPreferencias();
  }

  function mostrarAviso(mensagem) {
    if (!DOM.aviso) return;
    DOM.aviso.textContent = mensagem;
    DOM.aviso.hidden = false;
    DOM.aviso.classList.add('aviso--visivel');
    window.clearTimeout(avisoTimer);
    avisoTimer = window.setTimeout(function () {
      DOM.aviso.classList.remove('aviso--visivel');
      window.setTimeout(function () { DOM.aviso.hidden = true; }, 190);
    }, 2600);
  }

  function copiarTokens() {
    var texto = DOM.tokensCodigo.textContent;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(texto).then(function () {
        mostrarAviso('Tokens do esquema copiados.');
      }, function () {
        copiarComArea(texto);
      });
    } else {
      copiarComArea(texto);
    }
  }

  function copiarComArea(texto) {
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
    mostrarAviso(ok ? 'Tokens do esquema copiados.' : 'Não foi possível copiar; selecione o texto do bloco.');
  }

  function baixarTokens() {
    var esq = acharEsquema(estado.esquema);
    var blob = new Blob([DOM.tokensCodigo.textContent], { type: 'text/css;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var link = h('a', { href: url, download: 'meutemplate-ribbon-icones-' + esq.id + '.css' });
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1200);
    mostrarAviso('Arquivo CSS gerado com os tokens do esquema.');
  }

  function sincronizarBotao(id) {
    var botoes = document.querySelectorAll('#faixa-antes .rb-item[data-comando="' + id + '"], #faixa-depois .rb-item[data-comando="' + id + '"]');
    for (var i = 0; i < botoes.length; i++) {
      var botao = botoes[i];
      if (!botao.hasAttribute('aria-pressed')) continue;
      var ativo = !!pressionados[id];
      botao.setAttribute('aria-pressed', ativo ? 'true' : 'false');
      botao.classList.toggle('rb-ativo', ativo);
    }
  }

  function clicarComando(evento) {
    var origem = evento.target;
    if (!origem || !origem.closest) return;
    var botao = origem.closest('button.rb-item');
    if (!botao) return;
    var id = botao.getAttribute('data-comando');
    var item = mapaItens[id];
    if (!item) return;
    if (item.tipo === 'acao') {
      DOM.previaStatus.textContent = item.rotulo + ': o editor ' + item.fala;
      return;
    }
    if (item.tipo === 'toggle') {
      pressionados[id] = !pressionados[id];
      sincronizarBotao(id);
      DOM.previaStatus.textContent = item.rotulo + ': ' + (pressionados[id] ? 'ligado.' : 'desligado.');
      return;
    }
    if (item.tipo === 'radio') {
      itens.forEach(function (outro) {
        if (outro.tipo === 'radio' && outro.radio === item.radio) {
          pressionados[outro.id] = outro.id === id;
          sincronizarBotao(outro.id);
        }
      });
      DOM.previaStatus.textContent = item.rotulo + ': selecionado.';
    }
  }

  function rolarParaGrupo(id) {
    var faixaDepois = DOM.faixaDepois.querySelector('.rb-faixa');
    var faixaAntes = DOM.faixaAntes.querySelector('.rb-faixa');
    if (!faixaDepois || !faixaAntes) return;
    var grupo = faixaDepois.querySelector('.rb-grupo[data-grupo="' + id + '"]');
    if (!grupo) return;
    var alvo = grupo.getBoundingClientRect().left - faixaDepois.getBoundingClientRect().left + faixaDepois.scrollLeft - 8;
    var posicao = Math.max(0, alvo);
    var suave = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var comportamento = suave ? 'smooth' : 'auto';
    faixaDepois.scrollTo({ left: posicao, behavior: comportamento });
    faixaAntes.scrollTo({ left: posicao, behavior: comportamento });
  }

  function ligarRolagem(origem, destino) {
    origem.addEventListener('scroll', function () {
      if (rolandoJuntos) return;
      if (Math.abs(origem.scrollLeft - destino.scrollLeft) < 0.5) return;
      rolandoJuntos = true;
      destino.scrollLeft = origem.scrollLeft;
      window.requestAnimationFrame(function () { rolandoJuntos = false; });
    }, { passive: true });
  }

  function ligarEventos() {
    DOM.selPacote.addEventListener('change', function () {
      definirPacote(DOM.selPacote.value);
    });
    DOM.selEsquema.addEventListener('change', function () {
      definirEsquema(DOM.selEsquema.value);
    });
    DOM.pacotesLista.addEventListener('change', function (evento) {
      var alvo = evento.target;
      if (alvo && alvo.name === 'pacote') definirPacote(alvo.value);
    });
    DOM.esquemasLista.addEventListener('change', function (evento) {
      var alvo = evento.target;
      if (alvo && alvo.name === 'esquema') definirEsquema(alvo.value);
    });
    DOM.selProva.addEventListener('change', function () {
      definirComandoProva(DOM.selProva.value);
    });
    DOM.faixaAntes.addEventListener('click', clicarComando);
    DOM.faixaDepois.addEventListener('click', clicarComando);
    var faixaAntes = DOM.faixaAntes.querySelector('.rb-faixa');
    var faixaDepois = DOM.faixaDepois.querySelector('.rb-faixa');
    if (faixaAntes && faixaDepois) {
      ligarRolagem(faixaAntes, faixaDepois);
      ligarRolagem(faixaDepois, faixaAntes);
    }
    document.querySelectorAll('.js-copiar-tokens').forEach(function (botao) {
      botao.addEventListener('click', copiarTokens);
    });
    document.querySelectorAll('.js-baixar-tokens').forEach(function (botao) {
      botao.addEventListener('click', baixarTokens);
    });
  }

  function cacheDom() {
    DOM.selPacote = $('sel-pacote');
    DOM.pacoteDescricao = $('pacote-descricao');
    DOM.selEsquema = $('sel-esquema');
    DOM.esquemaDescricao = $('esquema-descricao');
    DOM.faixaAntes = $('faixa-antes');
    DOM.faixaDepois = $('faixa-depois');
    DOM.rotuloDepois = $('rotulo-depois');
    DOM.saltos = $('saltos');
    DOM.previaStatus = $('previa-status');
    DOM.esquemasLista = $('esquemas-lista');
    DOM.pacotesLista = $('pacotes-lista');
    DOM.mapaPacote = $('mapa-pacote');
    DOM.esquemasPacote = $('esquemas-pacote');
    DOM.coberturaPacote = $('cobertura-pacote');
    DOM.coberturaResumo = $('cobertura-resumo');
    DOM.tabelaCobertura = $('tabela-cobertura');
    DOM.tabelaLicencas = $('tabela-licencas');
    DOM.mapaEscopo = $('mapa-escopo');
    DOM.tabelaMapa = $('tabela-mapa');
    DOM.selProva = $('sel-prova');
    DOM.estadosEscopo = $('estados-escopo');
    DOM.tokensCodigo = $('tokens-codigo');
    DOM.verificacaoMetricas = $('verificacao-metricas');
    DOM.tabelaContraste = $('tabela-contraste');
    DOM.guardrails = $('guardrails');
    DOM.aviso = $('aviso');
  }

  function iniciar() {
    cacheDom();
    prepararMapas();
    instalarCssEsquemas();
    carregarPreferencias();
    popularSeletores();
    montarFaixa(DOM.faixaAntes, false);
    montarFaixa(DOM.faixaDepois, true);
    montarPacotes();
    montarEsquemas();
    montarMapa();
    montarLicencas();
    montarSaltos();
    renderEstados();
    ligarEventos();
    aplicarEsquema(estado.esquema, false);
    aplicarPacote(estado.pacote, false);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
