/** Testes da parte 3a: dificuldades, "Meu reforço" e reforço no ciclo. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as casos from '../api/_lib/casos.js';
import * as ci from '../api/_lib/ciclos.js';
import * as rf from '../api/_lib/reforco.js';
import { perfilDoAluno } from '../api/_lib/dificuldades.js';
import { db } from '../api/_lib/base.js';

const prof = { email: 'professor@escola.test', professor: true };
const al = (n, nome) => ({ email: `rf-${n}@escola.test`, professor: false, turma: '7ºR', serie: '7º', nome });
const [ana, bia] = [al(1, 'Ana Reforço'), al(2, 'Bia Reforço')];
const falha = async (p) => { try { await p; return ''; } catch (e) { return e.message; } };

const trava = (k, codigo, foco) => ({ titulo: 'Lock ' + k, tipo: 'Grammar', etiquetas: [{ codigo, foco }], dicas: ['d'], solucao: 'S',
  partes: [{ tipo: 'escolha', pergunta: 'P' + k, opcoes: ['a', 'b', 'c'], resposta: 0 }] });
const past = (k) => trava(k, 'EF07LI15', 'simple past');
const can = (k) => trava(k, 'EF07LI20', 'can/could');
const caso = (id, mes, travas) => ({ id, serie: '7º', mes, titulo: 'Case ' + id, numero: 1, evidencias: [], travas });

/** Joga a 1ª jogada inteira: erra 3 vezes (revela, 0 pontos) nos cadeados marcados, acerta os outros. */
async function jogar(a, casoId, errar) {
  const ab = await casos.alunoAbrirCaso(a, casoId);
  for (let i = 0; i < ab.caso.dados.travas.length; i++) {
    if (errar && errar(i)) { for (let e = 0; e < 3; e++) await casos.alunoVerificar(a, ab.jogada.id, i, [1], ''); } else await casos.alunoVerificar(a, ab.jogada.id, i, [0], '');
  }
  return ab;
}
const terminar = (a, id) => db().collection('jogadas').doc(`${id}~${a.email}~1`).set({ id: `${id}~${a.email}~1`, casoId: id, email: a.email, numero: 1, status: 'concluido', pontos: 80, estadoJson: JSON.stringify({ atual: 4, travas: [] }) });

test('Meu reforço e reforço no ciclo', async (t) => {
  for (const col of ['casos', 'jogadas', 'respostas', 'questionarios', 'alunos', 'ciclos', 'exercicios', 'fichasLidas']) {
    const s = await db().collection(col).get();
    await Promise.all(s.docs.map((d) => d.ref.delete()));
  }
  for (const a of [ana, bia]) await db().collection('alunos').doc(a.email).set({ email: a.email, nome: a.nome, turma: a.turma, serie: a.serie });
  await casos.profImportarCasos(prof, JSON.stringify([
    caso('rf-a', '2027-02', [past(1), past(2), past(3), past(4), can(5), can(6)]),
    caso('rf-b', '2027-03', [past(1), past(2), past(3), past(4)]),
    caso('rf-c', '2027-06', [can(1), can(2)]),
  ]));
  for (const m of ['rf-a', 'rf-b']) await casos.profStatusMissao(prof, m, 'aberto');

  await t.test('sem dados: o Meu reforço não aparece e não monta treino', async () => {
    assert.equal((await rf.alunoMeuReforco(ana)).disponivel, false);
    assert.match(await falha(rf.alunoNovoReforco(ana)), /Ainda não há dados/);
    assert.match(await falha(rf.alunoNovoReforco(prof)), /cada aluno/);
  });

  await t.test('dificuldade: abaixo de 60% com 3 itens ou mais (cadeados revelados valem 0)', async () => {
    await jogar(ana, 'rf-a', (i) => i < 4);
    const p = await perfilDoAluno(ana.email, '7º');
    assert.deepEqual(p.map((x) => [x.id, x.pct, x.n, x.dificuldade]), [['7-past', 0, 4, true], ['7-can', 100, 2, false]]);
    const m = await rf.alunoMeuReforco(ana);
    assert.deepEqual([m.disponivel, m.alvos.map((a) => a.nome), m.atual], [true, ['Simple past'], null], 'habilidade com 100% não é alvo');
  });

  let t1;
  await t.test('treino: 4 cadeados da habilidade mais fraca, ficha obrigatória, só do aluno, fora das listas', async () => {
    const r = await rf.alunoNovoReforco(ana);
    t1 = r.id;
    assert.match(r.url, /caso\.html\?caso=reforco-/);
    assert.equal((await rf.alunoNovoReforco(ana)).id, t1, 'não terminou: o mesmo treino');
    const a = await casos.alunoAbrirCaso(ana, t1);
    assert.equal(a.caso.dados.travas.length, 4);
    assert.deepEqual([a.estudo.obrigatoria, a.estudo.fichas.map((f) => f.id)], [true, ['7-past']]);
    assert.equal((await rf.alunoMeuReforco(ana)).atual, r.url);
    assert.match(await falha(casos.alunoAbrirCaso(bia, t1)), /outro aluno/);
    assert.match(await falha(casos.alunoNovaJogada(ana, t1)), /NEW TRAINING/);
    assert.equal((await casos.profListarCasos(prof)).some((c) => c.id === t1), false);
    assert.equal((await casos.alunoListarCasos(ana)).casos.some((c) => c.id === t1), false);
  });

  await t.test('próximo treino evita os cadeados do anterior; ficha lida fica opcional', async () => {
    await terminar(ana, t1);
    const r2 = await rf.alunoNovoReforco(ana);
    assert.notEqual(r2.id, t1);
    const [d1, d2] = await Promise.all([t1, r2.id].map(async (id) => JSON.parse((await db().collection('casos').doc(id).get()).get('dadosJson')).reforco));
    assert.equal(d2.numero, 2);
    assert.equal(d1.origens.filter((o) => d2.origens.includes(o)).length, 0, 'banco de 8 cadeados de past: nenhum repetido');
    await db().collection('fichasLidas').doc(ana.email).set({ ids: ['7-past'] });
    assert.equal((await casos.alunoAbrirCaso(ana, r2.id)).estudo.obrigatoria, false);
    assert.equal((await rf.alunoMeuReforco(ana)).feitos, 1);
  });

  let cid;
  await t.test('reforço no ciclo: escolhido uma vez pelas habilidades mais fracas, fora do ciclo e até o mês do ciclo', async () => {
    const r = await ci.profSalvarCiclo(prof, { turmas: ['7ºR'], titulo: 'Junho', mes: '2027-06', prazo: '2099-12-31', missoes: ['rf-c'], reforco: 1 });
    cid = r.ciclos[0].id;
    assert.equal(r.ciclos[0].reforco, 1);
    const l = await casos.alunoListarCasos(ana);
    assert.deepEqual(l.ciclos[0].missoes.map((m) => [m.missao, m.reforco]), [['rf-c', false], ['rf-b', true]], 'rf-a já feito; rf-b treina past');
    assert.equal(l.casos.some((c) => c.missao === 'rf-b'), false, 'o reforço sai do treino livre');
    const doc = (await db().collection('ciclos').doc(cid).get()).data();
    assert.deepEqual(doc.reforcos, [{ email: ana.email, missoes: ['rf-b'] }]);
    await casos.alunoListarCasos(ana);
    assert.equal((await db().collection('ciclos').doc(cid).get()).data().reforcos.length, 1, 'não escolhe de novo');
  });

  await t.test('nota: o reforço entra na média; quem ainda não tem reforço escolhido não fecha o ciclo sozinho', async () => {
    await jogar(ana, 'rf-c');
    assert.equal((await db().collection('respostas').doc(cid + '~' + ana.email).get()).exists, false, 'falta o reforço');
    await jogar(ana, 'rf-b', (i) => i === 0);
    assert.equal((await db().collection('respostas').doc(cid + '~' + ana.email).get()).get('percentual'), 87.5, '(100 + 75) / 2');
    const res = await ci.profResultadosCiclo(prof, cid);
    const linha = (e) => res.linhas.find((x) => x.email === e);
    assert.deepEqual([linha(ana.email).semReforco, linha(bia.email).semReforco], [false, true]);
    assert.deepEqual(linha(ana.email).itens.map((i) => [i.missao, i.reforco, i.pontos]), [['rf-c', false, 100], ['rf-b', true, 75]]);
    await ci.profSalvarCiclo(prof, { id: cid, titulo: 'Junho', mes: '2027-06', prazo: '2099-12-31', missoes: ['rf-c'], reforco: 2 });
    assert.deepEqual((await db().collection('ciclos').doc(cid).get()).data().reforcos, [], 'mudou a quantidade: escolha nova');
  });

  t.after(async () => {
    for (const col of ['casos', 'jogadas', 'respostas', 'alunos', 'ciclos', 'fichasLidas']) {
      const s = await db().collection(col).get();
      await Promise.all(s.docs.map((d) => d.ref.delete()));
    }
  });
});
