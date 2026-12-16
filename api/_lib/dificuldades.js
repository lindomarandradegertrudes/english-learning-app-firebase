/**
 * Dificuldades por habilidade (Ciclos, parte 3a). Mesmas regras do app atual (Dificuldades.gs):
 * Fontes: questões do diagnóstico e dos mensais (com detalhe por questão), rubricas das TDAs e cadeados dos casos
 * (1ª jogada: casos do ano, Trilha Base, Meu reforço e treinos da recuperação).
 * Cada observação vale de 0 a 1 (questão certa/errada, nível da rubrica ÷ 4, pontos do cadeado ÷ valor) e pesa mais quando é recente:
 * peso = 1 / (1 + dias / 60). Dificuldade = acerto abaixo de 60% com pelo menos 3 itens.
 */
import { db, erro, alunosCompactos, alunosDaTurmaCompactos, umaVez } from './base.js';
import { catalogoDaSerie, habilidadeDe } from './habilidades.js';

export const LIMIAR_DIFICULDADE = 60;
export const MIN_ITENS_DIFICULDADE = 3;

const dataDe = (t) => (!t ? null : t.toDate ? t.toDate() : new Date(t));
function pesoTempo(t) {
  const d = dataDe(t);
  if (!d || isNaN(d)) return 0.5;
  return 1 / (1 + Math.max(0, (Date.now() - d.getTime()) / 86400000) / 60);
}
const ms = (t) => { const d = dataDe(t); return d && !isNaN(d) ? d.getTime() : 0; };
const json = (s, padrao) => { try { return s ? JSON.parse(s) : padrao; } catch (e) { return padrao; } };

function fonteDoCaso(c, dados) {
  if (dados.reforco || dados.recuperacao) return 'reforco';
  if (c.serie === 'todas') return 'trilha';
  return 'jogos';
}

/**
 * ctx: { questionarios: Map id → { tipo, questoes, tda }, respostas: [...], jogadas: [...] (com estadoJson), casos: Map id → { serie, titulo, dados } }
 * Devolve [{ hab, valor, peso, fonte, titulo, quando }] (quando = data em ms, ou 0 se não houver).
 */
export function observacoes(email, serie, ctx) {
  const obs = [];
  ctx.respostas.forEach((r) => {
    if (r.email !== email) return;
    const q = ctx.questionarios.get(r.questionarioId);
    const detalhe = json(r.detalheJson, null);
    if (!q || !detalhe) return;
    const peso = pesoTempo(r.respondidoEm);
    const quando = ms(r.respondidoEm);
    if (q.tipo === 'tda' && q.tda && Array.isArray(detalhe.rubrica)) {
      detalhe.rubrica.forEach((nivel, i) => {
        const crit = (q.tda.rubrica || [])[i];
        const h = crit ? habilidadeDe(serie, crit.criterio, '') : null;
        if (h && nivel) obs.push({ hab: h.id, valor: Number(nivel) / 4, peso, fonte: 'tda', titulo: q.titulo, quando });
      });
      return;
    }
    if (!Array.isArray(detalhe.acertos)) return;
    detalhe.acertos.forEach((certo, i) => {
      const questao = q.questoes[i];
      const h = questao ? habilidadeDe(serie, questao.topico || '', '') : null;
      if (h) obs.push({ hab: h.id, valor: certo ? 1 : 0, peso, fonte: 'questionario', titulo: q.titulo, quando });
    });
  });
  ctx.jogadas.forEach((j) => {
    if (j.email !== email || Number(j.numero) !== 1) return;
    const c = ctx.casos.get(j.casoId);
    const estado = json(j.estadoJson, null);
    if (!c || !estado) return;
    const peso = pesoTempo(j.atualizadoEm || j.iniciadoEm);
    const quando = ms(j.concluidoEm || j.atualizadoEm || j.iniciadoEm);
    const fonte = fonteDoCaso(c, c.dados);
    estado.travas.forEach((t, i) => {
      const trava = (c.dados.travas || [])[i];
      if (!t.aberta || !trava) return;
      const vistos = new Set();
      (trava.etiquetas || []).forEach((e) => {
        const h = habilidadeDe(serie, e.foco, e.codigo);
        if (!h || vistos.has(h.id)) return;
        vistos.add(h.id);
        obs.push({ hab: h.id, valor: t.valor ? t.pontos / t.valor : 0, peso, fonte, titulo: c.titulo, quando });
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

// Cada perfil de aluno relia todos os questionários; a cópia de 60 s serve as chamadas seguidas (e simultâneas).
let QUESTIONARIOS_PERFIL = null;
async function questionariosDoPerfil() {
  const cache = String(process.env.GCLOUD_PROJECT || '') !== 'demo-english-app';
  if (cache && QUESTIONARIOS_PERFIL && QUESTIONARIOS_PERFIL.ate > Date.now()) return QUESTIONARIOS_PERFIL.v;
  return umaVez('questionarios-perfil', async () => {
    const v = new Map((await db().collection('questionarios').get()).docs.map((d) => [d.id, qDoDoc(d.data())]));
    if (cache) QUESTIONARIOS_PERFIL = { v, ate: Date.now() + 60000 };
    return v;
  });
}

/** Lê o que o perfil de um ou mais alunos precisa (só as respostas e jogadas deles; só os casos jogados). */
export async function contextoDificuldades(emails) {
  const respostas = [], jogadas = [];
  const qsP = questionariosDoPerfil();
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
  const questionarios = await qsP;
  return { questionarios, respostas, jogadas, casos };
}

export async function perfilDoAluno(email, serie, ctx) {
  return perfilDe(email, serie, ctx || await contextoDificuldades([email]));
}

// ---------- Painel do professor (parte 3b): mapa da turma, ficha do aluno e grupos de reforço sugeridos ----------

export const TAMANHO_GRUPO_REFORCO = 5;
const ehProfessor = (eu) => { if (!eu.professor) throw erro('Só o professor pode fazer isso.', 403); };

/** Turmas com alunos (para o seletor do mapa). */
export async function profTurmasMapa(eu) {
  ehProfessor(eu);
  const s = await alunosCompactos();
  const m = new Map();
  s.forEach((a) => m.set(a.turma, a.serie));
  return [...m].map(([turma, serie]) => ({ turma, serie })).sort((a, b) => a.serie.localeCompare(b.serie) || a.turma.localeCompare(b.turma));
}

/** Mapa da turma: aluno × habilidade, média de cada habilidade e grupos de reforço sugeridos. */
export async function profMapaTurma(eu, turma) {
  ehProfessor(eu);
  const alunos = (await alunosDaTurmaCompactos(String(turma || '')))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  if (!alunos.length) throw erro('Turma sem alunos.', 400);
  const serie = alunos[0].serie;
  const ctx = await contextoDificuldades(alunos.map((a) => a.email));
  const usadas = new Set();
  const linhas = alunos.map((a) => {
    const perfil = perfilDe(a.email, serie, ctx);
    const celulas = {};
    perfil.forEach((p) => { celulas[p.id] = { pct: p.pct, n: p.n, dificuldade: p.dificuldade }; usadas.add(p.id); });
    return { email: a.email, nome: a.nome, celulas, fracas: perfil.filter((p) => p.dificuldade).slice(0, 3).map((p) => p.id) };
  });
  const habilidades = catalogoDaSerie(serie).filter((h) => usadas.has(h.id)).map((h) => {
    const vals = linhas.map((l) => l.celulas[h.id]).filter(Boolean);
    return {
      id: h.id, nome: h.nome.replace(/^Base: /, ''), codigo: h.codigo, base: h.codigo === 'BASE' || h.id.startsWith('b-'),
      media: vals.length ? Math.round((vals.reduce((s, v) => s + v.pct, 0) / vals.length) * 10) / 10 : null, alunos: vals.length,
    };
  });
  // Grupos de reforço: alunos com dificuldade na mesma habilidade (2 ou mais), em grupos de até 5, do mais fraco ao menos fraco.
  const grupos = habilidades.map((h) => {
    const com = linhas.filter((l) => l.celulas[h.id] && l.celulas[h.id].dificuldade)
      .sort((a, b) => a.celulas[h.id].pct - b.celulas[h.id].pct)
      .map((l) => ({ nome: l.nome, pct: l.celulas[h.id].pct }));
    const partes = [];
    for (let i = 0; i < com.length; i += TAMANHO_GRUPO_REFORCO) partes.push(com.slice(i, i + TAMANHO_GRUPO_REFORCO));
    return { habilidade: h.nome, codigo: h.codigo, total: com.length, grupos: partes };
  }).filter((g) => g.total >= 2).sort((a, b) => b.total - a.total);
  return { turma, serie, limiar: LIMIAR_DIFICULDADE, minimo: MIN_ITENS_DIFICULDADE, habilidades, linhas, grupos };
}

/** Ficha do aluno: todas as habilidades observadas, com a origem dos itens. */
export async function profFichaHabilidades(eu, email) {
  ehProfessor(eu);
  email = String(email || '').toLowerCase();
  const a = await db().collection('alunos').doc(email).get();
  if (!a.exists) throw erro('Aluno não encontrado.', 404);
  return { nome: a.get('nome'), turma: a.get('turma'), email, perfil: await perfilDoAluno(email, a.get('serie')) };
}
