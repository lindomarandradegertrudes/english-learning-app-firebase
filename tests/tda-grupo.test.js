/** Testes da TDA em grupo: grupo congelado, um de cada vez, registro, entrega para todos, IA por grupo, ajuste, reescrita. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as tdas from '../api/_lib/tdas.js';
import * as rw from '../api/_lib/reescritas.js';
import * as ia from '../api/_lib/correcao-ia.js';
import * as quest from '../api/_lib/questionarios.js';
import * as grupos from '../api/_lib/grupos.js';
import { diferenca } from '../api/_lib/equipes.js';
import { db } from '../api/_lib/base.js';

const prof = { email: 'professor@escola.test', professor: true };
const turma = '8ºG';
const al = (n, nome) => ({ email: `tg-${n}@escola.test`, professor: false, turma, serie: '8º', nome });
const [ana, bia, caio, davi, eva] = [al(1, 'Ana Lima'), al(2, 'Bia Reis'), al(3, 'Caio Melo'), al(4, 'Davi Souza'), al(5, 'Eva Prado')];
const todos = [ana, bia, caio, davi, eva];
const falha = async (p) => { try { await p; return ''; } catch (e) { return e.message; } };
const RUB = (c) => ({ criterio: c, n4: 'ótimo', n3: 'bom', n2: 'regular', n1: 'insuficiente' });
const nota = async (a) => (await db().collection('respostas').doc(quest.idResposta('tg-tda', a.email)).get()).data();
const TEXTO = '<p>Our school has a big garden and we like it very much.</p>';

test('diferenca: palavras acrescentadas e apagadas', () => {
  const d = diferenca('I like cats and dogs', 'I really like cats and birds');
  assert.deepEqual([d.mais, d.menos], [2, 1]);
  assert.match(d.adicionado, /really/);
  assert.match(d.adicionado, /birds/);
  assert.equal(d.removido, 'dogs');
  assert.deepEqual([diferenca('', 'a b c').mais, diferenca('a b', 'a b').mais], [3, 0]);
});

test('TDA em grupo', async (t) => {
  for (const col of ['questionarios', 'respostas', 'entregas', 'rascunhos', 'rascunhosIa', 'reescritas', 'equipes', 'historicoTda', 'grupos']) {
    const s = await db().collection(col).get();
    await Promise.all(s.docs.map((d) => d.ref.delete()));
  }
  for (const a of todos) await db().collection('alunos').doc(a.email).set({ email: a.email, nome: a.nome, turma: a.turma, serie: a.serie });
  await quest.profImportarQuestionarios(prof, JSON.stringify({ serie: '8º', mes: '2027-05',
    tdas: [{ id: 'tg-tda', titulo: 'Our school', modo: 'grupo', situacao: 's', produto: 'p', rubrica: [RUB('Language'), RUB('Content')] }] }));
  await grupos.profSalvarGrupos(prof, turma, '2027-05', [[ana.email, bia.email, caio.email], [davi.email]], 3);

  await t.test('modo: vem do JSON e muda pelo botão enquanto ninguém começou', async () => {
    let l = await tdas.profListarTdas(prof);
    assert.deepEqual([l[0].modo, l[0].podeMudarModo], ['grupo', true]);
    l = await tdas.profModoTda(prof, 'tg-tda', 'individual');
    assert.equal(l[0].modo, 'individual');
    l = await tdas.profModoTda(prof, 'tg-tda', 'grupo');
    assert.equal(l[0].modo, 'grupo');
    await quest.profAbrirQuestionarioTurmas(prof, 'tg-tda', [turma], 0);
  });

  await t.test('antes de começar: aluno vê o grupo atual; quem não tem grupo faz sozinho', async () => {
    const a = await tdas.alunoAbrirTda(ana, 'tg-tda');
    assert.deepEqual([a.modoTda, a.grupo.numero, a.grupo.congelado, a.grupo.nomes], ['grupo', 1, false, ['Ana Lima', 'Bia Reis', 'Caio Melo']]);
    assert.equal((await tdas.alunoAbrirTda(eva, 'tg-tda')).grupo, null, 'Eva está fora dos grupos');
    await tdas.alunoSalvarRascunhoTda(eva, 'tg-tda', { titulo: 'Eva', texto: '<p>my text alone</p>' });
    assert.equal((await db().collection('rascunhos').doc(quest.idResposta('tg-tda', eva.email)).get()).exists, true);
  });

  await t.test('um de cada vez: quem salva segura a vez; os outros veem o texto e não salvam', async () => {
    const r = await tdas.alunoSalvarRascunhoTda(ana, 'tg-tda', { titulo: 'School', texto: '<p>Our school has a garden.</p>' });
    assert.equal(r.grupo.vez.minha, true);
    assert.match(await falha(tdas.alunoSalvarRascunhoTda(bia, 'tg-tda', { texto: '<p>outro</p>' })), /Ana está escrevendo/);
    let b = await tdas.alunoGrupoTda(bia, 'tg-tda', 'tda', 'pegar');
    assert.deepEqual([b.vez.nome, b.vez.minha], ['Ana', false], 'não pega a vez ocupada');
    assert.match(b.rascunho.texto, /has a garden/);
    assert.equal(b.rascunho.por, 'Ana');
    await tdas.alunoGrupoTda(ana, 'tg-tda', 'tda', 'passar');
    b = await tdas.alunoGrupoTda(bia, 'tg-tda', 'tda', 'pegar');
    assert.equal(b.vez.minha, true);
    await tdas.alunoSalvarRascunhoTda(bia, 'tg-tda', { titulo: 'School', texto: '<p>Our school has a big garden.</p>' });
    await tdas.alunoSalvarRascunhoTda(bia, 'tg-tda', { titulo: 'School', texto: TEXTO });
  });

  await t.test('grupo congelado: mudar os grupos depois não muda a equipe da TDA', async () => {
    await grupos.profSalvarGrupos(prof, turma, '2027-06', [[ana.email, davi.email], [bia.email, caio.email]], 3);
    const a = await tdas.alunoAbrirTda(ana, 'tg-tda');
    assert.deepEqual(a.grupo.nomes, ['Ana Lima', 'Bia Reis', 'Caio Melo']);
    assert.equal(a.grupo.congelado, true);
    assert.match(a.rascunho.texto, /very much/);
  });

  await t.test('envio vale para todos do grupo; registro: linha do tempo e quanto cada um escreveu', async () => {
    await tdas.alunoGrupoTda(bia, 'tg-tda', 'tda', 'passar');
    await tdas.alunoEnviarTda(caio, 'tg-tda', { titulo: 'School', texto: TEXTO, saidas: { vezes: 2, segundos: 30 } });
    for (const x of [ana, bia, caio]) {
      const e = (await db().collection('entregas').doc(quest.idResposta('tg-tda', x.email)).get()).data();
      assert.match(e.texto, /very much/);
      assert.equal(e.grupo, 1);
    }
    const r = await tdas.profResultadosTda(prof, 'tg-tda');
    const linha = r.alunos.find((x) => x.email === bia.email);
    assert.equal(linha.equipe.numero, 1);
    assert.ok(linha.equipe.escreveu.mais >= 5, 'Bia acrescentou palavras');
    assert.equal(r.alunos.find((x) => x.email === caio.email).equipe.escreveu.mais, 0);
    const h = await tdas.profHistoricoEquipe(prof, 'tg-tda', linha.equipe.id);
    assert.deepEqual(h.linhas.map((x) => x.nome), ['Ana Lima', 'Bia Reis', 'Caio Melo']);
    assert.match(h.linhas[1].adicionado, /big/);
    assert.equal(h.linhas[2].enviou, true);
    // Depois que começou, o modo não muda mais.
    assert.match(await falha(tdas.profModoTda(prof, 'tg-tda', 'individual')), /já começaram/);
  });

  await t.test('IA: o grupo vai uma vez no pedido e o rascunho vale para todos', async () => {
    const p = await ia.profPedidoCorrecaoIa(prof, 'tg-tda', [ana.email, bia.email, caio.email], 'tda');
    const cod = ia.codigoGrupoIa('tg-tda~' + turma + '~g1');
    assert.equal(p.split('=== codigo:').length - 1, 1);
    assert.match(p, new RegExp(`codigo: ${cod} · grupo: Ana, Bia, Caio`));
    assert.match(p, /vocês/);
    const resp = '```json\n' + JSON.stringify({ alunos: [{ codigo: cod, criterios: [{ nivel: 3, porque: 'ok' }, { nivel: 2, porque: 'ok' }], pontos_fortes: ['Bom.'], melhorar: [], estudar: [], versao_corrigida: '' }] }) + '\n```';
    const r = await ia.profImportarCorrecaoIa(prof, 'tg-tda', resp);
    assert.equal(r.importados, 1);
    assert.deepEqual([ana, bia, caio].map((x) => !!r.alunos.find((a) => a.email === x.email).ia.rascunho), [true, true, true]);
  });

  await t.test('corrigir uma vez vale para todos; ajuste só de um aluno', async () => {
    await tdas.profCorrigirTda(prof, 'tg-tda', bia.email, [3, 2], 'Bom trabalho!', { pontos_fortes: ['Bom.'] });
    for (const x of [ana, bia, caio]) assert.equal((await nota(x)).percentual, 62.5);
    let r = await tdas.profCorrigirTda(prof, 'tg-tda', caio.email, [1, 1], 'Você não participou.', null, true);
    assert.equal((await nota(caio)).percentual, 25);
    assert.equal((await nota(ana)).percentual, 62.5);
    assert.equal(r.alunos.find((x) => x.email === caio.email).correcao.ajustado, true);
    assert.equal(r.alunos.find((x) => x.email === ana.email).ia.rascunho, null, 'publicado: rascunho sai de todos');
    const a = await tdas.alunoAbrirTda(ana, 'tg-tda');
    assert.equal(a.correcao.comentario, 'Bom trabalho!');
  });

  await t.test('reescrita do grupo: um texto, vale para quem pode; correção para todos', async () => {
    await rw.profAbrirReescritaTurmas(prof, 'tg-tda', [turma], 30);
    let a = await tdas.alunoAbrirTda(ana, 'tg-tda');
    assert.equal(a.reescrita.grupo.numero, 1);
    await tdas.alunoGrupoTda(ana, 'tg-tda', 'reescrita', 'pegar');
    assert.match(await falha(rw.alunoSalvarRascunhoReescrita(bia, 'tg-tda', { texto: '<p>x</p>' })), /Ana está escrevendo/);
    await rw.alunoEnviarReescrita(ana, 'tg-tda', { titulo: 'School', texto: '<p>Our school has a big garden and we like it a lot.</p>' });
    for (const x of [ana, bia, caio]) assert.ok((await db().collection('reescritas').doc(quest.idResposta('tg-tda', x.email)).get()).exists);
    await rw.profCorrigirReescrita(prof, 'tg-tda', ana.email, [4, 3], 'Melhorou!');
    assert.equal((await nota(bia)).percentual, 87.5);
    assert.equal((await nota(caio)).percentual, 87.5, 'a reescrita do grupo também vale para quem teve ajuste');
    const h = await tdas.profHistoricoEquipe(prof, 'tg-tda', 'tg-tda~' + turma + '~g1');
    assert.ok(h.linhas.some((x) => x.alvo === 'reescrita' && x.enviou));
  });

  await t.test('papel em grupo: o texto vale para o grupo do aluno (congela agora)', async () => {
    await tdas.profEntregaPapel(prof, 'tg-tda', davi.email, 'Paper', 'Our group wrote on paper today.');
    const e = (await db().collection('entregas').doc(quest.idResposta('tg-tda', davi.email)).get()).data();
    assert.equal(e.origem, 'papel');
    assert.ok(e.equipe);
  });

  await t.test('excluir a TDA apaga grupos e registro', async () => {
    await quest.profExcluirQuestionario(prof, 'tg-tda');
    assert.equal((await db().collection('equipes').where('tdaId', '==', 'tg-tda').get()).size, 0);
    assert.equal((await db().collection('historicoTda').where('tdaId', '==', 'tg-tda').get()).size, 0);
  });

  t.after(async () => {
    for (const a of todos) await db().collection('alunos').doc(a.email).delete();
    const s = await db().collection('grupos').get();
    await Promise.all(s.docs.map((x) => x.ref.delete()));
  });
});
