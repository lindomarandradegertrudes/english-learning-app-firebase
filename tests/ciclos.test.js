/** Testes dos ciclos de jogos (Ciclos, parte 2): criar, casos liberados para a turma, prazo, nota, prorrogar, fechar/reabrir, relatórios. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as casos from '../api/_lib/casos.js';
import * as ci from '../api/_lib/ciclos.js';
import * as rel from '../api/_lib/relatorios.js';
import { calcularNiveis } from '../api/_lib/questionarios.js';
import { db } from '../api/_lib/base.js';

const prof = { email: 'professor@escola.test', professor: true };
const al = (n, nome, turma) => ({ email: `ci-${n}@escola.test`, professor: false, turma, serie: '6º', nome });
const [ana, bia, caio, duda] = [al(1, 'Ana Ciclo', '6ºC'), al(2, 'Bia Ciclo', '6ºC'), al(3, 'Caio Ciclo', '6ºC'), al(4, 'Duda Ciclo', '6ºE')];
const falha = async (p) => { try { await p; return ''; } catch (e) { return e.message; } };

const trava = (k) => ({ titulo: 'Lock ' + k, tipo: 'Grammar', etiquetas: [{ codigo: 'EF06LI01', foco: 'to be' }], dicas: ['d'], solucao: 'S',
  partes: [{ tipo: 'escolha', pergunta: 'P' + k, opcoes: ['a', 'b', 'c'], resposta: 0 }] });
const versao = (m, d) => ({ id: `${m}-d${d}`, missao: m, degrau: d, serie: '6º', mes: '2027-03', titulo: 'Case ' + m, numero: 1, evidencias: [], travas: [trava(1), trava(2)] });

/** Joga a 1ª jogada inteira pelo servidor (certo de primeira = 100; com 1 erro em cada = menos). */
async function jogar(a, casoId, erros) {
  const ab = await casos.alunoAbrirCaso(a, casoId);
  for (let i = 0; i < 2; i++) {
    for (let e = 0; e < (erros || 0); e++) await casos.alunoVerificar(a, ab.jogada.id, i, [1], '');
    await casos.alunoVerificar(a, ab.jogada.id, i, [0], '');
  }
  return ab.caso.id;
}
const notaDe = async (cicloId, a) => { const s = await db().collection('respostas').doc(cicloId + '~' + a.email).get(); return s.exists ? s.get('percentual') : null; };
/** Marca a conclusão da 1ª jogada numa data (para testar o prazo). */
const concluidoEm = (casoId, a, iso) => db().collection('jogadas').doc(`${casoId}~${a.email}~1`).update({ concluidoEm: new Date(iso + 'T15:00:00Z') });

test('Ciclos de jogos', async (t) => {
  for (const col of ['casos', 'jogadas', 'respostas', 'questionarios', 'alunos', 'ciclos', 'config']) {
    const s = await db().collection(col).get();
    await Promise.all(s.docs.map((d) => d.ref.delete()));
  }
  for (const a of [ana, bia, caio, duda]) await db().collection('alunos').doc(a.email).set({ email: a.email, nome: a.nome, turma: a.turma, serie: a.serie });
  await casos.profImportarCasos(prof, JSON.stringify([versao('p1', 1), versao('p1', 2), versao('p2', 1), versao('livre', 1),
    { ...versao('s7', 1), serie: '7º', id: 's7-d1' }]));
  await casos.profStatusMissao(prof, 'livre', 'aberto');
  const hoje = ci.hojeIso();
  let id;

  await t.test('validações e criação por turma', async () => {
    const base = { turmas: ['6ºC'], titulo: 'Jogos de março', mes: '2027-03', prazo: hoje, missoes: ['p1', 'p2'] };
    assert.match(await falha(ci.profSalvarCiclo(ana, base)), /Só o professor/);
    assert.match(await falha(ci.profSalvarCiclo(prof, { ...base, missoes: ['p1', 'p2', 'livre', 's7'] })), /1 a 3/);
    assert.match(await falha(ci.profSalvarCiclo(prof, { ...base, missoes: ['p1', 's7'] })), /mesma série/);
    assert.match(await falha(ci.profSalvarCiclo(prof, { ...base, turmas: ['7ºZ'] })), /Turma inválida/);
    assert.match(await falha(ci.profSalvarCiclo(prof, { ...base, prazo: '' })), /prazo/);
    const r = await ci.profSalvarCiclo(prof, base);
    assert.equal(r.ciclos.length, 1);
    id = r.ciclos[0].id;
    assert.deepEqual(r.ciclos[0].missoes.map((m) => m.titulo), ['Case p1', 'Case p2']);
  });

  await t.test('aluno: casos do ciclo aparecem mesmo em Rascunho, só para a turma; fora do ciclo segue o treino livre', async () => {
    const l = await casos.alunoListarCasos(ana);
    assert.equal(l.ciclos.length, 1);
    assert.deepEqual(l.ciclos[0].missoes.map((m) => m.id), ['p1-d1', 'p2-d1']);
    assert.deepEqual(l.casos.map((c) => c.id), ['livre-d1']);
    assert.equal(l.ciclos[0].nota, null);
    const outra = await casos.alunoListarCasos(duda);
    assert.equal(outra.ciclos.length, 0);
    assert.match(await falha(casos.alunoAbrirCaso(duda, 'p1-d1')), /não está disponível/);
  });

  await t.test('nota só quando conclui todos no prazo; parcial aparece para o aluno', async () => {
    await jogar(ana, 'p1-d1');
    assert.equal(await notaDe(id, ana), null, 'falta um caso: ainda sem nota');
    assert.equal((await casos.alunoListarCasos(ana)).ciclos[0].nota, 50, 'média parcial (o que falta vale 0)');
    await jogar(ana, 'p2-d1', 1);
    assert.equal(await notaDe(id, ana), 96, '(100 + 92) / 2: cada erro custa 4');
    assert.equal((await calcularNiveis()).niveis[ana.email].media, 96, 'entra no nível');
    assert.deepEqual((await db().collection('alunos').doc(ana.email).get()).get('resumoNivel'), { versao: 1, soma: 96, avaliacoes: 1 });
  });

  await t.test('depois do prazo vale 0; prorrogação conta; fechar grava quem fez parte; reabrir volta', async () => {
    const bp1 = await jogar(bia, 'p1-d1');
    const bp2 = await jogar(bia, 'p2-d1');
    await concluidoEm(bp2, bia, '2099-01-01'); // "depois do prazo"
    await ci.profProrrogarCiclo(prof, id, bia.email, hoje); // recalcula
    assert.equal(await notaDe(id, bia), null, 'concluiu um depois do prazo: incompleto');
    let r = await ci.profResultadosCiclo(prof, id);
    const linhaBia = () => r.linhas.find((x) => x.email === bia.email);
    assert.deepEqual(linhaBia().itens.map((i) => i.noPrazo), [true, false]);
    assert.equal(linhaBia().parcial, 50);
    r = await ci.profProrrogarCiclo(prof, id, bia.email, '2099-12-31');
    assert.equal(linhaBia().prorrogado, true);
    assert.equal(await notaDe(id, bia), 100);
    await jogar(caio, 'p1-d1', 2); // 2 erros em cada cadeado
    assert.equal(await notaDe(id, caio), null);
    await ci.profStatusCiclo(prof, id, 'fechado');
    assert.equal(await notaDe(id, caio), 42, 'fechado: (84 + 0) / 2');
    assert.equal((await casos.alunoListarCasos(ana)).ciclos.length, 0, 'ciclo fechado some para o aluno');
    assert.match(await falha(casos.alunoAbrirCaso(caio, 'p2-d1')), /não está disponível/, 'e o rascunho volta a ficar fechado');
    await ci.profStatusCiclo(prof, id, 'aberto');
    assert.equal(await notaDe(id, caio), null, 'reaberto: parcial volta a não valer');
    assert.equal(await notaDe(id, ana), 96);
    assert.ok(bp1);
  });

  await t.test('relatórios: o ciclo aparece como avaliação Jogos', async () => {
    const e = await rel.profEvolucaoAluno(prof, ana.email);
    assert.deepEqual(e.avaliacoes.map((a) => [a.tipo, a.titulo, a.percentual]), [['jogos', 'Jogos de março · 6ºC', 96]]);
    const g = await rel.profRelatorioGeral(prof);
    assert.deepEqual(g.turmas.find((x) => x.turma === '6ºC').evolucao, [{ mes: '2027-03', media: 98 }]);
  });

  await t.test('editar recalcula; excluir apaga as notas', async () => {
    await ci.profSalvarCiclo(prof, { id, titulo: 'Jogos', mes: '2027-03', prazo: hoje, missoes: ['p1'] });
    assert.equal(await notaDe(id, caio), 84, 'agora só p1: completo');
    assert.match(await falha(ci.profSalvarCiclo(prof, { id, titulo: 'X', mes: '2027-03', prazo: hoje, missoes: ['s7'] })), /6º ano/);
    const r = await ci.profExcluirCiclo(prof, id);
    assert.equal(r.ciclos.length, 0);
    assert.equal(await notaDe(id, ana), null);
  });

  t.after(async () => {
    for (const col of ['casos', 'jogadas', 'respostas', 'alunos', 'ciclos']) {
      const s = await db().collection(col).get();
      await Promise.all(s.docs.map((d) => d.ref.delete()));
    }
  });
});
