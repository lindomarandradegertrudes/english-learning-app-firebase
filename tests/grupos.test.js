/** Testes dos grupos do mês (resumo, turma, aplicar, manter, aluno vê o grupo mais recente). Emulador do Firestore. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as g from '../api/_lib/grupos.js';
import { db } from '../api/_lib/base.js';

const prof = { email: 'professor@escola.test', professor: true };
const turma = '9ºY';
const al = (n) => ({ email: `gr-${n}@escola.test`, professor: false, turma, serie: '9º', nome: `Gr${n} Teste` });
const alunos = [1, 2, 3, 4, 5, 6].map(al);
const falha = async (p) => { try { await p; return ''; } catch (e) { return e.message; } };

test('Grupos', async (t) => {
  for (const col of ['grupos']) {
    const s = await db().collection(col).get();
    await Promise.all(s.docs.map((x) => x.ref.delete()));
  }
  for (const a of alunos) await db().collection('alunos').doc(a.email).set({ email: a.email, nome: a.nome, turma: a.turma, serie: a.serie });
  // Duas notas para ter média/nível.
  await db().collection('respostas').doc('gr-q~' + alunos[0].email).set({ questionarioId: 'gr-q', email: alunos[0].email, percentual: 90 });
  await db().collection('respostas').doc('gr-q~' + alunos[1].email).set({ questionarioId: 'gr-q', email: alunos[1].email, percentual: 40 });
  const E = alunos.map((a) => a.email);

  await t.test('sem grupos: resumo e turma vazios; aluno sem grupo', async () => {
    const r = (await g.profGruposResumo(prof, '2027-03')).find((x) => x.turma === turma);
    assert.deepEqual([r.alunos, r.avaliados, r.definido, r.ultimoMes], [6, 2, false, '']);
    const tt = await g.profGruposTurma(prof, turma, '2027-03');
    assert.equal(tt.tamanho, 5);
    assert.equal(tt.alunos.find((a) => a.email === E[0]).media, 90);
    assert.deepEqual(tt.grupos, []);
    assert.equal(await g.alunoMeuGrupo(alunos[0]), null);
    assert.match(await falha(g.profGruposResumo(alunos[0], '2027-03')), /Só o professor/);
  });

  await t.test('aplicar: valida turma e repetidos; tamanho escolhido não bloqueia', async () => {
    assert.match(await falha(g.profSalvarGrupos(prof, turma, '2027-03', [[E[0], 'fora@escola.test']], 3)), /não pertence/);
    assert.match(await falha(g.profSalvarGrupos(prof, turma, '2027-03', [[E[0]], [E[0]]], 3)), /mais de um grupo/);
    assert.match(await falha(g.profSalvarGrupos(prof, turma, '2027-03', [[]], 3)), /Nenhum grupo/);
    const r = await g.profSalvarGrupos(prof, turma, '2027-03', [[E[0], E[1], E[2], E[3]], [E[4]]], 3);
    assert.equal(r.tamanho, 3);
    assert.equal(r.definidoNoMes, true);
    assert.deepEqual(r.grupos.map((x) => x.membros.length), [4, 1]);
    assert.deepEqual(await g.alunoMeuGrupo(alunos[4]), { numero: 2, colegas: ['Gr5 Teste'] });
    assert.equal(await g.alunoMeuGrupo(alunos[5]), null, 'fora dos grupos');
  });

  await t.test('mês seguinte: pendente com os grupos do mês anterior em vigor; manter e aplicar novos', async () => {
    let r = (await g.profGruposResumo(prof, '2027-04')).find((x) => x.turma === turma);
    assert.deepEqual([r.definido, r.ultimoMes], [false, '2027-03']);
    let tt = await g.profGruposTurma(prof, turma, '2027-04');
    assert.deepEqual([tt.mesVigente, tt.definidoNoMes, tt.grupos.length], ['2027-03', false, 2]);
    await g.profSalvarGrupos(prof, turma, '2027-04', tt.grupos.map((x) => x.membros), tt.tamanho);
    r = (await g.profGruposResumo(prof, '2027-04')).find((x) => x.turma === turma);
    assert.equal(r.definido, true);
    await g.profSalvarGrupos(prof, turma, '2027-05', [[E[5], E[0]], [E[1], E[2]]], 2);
    const meu = await g.grupoAtualDoAluno(E[5], turma);
    assert.deepEqual([meu.numero, meu.nomes], [1, ['Gr6 Teste', 'Gr1 Teste']]);
    // Visto de abril, vale abril (não o mês futuro).
    tt = await g.profGruposTurma(prof, turma, '2027-04');
    assert.equal(tt.mesVigente, '2027-04');
  });

  await t.test('aluno que saiu da turma some dos grupos', async () => {
    await db().collection('alunos').doc(E[0]).update({ turma: '9ºX' });
    const tt = await g.profGruposTurma(prof, turma, '2027-05');
    assert.deepEqual(tt.grupos[0].membros, [E[5]]);
  });

  t.after(async () => {
    for (const a of alunos) await db().collection('alunos').doc(a.email).delete();
    for (const a of alunos.slice(0, 2)) await db().collection('respostas').doc('gr-q~' + a.email).delete();
    const s = await db().collection('grupos').get();
    await Promise.all(s.docs.map((x) => x.ref.delete()));
  });
});
