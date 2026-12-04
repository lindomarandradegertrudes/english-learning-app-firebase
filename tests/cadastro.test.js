/** Cadastro do aluno pelo link (1º acesso: nome + turma), como no app antigo. Emulador do Firestore. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as alunos from '../api/_lib/alunos.js';
import { db } from '../api/_lib/base.js';

process.env.DOMINIOS_ALUNOS = 'escola.test';
const prof = { email: 'professor@escola.test', professor: true };
const novo = { email: 'zeca@escola.test', nome: 'ZECA da silva', professor: false, cadastrado: false };
const falha = async (p) => { try { await p; return ''; } catch (e) { return e.message; } };

test('cadastro pelo link', async (t) => {
  for (const c of ['alunos', 'turmas']) await Promise.all((await db().collection(c).get()).docs.map((d) => d.ref.delete()));
  alunos.esquecerTurmas();
  await db().collection('config').doc('geral').set({ cadastroFechado: false }, { merge: true });
  await alunos.profImportarAlunos(prof, 'Ana Silva\tana@escola.test\t7ºA\nBia Souza\tbia@escola.test\t7ºB');

  await t.test('1º acesso: aberto, turmas que já têm alunos e o nome da conta Google', async () => {
    const r = await alunos.alunoCadastroInfo(novo);
    assert.deepEqual(r, { cadastrado: false, aberto: true, turmas: ['7ºA', '7ºB'], nome: 'Zeca da Silva' });
    assert.deepEqual(await alunos.alunoCadastroInfo({ ...novo, cadastrado: true }), { cadastrado: true });
  });

  await t.test('confere nome e turma', async () => {
    assert.equal(await falha(alunos.alunoCadastrar(novo, 'Zeca', '7ºA')), 'Informe nome e sobrenome.');
    assert.equal(await falha(alunos.alunoCadastrar(novo, 'Zeca Silva', '8ºA')), 'Turma inválida.');
    assert.equal(await falha(alunos.alunoCadastrar(novo, 'Zeca <b>Silva</b>', '7ºA')), 'Escreva só o seu nome completo.');
    assert.equal(await falha(alunos.alunoCadastrar(prof, 'Prof Teste', '7ºA')), 'Você é professor: use o painel.');
  });

  await t.test('cadastra uma vez só e aparece na lista do professor', async () => {
    assert.deepEqual(await alunos.alunoCadastrar(novo, '  zeca   DA silva ', '7 a'), { nome: 'Zeca da Silva', turma: '7ºA' });
    assert.match(await falha(alunos.alunoCadastrar(novo, 'Zeca Silva', '7ºA')), /já está cadastrado/);
    const l = await alunos.profListarAlunos(prof);
    assert.equal(l.cadastroAberto, true);
    assert.deepEqual(l.alunos.find((a) => a.email === novo.email).turma, '7ºA');
    const d = (await db().collection('alunos').doc(novo.email).get()).data();
    assert.equal(d.serie, '7º');
    assert.equal(d.porLink, true);
  });

  await t.test('cadastro fechado: ninguém novo entra; reabrir volta', async () => {
    const outro = { email: 'yara@escola.test', nome: 'Yara Lima', professor: false, cadastrado: false };
    assert.equal(await falha(alunos.profCadastroAberto(novo, false)), 'Só o professor pode fazer isso.');
    assert.deepEqual(await alunos.profCadastroAberto(prof, false), { cadastroAberto: false });
    assert.equal((await alunos.profListarAlunos(prof)).cadastroAberto, false);
    assert.deepEqual(await alunos.alunoCadastroInfo(outro), { cadastrado: false, aberto: false, turmas: [], nome: 'Yara Lima' });
    assert.equal(await falha(alunos.alunoCadastrar(outro, 'Yara Lima', '7ºB')), 'O cadastro está fechado. Fale com o professor.');
    await alunos.profCadastroAberto(prof, true);
    assert.deepEqual(await alunos.alunoCadastrar(outro, 'Yara Lima', '7ºB'), { nome: 'Yara Lima', turma: '7ºB' });
  });

  // limpa para os outros testes
  for (const c of ['alunos', 'turmas']) await Promise.all((await db().collection(c).get()).docs.map((d) => d.ref.delete()));
  await db().collection('config').doc('geral').set({ cadastroFechado: false }, { merge: true });
});
