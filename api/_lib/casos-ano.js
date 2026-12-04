/**
 * Botão "Carregar casos do ano" (como no app antigo, profCarregarCasosPadrao):
 * - os casos do ano (6º–9º, ★/★★/★★★) entram na lista de casos: os novos em Rascunho; os que já existem
 *   (ex.: vindos da migração, com o mesmo id) são atualizados e mantêm a situação;
 * - os exercícios avulsos do app antigo (casos ocultos que só alimentavam o Meu reforço) viram exercícios do banco das
 *   habilidades, com o mesmo id da migração (não duplicam). Os novos entram liberados, como no app antigo; os que já
 *   existem mantêm o "liberado" que o professor escolheu.
 */
import { db, erro } from './base.js';
import { carregarExtras } from './habilidades.js';
import { exerciciosDoAvulso } from './migracao.js';
import { profImportarCasos } from './casos.js';

export async function profCarregarCasosAno(eu) {
  if (!eu.professor) throw erro('Só o professor pode fazer isso.', 403);
  await carregarExtras();
  const { CASOS_ANO } = await import('./casos-ano-dados.js');
  const casos = CASOS_ANO.filter((c) => !c.avulso);
  const agora = new Date();
  const exs = CASOS_ANO.filter((c) => c.avulso)
    .flatMap((c) => exerciciosDoAvulso(c.id, c.serie, 'aberto', c, { agora }))
    .filter((x) => !x.erro)
    .map((x) => ({ ...x, lote: 'casos-do-ano' }));
  const col = db().collection('exercicios');
  const existentes = await db().getAll(...exs.map((x) => col.doc(x.id)));
  for (let i = 0; i < exs.length; i += 400) {
    const b = db().batch();
    exs.slice(i, i + 400).forEach((x, k) => {
      const atual = existentes[i + k];
      b.set(col.doc(x.id), atual.exists ? { ...x, liberado: !!atual.get('liberado'), criadoEm: atual.get('criadoEm') || agora } : x);
    });
    await b.commit();
  }
  const r = await profImportarCasos(eu, casos);
  const missoes = new Set(casos.map((c) => c.missao || c.id)).size;
  return { ...r, missoes, exercicios: exs.length };
}
