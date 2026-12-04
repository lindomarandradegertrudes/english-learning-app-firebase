/** Editor de questionários e TDAs (criar, editar, cor e travas), como no app antigo. Emulador do Firestore. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as editor from '../api/_lib/editor.js';
import * as quest from '../api/_lib/questionarios.js';
import * as tdas from '../api/_lib/tdas.js';
import { db } from '../api/_lib/base.js';

const prof = { email: 'professor@escola.test', professor: true };
const ana = { email: 'ed-ana@escola.test', professor: false, turma: '7ºA', serie: '7º' };
const falha = async (p) => { try { await p; return ''; } catch (e) { return e.message; } };
const Q = (n) => ({ enunciado: 'Pergunta ' + n, alternativas: ['a', 'b', 'c', 'd'], correta: 1, topico: 'Verb to be', dificuldade: 'facil' });
const RUB = (c) => ({ criterio: c, n4: 'ótimo', n3: 'bom', n2: 'regular', n1: 'fraco' });

async function limpar() {
  for (const col of ['questionarios', 'respostas', 'entregas', 'rascunhos', 'alunos']) {
    await Promise.all((await db().collection(col).get()).docs.map((d) => d.ref.delete()));
  }
}

test('editor de questionários e TDAs', async (t) => {
  await limpar();
  await db().collection('alunos').doc(ana.email).set({ email: ana.email, nome: 'Ana Teste', turma: '7ºA', serie: '7º' });
  let idQ, idT;

  await t.test('novo questionário: rascunho, cor e tempo; aparece na lista do professor com a cor', async () => {
    assert.equal(await falha(editor.profSalvarQuestionario(prof, { tipo: 'mensal', serie: '7º', titulo: '', questoes: [Q(1)] })), 'Informe um título.');
    assert.equal(await falha(editor.profSalvarQuestionario(ana, { tipo: 'mensal' })), 'Só o professor pode fazer isso.');
    const r = await editor.profSalvarQuestionario(prof, { tipo: 'mensal', serie: '7º', mes: '2027-03', titulo: 'Março', cor: 'verde', tempo: 30, questoes: [Q(1), Q(2)] });
    idQ = r.id;
    const q = r.questionarios.find((x) => x.id === idQ);
    assert.equal(q.status, 'rascunho');
    assert.equal(q.cor, 'verde');
    assert.equal(q.tempo, 30);
    assert.equal(q.total, 2);
    const e = await editor.profEditorQuestionario(prof, idQ);
    assert.equal(e.respostas, false);
    assert.equal(e.q.questoes[1].enunciado, 'Pergunta 2');
    assert.ok(e.catalogo['7º'].length > 3);
  });

  await t.test('editar mantém a situação; cor inválida vira sem cor; o aluno vê a cor', async () => {
    await quest.profStatusQuestionario(prof, idQ, 'aberto');
    const r = await editor.profSalvarQuestionario(prof, { id: idQ, tipo: 'diagnostico', serie: '7º', mes: '2027-03', titulo: 'Março (editado)', cor: 'roxo', tempo: 0, questoes: [Q(1), Q(2), Q(3)] });
    const q = r.questionarios.find((x) => x.id === idQ);
    assert.equal(q.status, 'aberto');
    assert.equal(q.tipo, 'diagnostico');
    assert.equal(q.cor, '');
    assert.equal(q.total, 3);
    await editor.profSalvarQuestionario(prof, { id: idQ, tipo: 'diagnostico', serie: '7º', mes: '2027-03', titulo: 'Março (editado)', cor: 'rosa', tempo: 0, questoes: [Q(1), Q(2), Q(3)] });
    const doAluno = await quest.alunoListarQuestionarios(ana);
    assert.equal(doAluno.find((x) => x.id === idQ).cor, 'rosa');
  });

  await t.test('com respostas: questões, série e tipo travam; título e cor podem mudar', async () => {
    await quest.alunoResponder(ana, idQ, [1, 1, 1], [], false);
    const base = { id: idQ, tipo: 'diagnostico', serie: '7º', mes: '2027-03', titulo: 'Março', cor: 'azul', tempo: 0, questoes: [Q(1), Q(2), Q(3)] };
    assert.match(await falha(editor.profSalvarQuestionario(prof, { ...base, questoes: [Q(1)] })), /questões não podem mais/);
    assert.match(await falha(editor.profSalvarQuestionario(prof, { ...base, serie: '8º' })), /série não pode mudar/);
    assert.match(await falha(editor.profSalvarQuestionario(prof, { ...base, tipo: 'mensal' })), /tipo não pode mudar/);
    const r = await editor.profSalvarQuestionario(prof, base);
    assert.equal(r.questionarios.find((x) => x.id === idQ).titulo, 'Março');
    assert.equal((await editor.profEditorQuestionario(prof, idQ)).respostas, true);
  });

  await t.test('nova TDA: campos, habilidades (até 3), cor; vai para a lista das TDAs', async () => {
    const hab = (await editor.profEditorQuestionario(prof, '')).catalogo['7º'].slice(0, 4).map((h) => h.id);
    const tda = { modo: 'individual', canva: false, situacao: 'Situação', produto: 'Produto', tarefas: ['t1'], criterios: ['c1'], rubrica: [RUB('Language')], habilidades: hab.slice(0, 2), obsIa: 'seja exigente', mostrarCorrigida: true };
    assert.match(await falha(editor.profSalvarQuestionario(prof, { tipo: 'tda', serie: '7º', titulo: 'TDA', tda: { ...tda, habilidades: hab } })), /no máximo 3/);
    assert.match(await falha(editor.profSalvarQuestionario(prof, { tipo: 'tda', serie: '7º', titulo: 'TDA', tda: { ...tda, rubrica: [] } })), /rubrica/);
    const r = await editor.profSalvarQuestionario(prof, { tipo: 'tda', serie: '7º', mes: '2027-04', titulo: 'TDA abril', cor: 'lilas', tda });
    idT = r.id;
    const t1 = r.listaTdas.find((x) => x.id === idT);
    assert.equal(t1.cor, 'lilas');
    assert.ok(!r.questionarios.some((x) => x.id === idT));
    const e = await editor.profEditorQuestionario(prof, idT);
    assert.deepEqual(e.q.tda.habilidades, hab.slice(0, 2));
    assert.equal(e.q.tda.canva, false);
    assert.equal(e.q.tda.obsIa, 'seja exigente');
    assert.equal(e.q.tda.mostrarCorrigida, true);
  });

  await t.test('TDA começada: modo e série travam; com correção, a rubrica trava (o resto muda)', async () => {
    const atual = (await editor.profEditorQuestionario(prof, idT)).q;
    const base = { id: idT, tipo: 'tda', serie: '7º', mes: '2027-04', titulo: 'TDA abril', cor: 'lilas', tda: atual.tda };
    await quest.profAbrirQuestionarioTurmas(prof, idT, [], 0);
    await tdas.alunoSalvarRascunhoTda(ana, idT, { texto: '<p>meu rascunho</p>' });
    assert.equal((await editor.profEditorQuestionario(prof, idT)).comecou, true);
    assert.match(await falha(editor.profSalvarQuestionario(prof, { ...base, tda: { ...atual.tda, modo: 'grupo' } })), /individual e em grupo/);
    assert.match(await falha(editor.profSalvarQuestionario(prof, { ...base, serie: '8º' })), /série não pode mudar/);
    await db().collection('respostas').doc(quest.idResposta(idT, ana.email)).set({ questionarioId: idT, email: ana.email, turma: '7ºA', pontuacao: 4, total: 4, percentual: 100, origem: 'tda' });
    assert.match(await falha(editor.profSalvarQuestionario(prof, { ...base, tda: { ...atual.tda, rubrica: [RUB('Outro')] } })), /rubrica não pode mais/);
    const r = await editor.profSalvarQuestionario(prof, { ...base, titulo: 'TDA de abril', tda: { ...atual.tda, produto: 'Novo produto' } });
    assert.equal(r.listaTdas.find((x) => x.id === idT).titulo, 'TDA de abril');
    assert.equal((await editor.profEditorQuestionario(prof, idT)).q.tda.produto, 'Novo produto');
  });

  await t.test('+ Nova habilidade: cria na série (ou acha a de mesmo nome)', async () => {
    assert.equal(await falha(editor.profNovaHabilidade(prof, '5º', 'X', '')), 'Escolha a série primeiro.');
    const r = await editor.profNovaHabilidade(prof, '7º', 'Should and shouldnt advice', 'ef07li99');
    assert.ok(r.catalogo['7º'].some((h) => h.id === r.id && h.extra));
    const de_novo = await editor.profNovaHabilidade(prof, '7º', 'should and shouldnt ADVICE', '');
    assert.equal(de_novo.id, r.id);
    await db().collection('habilidadesExtras').doc(r.id).delete();
  });

  await limpar();
});
