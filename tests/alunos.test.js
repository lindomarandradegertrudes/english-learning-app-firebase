/** Testes da lista de alunos (emulador do Firestore). Rodar com: npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as alunos from '../api/_lib/alunos.js';
import { db, buscarAluno } from '../api/_lib/base.js';

process.env.DOMINIOS_ALUNOS = 'escola.test';
const prof = { email: 'professor@escola.test', professor: true };
const ana = { email: 'ana@escola.test', professor: false };
const falha = async (p) => { try { await p; return ''; } catch (e) { return e.message; } };

test('lista de alunos', async (t) => {
  const s = await db().collection('alunos').get();
  await Promise.all(s.docs.map((d) => d.ref.delete()));

  await t.test('lê a lista em vários formatos', () => {
    const { alunos: a, problemas } = alunos.lerLista([
      'Nome\tE-mail\tTurma',
      'ANA maria DA silva\tana@escola.test\t7ºA',
      'bia@escola.test;Bia Souza;7 b',
      'Caio Lima caio@escola.test 6º A',
      'Duda Reis, duda@escola.test, 9° ano C',
      'Sem Email\t\t6ºA',
      'Eva Gomes\teva@gmail.com\t6ºA',
      'Fabio\tfabio@escola.test\t6ºA',
      'Gil Neto\tgil@escola.test\t5ºA',
      'ana maria da silva\tANA@escola.test\t7ºB',
    ].join('\n'), ['escola.test']);
    assert.deepEqual(a.map((x) => [x.email, x.nome, x.turma, x.serie]), [
      ['ana@escola.test', 'Ana Maria da Silva', '7ºB', '7º'],
      ['bia@escola.test', 'Bia Souza', '7ºB', '7º'],
      ['caio@escola.test', 'Caio Lima', '6ºA', '6º'],
      ['duda@escola.test', 'Duda Reis', '9ºC', '9º'],
    ]);
    assert.deepEqual(problemas.map((p) => p.motivo), ['sem e-mail', 'e-mail de fora da escola', 'falta nome e sobrenome', 'sem turma (use 6ºA, 7ºB...)']);
  });

  await t.test('importa, atualiza e exclui', async () => {
    let r = await alunos.profImportarAlunos(prof, 'Ana Silva\tana@escola.test\t7ºA\nBia Souza\tbia@escola.test\t7ºB');
    assert.equal(r.novos, 2);
    assert.equal(r.alunos.length, 2);
    assert.equal((await buscarAluno('ana@escola.test')).serie, '7º');
    r = await alunos.profImportarAlunos(prof, 'Ana Silva\tana@escola.test\t8ºA\nCaio Lima\tcaio@escola.test\t6ºA\nlixo');
    assert.equal(r.novos, 1);
    assert.equal(r.atualizados, 1);
    assert.equal(r.totalProblemas, 1);
    assert.equal(r.alunos.length, 3);
    assert.equal((await buscarAluno('ana@escola.test')).turma, '8ºA', 'troca de turma vale na hora');
    r = await alunos.profExcluirAluno(prof, 'bia@escola.test');
    assert.equal(r.alunos.length, 2);
    assert.equal(await buscarAluno('bia@escola.test'), null);
  });

  await t.test('só o professor mexe na lista', async () => {
    assert.match(await falha(alunos.profImportarAlunos(ana, 'X Y\tx@escola.test\t6ºA')), /Só o professor/);
    assert.match(await falha(alunos.profListarAlunos(ana)), /Só o professor/);
  });
});
