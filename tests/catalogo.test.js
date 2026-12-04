/** Catálogo de habilidades (aba Habilidades): criar com palavras-chave e excluir as criadas pelo professor. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as f from '../api/_lib/fichas.js';
import * as quest from '../api/_lib/questionarios.js';
import { db } from '../api/_lib/base.js';
import { carregarExtras, habilidadeDe } from '../api/_lib/habilidades.js';

const prof = { email: 'professor@escola.test', professor: true };
const ana = { email: 'ana@escola.test', professor: false, turma: '9ºA', serie: '9º' };
const falha = async (p) => { try { await p; return ''; } catch (e) { return e.message; } };
const RUB = (c) => ({ criterio: c, n4: 'ótimo', n3: 'bom', n2: 'regular', n1: 'insuficiente' });

test('Catálogo de habilidades', async (t) => {
  for (const col of ['habilidadesExtras', 'questionarios']) {
    const s = await db().collection(col).get();
    await Promise.all(s.docs.map((d) => d.ref.delete()));
  }
  await carregarExtras(true);
  let id;

  await t.test('criar: com código e palavras-chave; o mesmo nome não duplica; erros', async () => {
    const r = await f.profCriarHabilidade(prof, { serie: '9º', nome: '  Used to ', codigo: 'ef09li99', chaves: 'used to, didn\'t use to; costumava' });
    assert.equal(r.nova, true);
    id = r.id;
    const h = r.habilidades.find((x) => x.id === id);
    assert.deepEqual([h.nome, h.codigo, h.extra, h.chaves], ['Used to', 'EF09LI99', true, ['used to', "didn't use to", 'costumava']]);
    assert.equal(habilidadeDe('9º', 'exercício de costumava').id, id, 'a palavra-chave liga o exercício à habilidade');
    const de2 = await f.profCriarHabilidade(prof, { serie: '9º', nome: 'used TO' });
    assert.deepEqual([de2.id, de2.nova], [id, false]);
    const sem = await f.profCriarHabilidade(prof, { serie: '9º', nome: 'Phrasal verbs' });
    assert.deepEqual(sem.habilidades.find((x) => x.id === sem.id).chaves, ['Phrasal verbs'], 'sem palavras-chave vale o nome');
    assert.match(await falha(f.profCriarHabilidade(prof, { serie: '9º', nome: 'ab' })), /Dê um nome/);
    assert.match(await falha(f.profCriarHabilidade(prof, { serie: 'base', nome: 'Algo novo' })), /Escolha a série/);
    assert.match(await falha(f.profCriarHabilidade(ana, { serie: '9º', nome: 'Algo novo' })), /Só o professor/);
  });

  await t.test('excluir: só as criadas pelo professor e que nenhuma TDA usa', async () => {
    assert.match(await falha(f.profExcluirHabilidade(prof, '9-modais')), /Só dá para excluir habilidades criadas por você/);
    await quest.profImportarQuestionarios(prof, JSON.stringify({ serie: '9º', mes: '2027-09', tdas: [{ id: 'cat-tda', titulo: 'My Childhood', situacao: 's', produto: 'p',
      rubrica: [RUB('Language'), RUB('Content')], habilidades: [id] }] }));
    assert.match(await falha(f.profExcluirHabilidade(prof, id)), /marcada em 1 TDA\(s\) \(ex\.: "My Childhood"\)/);
    await quest.profExcluirQuestionario(prof, 'cat-tda');
    const r = await f.profExcluirHabilidade(prof, id);
    assert.ok(!r.habilidades.some((x) => x.id === id));
    assert.equal((await db().collection('habilidadesExtras').doc(id).get()).exists, false);
    assert.notEqual((habilidadeDe('9º', 'costumava') || {}).id, id);
  });
});
