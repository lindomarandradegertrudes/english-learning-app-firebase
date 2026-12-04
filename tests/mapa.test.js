/** Testes da parte 3b: mapa da turma, ficha do aluno e grupos de reforço sugeridos. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as casos from '../api/_lib/casos.js';
import * as quest from '../api/_lib/questionarios.js';
import * as dif from '../api/_lib/dificuldades.js';
import { db } from '../api/_lib/base.js';

const prof = { email: 'professor@escola.test', professor: true };
const al = (n, nome) => ({ email: `mp-${n}@escola.test`, professor: false, turma: '7ºM', serie: '7º', nome });
const alunos = [al(1, 'Ana Mapa'), al(2, 'Bia Mapa'), al(3, 'Caio Mapa')];
const [ana, bia, caio] = alunos;
const falha = async (p) => { try { await p; return ''; } catch (e) { return e.message; } };
const trava = (k) => ({ titulo: 'Lock ' + k, tipo: 'Grammar', etiquetas: [{ codigo: 'EF07LI15', foco: 'simple past' }], dicas: ['d'], solucao: 'S',
  partes: [{ tipo: 'escolha', pergunta: 'P' + k, opcoes: ['a', 'b', 'c'], resposta: 0 }] });

/** Joga o caso: revela (3 erros = 0 pontos) os cadeados marcados e acerta os outros. */
async function jogar(a, errar) {
  const ab = await casos.alunoAbrirCaso(a, 'mp-caso');
  for (let i = 0; i < 4; i++) {
    if (errar(i)) { for (let e = 0; e < 3; e++) await casos.alunoVerificar(a, ab.jogada.id, i, [1], ''); } else await casos.alunoVerificar(a, ab.jogada.id, i, [0], '');
  }
}

test('Mapa da turma', async (t) => {
  for (const col of ['casos', 'jogadas', 'respostas', 'questionarios', 'alunos', 'ciclos']) {
    const s = await db().collection(col).get();
    await Promise.all(s.docs.map((d) => d.ref.delete()));
  }
  for (const a of alunos) await db().collection('alunos').doc(a.email).set({ email: a.email, nome: a.nome, turma: a.turma, serie: a.serie });
  await casos.profImportarCasos(prof, JSON.stringify({ id: 'mp-caso', serie: '7º', mes: '2027-03', titulo: 'Map', numero: 1, evidencias: [], travas: [1, 2, 3, 4].map(trava) }));
  await casos.profStatusMissao(prof, 'mp-caso', 'aberto');
  await jogar(ana, () => true);       // past 0%
  await jogar(bia, (i) => i < 3);     // past 25%
  await jogar(caio, () => false);     // past 100%
  await quest.profImportarQuestionarios(prof, JSON.stringify([{ id: 'mp-q', tipo: 'mensal', serie: '7º', mes: '2027-03', titulo: 'Março',
    questoes: [{ enunciado: 'x', alternativas: ['a', 'b'], correta: 0, topico: 'Simple past' }] }]));
  await quest.profLancarRespostas(prof, 'mp-q', [{ email: ana.email, valor: 'a' }]);

  await t.test('só o professor', async () => {
    assert.match(await falha(dif.profMapaTurma(ana, '7ºM')), /Só o professor/);
    assert.match(await falha(dif.profMapaTurma(prof, '9ºZ')), /sem alunos/);
  });

  await t.test('mapa: células por aluno, média da turma e grupos de quem tem a mesma dificuldade', async () => {
    assert.deepEqual(await dif.profTurmasMapa(prof), [{ turma: '7ºM', serie: '7º' }]);
    const m = await dif.profMapaTurma(prof, '7ºM');
    assert.deepEqual(m.habilidades.map((h) => [h.id, h.alunos]), [['7-past', 3]]);
    const cel = (a) => m.linhas.find((l) => l.email === a.email).celulas['7-past'];
    assert.deepEqual([cel(bia).pct, cel(bia).dificuldade, cel(caio).pct, cel(caio).dificuldade], [25, true, 100, false]);
    assert.equal(cel(ana).n, 5, '4 cadeados + 1 questão');
    assert.equal(cel(ana).pct, 20, '1 acerto em 5 itens, todos de hoje');
    assert.deepEqual(m.grupos.map((g) => [g.habilidade, g.total, g.grupos[0].map((x) => x.nome)]), [['Simple past', 2, ['Ana Mapa', 'Bia Mapa']]]);
  });

  await t.test('ficha do aluno: acerto, itens e de onde vieram', async () => {
    const f = await dif.profFichaHabilidades(prof, ana.email);
    assert.equal(f.nome, 'Ana Mapa');
    assert.deepEqual(f.perfil[0].fontes, { questionario: 1, jogos: 4 });
    assert.match(await falha(dif.profFichaHabilidades(prof, 'ninguem@escola.test')), /não encontrado/);
  });

  t.after(async () => {
    for (const col of ['casos', 'jogadas', 'respostas', 'questionarios', 'alunos']) {
      const s = await db().collection(col).get();
      await Promise.all(s.docs.map((d) => d.ref.delete()));
    }
  });
});
