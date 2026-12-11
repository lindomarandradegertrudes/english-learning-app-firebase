/** Testes da reescrita da TDA (abrir por turma, salvar, enviar, corrigir, maior nota, IA da reescrita). Emulador do Firestore. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as tdas from '../api/_lib/tdas.js';
import * as rw from '../api/_lib/reescritas.js';
import * as ia from '../api/_lib/correcao-ia.js';
import * as quest from '../api/_lib/questionarios.js';
import { db } from '../api/_lib/base.js';

const prof = { email: 'professor@escola.test', professor: true };
const turma = '6ºA';
const al = (n) => ({ email: `rw-${n}@escola.test`, professor: false, turma, serie: '6º', nome: `Rw${n} Teste` });
const [ana, bia, caio] = [al(1), al(2), al(3)];
const falha = async (p) => { try { await p; return ''; } catch (e) { return e.message; } };
const RUB = (c) => ({ criterio: c, n4: 'ótimo', n3: 'bom', n2: 'regular', n1: 'insuficiente' });
const nota = async (a) => (await db().collection('respostas').doc(quest.idResposta('rw-tda', a.email)).get()).data();

test('Reescrita', async (t) => {
  for (const col of ['questionarios', 'respostas', 'entregas', 'rascunhos', 'rascunhosIa', 'reescritas']) {
    const s = await db().collection(col).get();
    await Promise.all(s.docs.map((d) => d.ref.delete()));
  }
  for (const a of [ana, bia, caio]) await db().collection('alunos').doc(a.email).set({ email: a.email, nome: a.nome, turma: a.turma, serie: a.serie });
  await quest.profImportarQuestionarios(prof, JSON.stringify({ serie: '6º', mes: '2027-03',
    tdas: [{ id: 'rw-tda', titulo: 'My family', situacao: 's', produto: 'p', mostrarCorrigida: true, rubrica: [RUB('Language'), RUB('Content')] }] }));
  await quest.profAbrirQuestionarioTurmas(prof, 'rw-tda', [turma], 0);
  for (const a of [ana, bia, caio]) await tdas.alunoEnviarTda(a, 'rw-tda', { titulo: 'Family', texto: `<p>${a.nome} have a big family and she like it very much.</p>` });
  await tdas.profCorrigirTda(prof, 'rw-tda', ana.email, [2, 2], 'Revise os verbos.',
    { porques: ['"have" deveria ser "has".', ''], melhorar: [{ trecho: 'have', correcao: 'has', explicacao: '3ª pessoa' }] });
  await tdas.profCorrigirTda(prof, 'rw-tda', caio.email, [4, 4], 'Perfeito!');

  await t.test('só quem ficou abaixo de 10 pode reescrever; fechada até o professor abrir', async () => {
    const a = await tdas.alunoAbrirTda(ana, 'rw-tda');
    assert.equal(a.reescrita.aberta, false);
    assert.equal(a.reescrita.entrega, null);
    assert.equal((await tdas.alunoAbrirTda(caio, 'rw-tda')).reescrita, null, 'nota 10 não reescreve');
    assert.equal((await tdas.alunoAbrirTda(bia, 'rw-tda')).reescrita, null, 'sem correção não reescreve');
    assert.match(await falha(rw.alunoEnviarReescrita(ana, 'rw-tda', { texto: '<p>x</p>' })), /não está aberta/);
    assert.match(await falha(rw.alunoEnviarReescrita(caio, 'rw-tda', { texto: '<p>x</p>' })), /menor que 10/);
  });

  await t.test('professor abre por turma; aluna salva rascunho e envia; vê na lista', async () => {
    assert.match(await falha(rw.profAbrirReescritaTurmas(prof, 'rw-tda', [turma], 2)), /entre 5 e 600/);
    const r = await rw.profAbrirReescritaTurmas(prof, 'rw-tda', [turma], 30);
    assert.equal(r.reescritaTurmas.find((x) => x.turma === turma).aberta, true);
    assert.equal(r.alunos.find((x) => x.email === ana.email).podeReescrever, true);
    await rw.alunoSalvarRascunhoReescrita(ana, 'rw-tda', { titulo: 'Family', texto: '<p>draft</p>' });
    let a = await tdas.alunoAbrirTda(ana, 'rw-tda');
    assert.equal(a.reescrita.aberta, true);
    assert.equal(a.reescrita.rascunho.texto, '<p>draft</p>');
    assert.match(await falha(rw.alunoEnviarReescrita(ana, 'rw-tda', { texto: '<p> </p>' })), /Escreva/);
    a = await rw.alunoEnviarReescrita(ana, 'rw-tda', { titulo: 'Family', texto: '<p>Rw1 Teste has a big family and she likes it very much.</p>', saidas: { vezes: 1, segundos: 9 } });
    assert.equal(a.reescrita.rascunho, null);
    assert.match(a.reescrita.entrega.texto, /has a big family/);
    const lista = await tdas.alunoListarTdas(ana);
    assert.deepEqual(lista[0].reescrita, { aberta: true, ate: lista[0].reescrita.ate, enviada: true, corrigida: false });
  });

  await t.test('IA da reescrita: pedido com a 1ª versão e a correção; importa rascunho separado', async () => {
    const p = await ia.profPedidoCorrecaoIa(prof, 'rw-tda', [ana.email], 'reescrita');
    assert.match(p, /corrigir a REESCRITA/);
    assert.match(p, /1ª VERSÃO \(já corrigida\)/);
    assert.match(p, /Language = nível 2/);
    assert.match(p, /Erros apontados: "have" → "has"/);
    assert.match(p, /Rw1 Teste has a big family/);
    assert.match(await falha(ia.profPedidoCorrecaoIa(prof, 'rw-tda', [bia.email], 'reescrita')), /não tem reescrita/);
    const resp = '```json\n' + JSON.stringify({ tipo: 'reescrita', alunos: [{ codigo: ia.codigoAlunoIa(ana.email),
      criterios: [{ nivel: 4, porque: 'Você corrigiu "has".' }, { nivel: 3, porque: 'ok' }], pontos_fortes: ['Corrigiu o verbo.'], melhorar: [], estudar: [], versao_corrigida: '' }] }) + '\n```';
    const r = await ia.profImportarCorrecaoIa(prof, 'rw-tda', resp);
    assert.equal(r.reescrita, true);
    const l = r.alunos.find((x) => x.email === ana.email);
    assert.deepEqual(l.reescrita.rascunhoIa.criterios.map((c) => c.nivel), [4, 3]);
    assert.equal(l.ia.rascunho, null, 'não mistura com o rascunho da 1ª entrega');
  });

  await t.test('corrigir a reescrita: vale a maior; fecha para a aluna; média usa a maior', async () => {
    let r = await rw.profCorrigirReescrita(prof, 'rw-tda', ana.email, [4, 3], 'Melhorou!', { pontos_fortes: ['Corrigiu o verbo.'] });
    const l = r.alunos.find((x) => x.email === ana.email);
    assert.equal(l.reescrita.correcao.percentual, 87.5);
    assert.equal(l.reescrita.rascunhoIa, null);
    assert.equal(l.correcao.percentual, 50, 'nota da 1ª entrega');
    assert.equal(l.correcao.vale, 87.5);
    assert.equal((await nota(ana)).percentual, 87.5);
    assert.deepEqual((await db().collection('alunos').doc(ana.email).get()).get('resumoNivel'), { versao: 1, soma: 87.5, avaliacoes: 1 });
    const a = await tdas.alunoAbrirTda(ana, 'rw-tda');
    assert.equal(a.reescrita.corrigida, true);
    assert.equal(a.reescrita.aberta, false);
    assert.equal(a.reescrita.correcao.feedback.pontos_fortes[0], 'Corrigiu o verbo.');
    assert.match(await falha(rw.alunoEnviarReescrita(ana, 'rw-tda', { texto: '<p>de novo</p>' })), /já foi corrigida/);
    // Corrigir de novo a 1ª entrega não derruba a nota que vale.
    await tdas.profCorrigirTda(prof, 'rw-tda', ana.email, [3, 2], '');
    assert.equal((await nota(ana)).percentual, 87.5);
    assert.equal((await nota(ana)).percentualTda, 62.5);
    // Reescrita pior que a TDA: vale a TDA.
    r = await rw.profCorrigirReescrita(prof, 'rw-tda', ana.email, [1, 1], '');
    assert.equal((await nota(ana)).percentual, 62.5);
  });

  await t.test('apagar a correção da reescrita: volta a nota da TDA e a reescrita reabre', async () => {
    await rw.profApagarCorrecaoReescrita(prof, 'rw-tda', ana.email);
    assert.equal((await nota(ana)).percentual, 62.5);
    const a = await tdas.alunoAbrirTda(ana, 'rw-tda');
    assert.equal(a.reescrita.corrigida, false);
    assert.equal(a.reescrita.aberta, true);
  });

  await t.test('encerrar a reescrita da turma e excluir a TDA apaga tudo', async () => {
    const r = await rw.profEncerrarReescritaTurmas(prof, 'rw-tda', [turma]);
    assert.equal(r.reescritaTurmas.find((x) => x.turma === turma).aberta, false);
    assert.equal((await tdas.alunoAbrirTda(ana, 'rw-tda')).reescrita.aberta, false, 'fecha na tela (o envio ainda tem 2 min de tolerância)');
    await quest.profExcluirQuestionario(prof, 'rw-tda');
    assert.equal((await db().collection('reescritas').where('tdaId', '==', 'rw-tda').get()).size, 0);
  });
});
