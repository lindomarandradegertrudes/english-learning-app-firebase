/** Aba Turmas e edição de alunos: criar/renomear/excluir turma, entrada, troca, saída e mudança de e-mail. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as turmas from '../api/_lib/turmas.js';
import * as alunos from '../api/_lib/alunos.js';
import { db } from '../api/_lib/base.js';

process.env.DOMINIOS_ALUNOS = 'escola.test';
const prof = { email: 'professor@escola.test', professor: true };
const falha = async (p) => { try { await p; return ''; } catch (e) { return e.message; } };
const COLS = ['alunos', 'turmas', 'respostas', 'jogadas', 'grupos', 'equipes', 'ciclos', 'questionarios', 'fichasLidas', 'casos', 'aulas', 'marcacoes'];

async function limpar() {
  for (const c of COLS) await Promise.all((await db().collection(c).get()).docs.map((d) => d.ref.delete()));
  alunos.esquecerTurmas();
}

test('turmas e alunos', async (t) => {
  await limpar();
  await alunos.profImportarAlunos(prof, 'Ana Silva\ttm-ana@escola.test\t7ºA\nBia Souza\ttm-bia@escola.test\t7ºA\nCaio Lima\ttm-caio@escola.test\t7ºB');

  await t.test('resumo por turma; criar turma vazia (aparece no cadastro pelo link); excluir só vazia', async () => {
    let r = await turmas.profTurmas(prof);
    assert.deepEqual(r.turmas.map((x) => [x.turma, x.total]), [['7ºA', 2], ['7ºB', 1]]);
    assert.equal(r.alunos.length, 3);
    assert.deepEqual(r.testes.map((x) => [x.serie, x.turma]), [['6º', 'TESTE 6º'], ['7º', 'TESTE 7º'], ['8º', 'TESTE 8º'], ['9º', 'TESTE 9º']]);
    assert.equal(await falha(turmas.profCriarTurma(prof, '5A')), 'Escreva a turma como 6ºA, 7ºB… (do 6º ao 9º ano).');
    assert.match(await falha(turmas.profCriarTurma(prof, '7a')), /já existe/);
    r = await turmas.profCriarTurma(prof, '6 d');
    assert.ok(r.turmas.some((x) => x.turma === '6ºD' && x.total === 0));
    const info = await alunos.alunoCadastroInfo({ email: 'novo@escola.test', nome: 'Novo Aluno', professor: false, cadastrado: false });
    assert.ok(info.turmas.includes('6ºD'));
    assert.match(await falha(turmas.profExcluirTurma(prof, '7ºB')), /ainda tem alunos/);
    r = await turmas.profExcluirTurma(prof, '6ºD');
    assert.ok(!r.turmas.some((x) => x.turma === '6ºD'));
  });

  await t.test('entrada e troca de turma (as notas vão junto: ficam no e-mail)', async () => {
    await turmas.profCriarTurma(prof, '8ºC');
    assert.equal(await falha(turmas.profSalvarAluno(prof, { email: 'x@gmail.com', nome: 'Dani Reis', turma: '7ºA' })), 'Use o e-mail da escola do aluno.');
    assert.equal(await falha(turmas.profSalvarAluno(prof, { email: 'tm-dani@escola.test', nome: 'Dani', turma: '7ºA' })), 'Informe nome e sobrenome.');
    assert.match(await falha(turmas.profSalvarAluno(prof, { email: 'tm-dani@escola.test', nome: 'Dani Reis', turma: '9ºZ' })), /Turma inválida/);
    assert.match(await falha(turmas.profSalvarAluno(prof, { email: 'tm-ana@escola.test', nome: 'Outra Ana', turma: '7ºA' })), /Já existe/);
    const l = await turmas.profSalvarAluno(prof, { email: 'tm-dani@escola.test', nome: 'dani REIS', turma: '8ºC' });
    assert.equal(l.alunos.find((a) => a.email === 'tm-dani@escola.test').nome, 'Dani Reis');
    const r = await turmas.profTrocarTurma(prof, 'tm-caio@escola.test', '7ºA');
    assert.deepEqual(r.turmas.map((x) => [x.turma, x.total]), [['7ºA', 3], ['7ºB', 0], ['8ºC', 1]]);
    const caio = (await db().collection('alunos').doc('tm-caio@escola.test').get()).data();
    assert.equal(caio.serie, '7º');
  });

  await t.test('renomear: mesma série; turma, grupos e aberturas acompanham', async () => {
    await db().collection('respostas').doc('q1~tm-ana@escola.test').set({ questionarioId: 'q1', email: 'tm-ana@escola.test', turma: '7ºA', percentual: 80 });
    await db().collection('grupos').doc('7ºA~2027-03').set({ turma: '7ºA', mes: '2027-03', grupos: [{ numero: 1, membros: ['tm-ana@escola.test'] }] });
    await db().collection('questionarios').doc('q1').set({ id: 'q1', tipo: 'mensal', serie: '7º', aberturas: { '7ºA': 123, '7ºB': 5 } });
    assert.match(await falha(turmas.profRenomearTurma(prof, '7ºA', '8ºA')), /série continua/);
    assert.match(await falha(turmas.profRenomearTurma(prof, '7ºA', '7ºB')), /já existe/);
    const r = await turmas.profRenomearTurma(prof, '7ºA', '7ºD');
    assert.ok(r.turmas.some((x) => x.turma === '7ºD' && x.total === 3));
    assert.ok(!r.turmas.some((x) => x.turma === '7ºA'));
    assert.equal((await db().collection('respostas').doc('q1~tm-ana@escola.test').get()).get('turma'), '7ºD');
    assert.ok((await db().collection('grupos').doc('7ºD~2027-03').get()).exists);
    assert.ok(!(await db().collection('grupos').doc('7ºA~2027-03').get()).exists);
    assert.deepEqual((await db().collection('questionarios').doc('q1').get()).get('aberturas'), { '7ºD': 123, '7ºB': 5 });
  });

  await t.test('mudar o e-mail leva o histórico; saída guarda as notas', async () => {
    await db().collection('jogadas').doc('j1').set({ id: 'j1', email: 'tm-ana@escola.test', casoId: 'c1' });
    await db().collection('fichasLidas').doc('tm-ana@escola.test').set({ ids: ['h1'] });
    await db().collection('equipes').doc('e1').set({ id: 'e1', membros: ['tm-ana@escola.test', 'tm-bia@escola.test'], nomes: { 'tm-ana@escola.test': 'Ana' } });
    await turmas.profSalvarAluno(prof, { emailOriginal: 'tm-ana@escola.test', email: 'tm-ana.silva@escola.test', nome: 'Ana Silva', turma: '7ºD' });
    assert.ok(!(await db().collection('alunos').doc('tm-ana@escola.test').get()).exists);
    assert.equal((await db().collection('alunos').doc('tm-ana.silva@escola.test').get()).get('turma'), '7ºD');
    const resp = await db().collection('respostas').doc('q1~tm-ana.silva@escola.test').get();
    assert.equal(resp.get('email'), 'tm-ana.silva@escola.test');
    assert.ok(!(await db().collection('respostas').doc('q1~tm-ana@escola.test').get()).exists);
    assert.equal((await db().collection('jogadas').doc('j1').get()).get('email'), 'tm-ana.silva@escola.test');
    assert.deepEqual((await db().collection('grupos').doc('7ºD~2027-03').get()).get('grupos')[0].membros, ['tm-ana.silva@escola.test']);
    const eq = (await db().collection('equipes').doc('e1').get()).data();
    assert.deepEqual(eq.membros, ['tm-ana.silva@escola.test', 'tm-bia@escola.test']);
    assert.equal(eq.nomes['tm-ana.silva@escola.test'], 'Ana');
    assert.ok((await db().collection('fichasLidas').doc('tm-ana.silva@escola.test').get()).exists);
    // Saída: sai da lista; a nota fica guardada.
    const l = await alunos.profExcluirAluno(prof, 'tm-ana.silva@escola.test');
    assert.ok(!l.alunos.some((a) => a.email === 'tm-ana.silva@escola.test'));
    assert.ok((await db().collection('respostas').doc('q1~tm-ana.silva@escola.test').get()).exists);
  });

  await limpar();
});
