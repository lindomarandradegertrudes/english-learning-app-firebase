/** Testes dos questionários (emulador do Firestore). Rodar com: npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as quest from '../api/_lib/questionarios.js';
import * as alunos from '../api/_lib/alunos.js';
import { db } from '../api/_lib/base.js';

const prof = { email: 'professor@escola.test', professor: true };
const ana = { email: 'qa-ana@escola.test', professor: false, turma: '8ºA', serie: '8º' };
const bia = { email: 'qa-bia@escola.test', professor: false, turma: '8ºB', serie: '8º' };
const caio = { email: 'qa-caio@escola.test', professor: false, turma: '6ºA', serie: '6º' };
const falha = async (p) => { try { await p; return ''; } catch (e) { return e.message; } };

const Q = (n, correta) => ({ enunciado: 'Pergunta ' + n, alternativas: ['a', 'b', 'c', 'd'], correta, topico: 'Verb to be' });
const QUEST = { id: 'q-teste-1', tipo: 'mensal', serie: '8º', mes: '2027-03', titulo: 'Monthly Quiz', questoes: [Q(1, 0), Q(2, 1), Q(3, 2), Q(4, 3)] };

test('questionários', async (t) => {
  for (const col of ['questionarios', 'respostas', 'config']) {
    const s = await db().collection(col).get();
    await Promise.all(s.docs.map((d) => d.ref.delete()));
  }
  for (const a of [ana, bia, caio]) {
    await db().collection('alunos').doc(a.email).set({ email: a.email, nome: a.email.slice(3, 6) + ' Teste', turma: a.turma, serie: a.serie });
  }

  await t.test('importar: valida e entra como rascunho', async () => {
    assert.match(await falha(quest.profImportarQuestionarios(prof, '{ x')), /JSON válido/);
    assert.match(await falha(quest.profImportarQuestionarios(prof, JSON.stringify({ ...QUEST, questoes: [{ enunciado: 'x', alternativas: ['a'], correta: 0 }] }))), /Questão 1: use de 2 a 5/);
    assert.match(await falha(quest.profImportarQuestionarios(prof, JSON.stringify([QUEST, { tipo: 'tda', serie: '8º', rubrica: [] }]))), /situação-problema/);
    const r = await quest.profImportarQuestionarios(prof, JSON.stringify([QUEST]));
    assert.equal(r.importados, 1);
    const q = r.questionarios.find((x) => x.id === 'q-teste-1');
    assert.equal(q.status, 'rascunho');
    assert.equal(q.tempo, 60);
    assert.deepEqual(q.turmas.map((x) => x.turma), ['8ºA', '8ºB']);
    assert.equal((await quest.alunoListarQuestionarios(ana)).length, 0);
  });

  await t.test('abrir com tempo só para a turma marcada', async () => {
    const l = await quest.profAbrirQuestionarioTurmas(prof, 'q-teste-1', ['8ºA'], 30);
    const q = l.find((x) => x.id === 'q-teste-1');
    assert.deepEqual(q.turmas.map((x) => x.aberta), [true, false]);
    const pend = await quest.alunoListarQuestionarios(ana);
    assert.equal(pend.length, 1);
    assert.ok(pend[0].restanteMs > 29 * 60000);
    assert.equal((await quest.alunoListarQuestionarios(bia)).length, 0, '8ºB não foi aberta');
    assert.equal((await quest.alunoListarQuestionarios(caio)).length, 0, 'outra série');
    assert.match(await falha(quest.alunoAbrirQuestionario(bia, 'q-teste-1')), /não está disponível/);
  });

  await t.test('aluno abre sem gabarito, responde uma vez só', async () => {
    const a = await quest.alunoAbrirQuestionario(ana, 'q-teste-1');
    assert.equal(a.questoes.length, 4);
    assert.ok(!JSON.stringify(a).includes('correta'), 'o gabarito não vai para o aluno');
    assert.match(await falha(quest.alunoResponder(ana, 'q-teste-1', [0, 1, null, 3], null, false)), /Responda todas/);
    await quest.alunoResponder(ana, 'q-teste-1', [0, 1, 0, 3], { vezes: 2, segundos: 40 }, false);
    assert.deepEqual((await db().collection('alunos').doc(ana.email).get()).get('resumoNivel'), { versao: 1, soma: 75, avaliacoes: 1 });
    assert.match(await falha(quest.alunoResponder(ana, 'q-teste-1', [0, 1, 2, 3], null, false)), /já respondeu/);
    assert.equal((await quest.alunoListarQuestionarios(ana)).length, 0, 'respondido sai da lista');
  });

  await t.test('professor testa sem gravar', async () => {
    const r = await quest.alunoResponder(prof, 'q-teste-1', [0, 0, 0, 0], null, false);
    assert.equal(r.teste, true);
    assert.equal(r.pontuacao, 1);
  });

  await t.test('encerrar: envio automático fora do prazo é recusado', async () => {
    await quest.profAbrirQuestionarioTurmas(prof, 'q-teste-1', ['8ºB'], 30);
    await quest.profEncerrarQuestionarioTurmas(prof, 'q-teste-1', ['8ºB']);
    // dentro da tolerância de 2 minutos ainda vale
    await quest.alunoResponder(bia, 'q-teste-1', [0, null, null, null], null, true);
    const r = await quest.profResultadosQuestionario(prof, 'q-teste-1');
    const b = r.alunos.find((x) => x.email === bia.email);
    assert.equal(b.resposta.pontuacao, 1);
    assert.equal(b.resposta.marcadas, 'A---');
  });

  await t.test('resultados, prova impressa e excluir resposta', async () => {
    let r = await quest.profResultadosQuestionario(prof, 'q-teste-1');
    assert.deepEqual(r.turmas, ['8ºA', '8ºB']);
    const a = r.alunos.find((x) => x.email === ana.email);
    assert.equal(a.resposta.pontuacao, 3);
    assert.equal(a.resposta.percentual, 75);
    assert.deepEqual(a.resposta.saidas, { vezes: 2, segundos: 40 });
    assert.match(await falha(quest.profLancarRespostas(prof, 'q-teste-1', [{ email: bia.email, valor: 'ABC' }])), /informe 4 letras/);
    assert.match(await falha(quest.profLancarRespostas(prof, 'q-teste-1', [{ email: bia.email, valor: '9' }])), /maiores que o total/);
    r = await quest.profLancarRespostas(prof, 'q-teste-1', [{ email: bia.email, valor: 'ab-d' }]);
    let b = r.alunos.find((x) => x.email === bia.email);
    assert.equal(b.resposta.pontuacao, 3);
    assert.equal(b.resposta.origem, 'impresso');
    r = await quest.profLancarRespostas(prof, 'q-teste-1', [{ email: bia.email, valor: '2' }]);
    b = r.alunos.find((x) => x.email === bia.email);
    assert.equal(b.resposta.percentual, 50);
    assert.deepEqual((await db().collection('alunos').doc(bia.email).get()).get('resumoNivel'), { versao: 1, soma: 50, avaliacoes: 1 });
    r = await quest.profExcluirResposta(prof, 'q-teste-1', bia.email);
    assert.equal(r.alunos.find((x) => x.email === bia.email).resposta, null);
    assert.deepEqual((await db().collection('alunos').doc(bia.email).get()).get('resumoNivel'), { versao: 1, soma: 0, avaliacoes: 0 });
  });

  await t.test('níveis na lista de alunos e faixas', async () => {
    let l = await alunos.profListarAlunos(prof);
    const a = l.alunos.find((x) => x.email === ana.email);
    assert.equal(a.media, 75);
    assert.equal(a.nivel, 'Intermediário');
    assert.match(await falha(quest.profSalvarFaixas(prof, { faixaBasico: 50, faixaIntermediario: 40, faixaAvancado: 90 })), /crescentes/);
    await quest.profSalvarFaixas(prof, { faixaBasico: 30, faixaIntermediario: 50, faixaAvancado: 70 });
    l = await alunos.profListarAlunos(prof);
    assert.equal(l.alunos.find((x) => x.email === ana.email).nivel, 'Avançado');
    await db().collection('alunos').doc(ana.email).update({ email: 'email-legado@escola.test', resumoNivel: null });
    assert.equal((await quest.calcularNiveis()).niveis[ana.email].media, 75, 'reconstrói o resumo quando ele não existe');
    assert.deepEqual((await db().collection('alunos').doc(ana.email).get()).get('resumoNivel'), { versao: 1, soma: 75, avaliacoes: 1 });
    await db().collection('alunos').doc(ana.email).update({ email: ana.email });
  });

  await t.test('reimportar com respostas não troca as questões; excluir apaga as respostas', async () => {
    const r = await quest.profImportarQuestionarios(prof, JSON.stringify({ ...QUEST, questoes: [Q(1, 1), Q(2, 1)] }));
    assert.match(r.avisos.join(' '), /já tem respostas/);
    const l = await quest.profExcluirQuestionario(prof, 'q-teste-1');
    assert.equal(l.length, 0);
    assert.equal((await db().collection('respostas').get()).size, 0);
    assert.deepEqual((await db().collection('alunos').doc(ana.email).get()).get('resumoNivel'), { versao: 1, soma: 0, avaliacoes: 0 });
    assert.match(await falha(quest.profListarQuestionarios(ana)), /Só o professor/);
    for (const x of [ana, bia, caio]) await db().collection('alunos').doc(x.email).delete();
    await db().collection('config').doc('geral').delete();
  });
});
