/** Testes das missões com degraus (Ciclos, parte 1): versão do aluno, degrau sobe/desce, painel e resultados por missão. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as casos from '../api/_lib/casos.js';
import * as quest from '../api/_lib/questionarios.js';
import { degrauDoAluno, degrauInicial } from '../api/_lib/degraus.js';
import { db } from '../api/_lib/base.js';

const prof = { email: 'professor@escola.test', professor: true };
const al = (n, nome) => ({ email: `dg-${n}@escola.test`, professor: false, turma: '8ºD', serie: '8º', nome });
const [ana, bia] = [al(1, 'Ana Degrau'), al(2, 'Bia Degrau')];
const falha = async (p) => { try { await p; return ''; } catch (e) { return e.message; } };

const trava = (k) => ({
  titulo: 'Lock ' + k, tipo: 'Grammar', etiquetas: [{ codigo: 'EF08LI05', foco: 'going to' }], dicas: ['d'], solucao: 'S',
  partes: [{ tipo: 'escolha', pergunta: 'P' + k, opcoes: ['a', 'b', 'c'], resposta: 0 }],
});
const versao = (missao, d, mes, n) => ({ id: `${missao}-d${d}`, missao, degrau: d, serie: '8º', mes, titulo: 'Case ' + missao, numero: n, evidencias: [],
  travas: Array.from({ length: d + 1 }, (_, i) => trava(i + 1)) });
const ms = (m) => [1, 2, 3].map((d) => versao(m, d, '2027-0' + m.slice(-1), Number(m.slice(-1))));

/** Conclui a 1ª jogada do aluno nesse caso com estes pontos, em ordem (cada uma um minuto depois). */
let relogio = Date.UTC(2027, 2, 1);
async function concluir(a, casoId, pontos) {
  relogio += 60000;
  await db().collection('jogadas').doc(`${casoId}~${a.email}~1`).set({ id: `${casoId}~${a.email}~1`, casoId, email: a.email, numero: 1, status: 'concluido', pontos, total: 100,
    estadoJson: JSON.stringify({ atual: 0, travas: [] }), concluidoEm: new Date(relogio) });
}

test('Missões com degraus', async (t) => {
  for (const col of ['casos', 'jogadas', 'respostas', 'questionarios', 'alunos', 'config']) {
    const s = await db().collection(col).get();
    await Promise.all(s.docs.map((d) => d.ref.delete()));
  }
  for (const a of [ana, bia]) await db().collection('alunos').doc(a.email).set({ email: a.email, nome: a.nome, turma: a.turma, serie: a.serie });

  await t.test('a lista do aluno limita as séries e mantém os casos antigos já jogados', async () => {
    const col = db().collection('casos');
    const docs = [
      { id: 'lista-8', serie: '8º', status: 'aberto', missao: 'lista-8', degrau: 1 },
      { id: 'lista-base', serie: 'todas', status: 'aberto', missao: 'lista-base', degrau: 1 },
      { id: 'lista-historico', serie: '7º', status: 'aberto', missao: 'lista-historico', degrau: 1 },
      { id: 'lista-fora', serie: '7º', status: 'aberto', missao: 'lista-fora', degrau: 1 },
    ];
    await Promise.all(docs.map((d) => col.doc(d.id).set(d)));
    const lista = await casos.casosDaListaDoAluno('8º', [{ casoId: 'lista-historico' }]);
    assert.deepEqual(lista.map((c) => c.id).sort(), ['lista-8', 'lista-base', 'lista-historico']);
    await Promise.all(docs.map((d) => col.doc(d.id).delete()));
  });

  await t.test('regra do degrau: começa pelo nível; sobe com 80+ em 2 seguidas; desce com menos de 40', () => {
    assert.deepEqual(['', 'Iniciante', 'Básico', 'Intermediário', 'Avançado'].map(degrauInicial), [1, 1, 2, 2, 3]);
    const cd = new Set(['a', 'b', 'c', 'd']);
    const j = (casoId, pontos, t0) => ({ casoId, numero: 1, status: 'concluido', pontos, concluidoEm: new Date(t0) });
    assert.equal(degrauDoAluno('', [j('a', 90, 1), j('b', 85, 2)], cd), 2);
    assert.equal(degrauDoAluno('', [j('a', 90, 1), j('b', 50, 2), j('c', 85, 3)], cd), 1, 'precisa ser seguido');
    assert.equal(degrauDoAluno('Avançado', [j('a', 30, 1)], cd), 2);
    assert.equal(degrauDoAluno('Avançado', [j('x', 10, 1)], cd), 3, 'caso sem degrau não conta');
  });

  await t.test('painel: uma situação para a missão inteira; o aluno vê só a versão do degrau dele', async () => {
    await casos.profImportarCasos(prof, JSON.stringify([...ms('m1'), ...ms('m2'), ...ms('m3')]));
    const lista = await casos.profListarCasos(prof);
    assert.deepEqual(lista.filter((c) => c.missao === 'm1').map((c) => c.degrau), [1, 2, 3]);
    await casos.profStatusMissao(prof, 'm1', 'aberto');
    await casos.profStatusMissao(prof, 'm2', 'aberto');
    await casos.profStatusMissao(prof, 'm3', 'aberto');
    const l = await casos.alunoListarCasos(ana);
    assert.equal(l.degrau, 1, 'sem nível: ★');
    assert.deepEqual(l.casos.map((c) => c.id).sort(), ['m1-d1', 'm2-d1', 'm3-d1']);
    // Com nível Avançado (questionário 100%), começa no ★★★.
    await quest.profImportarQuestionarios(prof, JSON.stringify([{ id: 'dg-q', tipo: 'diagnostico', serie: '8º', mes: '2027-02', titulo: 'D',
      questoes: [{ enunciado: 'x', alternativas: ['a', 'b'], correta: 0 }] }]));
    await quest.profLancarRespostas(prof, 'dg-q', [{ email: bia.email, valor: 'a' }]);
    assert.deepEqual((await casos.alunoListarCasos(bia)).casos.map((c) => c.degrau), [3, 3, 3]);
  });

  await t.test('abrir outra versão pelo link leva à versão do aluno; quem começou continua nela', async () => {
    const a = await casos.alunoAbrirCaso(ana, 'm1-d3');
    assert.equal(a.caso.id, 'm1-d1');
    assert.equal(a.jogada.id, 'm1-d1~' + ana.email + '~1');
    // O professor abre qualquer versão (testar cada degrau).
    assert.equal((await casos.alunoAbrirCaso(prof, 'm1-d3')).caso.id, 'm1-d3');
  });

  await t.test('80+ em 2 seguidas: o próximo caso vem ★★; o já começado continua ★', async () => {
    await concluir(ana, 'm1-d1', 90);
    await concluir(ana, 'm2-d1', 85);
    const l = await casos.alunoListarCasos(ana);
    assert.equal(l.degrau, 2);
    assert.deepEqual(l.casos.map((c) => [c.missao, c.degrau]), [['m3', 2], ['m2', 1], ['m1', 1]]);
    await casos.profStatusMissao(prof, 'm3', 'rascunho');
    assert.equal((await casos.alunoListarCasos(ana)).casos.length, 2, 'missão fechada some');
    assert.match(await falha(casos.alunoAbrirCaso(ana, 'm3-d2')), /não está disponível/);
    await casos.profStatusMissao(prof, 'm3', 'aberto');
  });

  await t.test('resultados juntam as versões, com degrau atual e degrau jogado; zerar apaga em todas', async () => {
    await concluir(bia, 'm1-d3', 70);
    const r = await casos.profResultadosCaso(prof, 'm1-d2', '');
    assert.equal(r.temDegrau, true);
    assert.deepEqual(r.versoes.map((v) => [v.degrau, v.jogaram, v.cadeados.length]), [[1, 1, 2], [2, 0, 3], [3, 1, 4]]);
    const linha = (e) => r.linhas.find((x) => x.email === e);
    assert.deepEqual([linha(ana.email).degrau, linha(ana.email).degrauAtual, linha(ana.email).pontos], [1, 2, 90]);
    assert.deepEqual([linha(bia.email).degrau, linha(bia.email).degrauAtual], [3, 3]);
    assert.equal(r.resumo.concluiram, 2);
    const z = await casos.profZerarJogadas(prof, 'm1-d1', bia.email, '8ºD');
    assert.equal(z.linhas.find((x) => x.email === bia.email).situacao, 'nao');
  });

  await t.test('caso antigo sem missão/degrau ganha os campos na lista; excluir missão apaga as versões', async () => {
    await db().collection('casos').doc('velho').set({ id: 'velho', serie: '8º', mes: '2026-10', titulo: 'Old', status: 'aberto', numero: '', travas: 2,
      dadosJson: JSON.stringify({ ...versao('x', 1, '2026-10', 9), id: 'velho', missao: undefined, degrau: undefined }) });
    const l = await casos.profStatusCaso(prof, 'm1-d1', 'aberto');
    assert.deepEqual(['missao', 'degrau'].map((k) => l.find((c) => c.id === 'velho')[k]), ['velho', 0]);
    assert.equal((await db().collection('casos').doc('velho').get()).get('missao'), 'velho');
    const sem = await casos.alunoListarCasos(ana);
    assert.equal(sem.casos.find((c) => c.id === 'velho').degrau, 0);
    const depois = await casos.profExcluirMissao(prof, 'm2');
    assert.equal(depois.some((c) => c.missao === 'm2'), false);
    assert.match(await falha(casos.profStatusMissao(ana, 'm1', 'aberto')), /Só o professor/);
  });

  t.after(async () => {
    for (const col of ['casos', 'jogadas', 'respostas', 'questionarios', 'alunos']) {
      const s = await db().collection(col).get();
      await Promise.all(s.docs.map((d) => d.ref.delete()));
    }
  });
});
