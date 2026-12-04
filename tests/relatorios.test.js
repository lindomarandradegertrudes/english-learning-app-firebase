/** Testes dos relatórios das avaliações (5e-1): comparativo, tópicos, evolução do aluno, recuperações e planilha. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as quest from '../api/_lib/questionarios.js';
import * as tdas from '../api/_lib/tdas.js';
import * as rec from '../api/_lib/recuperacoes.js';
import * as g from '../api/_lib/grupos.js';
import * as rel from '../api/_lib/relatorios.js';
import { db } from '../api/_lib/base.js';

const prof = { email: 'professor@escola.test', professor: true };
const al = (n, nome, turma) => ({ email: `rl-${n}@escola.test`, professor: false, turma, serie: '8º', nome });
const ana = al(1, 'Ana Rel', '8ºR');
const bia = al(2, 'Bia Rel', '8ºR');
const caio = al(3, 'Caio Rel', '8ºS');
const teste = al(4, 'Aluno Teste Rel', '8ºR');
const todos = [ana, bia, caio, teste];
const falha = async (p) => { try { await p; return ''; } catch (e) { return e.message; } };
const Q = (n, correta, topico) => ({ enunciado: 'Pergunta ' + n, alternativas: ['a', 'b', 'c', 'd'], correta, topico });
const RUB = (c) => ({ criterio: c, n4: 'ótimo', n3: 'bom', n2: 'regular', n1: 'insuficiente' });

test('Relatórios das avaliações', async (t) => {
  for (const col of ['questionarios', 'respostas', 'recuperacoes', 'pacotesRec', 'grupos', 'alunos', 'config']) {
    const s = await db().collection(col).get();
    await Promise.all(s.docs.map((d) => d.ref.delete()));
  }
  for (const a of todos) await db().collection('alunos').doc(a.email).set({ email: a.email, nome: a.nome, turma: a.turma, serie: a.serie });
  await quest.profImportarQuestionarios(prof, JSON.stringify([
    { id: 'rl-diag', tipo: 'diagnostico', serie: '8º', mes: '2027-02', titulo: 'Diagnóstico', questoes: [Q(1, 0, 'Verb to be'), Q(2, 1, 'Verb to be'), Q(3, 2, 'Past'), Q(4, 3, 'Past')] },
    { id: 'rl-mar', tipo: 'mensal', serie: '8º', mes: '2027-03', titulo: 'Março', questoes: [Q(1, 0, 'Past'), Q(2, 1, 'Past')] },
  ]));
  // Ana: diag 100%, março 50%. Bia: diag 25% (só número: sem tópicos), Caio: diag 50%. Teste: 0% (fica de fora).
  await quest.profLancarRespostas(prof, 'rl-diag', [{ email: ana.email, valor: 'abcd' }, { email: bia.email, valor: '1' },
    { email: caio.email, valor: 'abaa' }, { email: teste.email, valor: '0' }]);
  await quest.profLancarRespostas(prof, 'rl-mar', [{ email: ana.email, valor: 'aa' }]);

  await t.test('só o professor', async () => {
    assert.match(await falha(rel.profRelatorioGeral(ana)), /Só o professor/);
  });

  await t.test('comparativo: média e níveis por turma (sem alunos de teste), média por mês', async () => {
    const r = await rel.profRelatorioGeral(prof);
    const R = r.turmas.find((x) => x.turma === '8ºR');
    assert.deepEqual([R.alunos, R.avaliados, R.media], [2, 2, 50]); // Ana 75, Bia 25
    assert.deepEqual(R.niveis, { Iniciante: 1, Básico: 0, Intermediário: 1, Avançado: 0 });
    assert.deepEqual(R.evolucao, [{ mes: '2027-02', media: 62.5 }, { mes: '2027-03', media: 50 }]);
    assert.equal(r.alunos.some((a) => a.email === teste.email), false);
    assert.deepEqual(r.faixas, { basico: 40, intermediario: 60, avancado: 80 });
  });

  await t.test('tópicos: só respostas com detalhe; critérios da TDA viram tópicos', async () => {
    await quest.profImportarQuestionarios(prof, JSON.stringify({ serie: '8º', mes: '2027-04',
      tdas: [{ id: 'rl-tda', titulo: 'TDA', situacao: 's', produto: 'p', habilidades: ['8-goingto'], rubrica: [RUB('Language'), RUB('Content')] }] }));
    await quest.profAbrirQuestionarioTurmas(prof, 'rl-tda', ['8ºR'], 0);
    await tdas.alunoEnviarTda(ana, 'rl-tda', { titulo: 'T', texto: '<p>Last weekend I went to the beach with my family.</p>' });
    await tdas.profCorrigirTda(prof, 'rl-tda', ana.email, [4, 2], 'ok');
    const top = (await rel.profRelatorioGeral(prof)).topicos;
    const de = (n) => top.find((x) => x.topico === n);
    assert.deepEqual([de('Verb to be').acertos, de('Verb to be').respostas], [4, 4]); // Ana 2/2 + Caio 2/2 (Bia sem detalhe)
    assert.deepEqual([de('Past').acertos, de('Past').respostas, de('Past').percentual], [3, 6, 50]);
    assert.deepEqual([de('TDA – Language').percentual, de('TDA – Content').percentual], [100, 50]);
  });

  await t.test('evolução do aluno: em ordem de mês, média acumulada, nível e tópicos do mais fraco', async () => {
    const e = await rel.profEvolucaoAluno(prof, ana.email);
    assert.deepEqual(e.avaliacoes.map((a) => [a.mes, a.percentual, a.mediaAcumulada, a.nivel]),
      [['2027-02', 100, 100, 'Avançado'], ['2027-03', 50, 75, 'Intermediário'], ['2027-04', 75, 75, 'Intermediário']]);
    assert.equal(e.topicos[0].percentual <= e.topicos[e.topicos.length - 1].percentual, true);
    assert.deepEqual([e.media, e.nivel], [75, 'Intermediário']);
    assert.match(await falha(rel.profEvolucaoAluno(prof, 'ninguem@escola.test')), /não encontrado/);
  });

  await t.test('recuperações e planilha (Turmas, Alunos, Tópicos, Grupos, Recuperações)', async () => {
    await rec.profIndicarRecuperacao(prof, 'rl-tda', [ana.email]);
    const l = (await rel.profRelatorioRecuperacoes(prof)).linhas;
    assert.deepEqual(l.map((x) => [x.nome, x.tda, x.notaTda, x.situacao, x.final]), [['Ana Rel', 'TDA', 75, 'indicado', 75]]);
    await g.profSalvarGrupos(prof, '8ºR', '2027-03', [[ana.email, bia.email]], 4);
    const p = await rel.profDadosPlanilha(prof);
    assert.deepEqual(p.abas.map((a) => a.nome), ['Turmas', 'Alunos', 'Tópicos', 'Grupos', 'Recuperações']);
    const alunos = p.abas[1];
    assert.equal(alunos.linhas.length, 3, 'sem o aluno de teste');
    assert.equal(alunos.cabecalho.length, 6 + 3);
    assert.deepEqual(alunos.linhas[0].slice(0, 6), ['8ºR', 'Ana Rel', ana.email, 'Intermediário', 75, 3]);
    assert.deepEqual(p.abas[3].linhas.map((x) => x.slice(0, 4)), [['8ºR', '2027-03', 1, 'Ana Rel'], ['8ºR', '2027-03', 1, 'Bia Rel']]);
    assert.deepEqual(p.abas[4].linhas[0].slice(0, 5), ['8ºR', 'Ana Rel', 'TDA', '2027-04', 7.5]);
  });

  t.after(async () => {
    for (const col of ['questionarios', 'respostas', 'recuperacoes', 'grupos', 'alunos', 'entregas']) {
      const s = await db().collection(col).get();
      await Promise.all(s.docs.map((d) => d.ref.delete()));
    }
  });
});
