/** Testes do botão "Carregar casos do ano": casos em Rascunho, situação mantida, exercícios avulsos sem duplicar. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { profCarregarCasosAno } from '../api/_lib/casos-ano.js';
import * as casos from '../api/_lib/casos.js';
import { db } from '../api/_lib/base.js';
import { carregarExtras } from '../api/_lib/habilidades.js';

const prof = { email: 'professor@escola.test', professor: true };
const ana = { email: 'ana@escola.test', professor: false, turma: '6ºA', serie: '6º' };
const falha = async (p) => { try { await p; return ''; } catch (e) { return e.message; } };

test('Carregar casos do ano', async (t) => {
  for (const col of ['casos', 'exercicios', 'habilidadesExtras']) {
    const s = await db().collection(col).get();
    await Promise.all(s.docs.map((d) => d.ref.delete()));
  }
  await carregarExtras(true);

  await t.test('carrega as 4 séries em Rascunho, com degraus, e os exercícios no banco', async () => {
    assert.match(await falha(profCarregarCasosAno(ana)), /Só o professor/);
    const r = await profCarregarCasosAno(prof);
    assert.equal(r.importados, 144);
    assert.equal(r.exercicios, 87);
    const doAno = r.casos.filter((c) => c.serie !== 'todas');
    assert.equal(doAno.length, 144);
    assert.ok(doAno.every((c) => c.status === 'rascunho'));
    assert.deepEqual([...new Set(doAno.map((c) => c.serie))].sort(), ['6º', '7º', '8º', '9º']);
    const mochila = doAno.filter((c) => c.missao === 'a6-2026-10');
    assert.deepEqual(mochila.map((c) => c.degrau).sort(), [1, 2, 3], 'The Lost Backpack tem os 3 degraus');
    const exs = (await db().collection('exercicios').get()).docs.map((d) => d.data());
    assert.equal(exs.length, 87);
    assert.ok(exs.every((x) => x.liberado && x.hab && ['completar', 'leitura'].includes(x.tipo)));
    assert.ok((await casos.alunoAbrirCaso(prof, 'c6-2026-10-mochila')), 'o professor consegue jogar');
  });

  await t.test('carregar de novo: mantém a situação dos casos e o "liberado" dos exercícios, sem duplicar', async () => {
    await casos.profStatusMissao(prof, 'a7-2026-10', 'aberto');
    const um = (await db().collection('exercicios').limit(1).get()).docs[0];
    await um.ref.update({ liberado: false });
    const r = await profCarregarCasosAno(prof);
    assert.ok(r.casos.filter((c) => c.missao === 'a7-2026-10').every((c) => c.status === 'aberto'));
    assert.equal((await db().collection('exercicios').get()).size, 87);
    assert.equal((await um.ref.get()).get('liberado'), false);
  });
});
