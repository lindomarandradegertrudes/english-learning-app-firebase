/**
 * Testes do servidor com o banco de mentira (emulador do Firestore). Rodar com: npm test
 * Usam as ações direto, com "eu" já conferido (o login é testado à parte, na tela).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as casos from '../api/_lib/casos.js';
import { db } from '../api/_lib/base.js';

const prof = { email: 'professor@escola.test', professor: true };
const ana = { email: 'ana@escola.test', professor: false, turma: '7ºA', serie: '7º' };
const bia = { email: 'bia@escola.test', professor: false, turma: '7ºB', serie: '7º' };
const caio = { email: 'caio@escola.test', professor: false, turma: '6ºA', serie: '6º' };

const trava = (k, parte) => ({
  titulo: 'Lock ' + k, tipo: 'Grammar', etiquetas: [{ codigo: 'EF07LI15', foco: 'simple past' }], dicas: ['dica 1', 'dica 2'], solucao: 'Solução ' + k,
  partes: [parte || { tipo: 'escolha', pergunta: 'Pergunta ' + k, opcoes: ['a', 'b', 'c'], resposta: 0 }],
});
const CASO = {
  id: 'teste-1', serie: '7º', mes: '2027-02', titulo: 'The Lost Key', evidencias: [], numero: 1,
  travas: [trava(1), trava(2), trava(3, { tipo: 'montar', frase: 'I ___ home.', blocos: ['went', 'go'], resposta: [['went']] })],
};

async function limpar() {
  for (const col of ['casos', 'jogadas']) {
    const s = await db().collection(col).get();
    await Promise.all(s.docs.map((d) => d.ref.delete()));
  }
}

const falha = async (p) => { try { await p; return ''; } catch (e) { return e.message; } };

test('casos e cadeados (servidor)', async (t) => {
  await limpar();

  await t.test('professor importa: fica como rascunho e o aluno não abre', async () => {
    const r = await casos.profImportarCasos(prof, JSON.stringify(CASO));
    assert.equal(r.importados, 1);
    assert.equal(r.casos[0].status, 'rascunho');
    assert.match(await falha(casos.alunoAbrirCaso(ana, 'teste-1')), /não está disponível/);
    assert.equal((await casos.alunoListarCasos(ana)).casos.length, 0);
  });

  await t.test('JSON errado e aluno no painel do professor: erro claro', async () => {
    assert.match(await falha(casos.profImportarCasos(prof, '{ x')), /JSON inválido/);
    assert.match(await falha(casos.profImportarCasos(prof, JSON.stringify({ ...CASO, travas: [] }))), /2 a 6 cadeados/);
    assert.match(await falha(casos.profImportarCasos(ana, JSON.stringify(CASO))), /Só o professor/);
  });

  let j;
  await t.test('aberto: aparece na lista e abre sem as respostas', async () => {
    await casos.profStatusCaso(prof, 'teste-1', 'aberto');
    const l = await casos.alunoListarCasos(ana);
    assert.equal(l.casos.length, 1);
    assert.equal(l.casos[0].situacao, '');
    const r = await casos.alunoAbrirCaso(ana, 'teste-1');
    j = r.jogada;
    assert.equal(j.atual, 0);
    assert.equal(j.travas.length, 3);
    assert.deepEqual(j.travas.map((x) => x.valor), [34, 33, 33]);
    assert.ok(!JSON.stringify(r.caso).includes('"resposta"'), 'a resposta não vai para o aluno');
    assert.equal((await casos.alunoListarCasos(caio)).casos.length, 0, 'aluno do 6º não vê caso do 7º');
    assert.match(await falha(casos.alunoAbrirCaso(caio, 'teste-1')), /não está disponível/);
    assert.ok(!JSON.stringify(r.caso).includes('Solução'), 'a solução só vai depois de abrir o cadeado');
    assert.equal(r.patente.nome, 'Cadet');
    const de2 = await casos.alunoAbrirCaso(ana, 'teste-1');
    assert.equal(de2.jogada.id, j.id, 'abrir de novo continua a mesma jogada');
  });

  await t.test('cadeado: incompleto não custa; erro repetido (mesmo pedido) conta uma vez', async () => {
    let r = await casos.alunoVerificar(ana, j.id, 0, [null], 'p0');
    assert.equal(r.resultado, 'incompleto');
    assert.equal(r.jogada.travas[0].pontos, 34);
    r = await casos.alunoVerificar(ana, j.id, 0, [1], 'p1');
    assert.equal(r.resultado, 'errado');
    r = await casos.alunoVerificar(ana, j.id, 0, [1], 'p1');
    assert.equal(r.jogada.travas[0].erros, 1);
    assert.equal(r.jogada.travas[0].pontos, 30);
  });

  await t.test('dica custa 5 e mostra a dica', async () => {
    const r = await casos.alunoDica(ana, j.id, 0);
    assert.equal(r.jogada.travas[0].pontos, 25);
    assert.deepEqual(r.jogada.travas[0].dicas, ['dica 1']);
  });

  await t.test('outro aluno não mexe na jogada', async () => {
    assert.match(await falha(casos.alunoVerificar(bia, j.id, 0, [0], 'x')), /não é sua/);
  });

  await t.test('acerto abre e mostra a solução; 3 erros revelam com 0 pontos', async () => {
    let r = await casos.alunoVerificar(ana, j.id, 0, [0], 'p2');
    assert.equal(r.resultado, 'certo');
    assert.equal(r.jogada.travas[0].solucao, 'Solução 1');
    assert.equal(r.jogada.atual, 1);
    r = await casos.alunoVerificar(ana, j.id, 0, [0], 'p3');
    assert.equal(r.resultado, 'certo', 'conferir de novo um cadeado já aberto: sem erro');
    assert.match(await falha(casos.alunoVerificar(ana, j.id, 2, [[0]], 'p4')), /não é o atual/);
    for (const p of ['a', 'b', 'c']) r = await casos.alunoVerificar(ana, j.id, 1, [2], p);
    assert.equal(r.resultado, 'revelado');
    assert.equal(r.jogada.travas[1].pontos, 0);
  });

  await t.test('montar (lista dentro de lista) e fim do caso', async () => {
    assert.match(await falha(casos.alunoNovaJogada(ana, 'teste-1')), /Termine a jogada atual/);
    const r = await casos.alunoVerificar(ana, j.id, 2, [[0]], 'p5');
    assert.equal(r.resultado, 'certo');
    assert.equal(r.jogada.status, 'concluido');
    assert.equal(r.jogada.pontos, 25 + 0 + 33);
    const l = await casos.alunoListarCasos(ana);
    assert.equal(l.casos[0].situacao, 'concluido');
    assert.equal(l.casos[0].pontos, 58);
  });

  await t.test('frase final e jogar de novo (treino)', async () => {
    assert.match(await falha(casos.alunoEnviarFinal(ana, j.id, 'oi')), /pelo menos 3 palavras/);
    const f = await casos.alunoEnviarFinal(ana, j.id, 'I found the key.');
    assert.equal(f.jogada.final_texto, 'I found the key.');
    const n = await casos.alunoNovaJogada(ana, 'teste-1');
    assert.equal(n.jogada.numero, 2);
    assert.equal(n.jogada.pontos, 0);
    const ab = await casos.alunoAbrirCaso(ana, 'teste-1');
    assert.equal(ab.jogada.numero, 2, 'abre a jogada mais nova');
    assert.equal(ab.patente.concluidos, 1);
  });

  await t.test('resultados da turma e zerar jogada', async () => {
    const col = db().collection('alunos');
    await col.doc('ana@escola.test').set({ email: 'ana@escola.test', nome: 'Ana Silva', turma: '7ºA', serie: '7º' });
    await col.doc('dani@escola.test').set({ email: 'dani@escola.test', nome: 'Dani Reis', turma: '7ºA', serie: '7º' });
    await col.doc('bia@escola.test').set({ email: 'bia@escola.test', nome: 'Bia Souza', turma: '7ºB', serie: '7º' });
    await col.doc('caio@escola.test').set({ email: 'caio@escola.test', nome: 'Caio Lima', turma: '6ºA', serie: '6º' });
    let r = await casos.profResultadosCaso(prof, 'teste-1', '');
    assert.deepEqual(r.turmas, ['7ºA', '7ºB'], 'só turmas da série do caso');
    assert.equal(r.turma, '7ºA');
    assert.deepEqual(r.linhas.map((l) => [l.nome, l.situacao]), [['Ana Silva', 'concluido'], ['Dani Reis', 'nao']]);
    assert.equal(r.resumo.jogaram, 1);
    assert.equal(r.resumo.concluiram, 1);
    assert.equal(r.cadeados.length, 3);
    assert.ok(r.linhas[0].treinos >= 1, 'jogar de novo conta como treino');
    assert.ok(r.linhas[0].concluido_em, 'data de conclusão');
    assert.equal(r.cadeados[0].chegaram, 1);
    await casos.alunoAbrirCaso(bia, 'teste-1');
    r = await casos.profResultadosCaso(prof, 'teste-1', '7ºB');
    assert.equal(r.linhas[0].situacao, 'andamento');
    r = await casos.profZerarJogadas(prof, 'teste-1', 'bia@escola.test', '7ºB');
    assert.equal(r.linhas[0].situacao, 'nao');
    assert.match(await falha(casos.profResultadosCaso(ana, 'teste-1', '7ºA')), /Só o professor/);
    await Promise.all((await col.get()).docs.map((d) => d.ref.delete()));
  });

  await t.test('professor: resultados, reimportar mantém aberto, fechar e excluir', async () => {
    await casos.alunoAbrirCaso(prof, 'teste-1');
    let l = await casos.profListarCasos(prof);
    assert.equal(l[0].jogaram, 1, 'a jogada do professor não conta');
    assert.equal(l[0].concluiram, 1);
    const r = await casos.profImportarCasos(prof, JSON.stringify([{ ...CASO, titulo: 'The Lost Key 2' }]));
    assert.equal(r.casos[0].status, 'aberto');
    assert.equal(r.casos[0].titulo, 'The Lost Key 2');
    l = await casos.profStatusCaso(prof, 'teste-1', 'rascunho');
    assert.equal(l[0].status, 'rascunho');
    l = await casos.profExcluirCaso(prof, 'teste-1');
    assert.equal(l.length, 0);
  });
});
