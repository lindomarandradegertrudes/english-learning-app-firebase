/**
 * Dificuldades por habilidade (Ciclos, parte 3a). Mesmas regras do app atual (Dificuldades.gs):
 * Fontes: questões do diagnóstico e dos mensais (com detalhe por questão), rubricas das TDAs e cadeados dos casos
 * (1ª jogada: casos do ano, Trilha Base, Meu reforço e treinos da recuperação).
 * Cada observação vale de 0 a 1 (questão certa/errada, nível da rubrica ÷ 4, pontos do cadeado ÷ valor) e pesa mais quando é recente:
 * peso = 1 / (1 + dias / 60). Dificuldade = acerto abaixo de 60% com pelo menos 3 itens.
 */
import { db } from './base.js';
import { catalogoDaSerie, habilidadeDe } from './habilidades.js';

export const LIMIAR_DIFICULDADE = 60;
export const MIN_ITENS_DIFICULDADE = 3;

const dataDe = (t) => (!t ? null : t.toDate ? t.toDate() : new Date(t));
function pesoTempo(t) {
  const d = dataDe(t);
  if (!d || isNaN(d)) return 0.5;
  return 1 / (1 + Math.max(0, (Date.now() - d.getTime()) / 86400000) / 60);
}
const json = (s, padrao) => { try { return s ? JSON.parse(s) : padrao; } catch (e) { return padrao; } };

function fonteDoCaso(c, dados) {
  if (dados.reforco || dados.recuperacao) return 'reforco';
  if (c.serie === 'todas') return 'trilha';
  return 'jogos';
}

/**
 * ctx: { questionarios: Map id → { tipo, questoes, tda }, respostas: [...], jogadas: [...] (com estadoJson), casos: Map id → { serie, titulo, dados } }
 * Devolve [{ hab, valor, peso, fonte, titulo }].
 */
export function observacoes(email, serie, ctx) {
  const obs = [];
  ctx.respostas.forEach((r) => {
    if (r.email !== email) return;
    const q = ctx.questionarios.get(r.questionarioId);
    const detalhe = json(r.detalheJson, null);
    if (!q || !detalhe) return;
    const peso = pesoTempo(r.respondidoEm);
    if (q.tipo === 'tda' && q.tda && Array.isArray(detalhe.rubrica)) {
      detalhe.rubrica.forEach((nivel, i) => {
        const crit = (q.tda.rubrica || [])[i];
        const h = crit ? habilidadeDe(serie, crit.criterio, '') : null;
        if (h && nivel) obs.push({ hab: h.id, valor: Number(nivel) / 4, peso, fonte: 'tda', titulo: q.titulo });
      });
      return;
    }
    if (!Array.isArray(detalhe.acertos)) return;
    detalhe.acertos.forEach((certo, i) => {
      const questao = q.questoes[i];
      const h = questao ? habilidadeDe(serie, questao.topico || '', '') : null;
      if (h) obs.push({ hab: h.id, valor: certo ? 1 : 0, peso, fonte: 'questionario', titulo: q.titulo });
    });
  });
  ctx.jogadas.forEach((j) => {
    if (j.email !== email || Number(j.numero) !== 1) return;
    const c = ctx.casos.get(j.casoId);
    const estado = json(j.estadoJson, null);
    if (!c || !estado) return;
    const peso = pesoTempo(j.atualizadoEm || j.iniciadoEm);
    const fonte = fonteDoCaso(c, c.dados);
    estado.travas.forEach((t, i) => {
      const trava = (c.dados.travas || [])[i];
      if (!t.aberta || !trava) return;
      const vistos = new Set();
      (trava.etiquetas || []).forEach((e) => {
        const h = habilidadeDe(serie, e.foco, e.codigo);
        if (!h || vistos.has(h.id)) return;
        vistos.add(h.id);
        obs.push({ hab: h.id, valor: t.valor ? t.pontos / t.valor : 0, peso, fonte, titulo: c.titulo });
      });
    });
  });
  return obs;
}

/** Perfil: uma linha por habilidade observada, da mais fraca para a mais forte. */
export function perfilDe(email, serie, ctx) {
  const cat = new Map(catalogoDaSerie(serie).map((h) => [h.id, h]));
  const por = new Map();
  observacoes(email, serie, ctx).forEach((o) => {
    const h = cat.get(o.hab);
    if (!h) return;
    if (!por.has(o.hab)) por.set(o.hab, { id: o.hab, nome: h.nome.replace(/^Base: /, ''), codigo: h.codigo, soma: 0, peso: 0, n: 0, fontes: {} });
    const p = por.get(o.hab);
    p.soma += o.valor * o.peso;
    p.peso += o.peso;
    p.n += 1;
    p.fontes[o.fonte] = (p.fontes[o.fonte] || 0) + 1;
  });
  return [...por.values()].map((p) => {
    const pct = Math.round((p.soma / p.peso) * 1000) / 10;
    return { id: p.id, nome: p.nome, codigo: p.codigo, n: p.n, fontes: p.fontes, pct, dificuldade: pct < LIMIAR_DIFICULDADE && p.n >= MIN_ITENS_DIFICULDADE };
  }).sort((a, b) => a.pct - b.pct || b.n - a.n);
}

function qDoDoc(d) {
  return { tipo: d.tipo, titulo: d.titulo, questoes: json(d.questoesJson, []), tda: d.tipo === 'tda' ? json(d.tdaJson, null) : null };
}

/** Lê o que o perfil de um ou mais alunos precisa (só as respostas e jogadas deles; só os casos jogados). */
export async function contextoDificuldades(emails) {
  const respostas = [], jogadas = [];
  const qsP = db().collection('questionarios').get();
  for (let i = 0; i < emails.length; i += 30) {
    const parte = emails.slice(i, i + 30);
    const [rs, js] = await Promise.all([
      db().collection('respostas').where('email', 'in', parte).get(),
      db().collection('jogadas').where('email', 'in', parte).get(),
    ]);
    rs.docs.forEach((d) => respostas.push(d.data()));
    js.docs.forEach((d) => { const j = d.data(); if (Number(j.numero) === 1) jogadas.push(j); });
  }
  const ids = [...new Set(jogadas.map((j) => j.casoId))];
  const casos = new Map();
  for (let i = 0; i < ids.length; i += 300) {
    (await db().getAll(...ids.slice(i, i + 300).map((id) => db().collection('casos').doc(id)))).forEach((s) => {
      if (s.exists) casos.set(s.id, { serie: s.get('serie'), titulo: s.get('titulo'), dados: json(s.get('dadosJson'), {}) });
    });
  }
  const questionarios = new Map((await qsP).docs.map((d) => [d.id, qDoDoc(d.data())]));
  return { questionarios, respostas, jogadas, casos };
}

export async function perfilDoAluno(email, serie, ctx) {
  return perfilDe(email, serie, ctx || await contextoDificuldades([email]));
}
