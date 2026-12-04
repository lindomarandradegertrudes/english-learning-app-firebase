/** Aba Aluno teste: entrar como Aluno Teste (grava, fora das listas) e o link de demonstração (só autorizados, nada vale). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as at from '../api/_lib/aluno-teste.js';
import * as quest from '../api/_lib/questionarios.js';
import * as tdas from '../api/_lib/tdas.js';
import * as editor from '../api/_lib/editor.js';
import * as casos from '../api/_lib/casos.js';
import * as alunos from '../api/_lib/alunos.js';
import { ciclosDaTurma } from '../api/_lib/ciclos.js';
import { comoAlunoTeste, comoVisitante, podeChamar } from '../api/app.js';
import { db, esquecerConfigPainel, alunoTeste } from '../api/_lib/base.js';

process.env.PROFESSORES = 'professor@escola.test';
process.env.DOMINIOS_ALUNOS = 'escola.test';
const prof = { email: 'professor@escola.test', professor: true };
const equipe = { email: 'direcao@escola.test', professor: true, equipe: true };
const visitante = { email: 'colega@escola.test', professor: false, visitante: true };
const falha = async (p) => { try { await p; return ''; } catch (e) { return e.message; } };
const Q = (n) => ({ enunciado: 'Pergunta ' + n, alternativas: ['a', 'b', 'c', 'd'], correta: 1, topico: 'Verb to be', dificuldade: 'facil' });
const RUB = { criterio: 'Language', n4: 'ótimo', n3: 'bom', n2: 'regular', n1: 'fraco' };
const trava = (k) => ({ titulo: 'Lock ' + k, tipo: 'Grammar', etiquetas: [{ codigo: 'EF07LI15', foco: 'simple past' }], dicas: ['d1', 'd2'], solucao: 'S',
  partes: [{ tipo: 'escolha', pergunta: 'P' + k, opcoes: ['a', 'b', 'c'], resposta: 0 }] });
const COLS = ['alunos', 'turmas', 'questionarios', 'respostas', 'entregas', 'rascunhos', 'rascunhosIa', 'reescritas', 'casos', 'jogadas', 'ciclos', 'recuperacoes'];

async function limpar() {
  for (const c of COLS) await Promise.all((await db().collection(c).get()).docs.map((d) => d.ref.delete()));
  await db().collection('config').doc('painel').delete();
  esquecerConfigPainel();
  alunos.esquecerTurmas();
}

test('aluno teste', async (t) => {
  await limpar();
  await alunos.profImportarAlunos(prof, 'Ana Silva\tat-ana@escola.test\t7ºA');
  const t7 = comoAlunoTeste(prof, '7', 'alunoListarQuestionarios');

  await t.test('identidade: só o professor, só ações do aluno; equipe e visitante não', async () => {
    assert.deepEqual([t7.email, t7.turma, t7.serie, t7.professor, t7.alunoTeste], ['aluno.teste.7@teste.invalid', 'TESTE 7º', '7º', false, true]);
    assert.throws(() => comoAlunoTeste(equipe, '7', 'alunoAbrirTda'), /Só o professor/);
    assert.throws(() => comoAlunoTeste(prof, '7', 'profListarAlunos'), /não permitida/);
    assert.throws(() => comoAlunoTeste(prof, '7', 'alunoCadastrar'), /não permitida/);
    assert.throws(() => comoAlunoTeste(prof, '5', 'alunoAbrirTda'), /6º ao 9º/);
    assert.equal(podeChamar(visitante, 'alunoListarCasos'), false);
  });

  await t.test('segue qualquer turma da série; grava; fica fora da lista mas aparece no questionário', async () => {
    const { id } = await editor.profSalvarQuestionario(prof, { tipo: 'mensal', serie: '7º', mes: '2027-03', titulo: 'Março', tempo: 30, questoes: [Q(1), Q(2)] });
    await quest.profStatusQuestionario(prof, id, 'aberto');
    assert.equal((await quest.alunoListarQuestionarios(t7)).length, 0); // com tempo e ainda sem turma aberta
    await quest.profAbrirQuestionarioTurmas(prof, id, ['7ºA'], 30);
    assert.equal((await quest.alunoListarQuestionarios(t7)).length, 1);
    await quest.alunoResponder(t7, id, [1, 0], [], false);
    const r = await quest.profResultadosQuestionario(prof, id);
    assert.ok(r.alunos.some((a) => a.email === t7.email && a.turma === 'TESTE 7º'));
    assert.ok(!(await alunos.profListarAlunos(prof)).alunos.some((a) => a.email === t7.email));
    assert.ok(!(await alunos.listarTurmas(true)).some((x) => /TESTE/.test(x.turma || x)));
  });

  await t.test('TDA: envia, aparece na TDA, "Apagar o envio (teste)" volta a pendente', async () => {
    const tda = { modo: 'grupo', canva: false, situacao: 'S', produto: 'P', tarefas: ['t'], criterios: ['c'], rubrica: [RUB], habilidades: [] };
    const { id } = await editor.profSalvarQuestionario(prof, { tipo: 'tda', serie: '7º', mes: '2027-04', titulo: 'TDA', tda });
    await quest.profAbrirQuestionarioTurmas(prof, id, ['7ºA'], 30);
    const ab = await tdas.alunoAbrirTda(t7, id);
    assert.equal(ab.alunoTeste, true);
    assert.equal(ab.aberta, true);
    await tdas.alunoEnviarTda(t7, id, { texto: '<p>My weekend was great.</p>' });
    assert.ok((await tdas.profResultadosTda(prof, id)).alunos.some((a) => a.email === t7.email && a.entrega));
    assert.match(await falha(at.alunoApagarTdaTeste({ ...t7, alunoTeste: false }, id)), /Só o Aluno Teste/);
    const depois = await at.alunoApagarTdaTeste(t7, id);
    assert.equal(depois.entrega, null);
    assert.ok(!(await tdas.profResultadosTda(prof, id)).alunos.some((a) => a.email === t7.email));
  });

  await t.test('ciclos: os de todas as turmas da série', async () => {
    await db().collection('ciclos').doc('c1').set({ id: 'c1', turma: '7ºA', serie: '7º', mes: '2027-03', titulo: 'Março', missoes: [], prazo: '2027-03-30', status: 'aberto' });
    await db().collection('ciclos').doc('c2').set({ id: 'c2', turma: '8ºA', serie: '8º', mes: '2027-03', titulo: 'Março', missoes: [], prazo: '2027-03-30', status: 'aberto' });
    assert.deepEqual((await ciclosDaTurma('TESTE 7º', true)).map((c) => c.id), ['c1']);
  });

  await t.test('link de demonstração: autorizados, desligado, nada grava; Quem usou; recomeçar e limpar', async () => {
    assert.match(await falha(comoVisitante({ email: 'x@escola.test', professor: false }, '7')), /não está autorizado/);
    const demo = await comoVisitante(visitante, '7');
    assert.deepEqual([demo.demo, demo.serie, podeChamar(demo, 'alunoAbrirCaso'), podeChamar(demo, 'profListarAlunos'), podeChamar(demo, 'alunoDiarias')], [true, '7º', true, false, false]);
    await at.profSalvarAlunoTeste(prof, { ligado: false, extras: 'colega@escola.test' });
    assert.match(await falha(comoVisitante(visitante, '7')), /desligado/);
    assert.equal((await comoVisitante(prof, '7')).demo, true); // o professor usa mesmo desligado
    assert.match(await falha(at.profSalvarAlunoTeste(prof, { ligado: true, extras: 'at-ana@escola.test' })), /aluno cadastrado/);
    await at.profSalvarAlunoTeste(prof, { ligado: true, extras: 'colega@escola.test' });

    await casos.profImportarCasos(prof, JSON.stringify({ id: 'at-caso', serie: '7º', mes: '2027-02', titulo: 'Rascunho', evidencias: [], travas: [trava(1), trava(2)] }));
    const e = await at.demoEstado(demo);
    assert.equal(e.casos.length, 1);
    assert.equal(e.casos[0].versoes[0].rascunho, true);
    const qs = e.questionarios.map((q) => q.id);
    assert.equal(qs.length, 1);
    // Questionário: conferido na hora, sem gravar.
    const antes = (await db().collection('respostas').get()).size;
    const r = await at.ROTA_DEMO.alunoResponder(demo, qs[0], [1, 1], [], false);
    assert.equal(r.teste, true);
    assert.equal((await db().collection('respostas').get()).size, antes);
    assert.match(await falha(at.ROTA_DEMO.alunoAbrirQuestionario({ ...demo, serie: '8º' }, qs[0])), /não está aberto/);
    // Caso em rascunho: joga; a jogada fica marcada e aparece em Quem usou.
    const c = await casos.alunoAbrirCaso(demo, 'at-caso');
    assert.equal(c.teste, true);
    assert.equal((await db().collection('jogadas').doc(c.jogada.id).get()).get('demo'), true);
    const p = await at.profAlunoTeste(prof);
    assert.deepEqual(p.visitantes.map((v) => [v.email, v.jogadas]), [['colega@escola.test', 1]]);
    assert.deepEqual(p.extras, ['colega@escola.test']);
    await at.demoRecomecar(demo);
    assert.equal((await at.profAlunoTeste(prof)).visitantes.length, 0);
    // Apagar todos os dados de teste: some tudo do Aluno Teste.
    await casos.alunoAbrirCaso(demo, 'at-caso');
    assert.ok((await db().collection('respostas').where('email', '==', t7.email).get()).size > 0);
    await at.profLimparTeste(prof);
    assert.equal((await db().collection('respostas').where('email', '==', t7.email).get()).size, 0);
    assert.equal((await db().collection('jogadas').where('demo', '==', true).get()).size, 0);
    assert.equal(alunoTeste('9º').turma, 'TESTE 9º');
  });

  await limpar();
});
