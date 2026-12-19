/* Licenças dos SVGs embutidos: ver NOTICE e licencas/.
 * Fluent UI System Icons (MIT, Copyright (c) 2020 Microsoft Corporation)
 * Material Symbols (Apache-2.0, Google / pacote @material-symbols/svg-400)
 * Phosphor Icons (MIT, Copyright (c) 2023 Phosphor Icons)
 * Tabler Icons (MIT, Copyright (c) 2020-2026 Paweł Kuna)
 * Licença do projeto: AGPL-3.0-or-later.
 */
(function (global) {
  'use strict';

  var PACOTES = [
  {
    "id": "atual",
    "nome": "Atual (Bootstrap)",
    "pacote": "Bootstrap Icons (atual do app)",
    "estilo": "—",
    "versao": "1.13.1 via @iconify-json/bi 1.2.7",
    "licenca": "MIT",
    "fonte": "https://github.com/twbs/icons",
    "licencaArquivo": "licencas/bootstrap-icons-MIT.txt",
    "referencia": true,
    "resumo": "Os 19 SVGs atuais do ribbon. Referência do Antes; não é um pacote novo desta rodada."
  },
  {
    "id": "fluent-regular",
    "nome": "Fluent UI · Regular",
    "pacote": "Fluent UI System Icons",
    "estilo": "Regular",
    "versao": "1.1.348",
    "licenca": "MIT",
    "fonte": "https://github.com/microsoft/fluentui-system-icons",
    "licencaArquivo": "licencas/fluentui-MIT.txt",
    "referencia": false,
    "resumo": "Fluent UI System Icons da Microsoft, estilo Regular: traço limpo de 24 px, cantos suaves e ampla cobertura de UI."
  },
  {
    "id": "fluent-filled",
    "nome": "Fluent UI · Filled",
    "pacote": "Fluent UI System Icons",
    "estilo": "Filled",
    "versao": "1.1.348",
    "licenca": "MIT",
    "fonte": "https://github.com/microsoft/fluentui-system-icons",
    "licencaArquivo": "licencas/fluentui-MIT.txt",
    "referencia": false,
    "resumo": "A versão preenchida do Fluent UI System Icons; mesma grade e mesmos nomes do Regular."
  },
  {
    "id": "material-rounded",
    "nome": "Material Symbols · Rounded",
    "pacote": "Material Symbols",
    "estilo": "Rounded",
    "versao": "0.51.0",
    "licenca": "Apache-2.0",
    "fonte": "https://github.com/google/material-design-icons",
    "licencaArquivo": "licencas/material-symbols-Apache-2.0.txt",
    "referencia": false,
    "resumo": "Material Symbols do Google, estilo Rounded: 24 px, cantos arredondados e leitura muito direta."
  },
  {
    "id": "phosphor-regular",
    "nome": "Phosphor · Regular",
    "pacote": "Phosphor Icons",
    "estilo": "Regular",
    "versao": "2.1.1",
    "licenca": "MIT",
    "fonte": "https://github.com/phosphor-icons/phosphor-core",
    "licencaArquivo": "licencas/phosphor-MIT.txt",
    "referencia": false,
    "resumo": "Phosphor Icons, estilo Regular: traço consistente de 24 px e metáforas generosas."
  },
  {
    "id": "phosphor-duotone",
    "nome": "Phosphor · Duotone",
    "pacote": "Phosphor Icons",
    "estilo": "Duotone",
    "versao": "2.1.1",
    "licenca": "MIT",
    "fonte": "https://github.com/phosphor-icons/phosphor-core",
    "licencaArquivo": "licencas/phosphor-MIT.txt",
    "referencia": false,
    "resumo": "Phosphor Icons, estilo Duotone: o segundo plano real do pacote, com opacidade interna de 20%."
  },
  {
    "id": "tabler-outline",
    "nome": "Tabler Icons · Outline",
    "pacote": "Tabler Icons",
    "estilo": "Outline",
    "versao": "3.60.0",
    "licenca": "MIT",
    "fonte": "https://github.com/tabler/tabler-icons",
    "licencaArquivo": "licencas/tabler-MIT.txt",
    "referencia": false,
    "resumo": "Tabler Icons, estilo Outline: grade 24 px com traço de 2 px e grande catálogo de produto."
  }
];

  var PACOTE_PADRAO = "fluent-regular";
  var AMOSTRA_PACOTE = ["template", "texto-literal", "codigo-latex", "exemplo", "autor-data", "dicas"];
  var MAPEAMENTOS = {
  "fluent-regular": {
    "template": {
      "icone": "slide_layout_24_regular",
      "status": "substituicao",
      "nota": "Layout de slide; o pacote não tem template de folha A4."
    },
    "texto-literal": {
      "icone": "text_font_24_regular",
      "status": "direto",
      "nota": ""
    },
    "codigo-latex": {
      "icone": "document_code_24_regular",
      "status": "direto",
      "nota": ""
    },
    "exemplo": {
      "icone": "document_arrow_down_24_regular",
      "status": "substituicao",
      "nota": "Documento com seta de carregar; o pacote não tem radar."
    },
    "exemplo-atividades": {
      "icone": "water_24_regular",
      "status": "substituicao",
      "nota": "Tema água; sem ciclo/atividade específica."
    },
    "limpar": {
      "icone": "eraser_24_regular",
      "status": "direto",
      "nota": ""
    },
    "autor-data": {
      "icone": "text_quote_24_regular",
      "status": "substituicao",
      "nota": "Aspas de citação; não há par autor-ano."
    },
    "numerico": {
      "icone": "text_number_list_ltr_24_regular",
      "status": "direto",
      "nota": ""
    },
    "professor": {
      "icone": "presenter_24_regular",
      "status": "direto",
      "nota": ""
    },
    "aluno": {
      "icone": "hat_graduation_24_regular",
      "status": "direto",
      "nota": ""
    },
    "comparar": {
      "icone": "item_compare_24_regular",
      "status": "direto",
      "nota": ""
    },
    "exercicios": {
      "icone": "clipboard_task_list_ltr_24_regular",
      "status": "direto",
      "nota": ""
    },
    "texto-principal": {
      "icone": "document_text_24_regular",
      "status": "direto",
      "nota": ""
    },
    "uma-coluna": {
      "icone": "text_column_one_wide_24_regular",
      "status": "direto",
      "nota": ""
    },
    "duas-colunas": {
      "icone": "text_column_two_24_regular",
      "status": "direto",
      "nota": ""
    },
    "dicas": {
      "icone": "lightbulb_24_regular",
      "status": "direto",
      "nota": ""
    },
    "resolucoes": {
      "icone": "checkmark_circle_24_regular",
      "status": "direto",
      "nota": ""
    },
    "orientacoes": {
      "icone": "comment_text_24_regular",
      "status": "direto",
      "nota": ""
    },
    "enunciados": {
      "icone": "document_question_mark_24_regular",
      "status": "direto",
      "nota": ""
    }
  },
  "fluent-filled": {
    "template": {
      "icone": "slide_layout_24_filled",
      "status": "substituicao",
      "nota": "Layout de slide; o pacote não tem template de folha A4."
    },
    "texto-literal": {
      "icone": "text_font_24_filled",
      "status": "direto",
      "nota": ""
    },
    "codigo-latex": {
      "icone": "document_code_24_filled",
      "status": "direto",
      "nota": ""
    },
    "exemplo": {
      "icone": "document_arrow_down_24_filled",
      "status": "substituicao",
      "nota": "Documento com seta de carregar; o pacote não tem radar."
    },
    "exemplo-atividades": {
      "icone": "water_24_filled",
      "status": "substituicao",
      "nota": "Tema água; sem ciclo/atividade específica."
    },
    "limpar": {
      "icone": "eraser_24_filled",
      "status": "direto",
      "nota": ""
    },
    "autor-data": {
      "icone": "text_quote_24_filled",
      "status": "substituicao",
      "nota": "Aspas de citação; não há par autor-ano."
    },
    "numerico": {
      "icone": "text_number_list_ltr_24_filled",
      "status": "direto",
      "nota": ""
    },
    "professor": {
      "icone": "presenter_24_filled",
      "status": "direto",
      "nota": ""
    },
    "aluno": {
      "icone": "hat_graduation_24_filled",
      "status": "direto",
      "nota": ""
    },
    "comparar": {
      "icone": "item_compare_24_filled",
      "status": "direto",
      "nota": ""
    },
    "exercicios": {
      "icone": "clipboard_task_list_ltr_24_filled",
      "status": "direto",
      "nota": ""
    },
    "texto-principal": {
      "icone": "document_text_24_filled",
      "status": "direto",
      "nota": ""
    },
    "uma-coluna": {
      "icone": "text_column_one_wide_24_filled",
      "status": "direto",
      "nota": ""
    },
    "duas-colunas": {
      "icone": "text_column_two_24_filled",
      "status": "direto",
      "nota": ""
    },
    "dicas": {
      "icone": "lightbulb_24_filled",
      "status": "direto",
      "nota": ""
    },
    "resolucoes": {
      "icone": "checkmark_circle_24_filled",
      "status": "direto",
      "nota": ""
    },
    "orientacoes": {
      "icone": "comment_text_24_filled",
      "status": "direto",
      "nota": ""
    },
    "enunciados": {
      "icone": "document_question_mark_24_filled",
      "status": "direto",
      "nota": ""
    }
  },
  "material-rounded": {
    "template": {
      "icone": "dashboard_customize",
      "status": "substituicao",
      "nota": "Grade de layouts; não é um template de folha A4."
    },
    "texto-literal": {
      "icone": "text_fields",
      "status": "direto",
      "nota": ""
    },
    "codigo-latex": {
      "icone": "code",
      "status": "direto",
      "nota": ""
    },
    "exemplo": {
      "icone": "radar",
      "status": "substituicao",
      "nota": "Radar é o tema do exemplo; não há ação de carregar."
    },
    "exemplo-atividades": {
      "icone": "water_drop",
      "status": "substituicao",
      "nota": "Gota d’água; sem ciclo/atividade."
    },
    "limpar": {
      "icone": "ink_eraser",
      "status": "direto",
      "nota": ""
    },
    "autor-data": {
      "icone": "format_quote",
      "status": "substituicao",
      "nota": "Aspas de citação; não há par autor-ano."
    },
    "numerico": {
      "icone": "format_list_numbered",
      "status": "direto",
      "nota": ""
    },
    "professor": {
      "icone": "co_present",
      "status": "direto",
      "nota": ""
    },
    "aluno": {
      "icone": "school",
      "status": "direto",
      "nota": ""
    },
    "comparar": {
      "icone": "compare",
      "status": "direto",
      "nota": ""
    },
    "exercicios": {
      "icone": "checklist",
      "status": "direto",
      "nota": ""
    },
    "texto-principal": {
      "icone": "article",
      "status": "direto",
      "nota": ""
    },
    "uma-coluna": {
      "icone": "view_agenda",
      "status": "direto",
      "nota": ""
    },
    "duas-colunas": {
      "icone": "view_column_2",
      "status": "direto",
      "nota": ""
    },
    "dicas": {
      "icone": "lightbulb",
      "status": "direto",
      "nota": ""
    },
    "resolucoes": {
      "icone": "task_alt",
      "status": "direto",
      "nota": ""
    },
    "orientacoes": {
      "icone": "chat",
      "status": "direto",
      "nota": ""
    },
    "enunciados": {
      "icone": "quiz",
      "status": "direto",
      "nota": ""
    }
  },
  "phosphor-regular": {
    "template": {
      "icone": "layout",
      "status": "substituicao",
      "nota": "Layout genérico; não há template de folha A4."
    },
    "texto-literal": {
      "icone": "text-aa",
      "status": "direto",
      "nota": ""
    },
    "codigo-latex": {
      "icone": "code",
      "status": "direto",
      "nota": ""
    },
    "exemplo": {
      "icone": "file-arrow-down",
      "status": "substituicao",
      "nota": "Documento com seta; o pacote não tem radar."
    },
    "exemplo-atividades": {
      "icone": "drop",
      "status": "substituicao",
      "nota": "Gota; sem ciclo/atividade."
    },
    "limpar": {
      "icone": "eraser",
      "status": "direto",
      "nota": ""
    },
    "autor-data": {
      "icone": "quotes",
      "status": "substituicao",
      "nota": "Aspas; sem par autor-ano."
    },
    "numerico": {
      "icone": "list-numbers",
      "status": "direto",
      "nota": ""
    },
    "professor": {
      "icone": "chalkboard-teacher",
      "status": "direto",
      "nota": ""
    },
    "aluno": {
      "icone": "graduation-cap",
      "status": "direto",
      "nota": ""
    },
    "comparar": {
      "icone": "git-diff",
      "status": "direto",
      "nota": ""
    },
    "exercicios": {
      "icone": "list-checks",
      "status": "direto",
      "nota": ""
    },
    "texto-principal": {
      "icone": "file-text",
      "status": "direto",
      "nota": ""
    },
    "uma-coluna": {
      "icone": "article",
      "status": "substituicao",
      "nota": "Artigo em coluna; não indica A4."
    },
    "duas-colunas": {
      "icone": "columns",
      "status": "direto",
      "nota": ""
    },
    "dicas": {
      "icone": "lightbulb",
      "status": "direto",
      "nota": ""
    },
    "resolucoes": {
      "icone": "check-square",
      "status": "direto",
      "nota": ""
    },
    "orientacoes": {
      "icone": "chat-text",
      "status": "direto",
      "nota": ""
    },
    "enunciados": {
      "icone": "question",
      "status": "direto",
      "nota": ""
    }
  },
  "phosphor-duotone": {
    "template": {
      "icone": "layout-duotone",
      "status": "substituicao",
      "nota": "Layout genérico; não há template de folha A4."
    },
    "texto-literal": {
      "icone": "text-aa-duotone",
      "status": "direto",
      "nota": ""
    },
    "codigo-latex": {
      "icone": "code-duotone",
      "status": "direto",
      "nota": ""
    },
    "exemplo": {
      "icone": "file-arrow-down-duotone",
      "status": "substituicao",
      "nota": "Documento com seta; o pacote não tem radar."
    },
    "exemplo-atividades": {
      "icone": "drop-duotone",
      "status": "substituicao",
      "nota": "Gota; sem ciclo/atividade."
    },
    "limpar": {
      "icone": "eraser-duotone",
      "status": "direto",
      "nota": ""
    },
    "autor-data": {
      "icone": "quotes-duotone",
      "status": "substituicao",
      "nota": "Aspas; sem par autor-ano."
    },
    "numerico": {
      "icone": "list-numbers-duotone",
      "status": "direto",
      "nota": ""
    },
    "professor": {
      "icone": "chalkboard-teacher-duotone",
      "status": "direto",
      "nota": ""
    },
    "aluno": {
      "icone": "graduation-cap-duotone",
      "status": "direto",
      "nota": ""
    },
    "comparar": {
      "icone": "git-diff-duotone",
      "status": "direto",
      "nota": ""
    },
    "exercicios": {
      "icone": "list-checks-duotone",
      "status": "direto",
      "nota": ""
    },
    "texto-principal": {
      "icone": "file-text-duotone",
      "status": "direto",
      "nota": ""
    },
    "uma-coluna": {
      "icone": "article-duotone",
      "status": "substituicao",
      "nota": "Artigo em coluna; não indica A4."
    },
    "duas-colunas": {
      "icone": "columns-duotone",
      "status": "direto",
      "nota": ""
    },
    "dicas": {
      "icone": "lightbulb-duotone",
      "status": "direto",
      "nota": ""
    },
    "resolucoes": {
      "icone": "check-square-duotone",
      "status": "direto",
      "nota": ""
    },
    "orientacoes": {
      "icone": "chat-text-duotone",
      "status": "direto",
      "nota": ""
    },
    "enunciados": {
      "icone": "question-duotone",
      "status": "direto",
      "nota": ""
    }
  },
  "tabler-outline": {
    "template": {
      "icone": "template",
      "status": "direto",
      "nota": ""
    },
    "texto-literal": {
      "icone": "typography",
      "status": "direto",
      "nota": ""
    },
    "codigo-latex": {
      "icone": "code",
      "status": "direto",
      "nota": ""
    },
    "exemplo": {
      "icone": "radar-2",
      "status": "substituicao",
      "nota": "Radar é o tema do exemplo; não há ação de carregar."
    },
    "exemplo-atividades": {
      "icone": "droplet",
      "status": "substituicao",
      "nota": "Gota; sem ciclo/atividade."
    },
    "limpar": {
      "icone": "eraser",
      "status": "direto",
      "nota": ""
    },
    "autor-data": {
      "icone": "quote",
      "status": "substituicao",
      "nota": "Aspas; sem par autor-ano."
    },
    "numerico": {
      "icone": "list-numbers",
      "status": "direto",
      "nota": ""
    },
    "professor": {
      "icone": "chalkboard-teacher",
      "status": "direto",
      "nota": ""
    },
    "aluno": {
      "icone": "school",
      "status": "substituicao",
      "nota": "Prédio escolar; o pacote não tem capelo/estudante."
    },
    "comparar": {
      "icone": "git-compare",
      "status": "direto",
      "nota": ""
    },
    "exercicios": {
      "icone": "checklist",
      "status": "direto",
      "nota": ""
    },
    "texto-principal": {
      "icone": "file-text",
      "status": "direto",
      "nota": ""
    },
    "uma-coluna": {
      "icone": "columns-1",
      "status": "direto",
      "nota": ""
    },
    "duas-colunas": {
      "icone": "columns-2",
      "status": "direto",
      "nota": ""
    },
    "dicas": {
      "icone": "bulb",
      "status": "direto",
      "nota": ""
    },
    "resolucoes": {
      "icone": "checkbox",
      "status": "direto",
      "nota": ""
    },
    "orientacoes": {
      "icone": "message-2",
      "status": "direto",
      "nota": ""
    },
    "enunciados": {
      "icone": "help",
      "status": "direto",
      "nota": ""
    }
  }
};
  var LICENCAS = [
  {
    "id": "fluent",
    "nome": "Fluent UI System Icons",
    "versao": "1.1.348",
    "licenca": "MIT",
    "fonte": "https://github.com/microsoft/fluentui-system-icons",
    "fontePacote": "npm @fluentui/svg-icons@1.1.348",
    "arquivo": "licencas/fluentui-MIT.txt",
    "estilos": "Regular, Filled",
    "obrigacoes": "MIT: manter copyright e permissão nos arquivos derivados."
  },
  {
    "id": "material",
    "nome": "Material Symbols",
    "versao": "0.51.0",
    "licenca": "Apache-2.0",
    "fonte": "https://github.com/google/material-design-icons",
    "fontePacote": "npm @material-symbols/svg-400@0.51.0 (wrapper marella)",
    "arquivo": "licencas/material-symbols-Apache-2.0.txt",
    "estilos": "Rounded",
    "obrigacoes": "Apache-2.0: manter LICENSE e avisos; registrar alterações se feitas."
  },
  {
    "id": "phosphor",
    "nome": "Phosphor Icons",
    "versao": "2.1.1",
    "licenca": "MIT",
    "fonte": "https://github.com/phosphor-icons/phosphor-core",
    "fontePacote": "npm @phosphor-icons/core@2.1.1",
    "arquivo": "licencas/phosphor-MIT.txt",
    "estilos": "Regular, Duotone",
    "obrigacoes": "MIT: manter copyright e permissão nos arquivos derivados."
  },
  {
    "id": "tabler",
    "nome": "Tabler Icons",
    "versao": "3.60.0",
    "licenca": "MIT",
    "fonte": "https://github.com/tabler/tabler-icons",
    "fontePacote": "npm @tabler/icons@3.60.0",
    "arquivo": "licencas/tabler-MIT.txt",
    "estilos": "Outline",
    "obrigacoes": "MIT: manter copyright e permissão nos arquivos derivados."
  },
  {
    "id": "bootstrap",
    "nome": "Bootstrap Icons",
    "versao": "1.13.1 via @iconify-json/bi 1.2.7",
    "licenca": "MIT",
    "fonte": "https://github.com/twbs/icons",
    "fontePacote": "npm @iconify-json/bi@1.2.7 (conjunto atual do app)",
    "arquivo": "licencas/bootstrap-icons-MIT.txt",
    "estilos": "Atual (referência)",
    "obrigacoes": "MIT: manter copyright e permissão; o conjunto atual do app já está coberto pelo NOTICE da raiz."
  }
];
  var ICONES = {
  "fluent-regular": {
    "viewBox": "0 0 24 24",
    "atributos": "fill=\"currentColor\" xmlns=\"http://www.w3.org/2000/svg\"",
    "icones": {
      "template": "<path d=\"M6.75 7C5.78 7 5 7.78 5 8.75v6.5c0 .97.78 1.75 1.75 1.75h10.5c.97 0 1.75-.78 1.75-1.75v-6.5C19 7.78 18.22 7 17.25 7zM6.5 8.75c0-.14.11-.25.25-.25h10.5q.23.02.25.25v1.75h-11zm4 3.25h7v3.25q-.02.23-.25.25H10.5zM9 12v3.5H6.75a.25.25 0 0 1-.25-.25V12zM4.75 4A2.75 2.75 0 0 0 2 6.75v10.5A2.75 2.75 0 0 0 4.75 20h14.5A2.75 2.75 0 0 0 22 17.25V6.75A2.75 2.75 0 0 0 19.25 4zM3.5 6.75c0-.69.56-1.25 1.25-1.25h14.5c.69 0 1.25.56 1.25 1.25v10.5c0 .69-.56 1.25-1.25 1.25H4.75c-.69 0-1.25-.56-1.25-1.25z\"/>",
      "texto-literal": "<path d=\"M7 2c.31 0 .6.2.7.49l2.96 7.98v.04l.23.6-.83 2.09-.62-1.7H4.56l-1.1 3.01a.75.75 0 0 1-1.42-.52l1.3-3.48v-.04L6.3 2.5c.1-.3.39-.49.7-.49m-1.88 8h3.76L7 4.91zm8.69-3.53a.75.75 0 0 1 1.4 0l5.55 14.03h.49a.75.75 0 1 1 0 1.5h-2.5a.75.75 0 1 1 0-1.5h.4l-1.2-3h-6.9l-1.2 3h.4a.75.75 0 1 1 0 1.5h-2.5a.75.75 0 1 1 0-1.5h.49zM17.36 16 14.5 8.79 11.64 16z\"/>",
      "codigo-latex": "<path d=\"M7.53 13.54a.75.75 0 0 1 1.44.42l-2.5 8.5a.75.75 0 0 1-1.44-.42zM12.17 2a2 2 0 0 1 1.42.59L19.4 8.4A2 2 0 0 1 20 9.83V20a2 2 0 0 1-2 2h-7.75c.48 0 .96-.2 1.3-.59l.82-.91H18a.5.5 0 0 0 .5-.5V10H14a2 2 0 0 1-2-2V3.5H6a.5.5 0 0 0-.5.5v10.78A2 2 0 0 0 4 13.77V4c0-1.1.9-2 2-2zM3.2 15.25a.75.75 0 0 1 1.12 1L2.75 18l1.56 1.75a.75.75 0 0 1-1.12 1l-2-2.25a.75.75 0 0 1 0-1zm6.56-.06a.75.75 0 0 1 1.06.06l2 2.25c.25.29.25.71 0 1l-2 2.25a.75.75 0 0 1-1.12-1L11.25 18l-1.56-1.75a.75.75 0 0 1 .06-1.06M13.5 8c0 .28.22.5.5.5h3.38L13.5 4.62z\"/>",
      "exemplo": "<path d=\"M6 2a2 2 0 0 0-2 2v7.5q.71-.3 1.5-.42V4c0-.28.22-.5.5-.5h6V8c0 1.1.9 2 2 2h4.5v10a.5.5 0 0 1-.5.5h-5.73a7 7 0 0 1-1.08 1.5H18a2 2 0 0 0 2-2V9.83a2 2 0 0 0-.59-1.42L13.6 2.6A2 2 0 0 0 12.17 2zm11.38 6.5H14a.5.5 0 0 1-.5-.5V4.62zm-5.38 9a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0m-5-3a.5.5 0 0 0-1 0v4.8l-1.65-1.65a.5.5 0 0 0-.7.7l2.5 2.5c.2.2.5.2.7 0l2.5-2.5a.5.5 0 0 0-.7-.7L7 19.29z\"/>",
      "exemplo-atividades": "<path d=\"M18.38 4c.31 0 .59.2.7.48.56 1.46 1.6 2.02 2.17 2.02a.75.75 0 0 1 0 1.5c-1 0-2.09-.61-2.87-1.69A4 4 0 0 1 15.19 8c-1.22 0-2.38-.6-3.19-1.7A4 4 0 0 1 8.81 8C7.59 8 6.44 7.4 5.62 6.3 4.84 7.4 3.75 8 2.75 8a.75.75 0 1 1 0-1.5c.56 0 1.6-.55 2.17-2.02a.75.75 0 0 1 1.4 0C6.86 5.9 7.9 6.5 8.81 6.5s1.95-.6 2.49-2.02a.75.75 0 0 1 1.4 0c.54 1.42 1.57 2.02 2.49 2.02s1.95-.6 2.49-2.02a.8.8 0 0 1 .7-.48m0 6c.31 0 .59.2.7.48.56 1.46 1.6 2.02 2.17 2.02a.75.75 0 0 1 0 1.5c-1 0-2.09-.61-2.87-1.69A4 4 0 0 1 15.19 14c-1.22 0-2.38-.6-3.19-1.7A4 4 0 0 1 8.81 14c-1.22 0-2.37-.6-3.19-1.69C4.84 13.4 3.75 14 2.75 14a.75.75 0 0 1 0-1.5c.56 0 1.6-.55 2.17-2.02a.75.75 0 0 1 1.4 0c.54 1.42 1.57 2.02 2.49 2.02s1.95-.6 2.49-2.02a.75.75 0 0 1 1.4 0c.54 1.42 1.57 2.02 2.49 2.02s1.95-.6 2.49-2.02a.8.8 0 0 1 .7-.48m.7 6.48a.75.75 0 0 0-1.4 0c-.54 1.42-1.57 2.02-2.49 2.02s-1.95-.6-2.49-2.02a.75.75 0 0 0-1.4 0c-.54 1.42-1.57 2.02-2.49 2.02s-1.95-.6-2.49-2.02a.75.75 0 0 0-1.4 0c-.56 1.47-1.6 2.02-2.17 2.02a.75.75 0 1 0 0 1.5c1 0 2.09-.61 2.87-1.69A4 4 0 0 0 8.81 20c1.22 0 2.38-.6 3.19-1.7a4 4 0 0 0 3.19 1.7c1.22 0 2.37-.6 3.19-1.69.78 1.08 1.87 1.69 2.87 1.69a.75.75 0 0 0 0-1.5c-.56 0-1.61-.56-2.17-2.02\"/>",
      "limpar": "<path d=\"m15.87 2.67 4.97 4.97c.88.88.88 2.3 0 3.18l-8.68 8.68h6.1c.37 0 .69.28.74.65v.1c0 .38-.28.7-.64.74l-.1.01H9.83a2.2 2.2 0 0 1-1.71-.65l-4.97-4.97a2.25 2.25 0 0 1 0-3.18l9.53-9.53c.88-.88 2.3-.88 3.18 0m-10.16 9.1-1.49 1.49c-.3.29-.3.76 0 1.06l4.97 4.96q.24.22.53.22h.07a.8.8 0 0 0 .46-.22l1.49-1.48zm8.04-8.04L6.77 10.7l6.03 6.03 6.98-6.98c.29-.3.29-.77 0-1.06L14.8 3.73a.75.75 0 0 0-1.06 0\"/>",
      "autor-data": "<path d=\"M8 5a3 3 0 0 1 3 3c0 2.93-1.06 5.38-2.11 7.08a16 16 0 0 1-2.11 2.7l-.01.01a.75.75 0 0 1-1.03-1.09l.03-.03a7 7 0 0 0 .54-.58c.35-.41.83-1.02 1.3-1.8.59-.95 1.17-2.14 1.53-3.51A3 3 0 0 1 5 8a3 3 0 0 1 3-3m8 0a3 3 0 0 1 3 3c0 2.93-1.06 5.38-2.11 7.08a16 16 0 0 1-2.11 2.7l-.01.01a.75.75 0 0 1-1.03-1.09l.03-.03a7 7 0 0 0 .54-.58c.35-.41.83-1.02 1.3-1.8.59-.95 1.17-2.14 1.53-3.51A3 3 0 0 1 13 8a3 3 0 0 1 3-3M8 6.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3m8 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3\"/>",
      "numerico": "<path d=\"M6 2.75a.75.75 0 0 0-1.43-.3l-.07.13q-.07.15-.24.38c-.22.32-.52.66-.9.9a.75.75 0 1 0 .79 1.28l.35-.25v2.36a.75.75 0 1 0 1.5 0zm14.5 16a.75.75 0 0 0-.75-.75h-9a.75.75 0 0 0 0 1.5h9c.41 0 .75-.34.75-.75m0-6.5a.75.75 0 0 0-.75-.76h-9a.75.75 0 0 0 0 1.5h9c.41 0 .75-.33.75-.75m0-6.5a.75.75 0 0 0-.75-.75h-9a.75.75 0 0 0 0 1.5h9c.41 0 .75-.34.75-.75M5.15 10.52c-.3-.05-.68.07-.87.26a.75.75 0 0 1-1.06-1.06 2.6 2.6 0 0 1 2.2-.68c.39.07.8.26 1.1.6A2 2 0 0 1 7 11c0 .62-.27 1.08-.6 1.42-.28.28-.64.51-.91.69l-.08.05q-.3.2-.48.34h1.32a.75.75 0 0 1 0 1.5h-2.5a.75.75 0 0 1-.75-.75c0-1.31.98-1.95 1.58-2.34l.06-.04q.46-.28.68-.5.2-.2.18-.37c0-.22-.06-.32-.1-.36a.4.4 0 0 0-.25-.12M2.97 21.28s.1.08 0 0l.01.01.01.01.15.13q.15.11.4.24c.34.17.83.33 1.46.33.64 0 1.2-.18 1.6-.54s.61-.86.6-1.36q-.04-.64-.43-1.1.4-.46.43-1.1c.01-.5-.2-1-.6-1.36Q5.98 16 5 16a3.2 3.2 0 0 0-1.86.57L3 16.7l-.01.01-.01.01a.75.75 0 1 0 1.07 1.05l.17-.1c.16-.08.42-.17.79-.17.36 0 .54.1.6.16q.11.1.1.2t-.13.22c-.09.08-.26.17-.57.17a.75.75 0 0 0 0 1.5c.31 0 .48.1.57.17q.13.12.13.23.01.1-.1.19c-.06.06-.24.16-.6.16a2 2 0 0 1-.96-.27l-.02-.02a.75.75 0 0 0-1.05 1.07m0-4.56\"/>",
      "professor": "<path d=\"M20.25 12a.75.75 0 0 1 .51 1.3L16 17.72v2.03c0 1.24-1 2.25-2.25 2.25h-3.5C9.01 22 8 21 8 19.75v-2.03L3.24 13.3a.75.75 0 0 1 .51-1.3zM9.26 16.84q.23.22.24.55v2.36c0 .41.34.75.75.75h3.5c.41 0 .75-.34.75-.75v-2.36q0-.31.24-.55l3.6-3.34H5.66zm5-7.84c1.15 0 2.1.88 2.23 2h-1.53a.75.75 0 0 0-.7-.5h-4.5c-.34 0-.61.2-.71.5H7.52c.12-1.12 1.07-2 2.23-2zM12 2a3 3 0 1 1 0 6 3 3 0 0 1 0-6m0 1.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3\"/>",
      "aluno": "<path d=\"M9.9 3.7a3.9 3.9 0 0 1 4.2 0l8.05 5.17a.75.75 0 0 1 .01 1.26L19 12.19v5.56q0 .25-.15.45l-.01.02-.11.13q-.11.14-.32.33c-.28.27-.7.62-1.25.96A9.7 9.7 0 0 1 12 21a9.7 9.7 0 0 1-5.16-1.36 7 7 0 0 1-1.69-1.44 1 1 0 0 1-.15-.45V12.2l-2-1.3v5.36a.75.75 0 1 1-1.5 0V9.5q.02-.42.36-.64zm4.22 11.68a3.9 3.9 0 0 1-4.24 0l-3.38-2.2v4.29l.13.13q.31.32 1 .76A8 8 0 0 0 12 19.5a8 8 0 0 0 4.37-1.14 6 6 0 0 0 1.13-.89v-4.3zm-.84-10.42c-.78-.5-1.78-.5-2.56 0L3.63 9.51l7.07 4.62c.79.51 1.81.51 2.6 0l7.07-4.62z\"/>",
      "comparar": "<path d=\"M12 2.5c.41 0 .75.34.75.75v17.58a.75.75 0 0 1-1.5 0V3.25c0-.41.34-.75.75-.75M6.75 8C7.99 8 9 9 9 10.25v3.5C9 14.99 8 16 6.75 16h-3.5C2.01 16 1 15 1 13.75v-3.5C1 9.01 2 8 3.25 8zm14 0C21.99 8 23 9 23 10.25v3.5c0 1.24-1 2.25-2.25 2.25h-3.5C16.01 16 15 15 15 13.75v-3.5C15 9.01 16 8 17.25 8zM3.25 9.5a.75.75 0 0 0-.75.75v3.5c0 .41.34.75.75.75h3.5c.41 0 .75-.34.75-.75v-3.5a.75.75 0 0 0-.75-.75zm14 0a.75.75 0 0 0-.75.75v3.5c0 .41.34.75.75.75h3.5c.41 0 .75-.34.75-.75v-3.5a.75.75 0 0 0-.75-.75z\"/>",
      "exercicios": "<path d=\"M12.5 10.25c0-.41.34-.75.75-.75h3.5a.75.75 0 0 1 0 1.5h-3.5a.75.75 0 0 1-.75-.75m.75 4.75a.75.75 0 1 0 0 1.5h3.5a.75.75 0 1 0 0-1.5zm-2.47-5.22a.75.75 0 1 0-1.06-1.06l-1.47 1.47-.47-.47a.75.75 0 0 0-1.06 1.06l1 1c.3.3.77.3 1.06 0zm0 4.44c.3.3.3.77 0 1.06l-2 2c-.3.3-.77.3-1.06 0l-1-1a.75.75 0 1 1 1.06-1.06l.47.47 1.47-1.47c.3-.3.77-.3 1.06 0m5.21-10.14A2.25 2.25 0 0 0 13.75 2h-3.5c-1.16 0-2.11.87-2.24 2H6.25C5.01 4 4 5 4 6.25v13.5C4 20.99 5 22 6.25 22h11.5c1.24 0 2.25-1 2.25-2.25V6.25C20 5.01 19 4 17.75 4h-1.76zm0 .02.01.15zm-5.74 2.4h3.5c.78 0 1.47-.4 1.87-1h2.13c.41 0 .75.34.75.75v13.5c0 .41-.34.75-.75.75H6.25a.75.75 0 0 1-.75-.75V6.25c0-.41.34-.75.75-.75h2.13c.4.6 1.09 1 1.87 1m0-3h3.5a.75.75 0 0 1 0 1.5h-3.5a.75.75 0 0 1 0-1.5\"/>",
      "texto-principal": "<path d=\"M8.75 11.5a.75.75 0 0 0 0 1.5h6.5a.75.75 0 0 0 0-1.5zm0 2.75a.75.75 0 0 0 0 1.5h6.5a.75.75 0 0 0 0-1.5zm0 2.75a.75.75 0 0 0 0 1.5h6.5a.75.75 0 0 0 0-1.5zm4.84-14.41L19.4 8.4A2 2 0 0 1 20 9.83V20a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4c0-1.1.9-2 2-2h6.17c.52 0 1.05.22 1.42.59M18 20.5a.5.5 0 0 0 .5-.5V10H14a2 2 0 0 1-2-2V3.5H6a.5.5 0 0 0-.5.5v16c0 .27.22.5.5.5zm-.62-12L13.5 4.62V8c0 .28.22.5.5.5z\"/>",
      "uma-coluna": "<path d=\"M3.75 5a.75.75 0 0 0 0 1.5h16.5a.75.75 0 0 0 0-1.5zm0 4a.75.75 0 0 0 0 1.5h16.5a.75.75 0 0 0 0-1.5zM3 13.75c0-.41.34-.75.75-.75h16.5a.75.75 0 0 1 0 1.5H3.75a.75.75 0 0 1-.75-.75M3.75 17a.75.75 0 0 0 0 1.5h16.5a.75.75 0 0 0 0-1.5z\"/>",
      "duas-colunas": "<path d=\"M3 5.75c0-.41.34-.75.75-.75h6.5a.75.75 0 0 1 0 1.5h-6.5A.75.75 0 0 1 3 5.75m0 4c0-.41.34-.75.75-.75h6.5a.75.75 0 0 1 0 1.5h-6.5A.75.75 0 0 1 3 9.75m0 4c0-.41.34-.75.75-.75h6.5a.75.75 0 0 1 0 1.5h-6.5a.75.75 0 0 1-.75-.75m0 4c0-.41.34-.75.75-.75h6.5a.75.75 0 0 1 0 1.5h-6.5a.75.75 0 0 1-.75-.75m10-12c0-.41.34-.75.75-.75h6.5a.75.75 0 0 1 0 1.5h-6.5a.75.75 0 0 1-.75-.75m0 4c0-.41.34-.75.75-.75h6.5a.75.75 0 0 1 0 1.5h-6.5a.75.75 0 0 1-.75-.75m0 4c0-.41.34-.75.75-.75h6.5a.75.75 0 0 1 0 1.5h-6.5a.75.75 0 0 1-.75-.75m0 4c0-.41.34-.75.75-.75h6.5a.75.75 0 0 1 0 1.5h-6.5a.75.75 0 0 1-.75-.75\"/>",
      "dicas": "<path d=\"M12 2c4 0 7.25 3.25 7.25 7.25q-.01 3.15-2.66 5.74a1 1 0 0 0-.18.27l-.03.1-1.13 4.9a2.25 2.25 0 0 1-2.02 1.73l-.17.01h-2.12c-.99 0-1.85-.65-2.14-1.58l-.05-.16-1.13-4.9a1 1 0 0 0-.2-.37q-2.53-2.47-2.66-5.44l-.01-.3v-.24a7.25 7.25 0 0 1 7.25-7m2.12 16.5H9.88l.33 1.42c.07.3.33.53.63.57l.1.01h2.12c.31 0 .59-.2.7-.48l.03-.1zM12 3.5a5.75 5.75 0 0 0-5.75 5.53v.5q.1 2.34 2.21 4.39.4.4.57.93l.05.17.46 1.98h4.92l.46-1.98q.12-.54.5-.97l.12-.13q2.1-2.05 2.2-4.4l.01-.27v-.22A5.75 5.75 0 0 0 12 3.5\"/>",
      "resolucoes": "<path d=\"M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20m0 1.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17m-1.25 9.94 4.47-4.47a.75.75 0 0 1 1.13.98l-.07.08-5 5a.75.75 0 0 1-.98.07l-.08-.07-2.5-2.5a.75.75 0 0 1 .98-1.13l.08.07zl4.47-4.47z\"/>",
      "orientacoes": "<path d=\"M2 14.75C2 16.55 3.46 18 5.25 18H6v2.75a1.25 1.25 0 0 0 2 1L13 18h5.74c1.8 0 3.25-1.46 3.25-3.25v-8.5C22 4.45 20.54 3 18.75 3H5.25A3.25 3.25 0 0 0 2 6.25zm16.75 1.75h-6.24L7.5 20.25V16.5H5.25c-.97 0-1.75-.78-1.75-1.75v-8.5c0-.97.78-1.75 1.75-1.75h13.5c.97 0 1.75.78 1.75 1.75v8.5c0 .97-.78 1.75-1.75 1.75m-7.5-4.5h7a.75.75 0 0 0 0-1.5h-7a.75.75 0 0 0 0 1.5m-3-1.5h-2.5a.75.75 0 0 0 0 1.5h2.5a.75.75 0 0 0 0-1.5m-2.5 3a.75.75 0 0 0 0 1.5h7a.75.75 0 0 0 0-1.5zm10 1.5a.75.75 0 0 1 0-1.5h2.5a.75.75 0 0 1 0 1.5z\"/>",
      "enunciados": "<path d=\"M18.5 20a.5.5 0 0 1-.5.5h-5.73a7 7 0 0 1-1.08 1.5H18a2 2 0 0 0 2-2V9.83a2 2 0 0 0-.59-1.42L13.6 2.6c-.37-.37-.9-.59-1.42-.59H6a2 2 0 0 0-2 2v7.5q.71-.3 1.5-.42V4c0-.27.22-.5.5-.5h6V8c0 1.1.9 2 2 2h4.5zm-5-15.38 3.88 3.88H14a.5.5 0 0 1-.5-.5zM1 17.5a5.5 5.5 0 1 0 11 0 5.5 5.5 0 0 0-11 0m4.75 3.25a.75.75 0 1 1 1.5 0 .75.75 0 0 1-1.5 0M4.5 16a2 2 0 1 1 4 0c0 .73-.21 1.14-.75 1.7l-.27.28-.11.12c-.29.32-.37.53-.37.9a.5.5 0 0 1-1 0c0-.73.21-1.14.75-1.7l.27-.28.11-.12c.29-.32.37-.53.37-.9a1 1 0 1 0-2 0 .5.5 0 0 1-1 0\"/>"
    }
  },
  "fluent-filled": {
    "viewBox": "0 0 24 24",
    "atributos": "fill=\"currentColor\" xmlns=\"http://www.w3.org/2000/svg\"",
    "icones": {
      "template": "<path d=\"M6.5 8.75c0-.14.11-.25.25-.25h10.5q.23.02.25.25v1.75h-11zm0 3.25v3.25c0 .14.11.25.25.25H9V12zm10.75 3.5H10.5V12h7v3.25q-.02.23-.25.25M2 6.75A2.75 2.75 0 0 1 4.75 4h14.5A2.75 2.75 0 0 1 22 6.75v10.5A2.75 2.75 0 0 1 19.25 20H4.75A2.75 2.75 0 0 1 2 17.25zM6.75 7C5.78 7 5 7.78 5 8.75v6.5c0 .97.78 1.75 1.75 1.75h10.5c.97 0 1.75-.78 1.75-1.75v-6.5C19 7.78 18.22 7 17.25 7z\"/>",
      "texto-literal": "<path d=\"M7 2a1 1 0 0 1 .94.66l2.88 7.92-1.1 2.8L9.2 12H4.79l-.85 2.34a1 1 0 0 1-1.88-.68l4-11A1 1 0 0 1 7 2m-1.48 8h2.96L7 5.93zm9.85-3.47a1 1 0 0 0-1.86 0l-5.36 13.5H8a1 1 0 1 0 0 2h3a1 1 0 0 0 0-2h-.7l.8-2.03h6.66l.8 2.02H18a1 1 0 0 0 0 2h3.01a1 1 0 0 0 0-2h-.3zm1.6 9.47H11.9l2.54-6.39z\"/>",
      "codigo-latex": "<path d=\"M7.53 13.54a.75.75 0 0 1 1.44.42l-2.5 8.5a.75.75 0 0 1-1.44-.42zM12 8c0 1.1.9 2 2 2h6v10a2 2 0 0 1-2 2h-7.75c.48 0 .96-.2 1.3-.59l2-2.25c.6-.66.6-1.66 0-2.32l-2-2.25a1.8 1.8 0 0 0-1.57-.57 1.75 1.75 0 0 0-3.4-.76l-.79 2.65v-.16c0-1.05-.78-1.9-1.79-2.03V4c0-1.1.9-2 2-2h6zm-8.81 7.25a.75.75 0 0 1 1.12 1L2.75 18l1.56 1.75a.75.75 0 0 1-1.12 1l-2-2.25a.75.75 0 0 1 0-1zm6.56-.06a.75.75 0 0 1 1.06.06l2 2.25c.25.29.25.71 0 1l-2 2.25a.75.75 0 0 1-1.12-1L11.25 18l-1.56-1.75a.75.75 0 0 1 .06-1.06M19.5 8.5H14a.5.5 0 0 1-.5-.5V2.5z\"/>",
      "exemplo": "<path d=\"M12 2v6c0 1.1.9 2 2 2h6v10a2 2 0 0 1-2 2h-6.81A6.5 6.5 0 0 0 4 11.5V4c0-1.1.9-2 2-2zm1.5.5V8c0 .28.22.5.5.5h5.5zm-1.5 15a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0m-5-3a.5.5 0 0 0-1 0v4.8l-1.65-1.65a.5.5 0 0 0-.7.7l2.5 2.5c.2.2.5.2.7 0l2.5-2.5a.5.5 0 0 0-.7-.7L7 19.29z\"/>",
      "exemplo-atividades": "<path d=\"M18.46 3.5a1 1 0 0 1 .93.55A4.6 4.6 0 0 0 21.2 6l.12.06h.02a1 1 0 0 1-.64 1.9h-.01l-.01-.01-.03-.01-.34-.15q-.31-.14-.77-.48a6 6 0 0 1-.98-.92A4.3 4.3 0 0 1 15.25 8c-1.23 0-2.39-.55-3.25-1.56A4.3 4.3 0 0 1 8.75 8a4.3 4.3 0 0 1-3.3-1.62 6 6 0 0 1-2 1.52l-.09.03-.02.01h-.02a1 1 0 0 1-.65-1.88l.02-.01L2.8 6q.17-.08.48-.3c.39-.3.9-.8 1.33-1.65a1 1 0 0 1 1.82.08C6.96 5.47 7.92 6 8.75 6s1.8-.53 2.32-1.87a1 1 0 0 1 1.86 0C13.46 5.47 14.42 6 15.25 6s1.8-.53 2.32-1.87a1 1 0 0 1 .89-.63m0 6a1 1 0 0 1 .93.55A4.6 4.6 0 0 0 21.2 12l.12.06h.02a1 1 0 0 1-.64 1.9h-.01l-.01-.01-.03-.01-.34-.15q-.31-.14-.77-.48a6 6 0 0 1-.98-.92 4.3 4.3 0 0 1-3.3 1.62c-1.23 0-2.39-.55-3.25-1.56A4.3 4.3 0 0 1 8.75 14a4.3 4.3 0 0 1-3.3-1.62 6 6 0 0 1-2 1.52l-.09.03-.02.01h-.02a1 1 0 0 1-.65-1.88l.02-.01.11-.05q.17-.08.48-.3c.39-.3.9-.8 1.33-1.65a1 1 0 0 1 1.82.08C6.96 11.47 7.92 12 8.75 12s1.8-.53 2.32-1.87a1 1 0 0 1 1.86 0c.53 1.34 1.49 1.87 2.32 1.87s1.8-.53 2.32-1.87a1 1 0 0 1 .89-.63m.93 6.55a1 1 0 0 0-1.82.08c-.53 1.34-1.49 1.87-2.32 1.87s-1.8-.53-2.32-1.87a1 1 0 0 0-1.86 0C10.54 17.47 9.58 18 8.75 18s-1.8-.53-2.32-1.87a1 1 0 0 0-1.82-.08A4.6 4.6 0 0 1 2.8 18l-.12.05h-.02a1 1 0 0 0 .65 1.9h.02l.02-.02.34-.14q.3-.15.78-.49.46-.34.97-.92A4.3 4.3 0 0 0 8.75 20c1.23 0 2.4-.55 3.25-1.56.86 1 2.02 1.56 3.25 1.56 1.25 0 2.44-.58 3.3-1.62a6 6 0 0 0 2 1.52l.09.03h.03v.01h.01a1 1 0 0 0 .65-1.89h-.02l-.11-.06q-.17-.07-.48-.3c-.39-.28-.9-.8-1.33-1.64\"/>",
      "limpar": "<path d=\"m15.87 2.67 4.97 4.97c.88.88.88 2.3 0 3.18l-8.68 8.68h6.1c.37 0 .69.28.74.65v.1c0 .38-.28.7-.64.74l-.1.01H9.83a2.2 2.2 0 0 1-1.71-.65l-4.97-4.97a2.25 2.25 0 0 1 0-3.18l9.53-9.53c.88-.88 2.3-.88 3.18 0M11.7 17.76 5.74 11.8l-1.5 1.47c-.3.3-.3.77 0 1.06l4.94 4.95c.3.28.77.28 1.06-.02z\"/>",
      "autor-data": "<path d=\"M8 5a3 3 0 0 1 3 3c0 2.93-1.06 5.38-2.11 7.08a16 16 0 0 1-2.11 2.7l-.01.01a.75.75 0 0 1-1.03-1.09l.03-.03a7 7 0 0 0 .54-.58c.35-.41.83-1.02 1.3-1.8.59-.95 1.17-2.14 1.53-3.51A3 3 0 0 1 5 8a3 3 0 0 1 3-3m8 0a3 3 0 0 1 3 3c0 2.93-1.06 5.38-2.11 7.08a16 16 0 0 1-2.11 2.7l-.01.01a.75.75 0 0 1-1.03-1.09l.03-.03a7 7 0 0 0 .54-.58c.35-.41.83-1.02 1.3-1.8.59-.95 1.17-2.14 1.53-3.51A3 3 0 0 1 13 8a3 3 0 0 1 3-3\"/>",
      "numerico": "<path d=\"M6 2.75a.75.75 0 0 0-1.43-.3l-.07.13q-.07.15-.24.38c-.22.32-.52.66-.9.9a.75.75 0 1 0 .79 1.28l.35-.25v2.36a.75.75 0 1 0 1.5 0zM19.5 18h-8.62a1 1 0 0 0 .12 2h8.62a1 1 0 0 0-.12-2m0-6.5h-8.62a1 1 0 0 0 .12 2h8.62a1 1 0 0 0-.12-2m0-6.5h-8.62A1 1 0 0 0 11 7h8.62a1 1 0 0 0-.12-2M5.15 10.52c-.3-.05-.68.07-.87.26a.75.75 0 0 1-1.06-1.06 2.6 2.6 0 0 1 2.2-.68c.39.07.8.26 1.1.6A2 2 0 0 1 7 11c0 .62-.27 1.08-.6 1.42-.28.28-.64.51-.91.69l-.08.05q-.3.2-.48.34h1.32a.75.75 0 0 1 0 1.5h-2.5a.75.75 0 0 1-.75-.75c0-1.31.98-1.95 1.58-2.34l.06-.04q.46-.28.68-.5.2-.2.18-.37c0-.22-.06-.32-.1-.36a.4.4 0 0 0-.25-.12M2.97 21.28s.1.08 0 0l.01.01.01.01.15.13q.15.11.4.24c.34.17.83.33 1.46.33.64 0 1.2-.18 1.6-.54s.61-.86.6-1.36q-.04-.64-.43-1.1.4-.46.43-1.1c.01-.5-.2-1-.6-1.36Q5.98 16 5 16a3.2 3.2 0 0 0-1.86.57L3 16.7l-.01.01-.01.01a.75.75 0 1 0 1.07 1.05l.17-.1c.16-.08.42-.17.79-.17.36 0 .54.1.6.16q.11.1.1.2t-.13.22c-.09.08-.26.17-.57.17a.75.75 0 0 0 0 1.5c.31 0 .48.1.57.17q.13.12.13.23.01.1-.1.19c-.06.06-.24.16-.6.16a2 2 0 0 1-.96-.27l-.02-.02a.75.75 0 0 0-1.05 1.07m0-4.56\"/>",
      "professor": "<path d=\"M20.25 12a.75.75 0 0 1 .51 1.3L16 17.72v2.03c0 1.24-1 2.25-2.25 2.25h-3.5C9.01 22 8 21 8 19.75v-2.03L3.24 13.3a.75.75 0 0 1 .51-1.3zm-6-3c1.16 0 2.11.88 2.24 2H7.52c.12-1.12 1.07-2 2.23-2zM12 2a3 3 0 1 1 0 6 3 3 0 0 1 0-6\"/>",
      "aluno": "<path d=\"M5 17.75v-3.77l4.06 2.66a5.4 5.4 0 0 0 5.88 0L19 13.98v3.77q0 .25-.15.45l-.01.02-.02.01v.02a3 3 0 0 1-.41.43q-.42.42-1.25.96A9.7 9.7 0 0 1 12 21a9.7 9.7 0 0 1-5.16-1.36 7 7 0 0 1-1.68-1.42v-.01a1 1 0 0 1-.16-.46m17.16-7.62-8.04 5.25a3.9 3.9 0 0 1-4.24 0L3 10.88v5.37a.75.75 0 0 1-1.5 0V10q0-.13.04-.25a.75.75 0 0 1 .3-.88L9.92 3.7a3.9 3.9 0 0 1 4.18 0l8.06 5.17a.75.75 0 0 1 .01 1.26\"/>",
      "comparar": "<path d=\"M12 2.5c.41 0 .75.34.75.75v17.58a.75.75 0 0 1-1.5 0V3.25c0-.41.34-.75.75-.75M6.75 8C7.99 8 9 9 9 10.25v3.5C9 14.99 8 16 6.75 16h-3.5C2.01 16 1 15 1 13.75v-3.5C1 9.01 2 8 3.25 8zm14 0C21.99 8 23 9 23 10.25v3.5c0 1.24-1 2.25-2.25 2.25h-3.5C16.01 16 15 15 15 13.75v-3.5C15 9.01 16 8 17.25 8z\"/>",
      "exercicios": "<path d=\"M13.75 2h-3.5c-1.16 0-2.11.87-2.24 2H6.25C5.01 4 4 5 4 6.25v13.5C4 20.99 5 22 6.25 22h11.5c1.24 0 2.25-1 2.25-2.25V6.25C20 5.01 19 4 17.75 4h-1.76a2.25 2.25 0 0 0-2.24-2m-3.5 1.5h3.5a.75.75 0 0 1 0 1.5h-3.5a.75.75 0 0 1 0-1.5m2.25 6.75c0-.41.34-.75.75-.75h3.5a.75.75 0 0 1 0 1.5h-3.5a.75.75 0 0 1-.75-.75m.75 4.75h3.5a.75.75 0 1 1 0 1.5h-3.5a.75.75 0 1 1 0-1.5m-2.47-5.22-2 2c-.3.3-.77.3-1.06 0l-1-1a.75.75 0 1 1 1.06-1.06l.47.47 1.47-1.47a.75.75 0 1 1 1.06 1.06m0 4.44c.3.3.3.77 0 1.06l-2 2c-.3.3-.77.3-1.06 0l-1-1a.75.75 0 1 1 1.06-1.06l.47.47 1.47-1.47c.3-.3.77-.3 1.06 0\"/>",
      "texto-principal": "<path d=\"M12 8V2H6a2 2 0 0 0-2 2v16c0 1.1.9 2 2 2h12a2 2 0 0 0 2-2V10h-6a2 2 0 0 1-2-2m-3.75 3.5h7.5a.75.75 0 0 1 0 1.5h-7.5a.75.75 0 0 1 0-1.5m0 2.75h7.5a.75.75 0 0 1 0 1.5h-7.5a.75.75 0 0 1 0-1.5m0 2.75h7.5a.75.75 0 0 1 0 1.5h-7.5a.75.75 0 0 1 0-1.5m5.25-9V2.5l6 6H14a.5.5 0 0 1-.5-.5\"/>",
      "uma-coluna": "<path d=\"M4 5a1 1 0 0 0 0 2h16a1 1 0 1 0 0-2zm0 4a1 1 0 0 0 0 2h16a1 1 0 1 0 0-2zm-1 5a1 1 0 0 1 1-1h16a1 1 0 1 1 0 2H4a1 1 0 0 1-1-1m1 3a1 1 0 1 0 0 2h16a1 1 0 1 0 0-2z\"/>",
      "duas-colunas": "<path d=\"M3 6a1 1 0 0 1 1-1h6a1 1 0 1 1 0 2H4a1 1 0 0 1-1-1m0 4a1 1 0 0 1 1-1h6a1 1 0 1 1 0 2H4a1 1 0 0 1-1-1m0 4a1 1 0 0 1 1-1h6a1 1 0 1 1 0 2H4a1 1 0 0 1-1-1m0 4a1 1 0 0 1 1-1h6a1 1 0 1 1 0 2H4a1 1 0 0 1-1-1M13 6a1 1 0 0 1 1-1h6a1 1 0 1 1 0 2h-6a1 1 0 0 1-1-1m0 4a1 1 0 0 1 1-1h6a1 1 0 1 1 0 2h-6a1 1 0 0 1-1-1m0 4a1 1 0 0 1 1-1h6a1 1 0 1 1 0 2h-6a1 1 0 0 1-1-1m0 4a1 1 0 0 1 1-1h6a1 1 0 1 1 0 2h-6a1 1 0 0 1-1-1\"/>",
      "dicas": "<path d=\"m15.54 19-.3 1.26a2.25 2.25 0 0 1-2.01 1.73l-.17.01h-2.12c-.99 0-1.85-.65-2.14-1.58l-.05-.16L8.46 19zM12 2c4 0 7.25 3.25 7.25 7.25q-.01 3.22-2.77 5.84a.3.3 0 0 0-.07.13l-.52 2.28H8.1l-.52-2.28a.3.3 0 0 0-.07-.13q-2.76-2.63-2.77-5.84C4.75 5.25 8 2 12 2\"/>",
      "resolucoes": "<path d=\"M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20m3.22 6.97-4.47 4.47-1.97-1.97a.75.75 0 0 0-1.06 1.06l2.5 2.5c.3.3.77.3 1.06 0l5-5a.75.75 0 1 0-1.06-1.06\"/>",
      "orientacoes": "<path d=\"M2 6.25C2 4.45 3.46 3 5.25 3h13.5C20.55 3 22 4.46 22 6.25v8.5c0 1.8-1.46 3.25-3.25 3.25H13l-5 3.75c-.82.62-2 .03-2-1V18h-.75A3.25 3.25 0 0 1 2 14.75zM11.25 12h7a.75.75 0 0 0 0-1.5h-7a.75.75 0 0 0 0 1.5m-3-1.5h-2.5a.75.75 0 0 0 0 1.5h2.5a.75.75 0 0 0 0-1.5m-2.5 3a.75.75 0 0 0 0 1.5h7a.75.75 0 0 0 0-1.5zm10 1.5h2.5a.75.75 0 0 0 0-1.5h-2.5a.75.75 0 0 0 0 1.5\"/>",
      "enunciados": "<path d=\"M12 2v6c0 1.1.9 2 2 2h6v10a2 2 0 0 1-2 2h-6.81A6.5 6.5 0 0 0 4 11.5V4c0-1.1.9-2 2-2zm1.5.5V8c0 .28.22.5.5.5h5.5zM1 17.5a5.5 5.5 0 1 0 11 0 5.5 5.5 0 0 0-11 0m4.75 3.25a.75.75 0 1 1 1.5 0 .75.75 0 0 1-1.5 0M4.5 16a2 2 0 1 1 4 0c0 .73-.21 1.14-.75 1.7l-.27.28-.11.12c-.29.32-.37.53-.37.9a.5.5 0 0 1-1 0c0-.73.21-1.14.75-1.7l.27-.28.11-.12c.29-.32.37-.53.37-.9a1 1 0 1 0-2 0 .5.5 0 0 1-1 0\"/>"
    }
  },
  "material-rounded": {
    "viewBox": "0 -960 960 960",
    "atributos": "fill=\"currentColor\" xmlns=\"http://www.w3.org/2000/svg\"",
    "icones": {
      "template": "<path d=\"M150-510q-12.75 0-21.37-8.63Q120-527.25 120-540v-270q0-12.75 8.63-21.38Q137.25-840 150-840h270q12.75 0 21.38 8.62Q450-822.75 450-810v270q0 12.75-8.62 21.37Q432.75-510 420-510H150Zm30-271v188-188Zm360 271q-12.75 0-21.37-8.63Q510-527.25 510-540v-270q0-12.75 8.63-21.38Q527.25-840 540-840h270q12.75 0 21.38 8.62Q840-822.75 840-810v270q0 12.75-8.62 21.37Q822.75-510 810-510H540Zm53-271v188-188ZM150-120q-12.75 0-21.37-8.63Q120-137.25 120-150v-270q0-12.75 8.63-21.38Q137.25-450 150-450h270q12.75 0 21.38 8.62Q450-432.75 450-420v270q0 12.75-8.62 21.37Q432.75-120 420-120H150Zm30-249v189-189Zm494.82 249q-12.82 0-21.32-8.63-8.5-8.62-8.5-21.37v-105H539q-12 0-20.5-8.68-8.5-8.67-8.5-21.5 0-12.82 8.63-21.32 8.62-8.5 21.37-8.5h105v-106q0-12 8.68-20.5 8.67-8.5 21.5-8.5 12.82 0 21.32 8.62 8.5 8.63 8.5 21.38v105h106q12 0 20.5 8.68 8.5 8.67 8.5 21.5 0 12.82-8.62 21.32-8.63 8.5-21.38 8.5H705v106q0 12-8.68 20.5-8.67 8.5-21.5 8.5ZM570-780v210h210v-210H570Zm-390 0v210h210v-210H180Zm0 390v210h210v-210H180Z\"/>",
      "texto-literal": "<path d=\"M304.5-174.58Q290-189.17 290-210v-490H130q-20.83 0-35.42-14.62Q80-729.24 80-750.12 80-771 94.58-785.5 109.17-800 130-800h420q20.83 0 35.42 14.62Q600-770.76 600-749.88q0 20.88-14.58 35.38Q570.83-700 550-700H390v490q0 20.83-14.62 35.42Q360.76-160 339.88-160q-20.88 0-35.38-14.58Zm360 0Q650-189.17 650-210v-290h-80q-20.83 0-35.42-14.62Q520-529.24 520-550.12q0-20.88 14.58-35.38Q549.17-600 570-600h260q20.83 0 35.42 14.62Q880-570.76 880-549.88q0 20.88-14.58 35.38Q850.83-500 830-500h-80v290q0 20.83-14.62 35.42Q720.76-160 699.88-160q-20.88 0-35.38-14.58Z\"/>",
      "codigo-latex": "<path d=\"m166-482 176 176q9 9 8.5 21t-9.5 21q-9 9-21.5 9t-21.5-9L101-461q-5-5-7-10t-2-11q0-6 2-11t7-10l200-200q9-9 21.5-9t21.5 9q9 9 9 21.5t-9 21.5L166-482Zm628 0L618-658q-9-9-8.5-21t9.5-21q9-9 21.5-9t21.5 9l197 197q5 5 7 10t2 11q0 6-2 11t-7 10L659-261q-9 9-21 8.5t-21-9.5q-9-9-9-21.5t9-21.5l177-177Z\"/>",
      "exemplo": "<path d=\"M324-111.5Q251-143 197-197t-85.5-127Q80-397 80-480t31.5-156Q143-709 197-763t127-85.5Q397-880 480-880t156 31.5Q709-817 763-763t85.5 127Q880-563 880-480t-31.5 156Q817-251 763-197t-127 85.5Q563-80 480-80t-156-31.5ZM480-140q63 0 118.5-20.5T699-219l-72-71q-31 23-68 36.5T480-240q-100 0-170-70t-70-170q0-100 70-170t170-70q100 0 170 70t70 170q0 42-13.5 79T670-333l71 71q37-45 58-100t21-118q0-142-99-241t-241-99q-142 0-241 99t-99 241q0 142 99 241t241 99Zm0-160q29 0 55.5-8.5T584-333l-74-73q-7 3-14.5 4.5T480-400q-33 0-56.5-23.5T400-480q0-33 23.5-56.5T480-560q33 0 56.5 23.5T560-480q0 8-2 16t-5 16l74 72q16-22 24.5-48.5T660-480q0-75-52.5-127.5T480-660q-75 0-127.5 52.5T300-480q0 75 52.5 127.5T480-300Z\"/>",
      "exemplo-atividades": "<path d=\"M251.5-174Q160-268 160-408q0-64 29-127t72.5-121q43.5-58 94-108.5T450-854q7-6 14.5-8.5T480-865q8 0 15.5 2.5T510-854q44 39 94.5 89.5t94 108.5Q742-598 771-535t29 127q0 140-91.5 234T480-80q-137 0-228.5-94ZM666-216.5Q740-293 740-408q0-79-66.5-179.5T480-800Q353-688 286.5-587.5T220-408q0 115 74 191.5T480-140q112 0 186-76.5ZM480-480Zm-1 272q16 0 24.5-5.5T512-230q0-11-8.5-17t-25.5-6q-42 0-85.5-26.5T337-373q-2-9-9-14.5t-15-5.5q-11 0-17 8.5t-4 17.5q15 84 71 121.5T479-208Z\"/>",
      "limpar": "<path d=\"M678-220h173q12.75 0 21.38 8.68 8.62 8.67 8.62 21.5 0 12.82-8.62 21.32-8.63 8.5-21.38 8.5H618l60-60Zm-486 60q-5.91 0-11.46-2-5.54-2-10.54-7l-72-75q-18-17-17.5-41.5T97-327l458-498q16-17 40.57-17 24.56 0 41.43 17l205 215q17 17 18 42t-16 42L512-170q-4.55 5-10.24 7.5T490-160H192Zm288-60 324-352-207-217-455 503 64 66h274Zm0-260Z\"/>",
      "autor-data": "<path d=\"m275-287 67-115q-5 1-11 1.5t-11 .5q-66 0-113-47t-47-113q0-66 47-113t113-47q66 0 113 47t47 113q0 21-5.5 41T458-480L329-255q-4 8-11.5 11.5T302-240q-18 0-27-15.5t0-31.5Zm360 0 67-115q-5 1-11 1.5t-11 .5q-66 0-113-47t-47-113q0-66 47-113t113-47q66 0 113 47t47 113q0 21-5.5 41T818-480L689-255q-4 8-11.5 11.5T662-240q-18 0-27-15.5t0-31.5ZM376.5-503.5Q400-527 400-560t-23.5-56.5Q353-640 320-640t-56.5 23.5Q240-593 240-560t23.5 56.5Q287-480 320-480t56.5-23.5Zm360 0Q760-527 760-560t-23.5-56.5Q713-640 680-640t-56.5 23.5Q600-593 600-560t23.5 56.5Q647-480 680-480t56.5-23.5ZM680-560Zm-360 0Z\"/>",
      "numerico": "<path d=\"M150-80q-13 0-21.5-8.5T120-110q0-13 8.5-21.5T150-140h70v-30h-30q-13 0-21.5-8.5T160-200q0-13 8.5-21.5T190-230h30v-30h-70q-13 0-21.5-8.5T120-290q0-13 8.5-21.5T150-320h90q17 0 28.5 11.5T280-280v40q0 17-11.5 28.5T240-200q17 0 28.5 11.5T280-160v40q0 17-11.5 28.5T240-80h-90Zm-7-280q-9 0-16-7t-7-16v-87q0-17 11.5-28.5T160-510h60v-30h-70q-13 0-21.5-8.5T120-570q0-13 8.5-21.5T150-600h90q17 0 28.5 11.5T280-560v70q0 17-11.5 28.5T240-450h-60v30h70q13 0 21.5 8.5T280-390q0 13-8.5 21.5T250-360H143Zm45.5-288.5Q180-657 180-670v-150h-30q-13 0-21.5-8.5T120-850q0-13 8.5-21.5T150-880h68q9 0 15.5 6.5T240-858v188q0 13-8.5 21.5T210-640q-13 0-21.5-8.5ZM399-209q-12.75 0-21.37-8.68-8.63-8.67-8.63-21.5 0-12.82 8.63-21.32 8.62-8.5 21.37-8.5h411q12.75 0 21.38 8.68 8.62 8.67 8.62 21.5 0 12.82-8.62 21.32-8.63 8.5-21.38 8.5H399Zm0-243q-12.75 0-21.37-8.68-8.63-8.67-8.63-21.5 0-12.82 8.63-21.32 8.62-8.5 21.37-8.5h411q12.75 0 21.38 8.68 8.62 8.67 8.62 21.5 0 12.82-8.62 21.32-8.63 8.5-21.38 8.5H399Zm0-243q-12.75 0-21.37-8.68-8.63-8.67-8.63-21.5 0-12.82 8.63-21.32 8.62-8.5 21.37-8.5h411q12.75 0 21.38 8.68 8.62 8.67 8.62 21.5 0 12.82-8.62 21.32-8.63 8.5-21.38 8.5H399Z\"/>",
      "professor": "<path d=\"M860-131v-649H100v290q0 12.75-8.68 21.37-8.67 8.63-21.5 8.63-12.82 0-21.32-8.63Q40-477.25 40-490v-290q0-24.75 17.63-42.38Q75.25-840 100-840h760q24.75 0 42.38 17.62Q920-804.75 920-780v580q0 26-17 45.5T860-131ZM252-443q-42-42-42-108t42-108q42-42 108-42t108 42q42 42 42 108t-42 108q-42 42-108 42t-108-42Zm172.5-43.5Q450-512 450-551t-25.5-64.5Q399-641 360-641t-64.5 25.5Q270-590 270-551t25.5 64.5Q321-461 360-461t64.5-25.5ZM100-80q-24.75 0-42.37-17.63Q40-115.25 40-140v-34q0-38 19-65t49-41q67-30 128.5-45T360-340q62 0 123 15.5t127.92 44.69q31.3 14.13 50.19 40.97Q680-212 680-174v34q0 24.75-17.62 42.37Q644.75-80 620-80H100Zm0-60h520v-34q0-16-9.5-30.5T587-226q-64-31-117-42.5T360-280q-57 0-111 11.5T132-226q-14 7-23 21.5t-9 30.5v34Zm260-411Zm0 411Z\"/>",
      "aluno": "<path d=\"M220-262q-14-8-22.5-21.88Q189-297.75 189-315v-204L89-574q-8-5-12-11.53-4-6.52-4-14.5 0-7.97 4-14.47 4-6.5 12-11.5l361-198q7-4 14-5.5t15-1.5q8 0 15 1.5t14 5.5l396 215q8 5 12 11.97 4 6.96 4 15.03v269q0 12.75-8.68 21.37-8.67 8.63-21.5 8.63-12.82 0-21.32-8.63-8.5-8.62-8.5-21.37v-252l-91 46v204q0 17.25-8.5 31.12Q752-270 738-262L508-136q-7 4-14 5.5t-15 1.5q-8 0-15-1.5t-14-5.5L220-262Zm259-166 315-172-315-169-313 169 313 172Zm0 240 230-127v-168L508-375q-7 4-14 5.5t-15 1.5q-8 0-14.5-1.5T451-375L249-485v170l230 127Zm1-240Zm-1 90Zm0 0Z\"/>",
      "comparar": "<path d=\"M422-120H180q-24 0-42-18t-18-42v-600q0-24 18-42t42-18h242v-50q0-13 8.5-21.5T452-920q13 0 21.5 8.5T482-890v820q0 13-8.5 21.5T452-40q-13 0-21.5-8.5T422-70v-50ZM180-222h242v-277L180-222Zm362 102v-375l238 273v-558H542v-60h238q24 0 42 18t18 42v600q0 24-18 42t-42 18H542Z\"/>",
      "exercicios": "<path d=\"m222-299 158-158q9-9 21-8.5t21.39 9.5q8.61 9 8.61 21t-9 21L243-235q-9 9-21 9t-21-9L101-335q-9-9-9-21t9-21q9-9 21-8.5t21 8.5l79 78Zm0-320 158-158q9-9 21-8.5t21.39 9.5q8.61 9 8.61 21t-9 21L243-555q-9 9-21 9t-21-9L101-655q-9-9-9-21t9-21q9-9 21-8.5t21 8.5l79 78Zm328 329q-12.75 0-21.37-8.68-8.63-8.67-8.63-21.5 0-12.82 8.63-21.32 8.62-8.5 21.37-8.5h300q12.75 0 21.38 8.68 8.62 8.67 8.62 21.5 0 12.82-8.62 21.32-8.63 8.5-21.38 8.5H550Zm0-320q-12.75 0-21.37-8.68-8.63-8.67-8.63-21.5 0-12.82 8.63-21.32 8.62-8.5 21.37-8.5h300q12.75 0 21.38 8.68 8.62 8.67 8.62 21.5 0 12.82-8.62 21.32-8.63 8.5-21.38 8.5H550Z\"/>",
      "texto-principal": "<path d=\"M180-120q-24 0-42-18t-18-42v-600q0-24 18-42t42-18h600q24 0 42 18t18 42v600q0 24-18 42t-42 18H180Zm0-60h600v-600H180v600Zm0-600v600-600Zm127 501h215q12.75 0 21.38-8.68 8.62-8.67 8.62-21.5 0-12.82-8.62-21.32-8.63-8.5-21.38-8.5H307q-12.75 0-21.37 8.68-8.63 8.67-8.63 21.5 0 12.82 8.63 21.32 8.62 8.5 21.37 8.5Zm0-171h346q12.75 0 21.38-8.68 8.62-8.67 8.62-21.5 0-12.82-8.62-21.32-8.63-8.5-21.38-8.5H307q-12.75 0-21.37 8.68-8.63 8.67-8.63 21.5 0 12.82 8.63 21.32 8.62 8.5 21.37 8.5Zm0-171h346q12.75 0 21.38-8.68 8.62-8.67 8.62-21.5 0-12.82-8.62-21.32-8.63-8.5-21.38-8.5H307q-12.75 0-21.37 8.68-8.63 8.67-8.63 21.5 0 12.82 8.63 21.32 8.62 8.5 21.37 8.5Z\"/>",
      "uma-coluna": "<path d=\"M180-510q-24 0-42-18t-18-42v-210q0-24 18-42t42-18h600q24 0 42 18t18 42v210q0 24-18 42t-42 18H180Zm0-60h600v-210H180v210Zm0 450q-24 0-42-18t-18-42v-210q0-24 18-42t42-18h600q24 0 42 18t18 42v210q0 24-18 42t-42 18H180Zm0-60h600v-210H180v210Zm0-600v210-210Zm0 390v210-210Z\"/>",
      "duas-colunas": "<path d=\"M570-120q-24 0-42-18t-18-42v-600q0-24 18-42t42-18h210q24 0 42 18t18 42v600q0 24-18 42t-42 18H570Zm0-660v600h210v-600H570ZM180-120q-24 0-42-18t-18-42v-600q0-24 18-42t42-18h210q24 0 42 18t18 42v600q0 24-18 42t-42 18H180Zm0-660v600h210v-600H180Zm600 0H570h210Zm-390 0H180h210Z\"/>",
      "dicas": "<path d=\"M422.5-103.5Q399-127 399-161h162q0 34-23.5 57.5T480-80q-34 0-57.5-23.5ZM348-223q-13 0-21.5-8.5T318-253q0-13 8.5-21.5T348-283h264q13 0 21.5 8.5T642-253q0 13-8.5 21.5T612-223H348Zm-25-121q-66-43-104.5-107.5T180-597q0-122 89-211t211-89q122 0 211 89t89 211q0 81-38 145.5T637-344H323Zm22-60h271q48-32 76-83t28-110q0-99-70.5-169.5T480-837q-99 0-169.5 70.5T240-597q0 59 28 110t77 83Zm135 0Z\"/>",
      "resolucoes": "<path d=\"M480-80q-85 0-158-30.5T195-195q-54-54-84.5-127T80-480q0-84 30.5-157T195-764q54-54 127-85t158-31q60 0 117 17.5T704-811q11 7 13.5 19t-5.5 22q-8 10-20 11t-23-6q-42-27-90-41t-99-14q-145 0-242.5 97.5T140-480q0 145 97.5 242.5T480-140q145 0 242.5-97.5T820-480q0-19-1.5-37t-5.5-35q-2-13 4-24t18-13q13-3 24 4.5t13 20.5q4 20 6 41t2 43q0 85-31 158t-85 127q-54 54-127 84.5T480-80Zm-59-309 392-392q9-9 22-9t23 9q10 10 10 23t-10 23L442-319q-9 9-21 9t-21-9L278-442q-9-9-8.5-22.5T279-487q9-9 22.5-9t22.5 9l97 98Z\"/>",
      "orientacoes": "<path d=\"M240-240 131-131q-14 14-32.5 6.34Q80-132.31 80-152v-668q0-24 18-42t42-18h680q24 0 42 18t18 42v520q0 24-18 42t-42 18H240Zm-26-60h606v-520H140v600l74-80Zm-74 0v-520 520Zm130-99h253q12.75 0 21.38-8.68 8.62-8.67 8.62-21.5 0-12.82-8.62-21.32-8.63-8.5-21.38-8.5H270q-12.75 0-21.37 8.68-8.63 8.67-8.63 21.5 0 12.82 8.63 21.32 8.62 8.5 21.37 8.5Zm0-130h420q12.75 0 21.38-8.68 8.62-8.67 8.62-21.5 0-12.82-8.62-21.32-8.63-8.5-21.38-8.5H270q-12.75 0-21.37 8.68-8.63 8.67-8.63 21.5 0 12.82 8.63 21.32 8.62 8.5 21.37 8.5Zm0-130h420q12.75 0 21.38-8.68 8.62-8.67 8.62-21.5 0-12.82-8.62-21.32-8.63-8.5-21.38-8.5H270q-12.75 0-21.37 8.68-8.63 8.67-8.63 21.5 0 12.82 8.63 21.32 8.62 8.5 21.37 8.5Z\"/>",
      "enunciados": "<path d=\"M572-352q12-12 12-29t-12-29q-12-12-29-12t-29 12q-12 12-12 29t12 29q12 12 29 12t29-12Zm-30-114q10 0 16.5-6.5T567-489q3-16 10.8-27.62 7.8-11.62 28.2-31.38 28-27 38-45.95 10-18.95 10-44.56 0-46.1-31.5-75.29Q591-743 540.37-743q-32.76 0-59.57 15-26.8 15-42.8 42-5 8-1 17t14 14q9 4 18 .67 9-3.34 15-11.67 11-16 24.85-23.5Q522.69-697 540-697q29 0 48 17t19 43q0 20-9 35t-32 32q-28 25-36.5 40T519-489q-1 9.2 5.84 16.1 6.85 6.9 17.16 6.9ZM260-200q-24 0-42-18t-18-42v-560q0-24 18-42t42-18h560q24 0 42 18t18 42v560q0 24-18 42t-42 18H260Zm0-60h560v-560H260v560ZM140-80q-24 0-42-18t-18-42v-590q0-12.75 8.68-21.38 8.67-8.62 21.5-8.62 12.82 0 21.32 8.62 8.5 8.63 8.5 21.38v590h590q12.75 0 21.38 8.68 8.62 8.67 8.62 21.5 0 12.82-8.62 21.32Q742.75-80 730-80H140Zm120-740v560-560Z\"/>"
    }
  },
  "phosphor-regular": {
    "viewBox": "0 0 256 256",
    "atributos": "fill=\"currentColor\" xmlns=\"http://www.w3.org/2000/svg\"",
    "icones": {
      "template": "<path d=\"M216,40H40A16,16,0,0,0,24,56V200a16,16,0,0,0,16,16H216a16,16,0,0,0,16-16V56A16,16,0,0,0,216,40Zm0,16V96H40V56ZM40,112H96v88H40Zm176,88H112V112H216v88Z\"/>",
      "texto-literal": "<path d=\"M87.24,52.59a8,8,0,0,0-14.48,0l-64,136a8,8,0,1,0,14.48,6.81L39.9,160h80.2l16.66,35.4a8,8,0,1,0,14.48-6.81ZM47.43,144,80,74.79,112.57,144ZM200,96c-12.76,0-22.73,3.47-29.63,10.32a8,8,0,0,0,11.26,11.36c3.8-3.77,10-5.68,18.37-5.68,13.23,0,24,9,24,20v3.22A42.76,42.76,0,0,0,200,128c-22.06,0-40,16.15-40,36s17.94,36,40,36a42.73,42.73,0,0,0,24-7.25,8,8,0,0,0,16-.75V132C240,112.15,222.06,96,200,96Zm0,88c-13.23,0-24-9-24-20s10.77-20,24-20,24,9,24,20S213.23,184,200,184Z\"/>",
      "codigo-latex": "<path d=\"M69.12,94.15,28.5,128l40.62,33.85a8,8,0,1,1-10.24,12.29l-48-40a8,8,0,0,1,0-12.29l48-40a8,8,0,0,1,10.24,12.3Zm176,27.7-48-40a8,8,0,1,0-10.24,12.3L227.5,128l-40.62,33.85a8,8,0,1,0,10.24,12.29l48-40a8,8,0,0,0,0-12.29ZM162.73,32.48a8,8,0,0,0-10.25,4.79l-64,176a8,8,0,0,0,4.79,10.26A8.14,8.14,0,0,0,96,224a8,8,0,0,0,7.52-5.27l64-176A8,8,0,0,0,162.73,32.48Z\"/>",
      "exemplo": "<path d=\"M213.66,82.34l-56-56A8,8,0,0,0,152,24H56A16,16,0,0,0,40,40V216a16,16,0,0,0,16,16H200a16,16,0,0,0,16-16V88A8,8,0,0,0,213.66,82.34ZM160,51.31,188.69,80H160ZM200,216H56V40h88V88a8,8,0,0,0,8,8h48V216Zm-42.34-61.66a8,8,0,0,1,0,11.32l-24,24a8,8,0,0,1-11.32,0l-24-24a8,8,0,0,1,11.32-11.32L120,164.69V120a8,8,0,0,1,16,0v44.69l10.34-10.35A8,8,0,0,1,157.66,154.34Z\"/>",
      "exemplo-atividades": "<path d=\"M174,47.75a254.19,254.19,0,0,0-41.45-38.3,8,8,0,0,0-9.18,0A254.19,254.19,0,0,0,82,47.75C54.51,79.32,40,112.6,40,144a88,88,0,0,0,176,0C216,112.6,201.49,79.32,174,47.75ZM128,216a72.08,72.08,0,0,1-72-72c0-57.23,55.47-105,72-118,16.53,13,72,60.75,72,118A72.08,72.08,0,0,1,128,216Zm55.89-62.66a57.6,57.6,0,0,1-46.56,46.55A8.75,8.75,0,0,1,136,200a8,8,0,0,1-1.32-15.89c16.57-2.79,30.63-16.85,33.44-33.45a8,8,0,0,1,15.78,2.68Z\"/>",
      "limpar": "<path d=\"M225,80.4,183.6,39a24,24,0,0,0-33.94,0L31,157.66a24,24,0,0,0,0,33.94l30.06,30.06A8,8,0,0,0,66.74,224H216a8,8,0,0,0,0-16h-84.7L225,114.34A24,24,0,0,0,225,80.4ZM108.68,208H70.05L42.33,180.28a8,8,0,0,1,0-11.31L96,115.31,148.69,168Zm105-105L160,156.69,107.31,104,161,50.34a8,8,0,0,1,11.32,0l41.38,41.38a8,8,0,0,1,0,11.31Z\"/>",
      "autor-data": "<path d=\"M100,56H40A16,16,0,0,0,24,72v64a16,16,0,0,0,16,16h60v8a32,32,0,0,1-32,32,8,8,0,0,0,0,16,48.05,48.05,0,0,0,48-48V72A16,16,0,0,0,100,56Zm0,80H40V72h60ZM216,56H156a16,16,0,0,0-16,16v64a16,16,0,0,0,16,16h60v8a32,32,0,0,1-32,32,8,8,0,0,0,0,16,48.05,48.05,0,0,0,48-48V72A16,16,0,0,0,216,56Zm0,80H156V72h60Z\"/>",
      "numerico": "<path d=\"M224,128a8,8,0,0,1-8,8H104a8,8,0,0,1,0-16H216A8,8,0,0,1,224,128ZM104,72H216a8,8,0,0,0,0-16H104a8,8,0,0,0,0,16ZM216,184H104a8,8,0,0,0,0,16H216a8,8,0,0,0,0-16ZM43.58,55.16,48,52.94V104a8,8,0,0,0,16,0V40a8,8,0,0,0-11.58-7.16l-16,8a8,8,0,0,0,7.16,14.32ZM79.77,156.72a23.73,23.73,0,0,0-9.6-15.95,24.86,24.86,0,0,0-34.11,4.7,23.63,23.63,0,0,0-3.57,6.46,8,8,0,1,0,15,5.47,7.84,7.84,0,0,1,1.18-2.13,8.76,8.76,0,0,1,12-1.59A7.91,7.91,0,0,1,63.93,159a7.64,7.64,0,0,1-1.57,5.78,1,1,0,0,0-.08.11L33.59,203.21A8,8,0,0,0,40,216H72a8,8,0,0,0,0-16H56l19.08-25.53A23.47,23.47,0,0,0,79.77,156.72Z\"/>",
      "professor": "<path d=\"M216,40H40A16,16,0,0,0,24,56V200a16,16,0,0,0,16,16H53.39a8,8,0,0,0,7.23-4.57,48,48,0,0,1,86.76,0,8,8,0,0,0,7.23,4.57H216a16,16,0,0,0,16-16V56A16,16,0,0,0,216,40ZM80,144a24,24,0,1,1,24,24A24,24,0,0,1,80,144Zm136,56H159.43a64.39,64.39,0,0,0-28.83-26.16,40,40,0,1,0-53.2,0A64.39,64.39,0,0,0,48.57,200H40V56H216ZM56,96V80a8,8,0,0,1,8-8H192a8,8,0,0,1,8,8v96a8,8,0,0,1-8,8H176a8,8,0,0,1,0-16h8V88H72v8a8,8,0,0,1-16,0Z\"/>",
      "aluno": "<path d=\"M251.76,88.94l-120-64a8,8,0,0,0-7.52,0l-120,64a8,8,0,0,0,0,14.12L32,117.87v48.42a15.91,15.91,0,0,0,4.06,10.65C49.16,191.53,78.51,216,128,216a130,130,0,0,0,48-8.76V240a8,8,0,0,0,16,0V199.51a115.63,115.63,0,0,0,27.94-22.57A15.91,15.91,0,0,0,224,166.29V117.87l27.76-14.81a8,8,0,0,0,0-14.12ZM128,200c-43.27,0-68.72-21.14-80-33.71V126.4l76.24,40.66a8,8,0,0,0,7.52,0L176,143.47v46.34C163.4,195.69,147.52,200,128,200Zm80-33.75a97.83,97.83,0,0,1-16,14.25V134.93l16-8.53ZM188,118.94l-.22-.13-56-29.87a8,8,0,0,0-7.52,14.12L171,128l-43,22.93L25,96,128,41.07,231,96Z\"/>",
      "comparar": "<path d=\"M112,152a8,8,0,0,0-8,8v28.69L66.34,151A8,8,0,0,1,64,145.37V95a32,32,0,1,0-16,0v50.38a23.85,23.85,0,0,0,7,17L92.69,200H64a8,8,0,0,0,0,16h48a8,8,0,0,0,8-8V160A8,8,0,0,0,112,152ZM40,64A16,16,0,1,1,56,80,16,16,0,0,1,40,64Zm168,97V110.63a23.85,23.85,0,0,0-7-17L163.31,56H192a8,8,0,0,0,0-16H144a8,8,0,0,0-8,8V96a8,8,0,0,0,16,0V67.31L189.66,105a8,8,0,0,1,2.34,5.66V161a32,32,0,1,0,16,0Zm-8,47a16,16,0,1,1,16-16A16,16,0,0,1,200,208Z\"/>",
      "exercicios": "<path d=\"M224,128a8,8,0,0,1-8,8H128a8,8,0,0,1,0-16h88A8,8,0,0,1,224,128ZM128,72h88a8,8,0,0,0,0-16H128a8,8,0,0,0,0,16Zm88,112H128a8,8,0,0,0,0,16h88a8,8,0,0,0,0-16ZM82.34,42.34,56,68.69,45.66,58.34A8,8,0,0,0,34.34,69.66l16,16a8,8,0,0,0,11.32,0l32-32A8,8,0,0,0,82.34,42.34Zm0,64L56,132.69,45.66,122.34a8,8,0,0,0-11.32,11.32l16,16a8,8,0,0,0,11.32,0l32-32a8,8,0,0,0-11.32-11.32Zm0,64L56,196.69,45.66,186.34a8,8,0,0,0-11.32,11.32l16,16a8,8,0,0,0,11.32,0l32-32a8,8,0,0,0-11.32-11.32Z\"/>",
      "texto-principal": "<path d=\"M213.66,82.34l-56-56A8,8,0,0,0,152,24H56A16,16,0,0,0,40,40V216a16,16,0,0,0,16,16H200a16,16,0,0,0,16-16V88A8,8,0,0,0,213.66,82.34ZM160,51.31,188.69,80H160ZM200,216H56V40h88V88a8,8,0,0,0,8,8h48V216Zm-32-80a8,8,0,0,1-8,8H96a8,8,0,0,1,0-16h64A8,8,0,0,1,168,136Zm0,32a8,8,0,0,1-8,8H96a8,8,0,0,1,0-16h64A8,8,0,0,1,168,168Z\"/>",
      "uma-coluna": "<path d=\"M216,40H40A16,16,0,0,0,24,56V200a16,16,0,0,0,16,16H216a16,16,0,0,0,16-16V56A16,16,0,0,0,216,40Zm0,160H40V56H216V200ZM184,96a8,8,0,0,1-8,8H80a8,8,0,0,1,0-16h96A8,8,0,0,1,184,96Zm0,32a8,8,0,0,1-8,8H80a8,8,0,0,1,0-16h96A8,8,0,0,1,184,128Zm0,32a8,8,0,0,1-8,8H80a8,8,0,0,1,0-16h96A8,8,0,0,1,184,160Z\"/>",
      "duas-colunas": "<path d=\"M104,32H64A16,16,0,0,0,48,48V208a16,16,0,0,0,16,16h40a16,16,0,0,0,16-16V48A16,16,0,0,0,104,32Zm0,176H64V48h40ZM192,32H152a16,16,0,0,0-16,16V208a16,16,0,0,0,16,16h40a16,16,0,0,0,16-16V48A16,16,0,0,0,192,32Zm0,176H152V48h40Z\"/>",
      "dicas": "<path d=\"M176,232a8,8,0,0,1-8,8H88a8,8,0,0,1,0-16h80A8,8,0,0,1,176,232Zm40-128a87.55,87.55,0,0,1-33.64,69.21A16.24,16.24,0,0,0,176,186v6a16,16,0,0,1-16,16H96a16,16,0,0,1-16-16v-6a16,16,0,0,0-6.23-12.66A87.59,87.59,0,0,1,40,104.49C39.74,56.83,78.26,17.14,125.88,16A88,88,0,0,1,216,104Zm-16,0a72,72,0,0,0-73.74-72c-39,.92-70.47,33.39-70.26,72.39a71.65,71.65,0,0,0,27.64,56.3A32,32,0,0,1,96,186v6h64v-6a32.15,32.15,0,0,1,12.47-25.35A71.65,71.65,0,0,0,200,104Zm-16.11-9.34a57.6,57.6,0,0,0-46.56-46.55,8,8,0,0,0-2.66,15.78c16.57,2.79,30.63,16.85,33.44,33.45A8,8,0,0,0,176,104a9,9,0,0,0,1.35-.11A8,8,0,0,0,183.89,94.66Z\"/>",
      "resolucoes": "<path d=\"M173.66,98.34a8,8,0,0,1,0,11.32l-56,56a8,8,0,0,1-11.32,0l-24-24a8,8,0,0,1,11.32-11.32L112,148.69l50.34-50.35A8,8,0,0,1,173.66,98.34ZM224,48V208a16,16,0,0,1-16,16H48a16,16,0,0,1-16-16V48A16,16,0,0,1,48,32H208A16,16,0,0,1,224,48ZM208,208V48H48V208H208Z\"/>",
      "orientacoes": "<path d=\"M216,48H40A16,16,0,0,0,24,64V224a15.85,15.85,0,0,0,9.24,14.5A16.13,16.13,0,0,0,40,240a15.89,15.89,0,0,0,10.25-3.78l.09-.07L83,208H216a16,16,0,0,0,16-16V64A16,16,0,0,0,216,48ZM40,224h0ZM216,192H80a8,8,0,0,0-5.23,1.95L40,224V64H216ZM88,112a8,8,0,0,1,8-8h64a8,8,0,0,1,0,16H96A8,8,0,0,1,88,112Zm0,32a8,8,0,0,1,8-8h64a8,8,0,1,1,0,16H96A8,8,0,0,1,88,144Z\"/>",
      "enunciados": "<path d=\"M140,180a12,12,0,1,1-12-12A12,12,0,0,1,140,180ZM128,72c-22.06,0-40,16.15-40,36v4a8,8,0,0,0,16,0v-4c0-11,10.77-20,24-20s24,9,24,20-10.77,20-24,20a8,8,0,0,0-8,8v8a8,8,0,0,0,16,0v-.72c18.24-3.35,32-17.9,32-35.28C168,88.15,150.06,72,128,72Zm104,56A104,104,0,1,1,128,24,104.11,104.11,0,0,1,232,128Zm-16,0a88,88,0,1,0-88,88A88.1,88.1,0,0,0,216,128Z\"/>"
    }
  },
  "phosphor-duotone": {
    "viewBox": "0 0 256 256",
    "atributos": "fill=\"currentColor\" xmlns=\"http://www.w3.org/2000/svg\"",
    "icones": {
      "template": "<path d=\"M104,104V208H40a8,8,0,0,1-8-8V104Z\" opacity=\"0.2\"/><path d=\"M216,40H40A16,16,0,0,0,24,56V200a16,16,0,0,0,16,16H216a16,16,0,0,0,16-16V56A16,16,0,0,0,216,40Zm0,16V96H40V56ZM40,112H96v88H40Zm176,88H112V112H216v88Z\"/>",
      "texto-literal": "<path d=\"M232,164c0,15.46-14.33,28-32,28s-32-12.54-32-28,14.33-28,32-28S232,148.54,232,164ZM34.82,152h90.36L80,56Z\" opacity=\"0.2\"/><path d=\"M87.24,52.59a8,8,0,0,0-14.48,0l-64,136a8,8,0,1,0,14.48,6.81L39.9,160h80.2l16.66,35.4a8,8,0,1,0,14.48-6.81ZM47.43,144,80,74.79,112.57,144ZM200,96c-12.76,0-22.73,3.47-29.63,10.32a8,8,0,0,0,11.26,11.36c3.8-3.77,10-5.68,18.37-5.68,13.23,0,24,9,24,20v3.22A42.76,42.76,0,0,0,200,128c-22.06,0-40,16.15-40,36s17.94,36,40,36a42.73,42.73,0,0,0,24-7.25,8,8,0,0,0,16-.75V132C240,112.15,222.06,96,200,96Zm0,88c-13.23,0-24-9-24-20s10.77-20,24-20,24,9,24,20S213.23,184,200,184Z\"/>",
      "codigo-latex": "<path d=\"M240,128l-48,40H64L16,128,64,88H192Z\" opacity=\"0.2\"/><path d=\"M69.12,94.15,28.5,128l40.62,33.85a8,8,0,1,1-10.24,12.29l-48-40a8,8,0,0,1,0-12.29l48-40a8,8,0,0,1,10.24,12.3Zm176,27.7-48-40a8,8,0,1,0-10.24,12.3L227.5,128l-40.62,33.85a8,8,0,1,0,10.24,12.29l48-40a8,8,0,0,0,0-12.29ZM162.73,32.48a8,8,0,0,0-10.25,4.79l-64,176a8,8,0,0,0,4.79,10.26A8.14,8.14,0,0,0,96,224a8,8,0,0,0,7.52-5.27l64-176A8,8,0,0,0,162.73,32.48Z\"/>",
      "exemplo": "<path d=\"M208,88H152V32Z\" opacity=\"0.2\"/><path d=\"M213.66,82.34l-56-56A8,8,0,0,0,152,24H56A16,16,0,0,0,40,40V216a16,16,0,0,0,16,16H200a16,16,0,0,0,16-16V88A8,8,0,0,0,213.66,82.34ZM160,51.31,188.69,80H160ZM200,216H56V40h88V88a8,8,0,0,0,8,8h48V216Zm-42.34-61.66a8,8,0,0,1,0,11.32l-24,24a8,8,0,0,1-11.32,0l-24-24a8,8,0,0,1,11.32-11.32L120,164.69V120a8,8,0,0,1,16,0v44.69l10.34-10.35A8,8,0,0,1,157.66,154.34Z\"/>",
      "exemplo-atividades": "<path d=\"M208,144a80,80,0,0,1-160,0c0-72,80-128,80-128S208,72,208,144Z\" opacity=\"0.2\"/><path d=\"M174,47.75a254.19,254.19,0,0,0-41.45-38.3,8,8,0,0,0-9.18,0A254.19,254.19,0,0,0,82,47.75C54.51,79.32,40,112.6,40,144a88,88,0,0,0,176,0C216,112.6,201.49,79.32,174,47.75ZM128,216a72.08,72.08,0,0,1-72-72c0-57.23,55.47-105,72-118,16.53,13,72,60.75,72,118A72.08,72.08,0,0,1,128,216Zm55.89-62.66a57.6,57.6,0,0,1-46.56,46.55A8.75,8.75,0,0,1,136,200a8,8,0,0,1-1.32-15.89c16.57-2.79,30.63-16.85,33.44-33.45a8,8,0,0,1,15.78,2.68Z\"/>",
      "limpar": "<path d=\"M160,168l-48,48H66.75L36.69,185.94a16,16,0,0,1,0-22.63L96,104Z\" opacity=\"0.2\"/><path d=\"M225,80.4,183.6,39a24,24,0,0,0-33.94,0L31,157.66a24,24,0,0,0,0,33.94l30.06,30.06A8,8,0,0,0,66.74,224H216a8,8,0,0,0,0-16h-84.7L225,114.34A24,24,0,0,0,225,80.4ZM108.68,208H70.05L42.33,180.28a8,8,0,0,1,0-11.31L96,115.31,148.69,168Zm105-105L160,156.69,107.31,104,161,50.34a8,8,0,0,1,11.32,0l41.38,41.38a8,8,0,0,1,0,11.31Z\"/>",
      "autor-data": "<path d=\"M108,72v72H40a8,8,0,0,1-8-8V72a8,8,0,0,1,8-8h60A8,8,0,0,1,108,72Zm108-8H156a8,8,0,0,0-8,8v64a8,8,0,0,0,8,8h68V72A8,8,0,0,0,216,64Z\" opacity=\"0.2\"/><path d=\"M100,56H40A16,16,0,0,0,24,72v64a16,16,0,0,0,16,16h60v8a32,32,0,0,1-32,32,8,8,0,0,0,0,16,48.05,48.05,0,0,0,48-48V72A16,16,0,0,0,100,56Zm0,80H40V72h60ZM216,56H156a16,16,0,0,0-16,16v64a16,16,0,0,0,16,16h60v8a32,32,0,0,1-32,32,8,8,0,0,0,0,16,48.05,48.05,0,0,0,48-48V72A16,16,0,0,0,216,56Zm0,80H156V72h60Z\"/>",
      "numerico": "<path d=\"M216,64V192H104V64Z\" opacity=\"0.2\"/><path d=\"M224,128a8,8,0,0,1-8,8H104a8,8,0,0,1,0-16H216A8,8,0,0,1,224,128ZM104,72H216a8,8,0,0,0,0-16H104a8,8,0,0,0,0,16ZM216,184H104a8,8,0,0,0,0,16H216a8,8,0,0,0,0-16ZM43.58,55.16,48,52.94V104a8,8,0,0,0,16,0V40a8,8,0,0,0-11.58-7.16l-16,8a8,8,0,0,0,7.16,14.32ZM79.77,156.72a23.73,23.73,0,0,0-9.6-15.95,24.86,24.86,0,0,0-34.11,4.7,23.63,23.63,0,0,0-3.57,6.46,8,8,0,1,0,15,5.47,7.84,7.84,0,0,1,1.18-2.13,8.76,8.76,0,0,1,12-1.59A7.91,7.91,0,0,1,63.93,159a7.64,7.64,0,0,1-1.57,5.78,1,1,0,0,0-.08.11L33.59,203.21A8,8,0,0,0,40,216H72a8,8,0,0,0,0-16H56l19.08-25.53A23.47,23.47,0,0,0,79.77,156.72Z\"/>",
      "professor": "<path d=\"M192,80v96H104a32,32,0,1,0-32-32H64V80Z\" opacity=\"0.2\"/><path d=\"M216,40H40A16,16,0,0,0,24,56V200a16,16,0,0,0,16,16H53.39a8,8,0,0,0,7.23-4.57,48,48,0,0,1,86.76,0,8,8,0,0,0,7.23,4.57H216a16,16,0,0,0,16-16V56A16,16,0,0,0,216,40ZM80,144a24,24,0,1,1,24,24A24,24,0,0,1,80,144Zm136,56H159.43a64.39,64.39,0,0,0-28.83-26.16,40,40,0,1,0-53.2,0A64.39,64.39,0,0,0,48.57,200H40V56H216ZM56,96V80a8,8,0,0,1,8-8H192a8,8,0,0,1,8,8v96a8,8,0,0,1-8,8H176a8,8,0,0,1,0-16h8V88H72v8a8,8,0,0,1-16,0Z\"/>",
      "aluno": "<path d=\"M216,113.07v53.22a8,8,0,0,1-2,5.31c-11.3,12.59-38.9,36.4-86,36.4s-74.68-23.81-86-36.4a8,8,0,0,1-2-5.31V113.07L128,160Z\" opacity=\"0.2\"/><path d=\"M251.76,88.94l-120-64a8,8,0,0,0-7.52,0l-120,64a8,8,0,0,0,0,14.12L32,117.87v48.42a15.91,15.91,0,0,0,4.06,10.65C49.16,191.53,78.51,216,128,216a130,130,0,0,0,48-8.76V240a8,8,0,0,0,16,0V199.51a115.63,115.63,0,0,0,27.94-22.57A15.91,15.91,0,0,0,224,166.29V117.87l27.76-14.81a8,8,0,0,0,0-14.12ZM128,200c-43.27,0-68.72-21.14-80-33.71V126.4l76.24,40.66a8,8,0,0,0,7.52,0L176,143.47v46.34C163.4,195.69,147.52,200,128,200Zm80-33.75a97.83,97.83,0,0,1-16,14.25V134.93l16-8.53ZM188,118.94l-.22-.13-56-29.87a8,8,0,0,0-7.52,14.12L171,128l-43,22.93L25,96,128,41.07,231,96Z\"/>",
      "comparar": "<path d=\"M80,64A24,24,0,1,1,56,40,24,24,0,0,1,80,64ZM200,168a24,24,0,1,0,24,24A24,24,0,0,0,200,168Z\" opacity=\"0.2\"/><path d=\"M112,152a8,8,0,0,0-8,8v28.69L66.34,151A8,8,0,0,1,64,145.37V95a32,32,0,1,0-16,0v50.38a23.85,23.85,0,0,0,7,17L92.69,200H64a8,8,0,0,0,0,16h48a8,8,0,0,0,8-8V160A8,8,0,0,0,112,152ZM40,64A16,16,0,1,1,56,80,16,16,0,0,1,40,64Zm168,97V110.63a23.85,23.85,0,0,0-7-17L163.31,56H192a8,8,0,0,0,0-16H144a8,8,0,0,0-8,8V96a8,8,0,0,0,16,0V67.31L189.66,105a8,8,0,0,1,2.34,5.66V161a32,32,0,1,0,16,0Zm-8,47a16,16,0,1,1,16-16A16,16,0,0,1,200,208Z\"/>",
      "exercicios": "<path d=\"M216,64V192H128V64Z\" opacity=\"0.2\"/><path d=\"M224,128a8,8,0,0,1-8,8H128a8,8,0,0,1,0-16h88A8,8,0,0,1,224,128ZM128,72h88a8,8,0,0,0,0-16H128a8,8,0,0,0,0,16Zm88,112H128a8,8,0,0,0,0,16h88a8,8,0,0,0,0-16ZM82.34,42.34,56,68.69,45.66,58.34A8,8,0,0,0,34.34,69.66l16,16a8,8,0,0,0,11.32,0l32-32A8,8,0,0,0,82.34,42.34Zm0,64L56,132.69,45.66,122.34a8,8,0,0,0-11.32,11.32l16,16a8,8,0,0,0,11.32,0l32-32a8,8,0,0,0-11.32-11.32Zm0,64L56,196.69,45.66,186.34a8,8,0,0,0-11.32,11.32l16,16a8,8,0,0,0,11.32,0l32-32a8,8,0,0,0-11.32-11.32Z\"/>",
      "texto-principal": "<path d=\"M208,88H152V32Z\" opacity=\"0.2\"/><path d=\"M213.66,82.34l-56-56A8,8,0,0,0,152,24H56A16,16,0,0,0,40,40V216a16,16,0,0,0,16,16H200a16,16,0,0,0,16-16V88A8,8,0,0,0,213.66,82.34ZM160,51.31,188.69,80H160ZM200,216H56V40h88V88a8,8,0,0,0,8,8h48V216Zm-32-80a8,8,0,0,1-8,8H96a8,8,0,0,1,0-16h64A8,8,0,0,1,168,136Zm0,32a8,8,0,0,1-8,8H96a8,8,0,0,1,0-16h64A8,8,0,0,1,168,168Z\"/>",
      "uma-coluna": "<path d=\"M224,56V200a8,8,0,0,1-8,8H40a8,8,0,0,1-8-8V56a8,8,0,0,1,8-8H216A8,8,0,0,1,224,56Z\" opacity=\"0.2\"/><path d=\"M216,40H40A16,16,0,0,0,24,56V200a16,16,0,0,0,16,16H216a16,16,0,0,0,16-16V56A16,16,0,0,0,216,40Zm0,160H40V56H216V200ZM184,96a8,8,0,0,1-8,8H80a8,8,0,0,1,0-16h96A8,8,0,0,1,184,96Zm0,32a8,8,0,0,1-8,8H80a8,8,0,0,1,0-16h96A8,8,0,0,1,184,128Zm0,32a8,8,0,0,1-8,8H80a8,8,0,0,1,0-16h96A8,8,0,0,1,184,160Z\"/>",
      "duas-colunas": "<path d=\"M112,48V208a8,8,0,0,1-8,8H64a8,8,0,0,1-8-8V48a8,8,0,0,1,8-8h40A8,8,0,0,1,112,48Zm80-8H152a8,8,0,0,0-8,8V208a8,8,0,0,0,8,8h40a8,8,0,0,0,8-8V48A8,8,0,0,0,192,40Z\" opacity=\"0.2\"/><path d=\"M104,32H64A16,16,0,0,0,48,48V208a16,16,0,0,0,16,16h40a16,16,0,0,0,16-16V48A16,16,0,0,0,104,32Zm0,176H64V48h40ZM192,32H152a16,16,0,0,0-16,16V208a16,16,0,0,0,16,16h40a16,16,0,0,0,16-16V48A16,16,0,0,0,192,32Zm0,176H152V48h40Z\"/>",
      "dicas": "<path d=\"M208,104a79.86,79.86,0,0,1-30.59,62.92A24.29,24.29,0,0,0,168,186v6a8,8,0,0,1-8,8H96a8,8,0,0,1-8-8v-6a24.11,24.11,0,0,0-9.3-19A79.87,79.87,0,0,1,48,104.45C47.76,61.09,82.72,25,126.07,24A80,80,0,0,1,208,104Z\" opacity=\"0.2\"/><path d=\"M176,232a8,8,0,0,1-8,8H88a8,8,0,0,1,0-16h80A8,8,0,0,1,176,232Zm40-128a87.55,87.55,0,0,1-33.64,69.21A16.24,16.24,0,0,0,176,186v6a16,16,0,0,1-16,16H96a16,16,0,0,1-16-16v-6a16,16,0,0,0-6.23-12.66A87.59,87.59,0,0,1,40,104.49C39.74,56.83,78.26,17.14,125.88,16A88,88,0,0,1,216,104Zm-16,0a72,72,0,0,0-73.74-72c-39,.92-70.47,33.39-70.26,72.39a71.65,71.65,0,0,0,27.64,56.3A32,32,0,0,1,96,186v6h64v-6a32.15,32.15,0,0,1,12.47-25.35A71.65,71.65,0,0,0,200,104Zm-16.11-9.34a57.6,57.6,0,0,0-46.56-46.55,8,8,0,0,0-2.66,15.78c16.57,2.79,30.63,16.85,33.44,33.45A8,8,0,0,0,176,104a9,9,0,0,0,1.35-.11A8,8,0,0,0,183.89,94.66Z\"/>",
      "resolucoes": "<path d=\"M216,48V208a8,8,0,0,1-8,8H48a8,8,0,0,1-8-8V48a8,8,0,0,1,8-8H208A8,8,0,0,1,216,48Z\" opacity=\"0.2\"/><path d=\"M173.66,98.34a8,8,0,0,1,0,11.32l-56,56a8,8,0,0,1-11.32,0l-24-24a8,8,0,0,1,11.32-11.32L112,148.69l50.34-50.35A8,8,0,0,1,173.66,98.34ZM224,48V208a16,16,0,0,1-16,16H48a16,16,0,0,1-16-16V48A16,16,0,0,1,48,32H208A16,16,0,0,1,224,48ZM208,208V48H48V208H208Z\"/>",
      "orientacoes": "<path d=\"M224,64V192a8,8,0,0,1-8,8H80L45.15,230.11A8,8,0,0,1,32,224V64a8,8,0,0,1,8-8H216A8,8,0,0,1,224,64Z\" opacity=\"0.2\"/><path d=\"M216,48H40A16,16,0,0,0,24,64V224a15.85,15.85,0,0,0,9.24,14.5A16.13,16.13,0,0,0,40,240a15.89,15.89,0,0,0,10.25-3.78l.09-.07L83,208H216a16,16,0,0,0,16-16V64A16,16,0,0,0,216,48ZM40,224h0ZM216,192H80a8,8,0,0,0-5.23,1.95L40,224V64H216ZM88,112a8,8,0,0,1,8-8h64a8,8,0,0,1,0,16H96A8,8,0,0,1,88,112Zm0,32a8,8,0,0,1,8-8h64a8,8,0,1,1,0,16H96A8,8,0,0,1,88,144Z\"/>",
      "enunciados": "<path d=\"M224,128a96,96,0,1,1-96-96A96,96,0,0,1,224,128Z\" opacity=\"0.2\"/><path d=\"M140,180a12,12,0,1,1-12-12A12,12,0,0,1,140,180ZM128,72c-22.06,0-40,16.15-40,36v4a8,8,0,0,0,16,0v-4c0-11,10.77-20,24-20s24,9,24,20-10.77,20-24,20a8,8,0,0,0-8,8v8a8,8,0,0,0,16,0v-.72c18.24-3.35,32-17.9,32-35.28C168,88.15,150.06,72,128,72Zm104,56A104,104,0,1,1,128,24,104.11,104.11,0,0,1,232,128Zm-16,0a88,88,0,1,0-88,88A88.1,88.1,0,0,0,216,128Z\"/>"
    }
  },
  "tabler-outline": {
    "viewBox": "0 0 24 24",
    "atributos": "fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" xmlns=\"http://www.w3.org/2000/svg\"",
    "icones": {
      "template": "<path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M4 5a1 1 0 0 1 1 -1h14a1 1 0 0 1 1 1v2a1 1 0 0 1 -1 1h-14a1 1 0 0 1 -1 -1l0 -2\" />\n  <path d=\"M4 13a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v6a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1l0 -6\" />\n  <path d=\"M14 12l6 0\" />\n  <path d=\"M14 16l6 0\" />\n  <path d=\"M14 20l6 0\" />",
      "texto-literal": "<path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M4 20l3 0\" />\n  <path d=\"M14 20l7 0\" />\n  <path d=\"M6.9 15l6.9 0\" />\n  <path d=\"M10.2 6.3l5.8 13.7\" />\n  <path d=\"M5 20l6 -16l2 0l7 16\" />",
      "codigo-latex": "<path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M7 8l-4 4l4 4\" />\n  <path d=\"M17 8l4 4l-4 4\" />\n  <path d=\"M14 4l-4 16\" />",
      "exemplo": "<path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M11 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0\" />\n  <path d=\"M15.51 15.56a5 5 0 1 0 -3.51 1.44\" />\n  <path d=\"M18.832 17.86a9 9 0 1 0 -6.832 3.14\" />\n  <path d=\"M12 12v9\" />",
      "exemplo-atividades": "<path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M7.502 19.423c2.602 2.105 6.395 2.105 8.996 0c2.602 -2.105 3.262 -5.708 1.566 -8.546l-4.89 -7.26c-.42 -.625 -1.287 -.803 -1.936 -.397a1.376 1.376 0 0 0 -.41 .397l-4.893 7.26c-1.695 2.838 -1.035 6.441 1.567 8.546\" />",
      "limpar": "<path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M19 20h-10.5l-4.21 -4.3a1 1 0 0 1 0 -1.41l10 -10a1 1 0 0 1 1.41 0l5 5a1 1 0 0 1 0 1.41l-9.2 9.3\" />\n  <path d=\"M18 13.3l-6.3 -6.3\" />",
      "autor-data": "<path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M10 11h-4a1 1 0 0 1 -1 -1v-3a1 1 0 0 1 1 -1h3a1 1 0 0 1 1 1v6c0 2.667 -1.333 4.333 -4 5\" />\n  <path d=\"M19 11h-4a1 1 0 0 1 -1 -1v-3a1 1 0 0 1 1 -1h3a1 1 0 0 1 1 1v6c0 2.667 -1.333 4.333 -4 5\" />",
      "numerico": "<path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M11 6h9\" />\n  <path d=\"M11 12h9\" />\n  <path d=\"M12 18h8\" />\n  <path d=\"M4 16a2 2 0 1 1 4 0c0 .591 -.5 1 -1 1.5l-3 2.5h4\" />\n  <path d=\"M6 10v-6l-2 2\" />",
      "professor": "<path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M8 19h-3a2 2 0 0 1 -2 -2v-10a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v11a1 1 0 0 1 -1 1\" />\n  <path d=\"M12 14a2 2 0 1 0 4.001 -.001a2 2 0 0 0 -4.001 .001\" />\n  <path d=\"M17 19a2 2 0 0 0 -2 -2h-2a2 2 0 0 0 -2 2\" />",
      "aluno": "<path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M22 9l-10 -4l-10 4l10 4l10 -4v6\" />\n  <path d=\"M6 10.6v5.4a6 3 0 0 0 12 0v-5.4\" />",
      "comparar": "<path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M4 6a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" />\n  <path d=\"M16 18a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" />\n  <path d=\"M11 6h5a2 2 0 0 1 2 2v8\" />\n  <path d=\"M14 9l-3 -3l3 -3\" />\n  <path d=\"M13 18h-5a2 2 0 0 1 -2 -2v-8\" />\n  <path d=\"M10 15l3 3l-3 3\" />",
      "exercicios": "<path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M9.615 20h-2.615a2 2 0 0 1 -2 -2v-12a2 2 0 0 1 2 -2h8a2 2 0 0 1 2 2v8\" />\n  <path d=\"M14 19l2 2l4 -4\" />\n  <path d=\"M9 8h4\" />\n  <path d=\"M9 12h2\" />",
      "texto-principal": "<path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M14 3v4a1 1 0 0 0 1 1h4\" />\n  <path d=\"M17 21h-10a2 2 0 0 1 -2 -2v-14a2 2 0 0 1 2 -2h7l5 5v11a2 2 0 0 1 -2 2\" />\n  <path d=\"M9 9l1 0\" />\n  <path d=\"M9 13l6 0\" />\n  <path d=\"M9 17l6 0\" />",
      "uma-coluna": "<path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M5 4a1 1 0 0 1 1 -1h12a1 1 0 0 1 1 1v16a1 1 0 0 1 -1 1h-12a1 1 0 0 1 -1 -1l0 -16\" />",
      "duas-colunas": "<path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M3 4a1 1 0 0 1 1 -1h16a1 1 0 0 1 1 1v16a1 1 0 0 1 -1 1h-16a1 1 0 0 1 -1 -1v-16\" />\n  <path d=\"M12 3v18\" />",
      "dicas": "<path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M3 12h1m8 -9v1m8 8h1m-15.4 -6.4l.7 .7m12.1 -.7l-.7 .7\" />\n  <path d=\"M9 16a5 5 0 1 1 6 0a3.5 3.5 0 0 0 -1 3a2 2 0 0 1 -4 0a3.5 3.5 0 0 0 -1 -3\" />\n  <path d=\"M9.7 17l4.6 0\" />",
      "resolucoes": "<path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M9 11l3 3l8 -8\" />\n  <path d=\"M20 12v6a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2v-12a2 2 0 0 1 2 -2h9\" />",
      "orientacoes": "<path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M8 9h8\" />\n  <path d=\"M8 13h6\" />\n  <path d=\"M9 18h-3a3 3 0 0 1 -3 -3v-8a3 3 0 0 1 3 -3h12a3 3 0 0 1 3 3v8a3 3 0 0 1 -3 3h-3l-3 3l-3 -3\" />",
      "enunciados": "<path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0\" />\n  <path d=\"M12 17l0 .01\" />\n  <path d=\"M12 13.5a1.5 1.5 0 0 1 1 -1.5a2.6 2.6 0 1 0 -3 -4\" />"
    }
  }
};

  function render(pacoteId, item) {
    if (!item) return '';
    if (pacoteId === 'atual' || !ICONES[pacoteId]) {
      return global.IconesRibbon ? global.IconesRibbon.render(item.simbolo) : '';
    }
    var pacote = ICONES[pacoteId];
    var conteudo = pacote.icones[item.id];
    if (!conteudo) return global.IconesRibbon ? global.IconesRibbon.render(item.simbolo) : '';
    return '<svg viewBox="' + pacote.viewBox + '" width="100%" height="100%" class="icone-svg" aria-hidden="true" focusable="false" ' + pacote.atributos + '>' + conteudo + '</svg>';
  }

  global.PacotesIcones = {
    PACOTES: PACOTES,
    PACOTE_PADRAO: PACOTE_PADRAO,
    AMOSTRA_PACOTE: AMOSTRA_PACOTE,
    MAPEAMENTOS: MAPEAMENTOS,
    LICENCAS: LICENCAS,
    render: render
  };
})(window);
