/**
 * TDA em grupo: a "equipe" é o grupo congelado naquela TDA (no 1º salvamento de alguém do grupo), com o texto em comum,
 * a vez de escrever (um de cada vez) e o registro de quem alterou o quê (só o professor vê).
 *
 *   equipes/{id}  { id, tdaId, turma, numero, membros: [emails], nomes: { email: nome }, criadoEm,
 *                   tda: { rascunho, vez, sessao }, reescrita: { rascunho, vez, sessao } }
 *     rascunho = { titulo, texto (html), link, atualizadoEm, por }   (o texto do grupo, enviado ou não)
 *     vez      = { email, ate (ms) }  quem está escrevendo; vale até 1 min depois do último salvamento
 *     sessao   = { email, base, histId, inicio, ultimo }  salvamentos seguidos da mesma pessoa viram uma linha só no registro
 *   historicoTda/{id} { tdaId, equipeId, alvo ('tda'|'reescrita'), email, nome, inicio, fim, mais, menos, adicionado, removido, enviou }
 *
 * Quem não tem grupo (ou turma sem grupos) faz a TDA sozinho. Quem já entregou sozinho continua sozinho.
 * As entregas, notas e reescritas continuam uma por aluno (iguais para todos do grupo), então o resto do app não muda.
 */
import { db, erro } from './base.js';
import { idResposta } from './questionarios.js';
import { limparHtml, textoPuro } from './html.js';
import { grupoAtualDoAluno } from './grupos.js';

export const VEZ_MS = 60 * 1000;
const SESSAO_MS = 5 * 60 * 1000;
const quando = (t) => (t && t.toDate ? t.toDate().toISOString() : t instanceof Date ? t.toISOString() : '');

export const ehGrupo = (q) => !!(q && q.tda && q.tda.modo === 'grupo');
const primeiroNome = (n) => String(n || '').split(' ')[0];

export async function equipesDaTda(tdaId) {
  const s = await db().collection('equipes').where('tdaId', '==', tdaId).get();
  return s.docs.map((d) => d.data());
}

/** A equipe do aluno nesta TDA (já congelada) ou null. */
export async function equipeDoAluno(tdaId, email) {
  const s = await db().collection('equipes').where('membros', 'array-contains', email).get();
  return s.docs.map((d) => d.data()).find((e) => e.tdaId === tdaId) || null;
}

/**
 * Para escrever: a equipe já congelada ou, na 1ª vez, uma nova a partir do grupo atual do aluno
 * (sem quem já está em outra equipe desta TDA ou já entregou sozinho). null = faz sozinho.
 */
export async function equipeParaEscrever(q, aluno) {
  if (!ehGrupo(q)) return null;
  const ja = await equipeDoAluno(q.id, aluno.email);
  if (ja) return ja;
  const ent = await db().collection('entregas').doc(idResposta(q.id, aluno.email)).get();
  if (ent.exists) return null;
  const g = await grupoAtualDoAluno(aluno.email, aluno.turma);
  if (!g) return null;
  const [outras, entregas] = await Promise.all([
    equipesDaTda(q.id),
    db().collection('entregas').where('tdaId', '==', q.id).select('email').get(),
  ]);
  const ocupados = new Set(outras.flatMap((e) => e.membros).concat(entregas.docs.map((d) => d.data().email)));
  const membros = g.membros.filter((e) => e === aluno.email || !ocupados.has(e));
  const nomes = {};
  g.membros.forEach((e, i) => { nomes[e] = g.nomes[i] || e; });
  const base = `${q.id}~${aluno.turma}~g${g.numero}`;
  return db().runTransaction(async (tx) => {
    // Dois do grupo começando juntos: o segundo encontra a equipe já criada.
    for (let n = 1; n < 20; n++) {
      const ref = db().collection('equipes').doc(n === 1 ? base : `${base}-${n}`);
      const s = await tx.get(ref);
      if (s.exists) {
        if (s.data().membros.includes(aluno.email)) return s.data();
        continue;
      }
      const e = {
        id: ref.id, tdaId: q.id, turma: aluno.turma, numero: g.numero, membros,
        nomes: Object.fromEntries(membros.map((m) => [m, nomes[m]])), criadoEm: new Date(),
        tda: { rascunho: null, vez: null, sessao: null }, reescrita: { rascunho: null, vez: null, sessao: null },
      };
      tx.set(ref, e);
      return e;
    }
    throw erro('Não deu para montar o grupo desta TDA. Fale com o professor.');
  });
}

/** Para o professor (papel): a equipe congelada ou, se ainda não houver, criada a partir do grupo atual do aluno. */
export async function equipeDoAlunoOuNova(q, aluno) {
  if (!ehGrupo(q)) return null;
  return (await equipeDoAluno(q.id, aluno.email)) || equipeParaEscrever(q, aluno);
}

// ---------- Diferença entre versões (palavras) ----------

const palavras = (s) => String(s || '').split(/\s+/).filter(Boolean);
const trechos = (lista) => {
  const t = lista.filter(Boolean).join(' … ');
  return t.length > 300 ? t.slice(0, 300) + '…' : t;
};

/** Palavras acrescentadas e apagadas de "antes" para "depois" (com os trechos, para o registro). */
export function diferenca(antes, depois) {
  const a = palavras(antes);
  const b = palavras(depois);
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  let fa = a.length, fb = b.length;
  while (fa > i && fb > i && a[fa - 1] === b[fb - 1]) { fa--; fb--; }
  const ma = a.slice(i, fa), mb = b.slice(i, fb);
  const add = [], del = [];
  if (ma.length * mb.length > 250000) {
    add.push(mb.join(' ')); del.push(ma.join(' '));
    return { mais: mb.length, menos: ma.length, adicionado: trechos(add), removido: trechos(del) };
  }
  // LCS por programação dinâmica no trecho do meio.
  const n = ma.length, m = mb.length;
  const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let x = n - 1; x >= 0; x--) for (let y = m - 1; y >= 0; y--) L[x][y] = ma[x] === mb[y] ? L[x + 1][y + 1] + 1 : Math.max(L[x + 1][y], L[x][y + 1]);
  let x = 0, y = 0, mais = 0, menos = 0, runA = [], runD = [];
  const fechar = () => { if (runA.length) { add.push(runA.join(' ')); runA = []; } if (runD.length) { del.push(runD.join(' ')); runD = []; } };
  while (x < n || y < m) {
    if (x < n && y < m && ma[x] === mb[y]) { fechar(); x++; y++; } else if (y < m && (x >= n || L[x][y + 1] >= L[x + 1][y])) { runA.push(mb[y]); mais++; y++; } else { runD.push(ma[x]); menos++; x++; }
  }
  fechar();
  return { mais, menos, adicionado: trechos(add), removido: trechos(del) };
}

const textoComparavel = (r) => (r ? `${r.titulo || ''}\n${textoPuro(r.texto || '')}\n${r.link || ''}` : '');

// ---------- Escrever, a vez e o estado ----------

/** O que o aluno vê do grupo: integrantes, quem está escrevendo e o texto do grupo. */
export function estadoEquipe(e, alvo, email) {
  const st = (e && e[alvo]) || {};
  const agora = Date.now();
  const vez = st.vez && st.vez.ate > agora ? st.vez : null;
  const r = st.rascunho;
  return {
    numero: e.numero, congelado: true, nomes: e.membros.map((m) => e.nomes[m] || m),
    vez: vez ? { nome: primeiroNome(e.nomes[vez.email] || vez.email), minha: vez.email === email, restanteMs: vez.ate - agora } : null,
    rascunho: r ? { titulo: r.titulo || '', texto: limparHtml(r.texto), link: r.link || '', atualizado_em: quando(r.atualizadoEm), por: primeiroNome(e.nomes[r.por] || r.por) } : null,
  };
}

/** Grupo do aluno numa TDA em grupo que ainda não começou (aparece na tela antes de alguém escrever). */
export function estadoGrupoNovo(g) {
  return { numero: g.numero, congelado: false, nomes: g.nomes, vez: null, rascunho: null };
}

/**
 * Salva o texto do grupo (ou envia): confere a vez, renova a vez de quem salvou e registra a alteração.
 * acao: 'salvar' | 'enviar' (enviar libera a vez). Devolve a equipe atualizada.
 */
export async function salvarNaEquipe(e, aluno, alvo, d, acao) {
  const ref = db().collection('equipes').doc(e.id);
  return db().runTransaction(async (tx) => {
    const s = await tx.get(ref);
    if (!s.exists) throw erro('O grupo desta TDA não foi encontrado. Recarregue a página.');
    const eq = s.data();
    if (!eq.membros.includes(aluno.email)) throw erro('Você não faz parte deste grupo. Recarregue a página.');
    const st = eq[alvo] || {};
    const agora = Date.now();
    if (st.vez && st.vez.email !== aluno.email && st.vez.ate > agora) {
      throw erro(`${primeiroNome(eq.nomes[st.vez.email])} está escrevendo agora. Espere a vez (o texto atualiza sozinho).`, 409);
    }
    const antes = textoComparavel(st.rascunho);
    const depois = textoComparavel(d);
    const continua = st.sessao && st.sessao.email === aluno.email && agora - st.sessao.ultimo < SESSAO_MS && st.sessao.histId;
    const histRef = continua ? db().collection('historicoTda').doc(st.sessao.histId) : db().collection('historicoTda').doc();
    const base = continua ? st.sessao.base : antes;
    const inicio = continua ? st.sessao.inicio : agora;
    const dif = diferenca(base, depois);
    const mudou = dif.mais || dif.menos;
    if (mudou || continua || acao === 'enviar') {
      tx.set(histRef, {
        tdaId: eq.tdaId, equipeId: eq.id, alvo, email: aluno.email, nome: eq.nomes[aluno.email] || aluno.email,
        inicio: new Date(inicio), fim: new Date(agora), ...dif, enviou: acao === 'enviar' || !!(continua && st.sessao.enviou),
      });
    }
    const novo = {
      [alvo + '.rascunho']: { titulo: d.titulo || '', texto: d.texto || '', link: d.link || '', atualizadoEm: new Date(agora), por: aluno.email },
      [alvo + '.vez']: acao === 'enviar' ? null : { email: aluno.email, ate: agora + VEZ_MS },
      [alvo + '.sessao']: (mudou || continua || acao === 'enviar')
        ? { email: aluno.email, base, histId: histRef.id, inicio, ultimo: agora, enviou: acao === 'enviar' || !!(continua && st.sessao.enviou) }
        : st.sessao || null,
    };
    tx.update(ref, novo);
    const r = { ...eq };
    r[alvo] = { rascunho: novo[alvo + '.rascunho'], vez: novo[alvo + '.vez'], sessao: novo[alvo + '.sessao'] };
    return r;
  });
}

/** Pegar a vez (se estiver livre) ou passar a vez. Devolve a equipe atualizada. */
export async function mudarVez(e, aluno, alvo, pegar) {
  const ref = db().collection('equipes').doc(e.id);
  return db().runTransaction(async (tx) => {
    const s = await tx.get(ref);
    if (!s.exists) throw erro('O grupo desta TDA não foi encontrado. Recarregue a página.');
    const eq = s.data();
    const st = eq[alvo] || {};
    const agora = Date.now();
    const livre = !st.vez || st.vez.ate <= agora || st.vez.email === aluno.email;
    if (pegar && livre) {
      const vez = { email: aluno.email, ate: agora + VEZ_MS };
      tx.update(ref, { [alvo + '.vez']: vez });
      eq[alvo] = { ...st, vez };
    } else if (!pegar && st.vez && st.vez.email === aluno.email) {
      tx.update(ref, { [alvo + '.vez']: null });
      eq[alvo] = { ...st, vez: null };
    }
    return eq;
  });
}

// ---------- Professor ----------

/** Quanto cada aluno escreveu, por equipe: { equipeId: { email: { mais, menos, vezes } } }. */
export async function contribuicoes(tdaId) {
  const s = await db().collection('historicoTda').where('tdaId', '==', tdaId).get();
  const res = {};
  s.docs.forEach((d) => {
    const h = d.data();
    const c = ((res[h.equipeId] = res[h.equipeId] || {})[h.email] = res[h.equipeId][h.email] || { mais: 0, menos: 0, vezes: 0 });
    c.mais += h.mais || 0;
    c.menos += h.menos || 0;
    c.vezes += 1;
  });
  return res;
}

/** Linha do tempo de uma equipe (só o professor vê). */
export async function historicoDaEquipe(tdaId, equipeId) {
  const s = await db().collection('historicoTda').where('equipeId', '==', equipeId).get();
  return s.docs.map((d) => d.data()).filter((h) => h.tdaId === tdaId)
    .sort((a, b) => quando(a.inicio).localeCompare(quando(b.inicio)))
    .map((h) => ({ alvo: h.alvo, email: h.email, nome: h.nome, inicio: quando(h.inicio), fim: quando(h.fim), mais: h.mais || 0, menos: h.menos || 0,
      adicionado: h.adicionado || '', removido: h.removido || '', enviou: !!h.enviou }));
}
