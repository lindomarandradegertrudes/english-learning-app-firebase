/** Testes das entregas diárias (períodos, aulas, marcações, bônus, planilha). Emulador do Firestore. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as d from '../api/_lib/diarias.js';
import { db } from '../api/_lib/base.js';

const prof = { email: 'professor@escola.test', professor: true };
const turma = '9ºZ';
const al = (n) => ({ email: `dia-${n}@escola.test`, professor: false, turma, serie: '9º', nome: `Dia${n} Teste` });
const [ana, bia, caio] = [al(1), al(2), al(3)];
const falha = async (p) => { try { await p; return ''; } catch (e) { return e.message; } };
const dia = (delta) => { const x = new Date(d.hoje() + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + delta); return x.toISOString().slice(0, 10); };
const FAIXAS = [{ cor: 'verde', rotulo: 'Verde', bonus: 1, minimo: 100 }, { cor: 'amarelo', rotulo: 'Amarelo', bonus: 0.5, minimo: 80 },
  { cor: 'laranja', rotulo: 'Laranja', bonus: 0.2, minimo: 50 }, { cor: 'vermelho', rotulo: 'Vermelho', bonus: 0, minimo: 0 }];

test('resumoDiarias: faixas e quantas faltam', () => {
  const aulas = Array.from({ length: 10 }, (_, i) => ({ id: 'a' + i }));
  const st = (lista) => (id) => lista[Number(id.slice(1))] || '';
  let r = d.resumoDiarias(aulas, st(['E', 'E', 'E', 'E', 'E', 'E', 'E', 'N', 'N', 'N']), FAIXAS);
  assert.equal(r.percentual, 70);
  assert.equal(r.cor, 'laranja');
  assert.equal(r.bonus, 0.2);
  assert.deepEqual([r.proxima.cor, r.proxima.faltam], ['amarelo', 5]); // (0,8·10 − 7)/0,2 = 5
  r = d.resumoDiarias(aulas, st(['E', 'E', 'E', 'E', 'N', 'D']), FAIXAS);
  assert.equal(r.percentual, 80);
  assert.equal(r.dispensadas, 1);
  assert.equal(r.pendentes, 4);
  assert.equal(r.proxima, null, 'verde é impossível depois de um ❌');
  r = d.resumoDiarias(aulas, st([]), FAIXAS);
  assert.equal(r.percentual, null);
  assert.equal(r.cor, null);
});

test('Entregas diárias', async (t) => {
  for (const col of ['periodos', 'aulas', 'marcacoes']) {
    const s = await db().collection(col).get();
    await Promise.all(s.docs.map((x) => x.ref.delete()));
  }
  await db().collection('config').doc('geral').set({ diariaVerde: 100, diariaAmarelo: 80, diariaLaranja: 50 }, { merge: true });
  for (const a of [ana, bia, caio]) await db().collection('alunos').doc(a.email).set({ email: a.email, nome: a.nome, turma: a.turma, serie: a.serie });
  let periodos, aula1, aula2;

  await t.test('períodos: não se sobrepõem; aluno sem período vê nada', async () => {
    assert.equal(await d.alunoDiarias(ana), null);
    assert.match(await falha(d.profSalvarPeriodo(ana, { nome: 'x', inicio: dia(0), fim: dia(1) })), /Só o professor/);
    assert.match(await falha(d.profSalvarPeriodo(prof, { nome: 'P1', inicio: dia(5), fim: dia(1) })), /depois/);
    periodos = await d.profSalvarPeriodo(prof, { nome: 'Atual', inicio: dia(-10), fim: dia(10) });
    assert.match(await falha(d.profSalvarPeriodo(prof, { nome: 'Outro', inicio: dia(10), fim: dia(20) })), /sobrepõem.*Atual/);
    periodos = await d.profSalvarPeriodo(prof, { nome: 'Próximo', inicio: dia(11), fim: dia(30) });
    assert.deepEqual(periodos.map((p) => p.nome), ['Atual', 'Próximo']);
  });

  await t.test('aulas: precisam de período; marcações com bônus para o aluno', async () => {
    assert.match(await falha(d.profSalvarAula(prof, { turma, data: dia(-40) })), /não está em nenhum período/);
    let r = await d.profSalvarAula(prof, { turma, data: dia(-2), descricao: 'Workbook p. 10' });
    r = await d.profSalvarAula(prof, { turma, data: dia(-1) });
    assert.equal(r.periodo.nome, 'Atual');
    assert.deepEqual(r.alunos.map((a) => a.nome), ['Dia1 Teste', 'Dia2 Teste', 'Dia3 Teste']);
    [aula1, aula2] = r.aulas;
    assert.equal(aula1.descricao, 'Workbook p. 10');
    assert.match(await falha(d.profSalvarMarcacoes(prof, [{ aula_id: aula1.id, email: 'fora@escola.test', status: 'E' }])), /fora da turma/);
    assert.match(await falha(d.profSalvarMarcacoes(prof, [{ aula_id: aula1.id, email: ana.email, status: 'X' }])), /inválida/);
    await d.profSalvarMarcacoes(prof, [
      { aula_id: aula1.id, email: ana.email, status: 'N' }, { aula_id: aula1.id, email: ana.email, status: 'E' }, // a última vale
      { aula_id: aula2.id, email: ana.email, status: 'E' },
      { aula_id: aula1.id, email: bia.email, status: 'E' }, { aula_id: aula2.id, email: bia.email, status: 'N' },
      { aula_id: aula1.id, email: caio.email, status: 'D' },
    ]);
    r = await d.profDiariasDados(prof, turma, periodos[0].id);
    assert.equal(r.marcacoes[aula1.id + '|' + ana.email], 'E');
    const a = await d.alunoDiarias(ana);
    assert.equal(a.periodo.nome, 'Atual');
    assert.deepEqual([a.resumo.percentual, a.resumo.cor, a.resumo.bonus], [100, 'verde', 1]);
    assert.deepEqual(a.aulas.map((x) => x.status), ['E', 'E']);
    const b = await d.alunoDiarias(bia);
    assert.deepEqual([b.resumo.percentual, b.resumo.cor], [50, 'laranja']);
    assert.deepEqual([b.resumo.proxima.cor, b.resumo.proxima.faltam], ['amarelo', 3]);
    assert.equal((await d.alunoDiarias(caio)).resumo.cor, null, 'dispensado não conta');
    // Voltar para pendente apaga a marcação.
    await d.profSalvarMarcacoes(prof, [{ aula_id: aula1.id, email: caio.email, status: '' }]);
    assert.equal((await db().collection('marcacoes').doc(aula1.id + '~' + caio.email).get()).exists, false);
  });

  await t.test('faixas ajustáveis', async () => {
    assert.match(await falha(d.profSalvarFaixasDiarias(prof, 80, 90, 50)), /diminuir/);
    const f = await d.profSalvarFaixasDiarias(prof, 100, 70, 40);
    assert.deepEqual(f.map((x) => x.minimo), [100, 70, 40, 0]);
    assert.equal((await d.alunoDiarias(bia)).resumo.cor, 'laranja');
    await d.profSalvarFaixasDiarias(prof, 100, 80, 50);
  });

  await t.test('fechar o período bloqueia; reabrir libera; planilha traz tudo', async () => {
    await d.profFecharPeriodo(prof, periodos[0].id, true);
    assert.match(await falha(d.profSalvarMarcacoes(prof, [{ aula_id: aula1.id, email: bia.email, status: 'N' }])), /fechado/);
    assert.match(await falha(d.profSalvarAula(prof, { turma, data: dia(-3) })), /fechado/);
    assert.match(await falha(d.profExcluirAula(prof, aula1.id)), /fechado/);
    assert.match(await falha(d.profExcluirPeriodo(prof, periodos[0].id)), /Reabra/);
    assert.equal((await d.alunoDiarias(ana)).periodo.fechado, true);
    const p = await d.profPlanilhaDiarias(prof, periodos[0].id);
    const t9 = p.turmas.find((x) => x.turma === turma);
    assert.equal(t9.aulas.length, 2);
    assert.deepEqual(t9.alunos.map((a) => a.status), [['E', 'E'], ['E', 'N'], ['', '']]);
    assert.equal(t9.alunos[1].resumo.cor, 'laranja');
    await d.profFecharPeriodo(prof, periodos[0].id, false);
    await d.profSalvarMarcacoes(prof, [{ aula_id: aula2.id, email: bia.email, status: 'E' }]);
    assert.equal((await d.alunoDiarias(bia)).resumo.cor, 'verde');
  });

  await t.test('mudar a data da aula leva as marcações; excluir apaga as marcações', async () => {
    await d.profSalvarAula(prof, { id: aula1.id, turma, data: dia(-3), descricao: 'nova' });
    assert.equal((await db().collection('marcacoes').doc(aula1.id + '~' + ana.email).get()).data().data, dia(-3));
    const r = await d.profExcluirAula(prof, aula1.id, periodos[0].id);
    assert.equal(r.aulas.length, 1);
    assert.equal((await db().collection('marcacoes').where('aulaId', '==', aula1.id).get()).size, 0);
    const ps = await d.profExcluirPeriodo(prof, periodos[1].id);
    assert.equal(ps.length, 1);
  });

  t.after(async () => {
    // Não deixa a turma de teste aparecer nos outros testes.
    for (const a of [ana, bia, caio]) await db().collection('alunos').doc(a.email).delete();
  });
});
