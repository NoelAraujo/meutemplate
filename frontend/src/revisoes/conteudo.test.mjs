import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso } from '../test-dom.mts';
import { textosSemRevisoes } from './conteudo.mts';
import { criarRevisao, aplicarRevisao } from './modelo.mts';
instalarDomFalso();
const { montarCitacoes } = await import('../paginar/numeracao.ts');
const { gerarBib, gerarTeX, referenciasCitadas } = await import('../exportar.ts');
const { documentoTemConteudo } = await import('../paginar/capitulos.ts');
const autor = {id:'a',nome:'Ana'};
const doc = () => {
  const texto = 'Publicado \\cite{original}.';
  const revisao = criarRevisao({ blocoId:'p',campo:'texto',texto,inicio:0,fim:texto.length,tipo:'substituicao',novo:'Sugerido \\cite{novo}.',autor,mensagem:'Consulte \\cite{comentario}.' });
  return {blocks:[{id:'p',tipo:'paragrafo',dados:{texto,['_revisao_'+revisao.id]:revisao,_revisaoResposta_r:{mensagem:'\\cite{resposta}'}}},...['original','novo','comentario','resposta'].map(chave=>({id:chave,tipo:'referencia',dados:{chave,autor:'Autor',titulo:chave,ano:'2020'}}))],nocite:false};
};
test('textos publicáveis ignoram metadados recursivamente e preservam fonte inline',()=>{
  assert.deepEqual(textosSemRevisoes({texto:'**Texto**',linhas:[{texto:'\\cite{real}',_revisao_r:{novo:'falso'}}],_revisaoResposta_r:{mensagem:'falso'}}),['**Texto**','\\cite{real}']);
});
test('sugestão pendente e discussão não entram nas citações, bibliografia ou TeX',()=>{
  const d=doc();
  assert.deepEqual(montarCitacoes(d,'numerico').refsCitadas.map(r=>r.chave),['original']);
  assert.deepEqual(referenciasCitadas(d).map(r=>r.chave),['original']);
  const tex=gerarTeX(d,new Map());
  assert.match(tex,/Publicado/);assert.doesNotMatch(tex,/Sugerido|comentario|resposta/);
  assert.doesNotMatch(gerarBib(d),/\{novo,|\{comentario,|\{resposta,/);
});
test('aceitar troca o conteúdo publicado sem contar o original preservado no histórico',()=>{
  const d=doc(),b=d.blocks[0],r=Object.values(b.dados).find(v=>v?.tipo==='substituicao');
  b.dados.texto=aplicarRevisao(r,b.dados.texto).texto;r.status='aceita';
  assert.deepEqual(montarCitacoes(d,'numerico').refsCitadas.map(r=>r.chave),['novo']);
  assert.deepEqual(referenciasCitadas(d).map(r=>r.chave),['novo']);
  assert.match(gerarTeX(d,new Map()),/Sugerido/);assert.doesNotMatch(gerarTeX(d,new Map()),/Publicado/);
});
test('somente comentários ou revisões não criam páginas de conteúdo',()=>{
  assert.equal(documentoTemConteudo({blocks:[{id:'p',tipo:'paragrafo',dados:{texto:'',_revisao_r:{original:'',novo:'proposta'},_revisaoResposta_r:{mensagem:'discussão'}}}]}),false);
});
test('votos de aceite, recusa e resolução não contam como citações ou conteúdo',()=>{
  const d=doc(),dados=d.blocks[0].dados;
  for(const prefixo of ['_revisaoAceita_','_revisaoRecusada_','_revisaoResolvida_']) dados[prefixo+'r']={autor:{nome:'\\cite{novo}'},mensagem:'\\cite{comentario}'};
  assert.deepEqual(montarCitacoes(d,'numerico').refsCitadas.map(r=>r.chave),['original']);
  assert.deepEqual(referenciasCitadas(d).map(r=>r.chave),['original']);
  assert.equal(documentoTemConteudo({blocks:[{id:'p',tipo:'paragrafo',dados:{_revisaoAceita_r:{autor:{nome:'Ana'}},_revisaoRecusada_r:{id:'r'},_revisaoResolvida_r:{id:'r'}}}]}),false);
});
