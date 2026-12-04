/** Testes dos treinos da recuperação (5d-2b): ficha + 4 cadeados por habilidade, 70 pontos, 2 tentativas, só liberada. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as tdas from '../api/_lib/tdas.js';
import * as quest from '../api/_lib/questionarios.js';
import * as rec from '../api/_lib/recuperacoes.js';
import * as casos from '../api/_lib/casos.js';
import * as fichas from '../api/_lib/fichas.js';
import * as tr from '../api/_lib/treinos-rec.js';
import { corrigirTrava_ } from '../api/_lib/regras.js';
import { db } from '../api/_lib/base.js';

const prof = { email: 'professor@escola.test', professor: true };
const turma = '7ºT';
const al = (n, nome) => ({ email: `tr-${n}@escola.test`, professor: false, turma, serie: '7º', nome });
const [ana, teste] = [al(1, 'Ana Treino'), al(2, 'Aluno Teste Treino')];
const ID = 'tr-tda';
const falha = async (p) => { try { await p; return ''; } catch (e) { return e.message; } };
const RUB = (c) => ({ criterio: c, n4: 'ótimo', n3: 'bom', n2: 'regular', n1: 'insuficiente' });
const recDe = async (a) => (await db().collection('recuperacoes').doc(quest.idResposta(ID, a.email)).get()).data();
const casoDe = (url) => decodeURIComponent(url.split('caso=')[1]);

const trava = (k, codigo, foco) => ({
  titulo: 'Lock ' + k, tipo: 'Grammar', etiquetas: [{ codigo, foco }], dicas: ['d1'], solucao: 'S' + k,
  partes: [{ tipo: 'escolha', pergunta: 'P' + k, opcoes: ['a', 'b', 'c'], resposta: 0 }],
});

/** Termina a jogada do treino com estes pontos (como se o aluno tivesse jogado). */
async function terminar(a, casoId, pontos) {
  await db().collection('jogadas').doc(`${casoId}~${a.email}~1`).set({ id: `${casoId}~${a.email}~1`, casoId, email: a.email, numero: 1, status: 'concluido', pontos });
}

test('Treinos da recuperação', async (t) => {
  for (const col of ['questionarios', 'respostas', 'entregas', 'recuperacoes', 'pacotesRec', 'casos', 'jogadas', 'exercicios', 'fichasLidas']) {
    const s = await db().collection(col).get();
    await Promise.all(s.docs.map((d) => d.ref.delete()));
  }
  for (const a of [ana, teste]) await db().collection('alunos').doc(a.email).set({ email: a.email, nome: a.nome, turma: a.turma, serie: a.serie });
  await quest.profImportarQuestionarios(prof, JSON.stringify({ serie: '7º', mes: '2027-05',
    tdas: [{ id: ID, titulo: 'Last weekend', situacao: 's', produto: 'p', habilidades: ['7-past', '7-can'], rubrica: [RUB('Language'), RUB('Content')] }] }));
  await quest.profAbrirQuestionarioTurmas(prof, ID, [turma], 0);
  for (const a of [ana, teste]) {
    await tdas.alunoEnviarTda(a, ID, { titulo: 'T', texto: '<p>Last weekend I went to the beach with my family.</p>' });
    await tdas.profCorrigirTda(prof, ID, a.email, [2, 2], 'ok');
  }
  await rec.profIndicarRecuperacao(prof, ID, [ana.email, teste.email]);

  await t.test('exercício gerado vira cadeado que o motor corrige', () => {
    const c = tr.travaDoExercicio({ hab: '7-past', tipo: 'completar', frase: 'I ___ home.', opcoes: ['go', 'went'], certa: 1, dica: 'passado', foco: 'go → went' });
    assert.equal(corrigirTrava_(c, [[c.partes[0].blocos.indexOf('went')]]).certo, true);
    assert.equal(corrigirTrava_(c, [[c.partes[0].blocos.indexOf('go')]]).certo, false);
    const l = tr.travaDoExercicio({ hab: '7-past', tipo: 'leitura', texto: 'Leo slept.', pergunta: 'What?', opcoes: ['slept', 'ran', 'ate'], certa: 0 });
    assert.equal(corrigirTrava_(l, [null, l.partes[1].opcoes.indexOf('slept')]).certo, true);
  });

  await t.test('sem material: o painel avisa e o treino pede para avisar o professor; só liberada', async () => {
    const r = await tdas.profResultadosTda(prof, ID);
    assert.deepEqual(r.recuperacao.material.map((m) => [m.id, m.ficha, m.banco, m.ok]), [['7-past', true, 0, false], ['7-can', true, 0, false]]);
    assert.match(await falha(tr.alunoRecuperacaoProximo(ana, ID)), /não está liberada/);
    await rec.profLiberarRecuperacao(prof, ID, [ana.email, teste.email]);
    assert.match(await falha(tr.alunoRecuperacaoProximo(ana, ID)), /Simple past.*Avise o professor/);
  });

  let c1;
  await t.test('banco = cadeados dos casos + exercícios liberados; abre o treino com a ficha obrigatória', async () => {
    await casos.profImportarCasos(prof, JSON.stringify([{ id: 'tr-caso', serie: '7º', mes: '2027-02', titulo: 'A', evidencias: [], numero: 1,
      travas: [trava(1, 'EF07LI15', 'simple past'), trava(2, 'EF07LI15', 'simple past'), trava(3, 'EF07LI15', 'simple past'), trava(4, 'EF07LI15', 'simple past'), trava(5, 'EF07LI20', 'can/could')] }]));
    await fichas.profImportarMaterialHabilidade(prof, JSON.stringify({ tipo: 'material', habilidade: '7-can',
      itens: [{ tipo: 'completar', frase: 'I ___ swim.', opcoes: ['can', 'cans'], certa: 'can', foco: 'can' }] }));
    await fichas.profLiberarMaterialHabilidade(prof, '7-can', true);
    const m = (await tdas.profResultadosTda(prof, ID)).recuperacao.material;
    assert.deepEqual(m.map((x) => [x.banco, x.ok]), [[4, true], [2, true]]);

    const p = await tr.alunoRecuperacaoProximo(ana, ID);
    c1 = casoDe(p.url);
    assert.match(c1, /^rec-/);
    assert.equal(casoDe((await tr.alunoRecuperacaoProximo(ana, ID)).url), c1, 'em andamento: o mesmo treino');
    const a = await casos.alunoAbrirCaso(ana, c1);
    assert.equal(a.caso.dados.travas.length, 4);
    assert.deepEqual([a.estudo.obrigatoria, a.estudo.fichas[0].id, a.recuperacao.minimo, a.appUrl], [true, '7-past', 70, './tda.html?id=tr-tda']);
    assert.match(await falha(casos.alunoAbrirCaso(teste, c1)), /outro aluno/);
    assert.match(await falha(casos.alunoNovaJogada(ana, c1)), /montada sozinha/);
    assert.match(await falha(rec.alunoRecAvaliacao(ana, ID, false)), /Termine os treinos/);
    // O treino não aparece nas listas de casos.
    assert.equal((await casos.profListarCasos(prof)).some((c) => c.id === c1), false);
    assert.equal((await casos.alunoListarCasos(prof)).casos.some((c) => c.id === c1), false);
  });

  await t.test('abaixo de 70: 2ª tentativa com cadeados novos; abaixo de novo segue com ⚠️; depois a próxima habilidade', async () => {
    await terminar(ana, c1, 50);
    const c2 = casoDe((await tr.alunoRecuperacaoProximo(ana, ID)).url);
    assert.notEqual(c2, c1);
    const a2 = await casos.alunoAbrirCaso(ana, c2);
    assert.match(a2.caso.titulo, /2nd try/);
    assert.equal(a2.estudo.obrigatoria, true, 'ficha ainda não lida');
    await fichas.alunoMarcarFichasLidas(ana, ['7-past']);
    assert.equal((await casos.alunoAbrirCaso(ana, c2)).estudo.obrigatoria, false, '2ª tentativa com a ficha lida: opcional');
    await terminar(ana, c2, 60);
    const c3 = casoDe((await tr.alunoRecuperacaoProximo(ana, ID)).url);
    assert.equal((await casos.alunoAbrirCaso(ana, c3)).estudo.fichas[0].id, '7-can');
    await terminar(ana, c3, 90);
    const fim = await tr.alunoRecuperacaoProximo(ana, ID);
    assert.deepEqual(fim, { fim: true, atividades: null }, 'sem pacote ainda');
    const r = await tdas.profResultadosTda(prof, ID);
    const linha = r.alunos.find((x) => x.email === ana.email).recuperacao;
    assert.equal(linha.treinosTexto, 'Simple past ⚠️ 60 · Can / could ✅ 90');
    assert.equal(linha.treinos.concluidos, true);
    assert.ok((await recDe(ana)).treinosConcluidosEm);
    const aluno = await tdas.alunoAbrirTda(ana, ID);
    assert.equal(aluno.recuperacao.treinos.concluidos, true);
    assert.match(await falha(rec.alunoRecAvaliacao(ana, ID, false)), /preparando/, 'treinos feitos: passa para as atividades');
  });

  await t.test('encerrada: o treino para; zerar (aluno teste) apaga os treinos; excluir a TDA também', async () => {
    const ct = casoDe((await tr.alunoRecuperacaoProximo(teste, ID)).url);
    const a = await casos.alunoAbrirCaso(teste, ct);
    await rec.profEncerrarRecuperacao(prof, ID, [teste.email]);
    assert.match(await falha(casos.alunoVerificar(teste, a.jogada.id, 0, [0], '')), /não está liberada/);
    assert.match(await falha(casos.alunoAbrirCaso(teste, ct)), /não está liberada/);
    await rec.profZerarRecuperacao(prof, ID, teste.email);
    assert.equal((await db().collection('casos').doc(ct).get()).exists, false);
    assert.equal((await db().collection('jogadas').where('casoId', '==', ct).get()).size, 0);
    await quest.profExcluirQuestionario(prof, ID);
    assert.equal((await db().collection('casos').where('recTda', '==', ID).get()).size, 0);
  });

  t.after(async () => {
    for (const a of [ana, teste]) await db().collection('alunos').doc(a.email).delete();
    for (const col of ['casos', 'jogadas', 'exercicios', 'fichasLidas']) {
      const s = await db().collection(col).get();
      await Promise.all(s.docs.map((d) => d.ref.delete()));
    }
  });
});
