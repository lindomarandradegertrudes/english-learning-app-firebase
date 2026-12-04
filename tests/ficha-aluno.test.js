/** Ficha 📖 para o aluno (O que estudar da TDA e correção da recuperação): padrão, editada pelo professor e erros. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as f from '../api/_lib/fichas.js';
import { db } from '../api/_lib/base.js';
import { carregarExtras, criarHabilidade } from '../api/_lib/habilidades.js';

const prof = { email: 'professor@escola.test', professor: true };
const ana = { email: 'ana@escola.test', professor: false, turma: '7ºA', serie: '7º' };
const falha = async (p) => { try { await p; return ''; } catch (e) { return e.message; } };

test('Ficha da habilidade para o aluno', async () => {
  for (const col of ['fichas', 'habilidadesExtras']) {
    const s = await db().collection(col).get();
    await Promise.all(s.docs.map((d) => d.ref.delete()));
  }
  await carregarExtras(true);
  let r = await f.alunoFichaHabilidade(ana, '7-past');
  assert.equal(r.nome, 'Simple past');
  assert.match(r.ficha.regra, /simple past/i);
  assert.ok(r.ficha.check.opcoes.length >= 2);
  await f.profSalvarFicha(prof, '7-past', { regra: 'Regra do professor.', check: { pergunta: 'Qual?', opcoes: ['went', 'goed'], correta: 0 } });
  r = await f.alunoFichaHabilidade(ana, '7-past');
  assert.equal(r.ficha.regra, 'Regra do professor.', 'vale a ficha editada');
  assert.ok((await f.alunoFichaHabilidade(ana, 'b-like')).ficha, 'Trilha Base também');
  assert.match(await falha(f.alunoFichaHabilidade(ana, 'nao-existe')), /Habilidade não encontrada/);
  const nova = await criarHabilidade('7º', 'Should for advice', 'EF07LI99');
  await carregarExtras(true);
  assert.match(await falha(f.alunoFichaHabilidade(ana, nova.id || nova)), /ainda não tem ficha/);
  assert.equal((await db().collection('fichasLidas').where('email', '==', ana.email).get()).size, 0, 'não marca como lida');
});
