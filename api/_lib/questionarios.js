/**
 * Questionários (diagnóstico e mensais): importar, abrir por turma com tempo, o aluno responde, resultados,
 * lançar prova impressa e níveis. Mesmas regras do app atual (Questionarios.gs).
 *
 * Coleções (só o servidor lê e grava):
 *   questionarios/{id}  { id, tipo, serie, mes, titulo, conteudo, questoesJson, total, status, monitorar, tempo, cor, aberturas: { turma: ms }, criadoEm }
 *   respostas/{qid~email} { questionarioId, email, turma, pontuacao, total, percentual, detalheJson, origem, respondidoEm }
 *   alunos/{email}.resumoNivel { versao, soma, avaliacoes } — média em cache, atualizada junto às respostas.
 *   config/geral        { faixaBasico, faixaIntermediario, faixaAvancado }
 */
import { db, erro, ehTurmaTeste, comAlunoTeste } from './base.js';
import { apagarTreinos } from './treinos-rec.js';
import { SERIES } from './regras.js';
import { apagarAnexosDaTda } from './anexos.js';

export const NIVEIS = ['Iniciante', 'Básico', 'Intermediário', 'Avançado'];
const LETRAS = ['A', 'B', 'C', 'D', 'E'];
const DIFICULDADES = ['facil', 'media', 'dificil'];
const STATUS_Q = ['rascunho', 'aberto', 'encerrado'];
export const TEMPO_PADRAO_MIN = 60;
const TEMPO_MAXIMO_MIN = 600;
// Envio que chega logo depois do fim (internet lenta, envio automático) ainda vale.
export const TOLERANCIA_ENVIO_MS = 2 * 60 * 1000;
/** Cor de fundo na lista do professor e do aluno (igual ao app antigo); '' = sem cor. */
export const CORES = ['azul', 'verde', 'amarelo', 'laranja', 'rosa', 'lilas', 'ciano', 'cinza'];
export const corValida = (c) => (CORES.includes(String(c || '')) ? String(c) : '');
const FAIXAS_PADRAO = { faixaBasico: 40, faixaIntermediario: 60, faixaAvancado: 80 };

const CACHE_MS = 300000;
const cacheAtivo = () => String(process.env.GCLOUD_PROJECT || '') !== 'demo-english-app';
let listaQuestionariosCache = null;
const cacheResultadosQuestionario = new Map();
export const esquecerCacheQuestionarios = () => {
  listaQuestionariosCache = null;
  cacheResultadosQuestionario.clear();
};

function exigirProfessor(eu) { if (!eu.professor) throw erro('Só o professor pode fazer isso.', 403); }
export const idResposta = (qid, email) => qid + '~' + email;
export const pct = (p, t) => (t ? Math.round((p / t) * 1000) / 10 : 0);
export const horaMin = (ms) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });

// ---------- Leitura e validação ----------

export function doDoc(d) {
  let questoes = [];
  try { questoes = JSON.parse(d.questoesJson || '[]'); } catch (e) { /* corrompido: sem questões */ }
  return {
    id: d.id, tipo: d.tipo, serie: d.serie, mes: d.mes || '', titulo: d.titulo, conteudo: d.conteudo || '', status: d.status || 'rascunho',
    monitorar: d.monitorar !== false, tempo: Number(d.tempo) || 0, cor: corValida(d.cor), aberturas: d.aberturas || {}, aberturasReescrita: d.aberturasReescrita || {}, questoes,
    tda: d.tipo === 'tda' ? (() => { try { return JSON.parse(d.tdaJson || 'null'); } catch (e) { return null; } })() : null,
  };
}

export async function lerQuestionario(id, tx) {
  id = String(id || '');
  if (!/^[\w-]+$/.test(id)) throw erro('Questionário não encontrado.');
  const ref = db().collection('questionarios').doc(id);
  const s = tx ? await tx.get(ref) : await ref.get();
  if (!s.exists) throw erro('Questionário não encontrado.');
  return { ref, q: doDoc(s.data()) };
}

export function validarQuestoes(questoes) {
  if (!Array.isArray(questoes) || !questoes.length) throw erro('O questionário precisa ter pelo menos uma questão.');
  if (questoes.length > 40) throw erro('Máximo de 40 questões por questionário.');
  return questoes.map((q, i) => {
    const n = 'Questão ' + (i + 1) + ': ';
    q = q || {};
    const alternativas = (q.alternativas || []).map((a) => String(a == null ? '' : a).trim());
    if (!String(q.enunciado || '').trim()) throw erro(n + 'enunciado vazio.');
    if (alternativas.length < 2 || alternativas.length > 5) throw erro(n + 'use de 2 a 5 alternativas.');
    if (alternativas.some((a) => !a)) throw erro(n + 'há alternativa vazia.');
    const correta = Number(q.correta);
    if (!(Number.isInteger(correta) && correta >= 0 && correta < alternativas.length)) throw erro(n + 'marque a alternativa correta.');
    return {
      texto_apoio: String(q.texto_apoio || '').trim(), enunciado: String(q.enunciado).trim(), alternativas, correta,
      topico: String(q.topico || '').trim() || 'Geral', dificuldade: DIFICULDADES.includes(q.dificuldade) ? q.dificuldade : 'media',
    };
  });
}

/** marcadas: lista de índices (null = em branco). */
export function corrigir(questoes, marcadas) {
  const acertos = questoes.map((q, i) => marcadas[i] === q.correta);
  const pontuacao = acertos.filter(Boolean).length;
  return { pontuacao, total: questoes.length, percentual: pct(pontuacao, questoes.length), detalhe: { marcadas, acertos } };
}

export const tempoValido = (v, padrao) => (v == null || v === '' ? padrao : Math.min(Math.max(Math.round(Number(v)) || 0, 0), TEMPO_MAXIMO_MIN));

// ---------- Níveis ----------

export async function lerFaixas() {
  const s = await db().collection('config').doc('geral').get();
  const d = s.exists ? s.data() : {};
  return {
    faixaBasico: Number(d.faixaBasico) || FAIXAS_PADRAO.faixaBasico,
    faixaIntermediario: Number(d.faixaIntermediario) || FAIXAS_PADRAO.faixaIntermediario,
    faixaAvancado: Number(d.faixaAvancado) || FAIXAS_PADRAO.faixaAvancado,
  };
}

export function nivelDe(media, f) {
  if (media === null || media === undefined) return '';
  if (media >= f.faixaAvancado) return NIVEIS[3];
  if (media >= f.faixaIntermediario) return NIVEIS[2];
  if (media >= f.faixaBasico) return NIVEIS[1];
  return NIVEIS[0];
}

const VERSAO_RESUMO_NIVEL = 1;
const EMAILS_POR_LOTE = 30;

function resumoValido(resumo) {
  return resumo && resumo.versao === VERSAO_RESUMO_NIVEL &&
    Number.isFinite(resumo.soma) && Number.isInteger(resumo.avaliacoes) && resumo.avaliacoes >= 0;
}

function resumoDaResposta(resumo, faixas) {
  if (!resumo || !resumo.avaliacoes) return null;
  const media = Math.round((resumo.soma / resumo.avaliacoes) * 10) / 10;
  return { media, nivel: nivelDe(media, faixas), avaliacoes: resumo.avaliacoes };
}

function dadosAluno(aluno) {
  return typeof aluno.data === 'function' ? { ...aluno.data(), email: aluno.id } : aluno;
}

function resumirRespostas(docs) {
  const soma = new Map();
  docs.forEach((d) => {
    const r = d.data();
    if (typeof r.percentual !== 'number' || !r.email) return;
    const atual = soma.get(r.email) || { soma: 0, avaliacoes: 0 };
    atual.soma += r.percentual;
    atual.avaliacoes += 1;
    soma.set(r.email, atual);
  });
  return soma;
}

/** Recalcula o resumo somente dos alunos afetados por gravação/exclusão de respostas. */
export async function recalcularResumosNiveis(emails) {
  const lista = [...new Set((emails || []).map((e) => String(e || '').toLowerCase()).filter(Boolean))];
  if (!lista.length) return;
  const lotes = [];
  for (let i = 0; i < lista.length; i += EMAILS_POR_LOTE) lotes.push(lista.slice(i, i + EMAILS_POR_LOTE));
  const [respostas, alunos] = await Promise.all([
    Promise.all(lotes.map((lote) => db().collection('respostas').where('email', 'in', lote).select('email', 'percentual').get())),
    Promise.all(lotes.map((lote) => db().getAll(...lote.map((email) => db().collection('alunos').doc(email))))),
  ]);
  const soma = resumirRespostas(respostas.flatMap((s) => s.docs));
  const refs = new Map(alunos.flat().filter((d) => d.exists).map((d) => [d.id, d.ref]));
  const gravar = [...refs].map(([email, ref]) => ({
    ref, resumo: { versao: VERSAO_RESUMO_NIVEL, ...(soma.get(email) || { soma: 0, avaliacoes: 0 }) },
  }));
  for (let i = 0; i < gravar.length; i += 400) {
    const lote = db().batch();
    gravar.slice(i, i + 400).forEach(({ ref, resumo }) => lote.update(ref, { resumoNivel: resumo }));
    await lote.commit();
  }
}

/** Média simples de todos os questionários respondidos (diagnóstico + mensais) de cada aluno: { email: { media, nivel, avaliacoes } }. */
export async function calcularNiveis(alunosCarregados) {
  const [alunosSnap, faixas] = await Promise.all([
    alunosCarregados ? Promise.resolve(null) : db().collection('alunos').select('email', 'resumoNivel').get(),
    lerFaixas(),
  ]);
  const alunos = (alunosCarregados || alunosSnap.docs).map(dadosAluno);
  if (alunos.every((a) => resumoValido(a.resumoNivel))) {
    const niveis = {};
    alunos.forEach((a) => {
      const resumo = resumoDaResposta(a.resumoNivel, faixas);
      if (resumo) niveis[a.email] = resumo;
    });
    return { niveis, faixas };
  }

  const respostas = await db().collection('respostas').select('email', 'percentual').get();
  const soma = resumirRespostas(respostas.docs);
  const res = {};
  soma.forEach((r, email) => {
    const resumo = { versao: VERSAO_RESUMO_NIVEL, ...r };
    const nivel = resumoDaResposta(resumo, faixas);
    if (nivel) res[email] = nivel;
  });
  const faltantes = alunos.filter((a) => !resumoValido(a.resumoNivel));
  for (let i = 0; i < faltantes.length; i += 400) {
    const lote = db().batch();
    faltantes.slice(i, i + 400).forEach((a) => {
      const resumo = soma.get(a.email) || { soma: 0, avaliacoes: 0 };
      lote.update(db().collection('alunos').doc(a.email), { resumoNivel: { versao: VERSAO_RESUMO_NIVEL, ...resumo } });
    });
    await lote.commit();
  }
  return { niveis: res, faixas };
}

/** Nível de um aluno só (mesma conta de calcularNiveis, lendo só as respostas dele). */
export async function nivelDoAluno(email) {
  const [aluno, faixas] = await Promise.all([db().collection('alunos').doc(email).get(), lerFaixas()]);
  if (aluno.exists && resumoValido(aluno.get('resumoNivel'))) {
    return (resumoDaResposta(aluno.get('resumoNivel'), faixas) || {}).nivel || '';
  }
  const respostas = await db().collection('respostas').where('email', '==', email).select('email', 'percentual').get();
  const soma = resumirRespostas(respostas.docs).get(email) || { soma: 0, avaliacoes: 0 };
  if (aluno.exists) {
    await aluno.ref.update({ resumoNivel: { versao: VERSAO_RESUMO_NIVEL, ...soma } });
  }
  return (resumoDaResposta(soma, faixas) || {}).nivel || '';
}

export async function profSalvarFaixas(eu, f) {
  exigirProfessor(eu);
  const b = Number(f && f.faixaBasico), i = Number(f && f.faixaIntermediario), a = Number(f && f.faixaAvancado);
  if (!(b > 0 && b < i && i < a && a <= 100)) throw erro('As faixas devem ser crescentes: Básico < Intermediário < Avançado ≤ 100.');
  await db().collection('config').doc('geral').set({ faixaBasico: b, faixaIntermediario: i, faixaAvancado: a }, { merge: true });
  esquecerCacheQuestionarios();
  return { faixaBasico: b, faixaIntermediario: i, faixaAvancado: a };
}

// ---------- Aluno ----------

/** O questionário está disponível para a turma agora? Devolve { restanteMs, ate } ou null. */
export function disponivel(q, turma, tolerancia) {
  if (q.status !== 'aberto') return null;
  if (!q.tempo) return { restanteMs: null, ate: '' };
  // Aluno Teste (turma "TESTE 7º"): segue qualquer turma da série (a que fecha mais tarde).
  const ate = ehTurmaTeste(turma) ? Math.max(0, ...Object.values(q.aberturas || {}).map(Number).filter(Boolean)) : Number(q.aberturas[turma]) || 0;
  const agora = Date.now();
  if (ate + (tolerancia || 0) <= agora) return null;
  return { restanteMs: Math.max(0, ate - agora), ate: horaMin(ate) };
}

export async function alunoListarQuestionarios(eu) {
  if (eu.professor) return [];
  const [qs, minhas] = await Promise.all([
    db().collection('questionarios').where('status', '==', 'aberto').where('serie', '==', eu.serie).get(),
    db().collection('respostas').where('email', '==', eu.email).select('questionarioId').get(),
  ]);
  const feitos = new Set(minhas.docs.map((d) => d.data().questionarioId));
  return qs.docs.map((d) => doDoc(d.data())).filter((q) => q.tipo !== 'tda' && !feitos.has(q.id)).map((q) => {
    const a = disponivel(q, eu.turma);
    return a && { id: q.id, titulo: q.titulo, tipo: q.tipo, cor: q.cor, total: q.questoes.length, restanteMs: a.restanteMs, ate: a.ate };
  }).filter(Boolean);
}

/** Entrega as questões SEM o gabarito. O professor abre qualquer um para conferir (modo teste, nada é gravado). */
export async function alunoAbrirQuestionario(eu, id) {
  const { q } = await lerQuestionario(id);
  if (q.tipo === 'tda') throw erro('Esta atividade é uma TDA.');
  let a = { restanteMs: null, ate: '' };
  if (!eu.professor) {
    a = q.serie === eu.serie ? disponivel(q, eu.turma) : null;
    if (!a) throw erro('Este questionário não está disponível para você.');
    if ((await db().collection('respostas').doc(idResposta(q.id, eu.email)).get()).exists) throw erro('Você já respondeu este questionário.');
  }
  return {
    id: q.id, titulo: q.titulo, monitorar: q.monitorar, restanteMs: a.restanteMs, ate: a.ate, teste: !!eu.professor,
    questoes: q.questoes.map((x) => ({ texto_apoio: x.texto_apoio, enunciado: x.enunciado, alternativas: x.alternativas })),
  };
}

export const normalizarSaidas = (s) => {
  const n = (v, max) => Math.min(Math.max(Math.floor(Number(v) || 0), 0), max);
  return { vezes: n(s && s.vezes, 1000), segundos: n(s && s.segundos, 24 * 3600) };
};

/** automatico: envio feito pelo app quando o tempo acabou (questões em branco contam como erro). */
export async function alunoResponder(eu, id, marcadas, saidas, automatico) {
  const { q } = await lerQuestionario(id);
  if (q.tipo === 'tda') throw erro('Esta atividade é uma TDA.');
  if (!Array.isArray(marcadas) || marcadas.length !== q.questoes.length) throw erro('Responda todas as questões.');
  const norm = marcadas.map((m, i) => {
    const n = Number(m);
    return m !== null && m !== '' && Number.isInteger(n) && n >= 0 && n < q.questoes[i].alternativas.length ? n : null;
  });
  if (!automatico && norm.some((m) => m === null)) throw erro('Responda todas as questões.');
  const r = corrigir(q.questoes, norm);
  if (eu.professor) return { teste: true, pontuacao: r.pontuacao, total: r.total, percentual: r.percentual, acertos: r.detalhe.acertos };
  if (q.serie !== eu.serie || !disponivel(q, eu.turma, TOLERANCIA_ENVIO_MS)) throw erro('Este questionário já foi encerrado.');
  if (q.monitorar) r.detalhe.saidas = normalizarSaidas(saidas);
  try {
    await db().collection('respostas').doc(idResposta(q.id, eu.email)).create({
      questionarioId: q.id, email: eu.email, turma: eu.turma, pontuacao: r.pontuacao, total: r.total, percentual: r.percentual,
      detalheJson: JSON.stringify(r.detalhe), origem: 'online', respondidoEm: new Date(),
    });
  } catch (e) {
    if (e.code === 6) throw erro('Você já respondeu este questionário.');
    throw e;
  }
  await recalcularResumosNiveis([eu.email]);
  esquecerCacheQuestionarios();
  return { ok: true };
}

// ---------- Professor ----------

export async function turmasPorSerie() {
  const s = await db().collection('alunos').select('turma', 'serie').get();
  const res = {};
  s.docs.forEach((d) => {
    const a = d.data();
    (res[a.serie] = res[a.serie] || new Set()).add(a.turma);
  });
  Object.keys(res).forEach((k) => { res[k] = [...res[k]].sort(); });
  return res;
}

export async function profListarQuestionarios(eu) {
  exigirProfessor(eu);
  if (cacheAtivo() && listaQuestionariosCache && listaQuestionariosCache.ate > Date.now()) return listaQuestionariosCache.v;
  const [qs, respostas, turmas, alunos] = await Promise.all([
    db().collection('questionarios').get(),
    db().collection('respostas').select('questionarioId', 'email').get(),
    turmasPorSerie(),
    db().collection('alunos').select('serie').get(),
  ]);
  const serieDe = {};
  alunos.docs.forEach((d) => { serieDe[d.id] = d.data().serie; });
  const agora = Date.now();
  const v = qs.docs.map((d) => doDoc(d.data())).filter((q) => q.tipo !== 'tda').map((q) => ({
    id: q.id, tipo: q.tipo, serie: q.serie, mes: q.mes, titulo: q.titulo, status: q.status, monitorar: q.monitorar, tempo: q.tempo, cor: q.cor,
    total: q.questoes.length,
    // Só alunos da lista hoje e da série do questionário.
    respostas: respostas.docs.filter((r) => r.data().questionarioId === q.id && serieDe[r.data().email] === q.serie).length,
    turmas: (turmas[q.serie] || []).map((t) => {
      const ate = Number(q.aberturas[t]) || 0;
      const aberta = q.status === 'aberto' && (q.tempo ? ate > agora : true);
      return { turma: t, aberta, ate: aberta && q.tempo ? horaMin(ate) : '' };
    }),
  })).sort((a, b) => b.mes.localeCompare(a.mes) || a.serie.localeCompare(b.serie) || a.titulo.localeCompare(b.titulo));
  if (cacheAtivo()) listaQuestionariosCache = { v, ate: Date.now() + CACHE_MS };
  return v;
}

/**
 * Importa um questionário ou uma lista (JSON do planejamento). Cada um entra como rascunho.
 * Mesmo id: substitui, mas só enquanto não houver respostas (aí as questões não podem mudar).
 * TDAs (com "rubrica" ou { tdas: [...] }) vão para importarTdas (tdas.js).
 */
export async function profImportarQuestionarios(eu, texto) {
  exigirProfessor(eu);
  let dados;
  try { dados = typeof texto === 'string' ? JSON.parse(texto) : texto; } catch (e) { throw erro('O texto colado não é um JSON válido: ' + e.message); }
  let lista = Array.isArray(dados) ? dados : [dados];
  const avisos = [];
  // Formato do planejamento: { serie, mes, tdas: [...] }.
  if (!Array.isArray(dados) && dados && Array.isArray(dados.tdas)) {
    lista = dados.tdas.map((t) => ({ serie: dados.serie, mes: dados.mes, modo: dados.modo, ...t, tipo: 'tda' }));
  }
  const ehTda = (q) => q && (q.tipo === 'tda' || Array.isArray(q.rubrica));
  const tdas = lista.filter(ehTda);
  lista = lista.filter((q) => !ehTda(q));
  let tdasImportadas = 0;
  if (tdas.length) {
    const { importarTdas } = await import('./tdas.js');
    const r = await importarTdas(tdas);
    tdasImportadas = r.importadas;
    avisos.push(...r.avisos);
  }
  const validos = lista.map((q, i) => {
    const n = 'Item ' + (i + 1) + ': ';
    if (!q || typeof q !== 'object') throw erro(n + 'vazio.');
    if (!SERIES.includes(q.serie)) throw erro(n + 'informe a "serie" (6º, 7º, 8º ou 9º).');
    if (!Array.isArray(q.questoes)) throw erro(n + 'não encontrei a lista "questoes".');
    let questoes;
    try { questoes = validarQuestoes(q.questoes); } catch (e) { throw erro(n + e.message); }
    const id = q.id ? String(q.id).replace(/[^\w-]/g, '-').slice(0, 80) : '';
    return {
      id, tipo: q.tipo === 'mensal' ? 'mensal' : 'diagnostico', serie: q.serie,
      mes: /^\d{4}-\d{2}$/.test(q.mes) ? q.mes : new Date().toISOString().slice(0, 7),
      titulo: String(q.titulo || 'Questionário importado').trim().slice(0, 200), conteudo: String(q.conteudo || '').slice(0, 4000),
      questoes, monitorar: q.monitorar !== false, tempo: tempoValido(q.tempo, TEMPO_PADRAO_MIN),
    };
  });
  if (!validos.length && !tdas.length) throw erro('Nenhum questionário ou TDA no JSON.');
  const col = db().collection('questionarios');
  const agora = new Date();
  for (const q of validos) {
    const ref = q.id ? col.doc(q.id) : col.doc();
    const atual = await ref.get();
    if (atual.exists) {
      const tem = await db().collection('respostas').where('questionarioId', '==', ref.id).limit(1).get();
      const a = atual.data();
      if (!tem.empty && a.questoesJson !== JSON.stringify(q.questoes)) {
        avisos.push(`"${q.titulo}": já tem respostas, então as questões não foram trocadas.`);
        continue;
      }
    }
    await ref.set({
      id: ref.id, tipo: q.tipo, serie: q.serie, mes: q.mes, titulo: q.titulo, conteudo: q.conteudo,
      questoesJson: JSON.stringify(q.questoes), total: q.questoes.length, monitorar: q.monitorar, tempo: q.tempo,
      ...(atual.exists ? { atualizadoEm: agora } : { status: 'rascunho', aberturas: {}, criadoEm: agora, atualizadoEm: agora }),
    }, { merge: true });
  }
  esquecerCacheQuestionarios();
  const { profListarTdas } = await import('./tdas.js');
  const [questionarios, listaTdas] = await Promise.all([profListarQuestionarios(eu), profListarTdas(eu)]);
  return { importados: validos.length, tdas: tdasImportadas, avisos, questionarios, listaTdas };
}

/** Depois de uma ação no questionário ou na TDA, devolve a lista certa para a tela. */
async function listaDe(eu, q) {
  if (q.tipo !== 'tda') return profListarQuestionarios(eu);
  const { profListarTdas } = await import('./tdas.js');
  return profListarTdas(eu);
}

/** Rascunho, aberto (sem tempo: liberado para a série toda) ou encerrado. Fora de "aberto", fecha as turmas com tempo correndo. */
export async function profStatusQuestionario(eu, id, status) {
  exigirProfessor(eu);
  if (!STATUS_Q.includes(status)) throw erro('Situação inválida.');
  const { ref, q } = await lerQuestionario(id);
  await ref.update(status === 'aberto' ? { status } : { status, aberturas: {} });
  esquecerCacheQuestionarios();
  return listaDe(eu, q);
}

/** Abre para as turmas marcadas por "minutos" a partir de agora (0 = sem limite: libera para a série toda). */
export async function profAbrirQuestionarioTurmas(eu, id, turmas, minutos) {
  exigirProfessor(eu);
  const { ref, q } = await lerQuestionario(id);
  const tempo = tempoValido(minutos, q.tempo || TEMPO_PADRAO_MIN);
  if (!tempo) {
    await ref.update({ status: 'aberto', tempo: 0, aberturas: {} });
    esquecerCacheQuestionarios();
    return listaDe(eu, q);
  }
  const validas = (await turmasPorSerie())[q.serie] || [];
  const alvo = (Array.isArray(turmas) ? turmas : []).map(String).filter((t) => validas.includes(t));
  if (!alvo.length) throw erro('Marque pelo menos uma turma do ' + q.serie + ' ano.');
  const ate = Date.now() + tempo * 60 * 1000;
  const aberturas = { ...q.aberturas };
  alvo.forEach((t) => { aberturas[t] = ate; });
  await ref.update({ status: 'aberto', tempo, aberturas });
  esquecerCacheQuestionarios();
  return listaDe(eu, q);
}

/** Encerra agora para as turmas marcadas (quem estava respondendo tem o envio automático do que marcou). */
export async function profEncerrarQuestionarioTurmas(eu, id, turmas) {
  exigirProfessor(eu);
  const { ref, q } = await lerQuestionario(id);
  const aberturas = { ...q.aberturas };
  (Array.isArray(turmas) ? turmas : []).map(String).forEach((t) => { aberturas[t] = Date.now(); });
  await ref.update({ aberturas });
  esquecerCacheQuestionarios();
  return listaDe(eu, q);
}

export async function profExcluirQuestionario(eu, id) {
  exigirProfessor(eu);
  const { ref, q } = await lerQuestionario(id);
  // Respostas (notas) e, nas TDAs, também as entregas, os rascunhos do aluno e os rascunhos da correção com IA.
  const docs = [];
  let emailsResposta = [];
  for (const [col, campo] of [['respostas', 'questionarioId'], ['entregas', 'tdaId'], ['rascunhos', 'tdaId'], ['rascunhosIa', 'tdaId'], ['reescritas', 'tdaId'], ['equipes', 'tdaId'], ['historicoTda', 'tdaId'], ['recuperacoes', 'tdaId'], ['pacotesRec', 'tdaId']]) {
    const encontrados = (await db().collection(col).where(campo, '==', ref.id).get()).docs;
    docs.push(...encontrados);
    if (col === 'respostas') emailsResposta = encontrados.map((d) => d.get('email')).filter(Boolean);
  }
  for (let i = 0; i < docs.length; i += 400) {
    const lote = db().batch();
    docs.slice(i, i + 400).forEach((d) => lote.delete(d.ref));
    await lote.commit();
  }
  await recalcularResumosNiveis(emailsResposta);
  await apagarTreinos(ref.id); // casos de treino da recuperação (e as jogadas)
  await apagarAnexosDaTda(ref.id); // anexos das entregas (listas e arquivos do Storage)
  await ref.delete();
  esquecerCacheQuestionarios();
  return listaDe(eu, q);
}

/** Alunos das turmas da série com a resposta de cada um, e o acerto de cada questão. */
export async function profResultadosQuestionario(eu, id) {
  exigirProfessor(eu);
  const { q } = await lerQuestionario(id);
  if (q.tipo === 'tda') throw erro('TDAs são corrigidas pela rubrica, na tela da TDA.');
  const chaveCache = eu.email + '|' + id;
  if (cacheAtivo()) {
    const atual = cacheResultadosQuestionario.get(chaveCache);
    if (atual && atual.ate > Date.now()) return atual.v;
  }
  const [alunosSnap, rs] = await Promise.all([
    db().collection('alunos').where('serie', '==', q.serie).get(),
    db().collection('respostas').where('questionarioId', '==', q.id).get(),
  ]);
  const respostas = {};
  rs.docs.forEach((d) => {
    const r = d.data();
    let det = null;
    try { det = r.detalheJson ? JSON.parse(r.detalheJson) : null; } catch (e) { /* sem detalhe */ }
    respostas[r.email] = { ...r, detalhe: det };
  });
  const alunos = comAlunoTeste(alunosSnap.docs.map((d) => d.data()), q.serie, (e) => !!respostas[e]).sort((a, b) => a.turma.localeCompare(b.turma) || a.nome.localeCompare(b.nome)).map((a) => {
    const r = respostas[a.email];
    return {
      email: a.email, nome: a.nome, turma: a.turma,
      resposta: r ? {
        pontuacao: r.pontuacao, total: r.total, percentual: r.percentual, origem: r.origem,
        respondido_em: r.respondidoEm && r.respondidoEm.toDate ? r.respondidoEm.toDate().toISOString() : '',
        saidas: r.detalhe && r.detalhe.saidas ? r.detalhe.saidas : null,
        marcadas: r.detalhe && r.detalhe.marcadas ? r.detalhe.marcadas.map((m) => (m === null ? '-' : LETRAS[m])).join('') : '',
        acertos: r.detalhe && r.detalhe.acertos ? r.detalhe.acertos : null,
      } : null,
    };
  });
  const turmas = [...new Set(alunos.map((a) => a.turma))].sort();
  const v = {
    questionario: { id: q.id, titulo: q.titulo, serie: q.serie, mes: q.mes, tipo: q.tipo, status: q.status, total: q.questoes.length,
      questoes: q.questoes.map((x) => ({ enunciado: x.enunciado, alternativas: x.alternativas, correta: x.correta, topico: x.topico, dificuldade: x.dificuldade, texto_apoio: x.texto_apoio })) },
    turmas, alunos,
  };
  if (cacheAtivo()) cacheResultadosQuestionario.set(chaveCache, { v, ate: Date.now() + CACHE_MS });
  return v;
}

/**
 * Prova impressa. valor = letras marcadas ("ABCDA…", "-" para em branco) ou só o número de acertos. Vazio não muda nada.
 * lancamentos: [{ email, valor }]
 */
export async function profLancarRespostas(eu, id, lancamentos) {
  exigirProfessor(eu);
  const { q } = await lerQuestionario(id);
  if (q.tipo === 'tda') throw erro('TDAs são corrigidas pela rubrica, na tela da TDA.');
  const total = q.questoes.length;
  const alunosSnap = await db().collection('alunos').where('serie', '==', q.serie).get();
  const aluno = {};
  alunosSnap.docs.forEach((d) => { aluno[d.id] = d.data(); });
  const itens = (Array.isArray(lancamentos) ? lancamentos : []).filter((l) => l && String(l.valor || '').trim()).map((l) => {
    const email = String(l.email || '').toLowerCase();
    const a = aluno[email];
    if (!a) throw erro(`${email}: não é aluno do ${q.serie} ano.`);
    const bruto = String(l.valor).trim().toUpperCase().replace(/[\s,;.]/g, '');
    let r;
    if (/^\d+$/.test(bruto)) {
      const p = Number(bruto);
      if (p > total) throw erro(`${a.nome}: acertos maiores que o total de questões (${total}).`);
      r = { pontuacao: p, total, percentual: pct(p, total), detalhe: null };
    } else {
      if (bruto.length !== total) throw erro(`${a.nome}: informe ${total} letras (use "-" para questão em branco). Recebi ${bruto.length}.`);
      const marcadas = bruto.split('').map((c, i) => {
        if (c === '-' || c === 'X') return null;
        const k = LETRAS.indexOf(c);
        if (k === -1 || k >= q.questoes[i].alternativas.length) throw erro(`${a.nome}: letra inválida "${c}" na questão ${i + 1}.`);
        return k;
      });
      r = corrigir(q.questoes, marcadas);
    }
    return { a, r };
  });
  if (!itens.length) throw erro('Preencha o resultado de pelo menos um aluno.');
  const lote = db().batch();
  const agora = new Date();
  itens.forEach(({ a, r }) => lote.set(db().collection('respostas').doc(idResposta(q.id, a.email)), {
    questionarioId: q.id, email: a.email, turma: a.turma, pontuacao: r.pontuacao, total: r.total, percentual: r.percentual,
    detalheJson: r.detalhe ? JSON.stringify(r.detalhe) : '', origem: 'impresso', respondidoEm: agora,
  }));
  await lote.commit();
  await recalcularResumosNiveis(itens.map(({ a }) => a.email));
  esquecerCacheQuestionarios();
  return profResultadosQuestionario(eu, id);
}

/** Apaga a resposta do aluno (ele pode responder de novo enquanto estiver aberto). */
export async function profExcluirResposta(eu, id, email) {
  exigirProfessor(eu);
  const { q } = await lerQuestionario(id);
  const emailAluno = String(email || '').toLowerCase();
  await db().collection('respostas').doc(idResposta(q.id, emailAluno)).delete();
  await recalcularResumosNiveis([emailAluno]);
  esquecerCacheQuestionarios();
  return profResultadosQuestionario(eu, id);
}
