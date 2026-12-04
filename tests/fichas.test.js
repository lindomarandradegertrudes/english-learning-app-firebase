/** Testes da aba HABILIDADES: fichas (padrão, editar, restaurar), banco dos treinos e material do claude.ai. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as f from '../api/_lib/fichas.js';
import * as casos from '../api/_lib/casos.js';
import { db } from '../api/_lib/base.js';
import { carregarExtras } from '../api/_lib/habilidades.js';

const prof = { email: 'professor@escola.test', professor: true };
const ana = { email: 'ana@escola.test', professor: false, turma: '7ºA', serie: '7º' };
const falha = async (p) => { try { await p; return ''; } catch (e) { return e.message; } };
const doId = (r, id) => r.habilidades.find((h) => h.id === id);

const trava = (k, codigo, foco) => ({
  titulo: 'Lock ' + k, tipo: 'Grammar', etiquetas: [{ codigo, foco }], dicas: ['d1', 'd2'], solucao: 'S' + k,
  partes: [{ tipo: 'escolha', pergunta: 'P' + k, opcoes: ['a', 'b', 'c'], resposta: 0 }],
});
const MATERIAL = (hab, extra) => '```json\n' + JSON.stringify({ tipo: 'material', habilidade: hab, ...extra,
  itens: [
    { tipo: 'completar', frase: 'Yesterday I ___ to school.', opcoes: ['went', 'go'], certa: 'went', dica: 'passado', figura: '🏫', foco: 'go → went', habilidade: 'outra' },
    { tipo: 'leitura', texto: 'Leo played soccer yesterday.', pergunta: 'What did Leo do?', opcoes: ['played soccer', 'slept', 'read'], certa: 0, foco: 'leitura' },
  ] }) + '\n```';

test('Aba HABILIDADES', async (t) => {
  for (const col of ['fichas', 'exercicios', 'casos', 'habilidadesExtras']) {
    const s = await db().collection(col).get();
    await Promise.all(s.docs.map((d) => d.ref.delete()));
  }
  await carregarExtras(true);

  await t.test('fichas padrão por série; compartilhada; sem ficha nas novas; só professor', async () => {
    const r = await f.profHabilidades(prof, '7º');
    assert.match(doId(r, '7-past').ficha.regra, /simple past/);
    assert.equal(doId(r, '7-past').editada, false);
    assert.equal(doId(r, '7-oral').compartilhada, '6º ano');
    const b = await f.profHabilidades(prof, 'base');
    assert.ok(doId(b, 'b-like').ficha);
    assert.equal(doId(await f.profHabilidades(prof, '6º'), '6-imperativo').ficha, null);
    assert.match(await falha(f.profHabilidades(ana, '7º')), /Só o professor/);
    assert.match(await falha(f.profHabilidades(prof, '5º')), /Escolha a série/);
  });

  await t.test('editar e restaurar a ficha', async () => {
    assert.match(await falha(f.profSalvarFicha(prof, '7-past', { regra: '' })), /Escreva a regra/);
    assert.match(await falha(f.profSalvarFicha(prof, '7-past', { regra: 'x', check: { pergunta: 'p?', opcoes: ['a'], correta: 0 } })), /2 alternativas/);
    let r = await f.profSalvarFicha(prof, '7-past', { regra: 'Minha regra **nova**.', atencao: ['a1', ''], exemplos: [{ en: 'I went.', pt: 'Eu fui.' }],
      erro: { errado: 'I goed', certo: 'I went', porque: 'irregular' }, check: { pergunta: 'Qual?', opcoes: ['went', 'goed'], correta: 0, explicacao: 'irregular' } });
    assert.deepEqual([doId(r, '7-past').editada, doId(r, '7-past').ficha.regra, doId(r, '7-past').ficha.atencao.length], [true, 'Minha regra **nova**.', 1]);
    r = await f.profRestaurarFicha(prof, '7-past');
    assert.equal(doId(r, '7-past').editada, false);
    assert.match(doId(r, '7-past').ficha.regra, /simple past/);
  });

  await t.test('banco: cadeados dos casos com etiqueta (casos com pistas ficam de fora)', async () => {
    await casos.profImportarCasos(prof, JSON.stringify([
      { id: 'hb-1', serie: '7º', mes: '2027-02', titulo: 'A', evidencias: [], numero: 1, travas: [trava(1, 'EF07LI15', 'simple past'), trava(2, 'EF07LI15', 'simple past'), trava(3, 'EF07LI20', 'can/could')] },
    ]));
    const r = await f.profHabilidades(prof, '7º');
    assert.deepEqual([doId(r, '7-past').cadeadosCasos, doId(r, '7-can').cadeadosCasos, doId(r, '7-pronomes').cadeadosCasos], [2, 1, 0]);
  });

  await t.test('material do claude.ai: pedido, importar (ficha + exercícios ocultos), liberar, apagar', async () => {
    const p = await f.profPedidoMaterialHabilidade(prof, '7-past');
    assert.match(p, /"7-past" = Simple past/);
    assert.match(p, /opcional: esta habilidade já tem ficha/);
    assert.doesNotMatch(await f.profPedidoMaterialHabilidade(prof, '6-imperativo'), /opcional: esta/);
    assert.match(await falha(f.profImportarMaterialHabilidade(prof, '{"tipo":"caso"}')), /não é de material/);
    assert.match(await falha(f.profImportarMaterialHabilidade(prof, MATERIAL('7-xyz'))), /habilidade conhecida/);
    const ruim = MATERIAL('7-past').replace('"certa":"went"', '"certa":"gone"');
    assert.match(await falha(f.profImportarMaterialHabilidade(prof, ruim)), /Exercício 1: "certa"/);
    let r = await f.profImportarMaterialHabilidade(prof, MATERIAL('6-imperativo', { ficha: { regra: 'Imperativo: verbo no início.' } }));
    assert.deepEqual([r.ficha, r.exercicios, r.serie], [true, 2, '6º']);
    const h = doId(r, '6-imperativo');
    assert.deepEqual([!!h.ficha, h.liberados, h.ocultos], [true, 0, 2]);
    const exs = await f.profExerciciosHabilidade(prof, '6-imperativo');
    assert.deepEqual(exs.map((x) => [x.tipo, x.hab, x.certa]), [['completar', '6-imperativo', 0], ['leitura', '6-imperativo', 0]]);
    r = await f.profLiberarMaterialHabilidade(prof, '6-imperativo', true);
    assert.deepEqual([doId(r, '6-imperativo').liberados, doId(r, '6-imperativo').ocultos], [2, 0]);
    const resto = await f.profExcluirExercicio(prof, exs[0].id);
    assert.equal(resto.length, 1);
  });

  t.after(async () => {
    for (const col of ['fichas', 'exercicios', 'casos']) {
      const s = await db().collection(col).get();
      await Promise.all(s.docs.map((d) => d.ref.delete()));
    }
  });
});
