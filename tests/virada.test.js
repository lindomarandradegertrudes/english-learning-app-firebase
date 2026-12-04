/** Testes da Virada de ano: ano letivo, arquivo por partes, promoção (rascunho) e virar (com as travas de segurança). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as vr from '../api/_lib/virada.js';
import * as casos from '../api/_lib/casos.js';
import { db } from '../api/_lib/base.js';

const prof = { email: 'professor@escola.test', professor: true };
const ana = { email: 'vr-1@escola.test', professor: false, turma: '7ºA', serie: '7º', nome: 'Ana Virada' };
const falha = async (p) => { try { await p; return ''; } catch (e) { return e.message; } };
const alunos = [['vr-1', 'Ana Virada', '7ºA'], ['vr-2', 'Bia Virada', '7ºA'], ['vr-3', 'Caio Virada', '9ºB'], ['vr-4', 'Duda Virada', '6ºD'], ['vr-t', 'Aluno Teste', '7ºA']];

test('Virada de ano', async (t) => {
  for (const col of vr.COLECOES_ARQUIVO) {
    const s = await db().collection(col).get();
    await Promise.all(s.docs.map((d) => d.ref.delete()));
  }
  for (const [id, nome, turma] of alunos) {
    await db().collection('alunos').doc(id + '@escola.test').set({ email: id + '@escola.test', nome, turma, serie: turma.slice(0, 2), criadoEm: new Date() });
  }
  await db().collection('questionarios').doc('q1').set({ id: 'q1', tipo: 'mensal', serie: '7º', titulo: 'Março', status: 'aberto', aberturas: { '7ºA': 123 } });
  await db().collection('respostas').doc('q1~vr-1@escola.test').set({ questionarioId: 'q1', email: 'vr-1@escola.test', percentual: 80, respondidoEm: new Date() });
  for (let i = 0; i < 160; i++) await db().collection('marcacoes').doc('m' + String(i).padStart(3, '0')).set({ n: i });
  const trava = { titulo: 'L', tipo: 'G', etiquetas: [{ codigo: 'EF07LI15', foco: 'simple past' }], dicas: ['d'], solucao: 'S', partes: [{ tipo: 'escolha', pergunta: 'P', opcoes: ['a', 'b'], resposta: 0 }] };
  await casos.profImportarCasos(prof, JSON.stringify({ id: 'vr-caso', serie: '7º', mes: '2027-03', titulo: 'Case', numero: 1, evidencias: [], travas: [trava, trava] }));
  await db().collection('casos').doc('reforco-x-1').set({ id: 'reforco-x-1', status: 'reforco', serie: '7º' });
  await db().collection('config').doc('geral').set({ faixaBasico: 40, trimestresJogos: '[]' });

  await t.test('ano letivo: jan/fev ainda é o ano anterior; depois da virada, o seguinte', () => {
    assert.equal(vr.anoLetivo(null, new Date('2027-02-10T12:00:00Z')), 2026);
    assert.equal(vr.anoLetivo(null, new Date('2027-03-10T12:00:00Z')), 2027);
    assert.equal(vr.anoLetivo({ ano: 2026 }, new Date('2027-01-10T12:00:00Z')), 2027);
    assert.deepEqual(['6ºD', '7ºA', '9ºB', 'x'].map(vr.sugestao), ['7ºD', '8ºA', 'SAI', '']);
  });

  await t.test('só o professor', async () => {
    assert.match(await falha(vr.profInfoVirada(ana)), /Só o professor/);
    assert.match(await falha(vr.profVirarAno(ana, 'x')), /Só o professor/);
  });

  let ano;
  await t.test('virar sem arquivo, sem promoção ou com a frase errada: não faz nada', async () => {
    const i = await vr.profInfoVirada(prof);
    ano = i.ano;
    assert.deepEqual([i.arquivoValido, i.plano.total, i.plano.salvo], [false, 4, false], 'o Aluno Teste fica de fora');
    assert.match(await falha(vr.profVirarAno(prof, 'VIRAR 1999')), /Confirmação incorreta/);
    assert.match(await falha(vr.profVirarAno(prof, 'virar ' + (ano + 1))), /arquivo do ano/);
  });

  await t.test('arquivo: cada coleção por partes de 150 (com datas em ISO); depois vale por 24 h', async () => {
    const p1 = await vr.profArquivoParte(prof, 'marcacoes', '');
    assert.deepEqual([p1.docs.length, p1.proximo], [150, 'm149']);
    const p2 = await vr.profArquivoParte(prof, 'marcacoes', p1.proximo);
    assert.deepEqual([p2.docs.length, p2.proximo], [10, null]);
    const al = await vr.profArquivoParte(prof, 'alunos', '');
    assert.match(al.docs[0].dados.criadoEm._data, /^\d{4}-\d{2}-\d{2}T/);
    assert.match(await falha(vr.profArquivoParte(prof, 'segredos', '')), /inválida/);
    await vr.profArquivoFeito(prof, 999);
    assert.equal((await vr.profInfoVirada(prof)).arquivoValido, true);
    assert.match(await falha(vr.profVirarAno(prof, 'VIRAR ' + (ano + 1))), /promoção/);
  });

  await t.test('promoção: sugestão (7ºA → 8ºA, 9º sai), turmas sugeridas que ainda não existem, rascunho validado', async () => {
    const p = await vr.profPlanoVirada(prof);
    assert.deepEqual(p.alunos.map((a) => [a.nome, a.nova]), [['Duda Virada', '7ºD'], ['Ana Virada', '8ºA'], ['Bia Virada', '8ºA'], ['Caio Virada', 'SAI']]);
    assert.ok(p.turmas.includes('7ºD') && p.turmas.includes('8ºA'));
    assert.match(await falha(vr.profSalvarPlanoVirada(prof, [{ email: 'vr-1@escola.test', nova: '10ºZ' }])), /inválida/);
    const r = await vr.profSalvarPlanoVirada(prof, p.alunos.map((a) => ({ email: a.email, nova: a.email === 'vr-2@escola.test' ? '7a' : a.email === 'vr-4@escola.test' ? '' : a.nova })));
    assert.equal(r.alunos.find((a) => a.email === 'vr-2@escola.test').nova, '7ºA', 'repetente; turma normalizada');
    assert.match(await falha(vr.profVirarAno(prof, 'VIRAR ' + (ano + 1))), /1 aluno\(s\) sem turma/);
    await vr.profSalvarPlanoVirada(prof, r.alunos.map((a) => ({ email: a.email, nova: a.nova || '7ºD' })));
    const i = await vr.profInfoVirada(prof);
    assert.deepEqual([i.plano.ficam, i.plano.saem, i.plano.sem], [3, 1, 0]);
    assert.equal((await db().collection('alunos').doc('vr-1@escola.test').get()).get('turma'), '7ºA', 'o rascunho não muda os alunos');
  });

  await t.test('virar: promove, tira quem sai, limpa os registros, questionários a Rascunho; conteúdo do professor fica', async () => {
    const r = await vr.profVirarAno(prof, 'virar ' + (ano + 1));
    assert.deepEqual([r.pronto, r.novoAno, r.promovidos, r.sairam], [true, ano + 1, 3, 1]);
    const al = new Map((await db().collection('alunos').get()).docs.map((d) => [d.id, d.data()]));
    assert.deepEqual(['vr-1', 'vr-2', 'vr-4', 'vr-t'].map((k) => al.get(k + '@escola.test').turma), ['8ºA', '7ºA', '7ºD', '7ºA']);
    assert.equal(al.get('vr-1@escola.test').serie, '8º');
    assert.equal(al.has('vr-3@escola.test'), false, '9º saiu');
    assert.equal((await db().collection('respostas').get()).size, 0);
    assert.equal((await db().collection('marcacoes').get()).size, 0);
    const q = (await db().collection('questionarios').doc('q1').get()).data();
    assert.deepEqual([q.status, q.aberturas], ['rascunho', {}]);
    assert.equal((await db().collection('casos').doc('vr-caso').get()).exists, true);
    assert.equal((await db().collection('casos').doc('reforco-x-1').get()).exists, false, 'treinos do aluno saem');
    const g = (await db().collection('config').doc('geral').get()).data();
    assert.deepEqual([g.faixaBasico, g.trimestresJogos], [40, undefined]);
    const i = await vr.profInfoVirada(prof);
    assert.deepEqual([i.ano, i.virada.ano, i.plano.salvo], [ano + 1, ano, false]);
    assert.match(await falha(vr.profVirarAno(prof, 'VIRAR ' + (ano + 1))), /Confirmação incorreta/, 'o ano já virou: a frase muda');
  });

  t.after(async () => {
    for (const col of ['alunos', 'questionarios', 'casos', 'config', 'marcacoes']) {
      const s = await db().collection(col).get();
      await Promise.all(s.docs.map((d) => d.ref.delete()));
    }
  });
});
