import test from 'node:test';
import assert from 'node:assert/strict';
import { avaliarLimiteFapesp, avisoLimiteFapesp } from './limite-fapesp.mts';
const conteudo=n=>Array.from({length:n},()=>({secaoDocumento:'conteudo'}));
const rosto=()=>({paginaEspecial:{classes:'papel-pretextual papel-fapesp-rosto',html:''}});
test('25 páginas são aceitas mesmo com duas folhas de rosto e bibliografia longa',()=>{
 const r=avaliarLimiteFapesp('fapesp-regular',[rosto(),rosto(),...conteudo(25),{capituloId:'__referencias'},...Array.from({length:8},()=>({secaoDocumento:'bibliografia'}))]);
 assert.equal(r.conteudo,25);assert.equal(r.folhasDeRosto,2);assert.equal(r.bibliografia,9);assert.equal(r.excedido,false);assert.equal(avisoLimiteFapesp(r),null);
});
test('26 páginas geram alerta; apêndices e páginas sem fólio não são exclusões',()=>{
 const r=avaliarLimiteFapesp('fapesp-regular',[...conteudo(24),{paginaEspecial:{id:'apendice',classes:'apendice',html:''}},{semFolio:true}]);
 assert.equal(r.conteudo,26);assert.equal(r.excesso,1);assert.match(avisoLimiteFapesp(r),/Excesso de 1 página/);
});
test('a regra de 25 páginas não é aplicada ao template de bolsas nem ao Artbook',()=>{
 for(const perfil of ['fapesp-bolsas','artbook']) assert.equal(avaliarLimiteFapesp(perfil,conteudo(30)),null);
});
