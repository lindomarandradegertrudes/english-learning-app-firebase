/** Testes da Trilha Base (Detective Academy): carregar, abrir, sequência com bloqueio, versão do degrau, barra ACADEMY e resultados. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as casos from '../api/_lib/casos.js';
import { CASOS_BASE } from '../api/_lib/casos-base.js';
import { db } from '../api/_lib/base.js';

const prof = { email: 'professor@escola.test', professor: true };
const ana = { email: 'tb-1@escola.test', professor: false, turma: '8ºT', serie: '8º', nome: 'Ana Trilha' };
const falha = async (p) => { try { await p; return ''; } catch (e) { return e.message; } };

test('Trilha Base', async (t) => {
  for (const col of ['casos', 'jogadas', 'respostas', 'questionarios', 'alunos', 'ciclos']) {
    const s = await db().collection(col).get();
    await Promise.all(s.docs.map((d) => d.ref.delete()));
  }
  await db().collection('alunos').doc(ana.email).set({ email: ana.email, nome: ana.nome, turma: ana.turma, serie: ana.serie });

  await t.test('carregar: as 9 missões (25 versões) em Rascunho; só o professor', async () => {
    assert.equal(CASOS_BASE.length, 25);
    assert.match(await falha(casos.profCarregarTrilhaBase(ana)), /Só o professor/);
    const r = await casos.profCarregarTrilhaBase(prof);
    assert.equal(r.importados, 25);
    const base = r.casos.filter((c) => c.serie === 'todas');
    assert.equal(new Set(base.map((c) => c.missao)).size, 9);
    assert.ok(base.every((c) => c.status === 'rascunho'));
    assert.deepEqual(base.find((c) => c.id === 'b1-familia-d2') && [base.find((c) => c.id === 'b1-familia-d2').ordem, base.find((c) => c.id === 'b1-familia-d2').tema], [1, 'Family & people']);
    assert.equal((await casos.alunoListarCasos(ana)).trilha, null, 'fechada: o aluno não vê');
  });

  await t.test('abrir a trilha inteira: missões em sequência, a 1ª é o tutorial; fora dos casos para treinar', async () => {
    await casos.profStatusTrilha(prof, 'aberto');
    const l = await casos.alunoListarCasos(ana);
    assert.deepEqual([l.trilha.total, l.trilha.feitas, l.trilha.degrau], [9, 0, 1]);
    assert.deepEqual(l.trilha.missoes.slice(0, 3).map((m) => [m.missao, m.bloqueada]), [['tutorial', false], ['familia-1', true], ['vizinhos', true]]);
    assert.equal(l.trilha.missoes[1].id, 'b1-familia-d1', 'versão do degrau do aluno');
    assert.equal(l.casos.some((c) => c.serie === 'todas'), false);
    assert.match(await falha(casos.alunoAbrirCaso(ana, 'b1-familia-d1')), /Termine a missão anterior/);
  });

  await t.test('concluir o tutorial libera a missão 1; o jogo recebe a barra ACADEMY', async () => {
    const ab = await casos.alunoAbrirCaso(ana, 'b0-tutorial');
    assert.deepEqual(ab.trilha, { degrau: 1, feitas: 0, total: 9 });
    assert.ok(ab.caso.dados.tutorial, 'tutorial guiado');
    await casos.alunoVerificar(ana, ab.jogada.id, 0, [1], '');
    await casos.alunoVerificar(ana, ab.jogada.id, 1, [[1]], ''); // bloco 1 = "is"
    const l = await casos.alunoListarCasos(ana);
    assert.deepEqual([l.trilha.feitas, l.trilha.missoes[1].bloqueada, l.trilha.missoes[2].bloqueada], [1, false, true]);
    const m1 = await casos.alunoAbrirCaso(ana, 'b1-familia-d3');
    assert.equal(m1.caso.id, 'b1-familia-d1', 'abre a versão do degrau dele');
    assert.deepEqual(m1.trilha, { degrau: 1, feitas: 1, total: 9 });
  });

  await t.test('carregar de novo mantém a situação; resultados mostram as missões feitas', async () => {
    await casos.profCarregarTrilhaBase(prof);
    assert.equal((await casos.alunoListarCasos(ana)).trilha.total, 9);
    const r = await casos.profResultadosCaso(prof, 'b0-tutorial', '8ºT');
    assert.equal(r.trilhaTotal, 9);
    assert.deepEqual([r.linhas[0].trilha, r.linhas[0].situacao], [1, 'concluido']);
  });

  await t.test('fechar a trilha inteira: some para o aluno', async () => {
    await casos.profStatusTrilha(prof, 'rascunho');
    assert.equal((await casos.alunoListarCasos(ana)).trilha, null);
    assert.match(await falha(casos.profStatusTrilha(prof, 'xx')), /inválida/);
  });

  t.after(async () => {
    for (const col of ['casos', 'jogadas', 'alunos']) {
      const s = await db().collection(col).get();
      await Promise.all(s.docs.map((d) => d.ref.delete()));
    }
  });
});
