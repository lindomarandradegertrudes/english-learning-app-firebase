/** Testes da etapa 5e-2: relatórios dos jogos (turma por caso, evolução, coordenação por trimestre e planilha). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as casos from '../api/_lib/casos.js';
import * as ci from '../api/_lib/ciclos.js';
import * as rj from '../api/_lib/rel-jogos.js';
import { db } from '../api/_lib/base.js';

const prof = { email: 'professor@escola.test', professor: true };
const al = (n, nome) => ({ email: `rj-${n}@escola.test`, professor: false, turma: '6ºJ', serie: '6º', nome });
const alunos = [al(1, 'Ana Jogos'), al(2, 'Bia Jogos'), al(3, 'Caio Jogos'), al(4, 'Aluno Teste')];
const [ana, bia] = alunos;
const falha = async (p) => { try { await p; return ''; } catch (e) { return e.message; } };
const trava = (k) => ({ titulo: 'Lock ' + k, tipo: 'Grammar', etiquetas: [{ codigo: 'EF06LI01', foco: 'to be' }], dicas: ['d'], solucao: 'S',
  partes: [{ tipo: 'escolha', pergunta: 'P' + k, opcoes: ['a', 'b', 'c'], resposta: 0 }] });
const versao = (m, d) => ({ id: `${m}-d${d}`, missao: m, degrau: d, serie: '6º', mes: '2027-03', titulo: 'Case ' + m, numero: 1, evidencias: [], travas: [trava(1), trava(2)] });

/** 1ª jogada inteira: revela (3 erros = 0 pontos) os cadeados marcados e acerta os outros. Devolve o id da jogada. */
async function jogar(a, casoId, errar) {
  const ab = await casos.alunoAbrirCaso(a, casoId);
  for (let i = 0; i < 2; i++) {
    if (errar) { for (let e = 0; e < 3; e++) await casos.alunoVerificar(a, ab.jogada.id, i, [1], ''); } else await casos.alunoVerificar(a, ab.jogada.id, i, [0], '');
  }
  return ab.jogada.id;
}
const datar = (id, iso) => db().collection('jogadas').doc(id).update({ concluidoEm: new Date(iso + 'T15:00:00Z'), atualizadoEm: new Date(iso + 'T15:00:00Z') });

test('Relatórios dos jogos', async (t) => {
  for (const col of ['casos', 'jogadas', 'respostas', 'questionarios', 'alunos', 'ciclos', 'config']) {
    const s = await db().collection(col).get();
    await Promise.all(s.docs.map((d) => d.ref.delete()));
  }
  for (const a of alunos) await db().collection('alunos').doc(a.email).set({ email: a.email, nome: a.nome, turma: a.turma, serie: a.serie });
  await casos.profImportarCasos(prof, JSON.stringify([versao('rj1', 1), versao('rj1', 2), versao('rj2', 1), versao('rj3', 1)]));
  await casos.profStatusMissao(prof, 'rj2', 'aberto');
  const cic = (await ci.profSalvarCiclo(prof, { turmas: ['6ºJ'], titulo: 'Março', mes: '2027-03', prazo: '2099-12-31', missoes: ['rj1'] })).ciclos[0];
  await datar(await jogar(ana, 'rj1-d1'), '2027-03-10');
  await datar(await jogar(ana, 'rj2-d1'), '2027-03-20');
  await datar(await jogar(bia, 'rj1-d1', true), '2027-03-05');
  await datar(await jogar(bia, 'rj2-d1'), '2027-04-02');

  await t.test('só o professor', async () => {
    assert.match(await falha(rj.profRelJogosOpcoes(ana)), /Só o professor/);
    assert.match(await falha(rj.profRelCoordenacao(ana, 0)), /Só o professor/);
    assert.match(await falha(rj.profDadosJogos(ana)), /Só o professor/);
  });

  await t.test('opções e casos da turma (jogados ou em ciclo; sem os alunos de teste)', async () => {
    const o = await rj.profRelJogosOpcoes(prof);
    assert.deepEqual(o.turmas, [{ turma: '6ºJ', serie: '6º' }]);
    assert.equal(o.alunos.length, 3);
    assert.deepEqual(o.trimestres.map((x) => x.inicio.slice(5)), ['02-01', '05-16', '09-01']);
    const ms = await rj.profRelJogosMissoes(prof, '6ºJ');
    assert.deepEqual(ms.map((m) => [m.missao, m.ciclos, m.jogaram]), [['rj1', ['Março'], 2], ['rj2', [], 2]], 'rj3: nem jogado, nem em ciclo');
  });

  await t.test('turma por caso: resumo, no prazo, degraus e cadeados com a habilidade', async () => {
    const d = await rj.profRelTurmaCaso(prof, '6ºJ', 'rj1');
    assert.equal(d.ciclo.titulo, 'Março');
    assert.deepEqual([d.resumo.alunos, d.resumo.jogaram, d.resumo.concluiram, d.resumo.media, d.resumo.noPrazo], [3, 2, 2, 50, 2]);
    assert.deepEqual(d.resumo.porDegrau, { 1: 2, 2: 0, 3: 0 });
    assert.equal(d.cadeados.length, 1, 'só a versão jogada');
    assert.equal(d.cadeados[0].travas[0].acerto, 50);
    assert.ok(d.cadeados[0].travas[0].habilidade);
    assert.match(await falha(rj.profRelTurmaCaso(prof, '6ºJ', 'nada')), /não encontrado/);
  });

  await t.test('evolução: degrau mês a mês, ciclos, casos do ano e habilidades começo × agora', async () => {
    const a = await rj.profRelEvolucaoJogos(prof, ana.email);
    assert.deepEqual([a.nivel, a.degrau.inicial, a.degrau.final, a.degrau.meses.length], ['Avançado', 3, 3, 1], 'a nota 100 do ciclo entra no nível');
    assert.deepEqual(a.ciclos.map((c) => [c.titulo, c.nota, c.noPrazo, c.casos]), [['Março', 100, 1, 1]]);
    assert.deepEqual(a.casosAno, { concluidos: 2, media: 100 });
    assert.equal(a.trilha, null, 'ainda não há Trilha Base');
    assert.equal(a.habilidades[0].tendencia, 'estavel');
    const b = await rj.profRelEvolucaoJogos(prof, bia.email);
    assert.deepEqual(b.degrau.meses.map((m) => [m.mes, m.degrau, m.media]), [['2027-03', 1, 0], ['2027-04', 1, 100]]);
    assert.deepEqual([b.habilidades[0].n, b.habilidades[0].inicio, b.habilidades[0].agora, b.habilidades[0].tendencia], [4, 0, 100, 'melhorou']);
  });

  await t.test('trimestres: validação e gravação', async () => {
    assert.match(await falha(rj.profSalvarTrimestres(prof, [{ inicio: '2027-02-01', fim: '2027-05-15' }, { inicio: '2027-05-10', fim: '2027-08-31' }, { inicio: '2027-09-01', fim: '2027-12-20' }])), /sobrepor/);
    assert.match(await falha(rj.profSalvarTrimestres(prof, [{ inicio: '2027-02-01', fim: '' }, {}, {}])), /Preencha/);
    const l = await rj.profSalvarTrimestres(prof, [{ inicio: '2027-02-01', fim: '2027-05-15' }, { inicio: '2027-05-16', fim: '2027-08-31' }, { inicio: '2027-09-01', fim: '2027-12-20' }]);
    assert.equal(l[0].nome, '1º trimestre');
    assert.deepEqual(await rj.lerTrimestres(), l);
  });

  await t.test('coordenação: participação, ciclos, casos, degraus ao fim do trimestre', async () => {
    const c = await rj.profRelCoordenacao(prof, 0);
    const t1 = c.turmas[0];
    assert.deepEqual([t1.alunos, t1.participantes, t1.ciclos, t1.comNota, t1.mediaCiclos, t1.casosAno, t1.mediaCasos], [3, 2, 1, 2, 50, 4, 75]);
    assert.deepEqual(t1.degraus, { 1: 2, 2: 0, 3: 1 });
    assert.deepEqual(t1.fracas, [], 'to be: 75% (acima de 70)');
    assert.deepEqual([c.series[0].serie, c.series[0].participacao], ['6º', 66.7]);
    const c2 = await rj.profRelCoordenacao(prof, 1);
    assert.deepEqual([c2.turmas[0].casosAno, c2.turmas[0].ciclos], [0, 0], 'nada no 2º trimestre');
    assert.match(await falha(rj.profRelCoordenacao(prof, 5)), /inválido/);
  });

  await t.test('planilha: abas Jogadas, Cadeados, Ciclos e Habilidades', async () => {
    const p = await rj.profDadosJogos(prof);
    assert.deepEqual(p.abas.map((a) => [a.nome, a.linhas.length]), [['Jogadas', 4], ['Cadeados', 8], ['Ciclos', 3], ['Habilidades', 2]]);
    const j = p.abas[0].linhas[0];
    assert.deepEqual([j[0], j[1], j[3], j[8], j[9], j[10]], ['6ºJ', 'Ana Jogos', 'Caso do ano', '1ª (vale)', 'Concluído', 100]);
    assert.equal(p.abas[2].linhas.find((l) => l[5] === 'Ana Jogos')[6], 100);
  });

  t.after(async () => {
    for (const col of ['casos', 'jogadas', 'respostas', 'alunos', 'ciclos', 'config']) {
      const s = await db().collection(col).get();
      await Promise.all(s.docs.map((d) => d.ref.delete()));
    }
  });
});
