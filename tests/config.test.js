/** Aba Configurações: professores, equipe diretiva (só ver) e Canva nas TDAs. Emulador do Firestore. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as config from '../api/_lib/config.js';
import * as editor from '../api/_lib/editor.js';
import * as quest from '../api/_lib/questionarios.js';
import * as tdas from '../api/_lib/tdas.js';
import { podeChamar, acoesEquipeSemFuncao } from '../api/app.js';
import { db, configPainel, esquecerConfigPainel } from '../api/_lib/base.js';

process.env.PROFESSORES = 'professor@escola.test';
const prof = { email: 'professor@escola.test', professor: true };
const equipe = { email: 'direcao@escola.test', professor: true, equipe: true };
const ana = { email: 'cf-ana@escola.test', professor: false, turma: '7ºA', serie: '7º' };
const falha = async (p) => { try { await p; return ''; } catch (e) { return e.message; } };
const RUB = { criterio: 'Language', n4: 'ótimo', n3: 'bom', n2: 'regular', n1: 'fraco' };

async function limpar() {
  for (const col of ['questionarios', 'rascunhos', 'alunos']) await Promise.all((await db().collection(col).get()).docs.map((d) => d.ref.delete()));
  await db().collection('config').doc('painel').delete();
  esquecerConfigPainel();
}

test('configurações e equipe diretiva', async (t) => {
  await limpar();

  await t.test('salvar professores e equipe: e-mails válidos, sem repetir, sem o fixo, sem estar nas duas', async () => {
    let c = await config.profConfig(prof);
    assert.deepEqual(c, { fixos: ['professor@escola.test'], professores: [], equipe: [], canvaLiberado: true });
    assert.match(await falha(config.profSalvarConfig(prof, { professores: 'maria@escola', equipe: '' })), /não é um e-mail/);
    assert.match(await falha(config.profSalvarConfig(prof, { professores: 'maria@escola.test', equipe: 'Maria@escola.test' })), /como professor e como equipe/);
    assert.match(await falha(config.profSalvarConfig(prof, { professores: '', equipe: 'professor@escola.test' })), /como professor e como equipe/);
    c = await config.profSalvarConfig(prof, { professores: 'Maria@Escola.test, professor@escola.test\nmaria@escola.test', equipe: 'direcao@escola.test; coord@escola.test', canvaLiberado: true });
    assert.deepEqual(c.professores, ['maria@escola.test']);
    assert.deepEqual(c.equipe, ['direcao@escola.test', 'coord@escola.test']);
    assert.deepEqual((await configPainel()).equipe, ['direcao@escola.test', 'coord@escola.test']);
    // Professor da lista (não fixo) não pode se tirar nem se pôr na equipe.
    const maria = { email: 'maria@escola.test', professor: true };
    assert.match(await falha(config.profSalvarConfig(maria, { professores: '', equipe: '' })), /próprio e-mail da lista/);
    assert.match(await falha(config.profSalvarConfig(maria, { professores: '', equipe: 'maria@escola.test' })), /próprio e-mail na equipe/);
  });

  await t.test('equipe: só as ações de leitura; não abre Configurações', async () => {
    assert.deepEqual(acoesEquipeSemFuncao(), []);
    assert.equal(podeChamar(equipe, 'profTurmas'), true);
    assert.equal(podeChamar(equipe, 'profResultadosTda'), true);
    for (const a of ['profSalvarAluno', 'profExcluirAluno', 'profCorrigirTda', 'profSalvarMarcacoes', 'profHabilidadesTda', 'profConfig', 'profGruposResumo', 'profDadosPlanilha']) assert.equal(podeChamar(equipe, a), false, a);
    assert.equal(podeChamar(prof, 'profSalvarAluno'), true);
    assert.match(await falha(config.profConfig(equipe)), /Só o professor/);
    assert.deepEqual(await config.profAcesso(equipe), { email: 'direcao@escola.test', equipe: true });
    assert.deepEqual(await config.profAcesso(prof), { email: 'professor@escola.test', equipe: false });
  });

  await t.test('Canva bloqueado em todas as TDAs: o aluno não vê e o link não é salvo', async () => {
    await db().collection('alunos').doc(ana.email).set({ email: ana.email, nome: 'Ana Teste', turma: '7ºA', serie: '7º' });
    const tda = { modo: 'individual', canva: true, situacao: 'S', produto: 'P', tarefas: ['t'], criterios: ['c'], rubrica: [RUB], habilidades: [] };
    const { id } = await editor.profSalvarQuestionario(prof, { tipo: 'tda', serie: '7º', mes: '2027-04', titulo: 'TDA', tda });
    await quest.profAbrirQuestionarioTurmas(prof, id, [], 0);
    assert.equal((await tdas.alunoAbrirTda(ana, id)).canva, true);
    await config.profSalvarConfig(prof, { professores: '', equipe: '', canvaLiberado: false });
    assert.equal((await config.profConfig(prof)).canvaLiberado, false);
    assert.equal((await tdas.alunoAbrirTda(ana, id)).canva, false);
    await tdas.alunoSalvarRascunhoTda(ana, id, { texto: '<p>oi</p>', link: 'https://www.canva.com/x' });
    assert.equal((await db().collection('rascunhos').doc(quest.idResposta(id, ana.email)).get()).get('link'), '');
    await config.profSalvarConfig(prof, { professores: '', equipe: '', canvaLiberado: true });
    assert.equal((await tdas.alunoAbrirTda(ana, id)).canva, true);
  });

  await limpar();
});
