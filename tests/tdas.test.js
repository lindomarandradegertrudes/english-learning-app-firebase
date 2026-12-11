/** Testes das TDAs (emulador do Firestore). Rodar com: npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as tdas from '../api/_lib/tdas.js';
import * as quest from '../api/_lib/questionarios.js';
import * as alunos from '../api/_lib/alunos.js';
import { limparHtml } from '../api/_lib/html.js';
import { db } from '../api/_lib/base.js';

const prof = { email: 'professor@escola.test', professor: true };
const ana = { email: 'td-ana@escola.test', professor: false, turma: '9ºA', serie: '9º' };
const bia = { email: 'td-bia@escola.test', professor: false, turma: '9ºB', serie: '9º' };
const falha = async (p) => { try { await p; return ''; } catch (e) { return e.message; } };

const RUB = (c) => ({ criterio: c, n4: 'ótimo', n3: 'bom', n2: 'regular', n1: 'insuficiente' });
const PLANO = {
  serie: '9º', mes: '2027-04', modo: 'grupo',
  tdas: [
    { id: 'td-etapa', titulo: 'Etapa 1', situacao: 's', produto: 'p', rubrica: [RUB('A')] },
    { id: 'td-final', titulo: 'Fact-check report', situacao: 'Uma notícia falsa circula na escola.', produto: 'Relatório de checagem',
      tarefas: ['Leia a notícia', 'Escreva o relatório'], criterios: ['Clareza'], rubrica: [RUB('Language'), RUB('Content')] },
  ],
};

test('TDAs', async (t) => {
  for (const col of ['questionarios', 'respostas', 'entregas', 'rascunhos']) {
    const s = await db().collection(col).get();
    await Promise.all(s.docs.map((d) => d.ref.delete()));
  }
  for (const a of [ana, bia]) await db().collection('alunos').doc(a.email).set({ email: a.email, nome: a.email.slice(3, 6) + ' Teste', turma: a.turma, serie: a.serie });

  await t.test('html: tira script, link e eventos; mantém a formatação', () => {
    const h = limparHtml('<p style="text-align:center;color:#e03131" onclick="x()">Oi <b>you</b><script>alert(1)</script><a href="http://x">link</a><img src=x onerror=1></p>');
    assert.equal(h, '<p style="color:#e03131;text-align:center">Oi <b>you</b>link</p>');
  });

  await t.test('importar do planejamento: só a TDA final, com o modo (grupo) do planejamento', async () => {
    const r = await quest.profImportarQuestionarios(prof, JSON.stringify(PLANO));
    assert.equal(r.tdas, 1);
    assert.match(r.avisos.join(' '), /intermediária/);
    assert.equal(r.listaTdas[0].modo, 'grupo', 'sem grupos formados, os alunos fazem sozinhos');
    assert.equal(r.listaTdas.length, 1);
    assert.equal(r.listaTdas[0].id, 'td-final');
    assert.equal(r.questionarios.length, 0, 'TDA não aparece na lista de questionários');
    assert.equal((await tdas.alunoListarTdas(ana)).length, 0, 'rascunho não aparece');
  });

  await t.test('abrir com tempo para 9ºA: aluno vê, escreve, salva rascunho e envia', async () => {
    const l = await quest.profAbrirQuestionarioTurmas(prof, 'td-final', ['9ºA'], 40);
    assert.equal(l[0].turmas.find((x) => x.turma === '9ºA').aberta, true, 'devolve a lista de TDAs');
    assert.equal((await quest.alunoListarQuestionarios(ana)).length, 0, 'TDA não aparece como questionário');
    const lista = await tdas.alunoListarTdas(ana);
    assert.equal(lista.length, 1);
    assert.equal(lista[0].aberta, true);
    let a = await tdas.alunoAbrirTda(ana, 'td-final');
    assert.equal(a.rubrica, null, 'rubrica só depois da correção');
    assert.equal(a.aberta, true);
    assert.match(await falha(tdas.alunoSalvarRascunhoTda(bia, 'td-final', { texto: 'x' })), /não está aberta/);
    await tdas.alunoSalvarRascunhoTda(ana, 'td-final', { titulo: 'Draft', texto: '<p>My <b>draft</b></p>' });
    a = await tdas.alunoAbrirTda(ana, 'td-final');
    assert.equal(a.rascunho.texto, '<p>My <b>draft</b></p>');
    assert.match(await falha(tdas.alunoEnviarTda(ana, 'td-final', { texto: '<p> </p>' })), /Escreva sua resposta/);
    assert.match(await falha(tdas.alunoEnviarTda(ana, 'td-final', { texto: '<p>x</p>', link: 'canva.com/x' })), /http/);
    a = await tdas.alunoEnviarTda(ana, 'td-final', { titulo: 'Report', texto: '<p>The news is <b>fake</b>.</p>', link: 'https://www.canva.com/design/abc', saidas: { vezes: 1, segundos: 12 } });
    assert.equal(a.entrega.titulo, 'Report');
    assert.equal(a.rascunho, null, 'enviar apaga o rascunho');
    assert.equal((await tdas.alunoListarTdas(ana))[0].situacao, 'enviada');
  });

  await t.test('professor: resultados, texto, entrega no papel e correção', async () => {
    let r = await tdas.profResultadosTda(prof, 'td-final');
    assert.deepEqual(r.turmas, ['9ºA', '9ºB']);
    const ea = r.alunos.find((x) => x.email === ana.email).entrega;
    assert.equal(ea.trecho, 'The news is fake.');
    assert.equal(ea.palavras, 4);
    assert.deepEqual(ea.saidas, { vezes: 1, segundos: 12 });
    const e = await tdas.profEntregaTda(prof, 'td-final', ana.email);
    assert.equal(e.texto, '<p>The news is <b>fake</b>.</p>');
    r = await tdas.profEntregaPapel(prof, 'td-final', bia.email, 'No papel', 'I think the news is false.');
    assert.equal(r.alunos.find((x) => x.email === bia.email).entrega.origem, 'papel');
    assert.match(await falha(tdas.profCorrigirTda(prof, 'td-final', ana.email, [4], '')), /todos os 2/);
    r = await tdas.profCorrigirTda(prof, 'td-final', ana.email, [4, 3], 'Good job!');
    const c = r.alunos.find((x) => x.email === ana.email).correcao;
    assert.equal(c.percentual, 87.5);
    assert.deepEqual(c.niveis, [4, 3]);
    assert.match(await falha(tdas.profCorrigirTda(ana, 'td-final', ana.email, [4, 4], '')), /Só o professor/);
  });

  await t.test('aluno vê a correção com a rubrica e não pode mais mudar; nota entra na média', async () => {
    const a = await tdas.alunoAbrirTda(ana, 'td-final');
    assert.equal(a.correcao.comentario, 'Good job!');
    assert.equal(a.rubrica.length, 2);
    assert.equal(a.aberta, false);
    assert.match(await falha(tdas.alunoEnviarTda(ana, 'td-final', { texto: '<p>new</p>' })), /já foi corrigida/);
    assert.equal((await tdas.alunoListarTdas(ana))[0].nota, 87.5);
    const l = await alunos.profListarAlunos(prof);
    assert.equal(l.alunos.find((x) => x.email === ana.email).media, 87.5);
    assert.deepEqual((await db().collection('alunos').doc(ana.email).get()).get('resumoNivel'), { versao: 1, soma: 87.5, avaliacoes: 1 });
    const r = await tdas.profApagarCorrecaoTda(prof, 'td-final', ana.email);
    assert.equal(r.alunos.find((x) => x.email === ana.email).correcao, null);
  });

  await t.test('excluir a TDA apaga entregas, rascunhos e notas', async () => {
    await tdas.profCorrigirTda(prof, 'td-final', bia.email, [2, 2], '');
    const l = await quest.profExcluirQuestionario(prof, 'td-final');
    assert.equal(l.length, 0);
    for (const col of ['entregas', 'rascunhos', 'respostas']) assert.equal((await db().collection(col).get()).size, 0, col);
    for (const a of [ana, bia]) await db().collection('alunos').doc(a.email).delete();
  });
});
