/** Testes da recuperação da TDA (2ª chance, 10 atividades): indicar, liberar, pacote, responder, nota, encerrar, reabrir, zerar. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as tdas from '../api/_lib/tdas.js';
import * as rw from '../api/_lib/reescritas.js';
import * as quest from '../api/_lib/questionarios.js';
import * as rec from '../api/_lib/recuperacoes.js';
import { db } from '../api/_lib/base.js';

const prof = { email: 'professor@escola.test', professor: true };
const turma = '7ºR';
const al = (n, nome) => ({ email: `rc-${n}@escola.test`, professor: false, turma, serie: '7º', nome });
const [ana, bia, caio, davi, teste] = [al(1, 'Ana Rec'), al(2, 'Bia Rec'), al(3, 'Caio Rec'), al(4, 'Davi Rec'), al(5, 'Aluno Teste Rec')];
const todos = [ana, bia, caio, davi, teste];
const ID = 'rc-tda';
const falha = async (p) => { try { await p; return ''; } catch (e) { return e.message; } };
const RUB = (c) => ({ criterio: c, n4: 'ótimo', n3: 'bom', n2: 'regular', n1: 'insuficiente' });
const nota = async (a) => (await db().collection('respostas').doc(quest.idResposta(ID, a.email)).get()).data();
const recDe = async (a) => (await db().collection('recuperacoes').doc(quest.idResposta(ID, a.email)).get()).data();

const item = (k, hab) => ({ tipo: k % 3 === 0 ? 'completar' : k % 3 === 1 ? 'leitura' : 'erro', habilidade: hab, texto: `Situation ${k}.`,
  pergunta: `Question ${k}?`, frase: `I ___ it ${k}.`, opcoes: [`right ${k}`, `wrong a${k}`, `wrong b${k}`, `wrong c${k}`], certa: 0, por_que: `Porque ${k}.` });
const pacote = (n) => '```json\n' + JSON.stringify({ tipo: 'recuperacao', itens: Array.from({ length: n }, (_, k) => item(k, k % 2 ? '7-past' : '7-pasttobe')) }) + '\n```';

/** Os treinos (5d-2b, testados em treinos-rec.test.js) dados como feitos: 80 pontos em cada habilidade. */
async function treinosFeitos(a) {
  const treinos = {};
  for (const h of ['7-pasttobe', '7-past']) {
    const id = `rt-${h}-${a.email.split('@')[0]}`;
    treinos[h] = [id];
    await db().collection('jogadas').doc(`${id}~${a.email}~1`).set({ id: `${id}~${a.email}~1`, casoId: id, email: a.email, numero: 1, status: 'concluido', pontos: 80 });
  }
  await db().collection('recuperacoes').doc(quest.idResposta(ID, a.email)).update({ treinos });
}

/** Responde as questões: acerta as "right", erra as outras, até "quantas". */
async function responder(a, acertar, quantas) {
  let v = await rec.alunoRecAvaliacao(a, ID, true);
  for (let i = 0; i < quantas && v.questao; i++) {
    const certa = v.questao.opcoes.findIndex((o) => o.startsWith('right'));
    v = await rec.alunoRecResponder(a, ID, v.questao.numero, i < acertar ? certa : (certa + 1) % 4, { vezes: 1, segundos: 9 });
  }
  return v;
}

test('Recuperação da TDA', async (t) => {
  for (const col of ['questionarios', 'respostas', 'entregas', 'reescritas', 'recuperacoes', 'pacotesRec']) {
    const s = await db().collection(col).get();
    await Promise.all(s.docs.map((d) => d.ref.delete()));
  }
  for (const a of todos) await db().collection('alunos').doc(a.email).set({ email: a.email, nome: a.nome, turma: a.turma, serie: a.serie });
  await quest.profImportarQuestionarios(prof, JSON.stringify({ serie: '7º', mes: '2027-05',
    tdas: [{ id: ID, titulo: 'Last weekend', situacao: 's', produto: 'p', habilidades: ['7-pasttobe', '7-past'], rubrica: [RUB('Language'), RUB('Content')] }] }));
  await quest.profAbrirQuestionarioTurmas(prof, ID, [turma], 0);
  for (const a of todos) await tdas.alunoEnviarTda(a, ID, { titulo: 'T', texto: '<p>Last weekend I went to the beach with my family.</p>' });
  await tdas.profCorrigirTda(prof, ID, ana.email, [2, 2], 'ok');   // 50%
  await tdas.profCorrigirTda(prof, ID, bia.email, [4, 4], 'ótimo'); // 100%
  await tdas.profCorrigirTda(prof, ID, caio.email, [3, 3], 'ok');  // 75%
  await tdas.profCorrigirTda(prof, ID, teste.email, [1, 1], 'ok'); // 25%

  await t.test('indicar: só quem tem nota < 10 e correção; reescrita enviada precisa estar corrigida', async () => {
    assert.match(await falha(rec.profIndicarRecuperacao(prof, ID, [bia.email])), /já tem nota 10/);
    assert.match(await falha(rec.profIndicarRecuperacao(prof, ID, [davi.email])), /ainda não tem correção/);
    assert.match(await falha(rec.profIndicarRecuperacao(prof, ID, [])), /pelo menos um aluno/);
    await rw.profAbrirReescritaTurmas(prof, ID, [turma], 30);
    await rw.alunoEnviarReescrita(caio, ID, { titulo: 'T', texto: '<p>Last weekend I went to the beach.</p>' });
    assert.match(await falha(rec.profIndicarRecuperacao(prof, ID, [caio.email])), /corrija a reescrita/);
    await rw.profCorrigirReescrita(prof, ID, caio.email, [3, 4], 'melhor'); // 87,5%
    const r = await rec.profIndicarRecuperacao(prof, ID, [ana.email, caio.email, teste.email]);
    const linha = r.alunos.find((x) => x.email === ana.email);
    assert.deepEqual([!!linha.recuperacao, linha.recuperacao.liberada], [true, false]);
    assert.equal(r.recuperacao.pacote, null);
  });

  await t.test('aluno indicado: não liberado não começa; sem pacote espera', async () => {
    const a = await tdas.alunoAbrirTda(ana, ID);
    assert.deepEqual([a.recuperacao.liberada, a.recuperacao.temPacote], [false, false]);
    assert.match(await falha(rec.alunoRecAvaliacao(ana, ID, true)), /não está liberada/);
    await rec.profLiberarRecuperacao(prof, ID, [ana.email]);
    assert.match(await falha(rec.alunoRecAvaliacao(ana, ID, true)), /Termine os treinos/);
    for (const a of [ana, caio, teste]) await treinosFeitos(a);
    assert.match(await falha(rec.alunoRecAvaliacao(ana, ID, true)), /preparando/);
    assert.match(await falha(rec.alunoRecAvaliacao(bia, ID, true)), /não foi indicado/);
  });

  await t.test('pacote: pedido, importar (valida) e editar', async () => {
    const p = await rec.profPedidoRecuperacao(prof, ID);
    assert.match(p, /"7-past" = Simple past/);
    assert.match(p, /EXATAMENTE 15/);
    assert.match(await falha(rec.profImportarPacoteRec(prof, ID, pacote(5))), /de 12 a 20/);
    const ruim = JSON.parse(pacote(15).replace(/```json\n|\n```/g, ''));
    ruim.itens[3].habilidade = '7-can';
    assert.match(await falha(rec.profImportarPacoteRec(prof, ID, JSON.stringify(ruim))), /Questão 4: a habilidade/);
    const r = await rec.profImportarPacoteRec(prof, ID, pacote(15));
    assert.equal(r.recuperacao.pacote.questoes, 15);
    const v = await rec.profVerPacoteRec(prof, ID);
    assert.equal(v.itens.length, 15);
    assert.equal(v.itens[0].hab, '7-pasttobe');
    // Editar: muda o enunciado da 1ª e tira 4 questões (mínimo 10).
    const itens = v.itens.slice(0, 11);
    itens[1] = { ...itens[1], enunciado: 'Edited question?' };
    assert.match(await falha(rec.profSalvarPacoteRec(prof, ID, itens.slice(0, 9))), /de 10 a 30/);
    assert.match(await falha(rec.profSalvarPacoteRec(prof, ID, [{ ...itens[0], certa: 7 }, ...itens.slice(1)])), /Questão 1: marque/);
    const s = await rec.profSalvarPacoteRec(prof, ID, itens);
    assert.deepEqual([s.itens.length, s.itens[1].enunciado], [11, 'Edited question?']);
  });

  await t.test('10 atividades: regras, sorteio equilibrado, uma resposta por questão, nota e maior nota', async () => {
    const regras = await rec.alunoRecAvaliacao(ana, ID, false);
    assert.equal(regras.regras, true);
    let v = await rec.alunoRecAvaliacao(ana, ID, true);
    assert.deepEqual([v.total, v.respondidas, v.questao.numero], [10, 0, 1]);
    assert.equal(v.questao.certa, undefined, 'o aluno não recebe a resposta');
    const salvo = await recDe(ana);
    const habs = salvo.avaliacao.questoes.map((x) => x.hab);
    assert.ok(Math.abs(habs.filter((h) => h === '7-past').length - habs.filter((h) => h === '7-pasttobe').length) <= 1, 'equilibrado');
    // Editar o pacote agora não muda quem já começou.
    const p = await rec.profVerPacoteRec(prof, ID);
    assert.equal(p.comecaram, 1);
    // Responde 7 certas e 3 erradas; repetir a mesma questão não conta duas vezes.
    const certa = v.questao.opcoes.findIndex((o) => o.startsWith('right'));
    await rec.alunoRecResponder(ana, ID, 1, certa, null);
    v = await rec.alunoRecResponder(ana, ID, 1, (certa + 1) % 4, null);
    assert.equal(v.respondidas, 1);
    for (let i = 1; i < 10; i++) {
      const c = v.questao.opcoes.findIndex((o) => o.startsWith('right'));
      v = await rec.alunoRecResponder(ana, ID, v.questao.numero, i < 7 ? c : (c + 1) % 4, { vezes: 2, segundos: 30 });
    }
    assert.deepEqual([v.fim, v.acertos, v.nota, v.motivo], [true, 7, 7, 'completa']);
    assert.equal(v.correcao.length, 10);
    assert.equal(v.correcao[9].ok, false);
    assert.match(v.correcao[0].porque, /Porque/);
    assert.equal((await nota(ana)).percentual, 70, 'vale a maior: 70 > 50');
    assert.equal((await nota(ana)).percentualTda, 50);
    const r = await rec.profRespostasRecuperacao(prof, ID, ana.email);
    assert.deepEqual([r.acertos, r.concluida], [7, true]);
    // Concluída: liberar de novo não reabre.
    await rec.profLiberarRecuperacao(prof, ID, [ana.email]);
    const a = await tdas.alunoAbrirTda(ana, ID);
    assert.deepEqual([a.recuperacao.liberada, a.recuperacao.nota], [false, 7]);
    assert.match(await falha(rec.profTirarRecuperacao(prof, ID, [ana.email])), /já começou/);
  });

  await t.test('nota menor que a da reescrita: vale a reescrita', async () => {
    await rec.profLiberarRecuperacao(prof, ID, [caio.email]);
    const v = await responder(caio, 2, 10);
    assert.equal(v.nota, 2);
    assert.equal((await nota(caio)).percentual, 87.5);
  });

  await t.test('encerrar no meio: o que faltou vale zero; reabrir continua de onde parou', async () => {
    await rec.profLiberarRecuperacao(prof, ID, [teste.email]);
    await responder(teste, 3, 4);
    await rec.profEncerrarRecuperacao(prof, ID, [teste.email]);
    let r = await recDe(teste);
    assert.deepEqual([r.nota, r.avaliacao.motivo, r.avaliacao.respostas.length], [3, 'tempo', 4]);
    assert.equal((await nota(teste)).percentual, 30);
    await rec.profReabrirAvaliacaoRec(prof, ID, teste.email);
    assert.equal((await nota(teste)).percentual, 25, 'reaberta: volta a valer a da TDA');
    assert.match(await falha(rec.alunoRecAvaliacao(teste, ID, true)), /não está liberada/);
    await rec.profLiberarRecuperacao(prof, ID, [teste.email]);
    const v = await rec.alunoRecAvaliacao(teste, ID, true);
    assert.equal(v.questao.numero, 5, 'continua na 5ª');
    assert.match(await falha(rec.profReabrirAvaliacaoRec(prof, ID, ana.email)), /interrompido/);
  });

  await t.test('liberação vencida fecha sozinha ao abrir', async () => {
    await db().collection('recuperacoes').doc(quest.idResposta(ID, teste.email)).update({ liberadoAte: Date.now() - 1000 });
    const a = await tdas.alunoAbrirTda(teste, ID);
    assert.equal(a.recuperacao.nota, 3);
    assert.equal(a.recuperacao.avaliacao.motivo, 'tempo');
  });

  await t.test('zerar: só alunos de teste; a nota volta à da TDA', async () => {
    assert.match(await falha(rec.profZerarRecuperacao(prof, ID, ana.email)), /Teste/);
    await rec.profZerarRecuperacao(prof, ID, teste.email);
    assert.equal(await recDe(teste), undefined);
    assert.equal((await nota(teste)).percentual, 25);
  });

  await t.test('apagar a correção tira a indicação de quem não começou; corrigir de novo mantém a recuperação', async () => {
    await rec.profIndicarRecuperacao(prof, ID, [teste.email]);
    await tdas.profApagarCorrecaoTda(prof, ID, teste.email);
    assert.equal(await recDe(teste), undefined);
    await tdas.profCorrigirTda(prof, ID, ana.email, [1, 1], 'mudou');
    assert.equal((await nota(ana)).percentual, 70, 'a recuperação (7) continua valendo');
  });

  await t.test('lista do aluno mostra a recuperação; excluir a TDA apaga recuperação e pacote', async () => {
    const l = await tdas.alunoListarTdas(ana);
    assert.deepEqual([l[0].recuperacao.concluida, l[0].recuperacao.nota], [true, 7]);
    await quest.profExcluirQuestionario(prof, ID);
    assert.equal((await db().collection('recuperacoes').where('tdaId', '==', ID).get()).size, 0);
    assert.equal((await db().collection('pacotesRec').doc(ID).get()).exists, false);
  });

  t.after(async () => {
    for (const a of todos) await db().collection('alunos').doc(a.email).delete();
  });
});

test('habilidades do JSON do planejamento: { codigo, nome }, nome, código e habilidade nova', async () => {
  const s = await db().collection('habilidadesExtras').get();
  await Promise.all(s.docs.map((d) => d.ref.delete()));
  const { carregarExtras, nomeHabilidade } = await import('../api/_lib/habilidades.js');
  await carregarExtras(true);
  const r = await quest.profImportarQuestionarios(prof, JSON.stringify({ serie: '7º', mes: '2027-06', tdas: [{
    id: 'rc-hab', titulo: 'Health', situacao: 's', produto: 'p', rubrica: [RUB('Language')],
    habilidades: [{ codigo: 'EF07LI15', nome: 'Simple past tense' }, { codigo: 'EF07LI20', nome: 'Health problems' }, 'EF07LI20', 'Can / could', '7-pronomes'],
  }] }));
  const q = (await db().collection('questionarios').doc('rc-hab').get()).data();
  const habs = JSON.parse(q.tdaJson).habilidades;
  assert.deepEqual(habs, ['7-past', '7-x-health-problems', '7-can'], 'nome pelas palavras-chave; nova criada; nome exato');
  assert.ok(r.avisos.some((a) => /O código EF07LI20 tem 2 habilidades/.test(a)), 'código sozinho e ambíguo: avisa');
  assert.equal(habs.length, 3, 'no máximo 3');
  assert.ok(r.avisos.some((a) => /Habilidade nova criada no 7º ano: "Health problems"/.test(a)));
  assert.ok(r.avisos.some((a) => /ficaram as 3 primeiras/.test(a)));
  assert.equal(nomeHabilidade('7-x-health-problems'), 'Health problems');
  // Importar de novo não cria outra igual.
  await quest.profImportarQuestionarios(prof, JSON.stringify({ serie: '7º', mes: '2027-06', tdas: [{
    id: 'rc-hab', titulo: 'Health', situacao: 's', produto: 'p', rubrica: [RUB('Language')], habilidades: [{ codigo: 'EF07LI20', nome: 'Health problems' }] }] }));
  assert.equal((await db().collection('habilidadesExtras').get()).size, 1);
  // Marcar no painel (TDA importada sem habilidades): 1 a 3, só da série.
  assert.match(await falha(tdas.profHabilidadesTda(prof, 'rc-hab', [])), /pelo menos uma/);
  assert.match(await falha(tdas.profHabilidadesTda(prof, 'rc-hab', ['7-past', '7-can', '7-pronomes', '7-conectores'])), /no máximo 3/);
  const res = await tdas.profHabilidadesTda(prof, 'rc-hab', ['7-can', '6-tobe']);
  assert.deepEqual(res.tda.habilidades, ['7-can']);
  assert.equal(res.recuperacao.habilidades, 1);
  await quest.profExcluirQuestionario(prof, 'rc-hab');
  await db().collection('habilidadesExtras').doc('7-x-health-problems').delete();
  await carregarExtras(true);
});
