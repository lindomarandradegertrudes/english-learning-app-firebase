/**
 * Relatórios dos jogos (5e-2), igual ao app atual (RelatoriosJogos.gs): turma por caso, evolução do aluno nos jogos,
 * resumo para a coordenação (por trimestre) e os dados da planilha (Jogadas, Cadeados, Ciclos, Habilidades) que o navegador baixa em Excel.
 * Só contam as 1ªs jogadas (as que valem); os treinos (jogar de novo) aparecem à parte.
 * Ficam de fora: jogadas de teste do professor, alunos com "Teste" no nome e os treinos da recuperação (têm relatório próprio).
 * Tipos de caso: do ano, Trilha Base (série "todas") e Meu reforço (ids "reforco-…").
 *
 * Trimestres: config/geral.trimestresJogos = JSON [{ nome, inicio:'AAAA-MM-DD', fim }] × 3 (padrão: 01/02–15/05, 16/05–31/08, 01/09–20/12).
 */
import { db, erro } from './base.js';
import { casosDaLista, profResultadosCaso, habilidadeDaTrava } from './casos.js';
import { agruparMissoes, historicoDegrau } from './degraus.js';
import { calcularNiveis, nivelDoAluno } from './questionarios.js';
import { cicloDoDoc, missoesDoCiclo, resultadoNoCiclo, prazoDoAluno, dentroDoPrazo, isoSP } from './ciclos.js';
import { contextoDificuldades, observacoes, perfilDe } from './dificuldades.js';
import { catalogoDaSerie } from './habilidades.js';

export const TENDENCIA_MIN = 10;
export const ITENS_TENDENCIA = 4;
const SERIE_TODAS = 'todas';
const CAMPOS_JOGADA = ['casoId', 'email', 'numero', 'status', 'pontos', 'concluidoEm', 'iniciadoEm', 'professor'];
const CACHE_MS = 60000;
const cacheAtivo = () => String(process.env.GCLOUD_PROJECT || '') !== 'demo-english-app';
const cacheOpcoes = new Map();
const cacheMissoes = new Map();
const cacheCaso = new Map();
const cacheAluno = new Map();
const cacheCoord = new Map();

function exigirProfessor(eu) { if (!eu.professor) throw erro('Só o professor pode fazer isso.', 403); }
const ehTeste = (a) => /teste/i.test((a && a.nome) || '');
const dataDe = (t) => (!t ? null : t.toDate ? t.toDate() : new Date(t));
const diaSP = (t) => { const d = dataDe(t); return d && !isNaN(d) ? isoSP(d) : ''; };
const media1 = (l) => (l.length ? Math.round((l.reduce((s, v) => s + v, 0) / l.length) * 10) / 10 : null);
const dataBr = (t) => { const d = dataDe(t); return d ? d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''; };
const json = (s, padrao) => { try { return s ? JSON.parse(s) : padrao; } catch (e) { return padrao; } };

/** Tipo do caso pela jogada: Meu reforço, treino da recuperação, Trilha Base ou caso do ano. */
function tipoDe(casoId, porId) {
  if (String(casoId).startsWith('reforco-')) return 'reforco';
  if (String(casoId).startsWith('rec-')) return 'rec';
  const c = porId.get(casoId);
  if (!c) return '';
  return c.serie === SERIE_TODAS ? 'trilha' : 'ano';
}

/** Resumo da 1ª jogada: pontos (parciais se em andamento), erros, dicas e cadeados revelados. */
function resumoJogada(j) {
  const est = json(j.estadoJson, null);
  const ts = est ? est.travas : [];
  const parcial = ts.reduce((s, t) => s + (Number(t.pontos) || 0), 0);
  return {
    situacao: j.status, pontos: j.status === 'concluido' ? Number(j.pontos) || 0 : parcial,
    erros: ts.reduce((s, t) => s + (t.erros || 0), 0), dicas: ts.reduce((s, t) => s + (t.dicas || 0), 0),
    revelados: ts.filter((t) => t.revelada).length, estado: est,
  };
}

// ---------- Trimestres ----------

function trimestresPadrao() {
  const a = isoSP(new Date()).slice(0, 4);
  return [
    { nome: '1º trimestre', inicio: a + '-02-01', fim: a + '-05-15' },
    { nome: '2º trimestre', inicio: a + '-05-16', fim: a + '-08-31' },
    { nome: '3º trimestre', inicio: a + '-09-01', fim: a + '-12-20' },
  ];
}

export async function lerTrimestres() {
  const s = await db().collection('config').doc('geral').get();
  const t = json(s.exists ? s.get('trimestresJogos') : '', null);
  return Array.isArray(t) && t.length === 3 ? t : trimestresPadrao();
}

export async function profSalvarTrimestres(eu, lista) {
  exigirProfessor(eu);
  if (!Array.isArray(lista) || lista.length !== 3) throw erro('Informe os 3 trimestres.');
  const limpos = lista.map((t, i) => {
    const inicio = String((t && t.inicio) || ''), fim = String((t && t.fim) || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(inicio) || !/^\d{4}-\d{2}-\d{2}$/.test(fim)) throw erro(`Preencha início e fim do ${i + 1}º trimestre.`);
    if (fim < inicio) throw erro(`No ${i + 1}º trimestre, o fim deve ser depois do início.`);
    return { nome: `${i + 1}º trimestre`, inicio, fim };
  });
  if (limpos[1].inicio <= limpos[0].fim || limpos[2].inicio <= limpos[1].fim) throw erro('Os trimestres não podem se sobrepor: cada um deve começar depois do fim do anterior.');
  await db().collection('config').doc('geral').set({ trimestresJogos: JSON.stringify(limpos) }, { merge: true });
  cacheOpcoes.clear();
  cacheCoord.clear();
  return limpos;
}

// ---------- Leitura comum ----------

async function alunosReais() {
  return (await db().collection('alunos').select('email', 'nome', 'turma', 'serie', 'resumoNivel').get()).docs.map((d) => d.data()).filter((a) => !ehTeste(a))
    .sort((a, b) => a.turma.localeCompare(b.turma) || a.nome.localeCompare(b.nome, 'pt-BR'));
}

const turmasDe = (alunos) => [...new Map(alunos.map((a) => [a.turma, { turma: a.turma, serie: a.serie }])).values()]
  .sort((a, b) => a.serie.localeCompare(b.serie) || a.turma.localeCompare(b.turma));

/** Jogadas (sem as do professor e sem as dos treinos da recuperação) dos alunos dados. */
async function jogadasDe(emails, comEstado) {
  const res = [];
  const campos = comEstado ? [...CAMPOS_JOGADA, 'estadoJson'] : CAMPOS_JOGADA;
  for (let i = 0; i < emails.length; i += 30) {
    const s = await db().collection('jogadas').where('email', 'in', emails.slice(i, i + 30)).select(...campos).get();
    s.docs.forEach((d) => { const j = d.data(); if (!j.professor && !String(j.casoId).startsWith('rec-')) res.push(j); });
  }
  return res;
}

/** Tudo o que a coordenação e a planilha usam. */
async function contexto(comEstado) {
  const [alunos, casos, cs] = await Promise.all([alunosReais(), casosDaLista(), db().collection('ciclos').get()]);
  const niv = await calcularNiveis(alunos);
  const jogadas = await jogadasDe(alunos.map((a) => a.email), comEstado);
  const porId = new Map(casos.map((c) => [c.id, c]));
  return {
    alunos, alunoDe: new Map(alunos.map((a) => [a.email, a])), turmas: turmasDe(alunos), casos, porId,
    comDegrau: new Set(casos.filter((c) => Number(c.degrau)).map((c) => c.id)), niveis: niv.niveis,
    jogadas: jogadas.filter((j) => tipoDe(j.casoId, porId)), ciclos: cs.docs.map((d) => cicloDoDoc(d.data())),
  };
}

const primeirasDe = (jogadas, email) => new Map(jogadas.filter((j) => j.email === email && Number(j.numero) === 1).map((j) => [j.casoId, j]));

/** Trilha Base: missões abertas e quantas o aluno concluiu (1ª jogada de qualquer versão). null = ainda não há Trilha. */
function trilhaDo(casos, primeiras) {
  const base = agruparMissoes(casos.filter((c) => c.serie === SERIE_TODAS && c.status === 'aberto'));
  if (!base.length) return null;
  return { total: base.length, feitas: base.filter((m) => m.versoes.some((v) => (primeiras.get(v.id) || {}).status === 'concluido')).length };
}

// ---------- Opções da tela ----------

export async function profRelJogosOpcoes(eu) {
  exigirProfessor(eu);
  const atual = cacheOpcoes.get(eu.email);
  if (cacheAtivo() && atual && atual.ate > Date.now()) return atual.v;
  const [alunos, trimestres] = await Promise.all([alunosReais(), lerTrimestres()]);
  const v = {
    turmas: turmasDe(alunos), trimestres, hoje: isoSP(new Date()),
    alunos: alunos.map((a) => ({ email: a.email, nome: a.nome, turma: a.turma })),
  };
  if (cacheAtivo()) cacheOpcoes.set(eu.email, { v, ate: Date.now() + CACHE_MS });
  return v;
}

/** Casos que a turma jogou ou que estão num ciclo dela (os dos ciclos primeiro, do mais recente). */
export async function profRelJogosMissoes(eu, turma) {
  exigirProfessor(eu);
  turma = String(turma || '');
  const chave = eu.email + '|' + turma;
  const atual = cacheMissoes.get(chave);
  if (cacheAtivo() && atual && atual.ate > Date.now()) return atual.v;
  const alunos = (await alunosReais()).filter((a) => a.turma === turma);
  if (!alunos.length) throw erro('Turma sem alunos.');
  const serie = alunos[0].serie;
  const [casos, cs] = await Promise.all([casosDaLista(), db().collection('ciclos').where('turma', '==', turma).get()]);
  const grupos = agruparMissoes(casos.filter((c) => c.serie === serie || c.serie === SERIE_TODAS));
  const missaoDe = new Map();
  grupos.forEach((g) => g.versoes.forEach((v) => missaoDe.set(v.id, g.missao)));
  const jogaram = new Map();
  (await jogadasDe(alunos.map((a) => a.email))).forEach((j) => {
    const k = missaoDe.get(j.casoId);
    if (!k || Number(j.numero) !== 1) return;
    if (!jogaram.has(k)) jogaram.set(k, new Set());
    jogaram.get(k).add(j.email);
  });
  const ciclos = new Map();
  cs.docs.map((d) => cicloDoDoc(d.data())).forEach((c) => missoesDoCiclo(c).forEach((k) => {
    if (!ciclos.has(k)) ciclos.set(k, []);
    if (!ciclos.get(k).includes(c.titulo)) ciclos.get(k).push(c.titulo);
  }));
  const v = grupos.filter((g) => jogaram.has(g.missao) || ciclos.has(g.missao)).map((g) => ({
    missao: g.missao, titulo: g.titulo, tipo: g.serie === SERIE_TODAS ? 'trilha' : 'ano', mes: g.mes, ordem: g.ordem, numero: g.numero || '',
    ciclos: ciclos.get(g.missao) || [], jogaram: jogaram.has(g.missao) ? jogaram.get(g.missao).size : 0,
  })).sort((a, b) => {
    if (a.tipo !== b.tipo) return a.tipo === 'ano' ? -1 : 1;
    if (a.tipo === 'trilha') return a.ordem - b.ordem;
    return (b.ciclos.length ? 1 : 0) - (a.ciclos.length ? 1 : 0) || String(b.mes).localeCompare(String(a.mes)) || a.titulo.localeCompare(b.titulo);
  });
  if (cacheAtivo()) cacheMissoes.set(chave, { v, ate: Date.now() + CACHE_MS });
  return v;
}

// ---------- 1. Turma por caso ----------

export async function profRelTurmaCaso(eu, turma, missao) {
  exigirProfessor(eu);
  turma = String(turma || '');
  missao = String(missao || '');
  const chave = eu.email + '|' + turma + '|' + missao;
  const atual = cacheCaso.get(chave);
  if (cacheAtivo() && atual && atual.ate > Date.now()) return atual.v;
  const versoes = (await casosDaLista()).filter((c) => c.missao === String(missao || ''));
  if (!versoes.length) throw erro('Caso não encontrado.');
  const r = await profResultadosCaso(eu, versoes[0].id, turma);
  if (r.turma !== turma) throw erro('Este caso não é da série da turma.');
  const cs = (await db().collection('ciclos').where('turma', '==', turma).get()).docs.map((d) => cicloDoDoc(d.data()));
  const ciclo = cs.filter((c) => missoesDoCiclo(c).includes(String(missao))).sort((a, b) => b.mes.localeCompare(a.mes))[0] || null;
  const linhas = r.linhas.filter((l) => !ehTeste(l)).map((l) => ({
    nome: l.nome, email: l.email, situacao: l.situacao, degrau: l.degrau, pontos: l.pontos, erros: l.erros, dicas: l.dicas, revelados: l.revelados,
    treinos: l.treinos, degrauAtual: l.degrauAtual,
    noPrazo: ciclo && l.situacao === 'concluido' ? dentroDoPrazo(l.concluido_em, prazoDoAluno(ciclo, l.email)) : null,
  }));
  const concl = linhas.filter((l) => l.situacao === 'concluido');
  const porDegrau = { 1: 0, 2: 0, 3: 0 };
  linhas.forEach((l) => { if (l.degrau) porDegrau[l.degrau] = (porDegrau[l.degrau] || 0) + 1; });
  const v = {
    caso: { missao, titulo: r.caso.titulo, tipo: r.caso.serie === SERIE_TODAS ? 'trilha' : 'ano', mes: r.caso.mes, numero: versoes[0].numero || '' },
    turma, temDegrau: r.temDegrau,
    ciclo: ciclo ? { titulo: ciclo.titulo, prazo: ciclo.prazo, status: ciclo.status } : null,
    resumo: {
      alunos: linhas.length, jogaram: linhas.filter((l) => l.situacao !== 'nao').length, concluiram: concl.length,
      media: media1(concl.map((l) => l.pontos)), porDegrau,
      dicas: media1(concl.map((l) => l.dicas)), erros: media1(concl.map((l) => l.erros)),
      noPrazo: ciclo ? linhas.filter((l) => l.noPrazo).length : null,
    },
    linhas,
    cadeados: r.versoes.filter((v) => v.jogaram).map((v) => ({
      id: v.id, degrau: v.degrau, jogadas: v.jogaram,
      travas: v.cadeados.map((t) => ({ n: t.n, titulo: t.titulo, habilidade: t.habilidade, chegaram: t.chegaram, acerto: t.acerto, erros: t.erros, dicas: t.dicas, revelados: t.revelados, retomar: t.retomar })),
    })),
  };
  if (cacheAtivo()) cacheCaso.set(chave, { v, ate: Date.now() + CACHE_MS });
  return v;
}

// ---------- 2. Evolução do aluno nos jogos ----------

/** Habilidades: acerto no começo × agora (1ª metade × 2ª metade dos itens de cada uma, em ordem de data; precisa de 4 itens). */
export function tendenciasHabilidades(email, serie, ctx) {
  const cat = new Map(catalogoDaSerie(serie).map((h) => [h.id, h]));
  const por = new Map();
  observacoes(email, serie, ctx).forEach((o) => {
    if (!cat.has(o.hab)) return;
    if (!por.has(o.hab)) por.set(o.hab, []);
    por.get(o.hab).push(o);
  });
  const pct = (l) => (l.length ? Math.round((l.reduce((s, o) => s + o.valor, 0) / l.length) * 1000) / 10 : null);
  return [...por].map(([k, lista]) => {
    const obs = lista.sort((a, b) => a.quando - b.quando);
    const metade = Math.floor(obs.length / 2);
    const inicio = obs.length >= ITENS_TENDENCIA ? pct(obs.slice(0, metade)) : null;
    const agora = obs.length >= ITENS_TENDENCIA ? pct(obs.slice(metade)) : pct(obs);
    const delta = inicio === null ? null : Math.round((agora - inicio) * 10) / 10;
    const h = cat.get(k);
    return {
      nome: h.nome.replace(/^Base: /, ''), codigo: h.codigo, n: obs.length, inicio, agora, delta,
      tendencia: delta === null ? 'poucos' : delta >= TENDENCIA_MIN ? 'melhorou' : delta <= -TENDENCIA_MIN ? 'piorou' : 'estavel',
    };
  }).sort((a, b) => (b.delta === null ? -999 : Math.abs(b.delta)) - (a.delta === null ? -999 : Math.abs(a.delta)) || b.n - a.n);
}

export async function profRelEvolucaoJogos(eu, email) {
  exigirProfessor(eu);
  email = String(email || '').toLowerCase();
  const chave = eu.email + '|' + email;
  const atual = cacheAluno.get(chave);
  if (cacheAtivo() && atual && atual.ate > Date.now()) return atual.v;
  const s = await db().collection('alunos').doc(email).get();
  if (!s.exists) throw erro('Aluno não encontrado.');
  const a = s.data();
  const [casos, nivel, jogadas, cs, notasSnap, dctx] = await Promise.all([
    casosDaLista(), nivelDoAluno(email), jogadasDe([email]), db().collection('ciclos').where('turma', '==', a.turma).get(),
    db().collection('respostas').where('email', '==', email).select('questionarioId', 'percentual', 'origem').get(), contextoDificuldades([email]),
  ]);
  const porId = new Map(casos.map((c) => [c.id, c]));
  const comDegrau = new Set(casos.filter((c) => Number(c.degrau)).map((c) => c.id));
  const primeiras = primeirasDe(jogadas, email);
  const missoes = new Map(agruparMissoes(casos.filter((c) => c.serie !== SERIE_TODAS)).map((m) => [m.missao, m]));
  const notas = new Map(notasSnap.docs.map((d) => d.data()).filter((r) => r.origem === 'jogos').map((r) => [r.questionarioId, r.percentual]));
  const ciclos = cs.docs.map((d) => cicloDoDoc(d.data())).sort((x, y) => x.mes.localeCompare(y.mes) || x.prazo.localeCompare(y.prazo)).map((c) => {
    const r = resultadoNoCiclo(c, email, missoes, primeiras);
    return {
      titulo: c.titulo, mes: c.mes, prazo: r.prazo, status: c.status, nota: notas.has(c.id) ? notas.get(c.id) : null, parcial: r.nota,
      casos: r.itens.length, noPrazo: r.itens.filter((i) => i.noPrazo).length,
    };
  });
  const ano = jogadas.filter((j) => Number(j.numero) === 1 && j.status === 'concluido' && tipoDe(j.casoId, porId) === 'ano');
  const reforcos = jogadas.filter((j) => tipoDe(j.casoId, porId) === 'reforco');
  const v = {
    nome: a.nome, turma: a.turma, serie: a.serie, nivel,
    degrau: historicoDegrau(nivel, jogadas, comDegrau),
    ciclos,
    casosAno: { concluidos: ano.length, media: media1(ano.map((j) => Number(j.pontos) || 0)) },
    trilha: trilhaDo(casos, primeiras),
    reforco: { sessoes: reforcos.length, concluidas: reforcos.filter((j) => j.status === 'concluido').length },
    habilidades: tendenciasHabilidades(email, a.serie, dctx),
  };
  if (cacheAtivo()) cacheAluno.set(chave, { v, ate: Date.now() + CACHE_MS });
  return v;
}

// ---------- 3. Resumo para a coordenação (por trimestre) ----------

const FONTES_JOGO = new Set(['jogos', 'trilha', 'reforco']);

export async function profRelCoordenacao(eu, indice) {
  exigirProfessor(eu);
  const i = Number(indice) || 0;
  const chave = eu.email + '|' + i;
  const atual = cacheCoord.get(chave);
  if (cacheAtivo() && atual && atual.ate > Date.now()) return atual.v;
  const tri = (await lerTrimestres())[i];
  if (!tri) throw erro('Trimestre inválido.');
  const dentro = (dia) => !!dia && dia >= tri.inicio && dia <= tri.fim;
  const ctx = await contexto(false);
  const [notasSnap, dctx] = await Promise.all([
    db().collection('respostas').where('origem', '==', 'jogos').select('questionarioId', 'email', 'percentual').get(),
    contextoDificuldades(ctx.alunos.map((a) => a.email)),
  ]);
  const notas = notasSnap.docs.map((d) => d.data());
  // Ciclo do trimestre: o mês do ciclo ou o prazo caem dentro do período.
  const ciclos = ctx.ciclos.filter((c) => dentro(c.prazo) || dentro(c.mes + '-01'));

  const turmas = ctx.turmas.map((t) => {
    const alunos = ctx.alunos.filter((a) => a.turma === t.turma);
    const emails = new Set(alunos.map((a) => a.email));
    const noPeriodo = ctx.jogadas.filter((j) => emails.has(j.email) && j.status === 'concluido' && dentro(diaSP(j.concluidoEm)));
    const valem = noPeriodo.filter((j) => Number(j.numero) === 1);
    const ano = valem.filter((j) => tipoDe(j.casoId, ctx.porId) === 'ano');
    const trilha = valem.filter((j) => tipoDe(j.casoId, ctx.porId) === 'trilha');
    const reforco = noPeriodo.filter((j) => tipoDe(j.casoId, ctx.porId) === 'reforco');
    const participantes = new Set(ano.concat(trilha).map((j) => j.email));
    const ids = new Set(ciclos.filter((c) => c.turma === t.turma).map((c) => c.id));
    const notasT = notas.filter((r) => ids.has(r.questionarioId) && emails.has(r.email));
    const degraus = { 1: 0, 2: 0, 3: 0 };
    alunos.forEach((a) => {
      const js = ctx.jogadas.filter((j) => j.email === a.email);
      degraus[historicoDegrau((ctx.niveis[a.email] || {}).nivel || '', js, ctx.comDegrau, tri.fim).final]++;
    });
    // Habilidades da turma nos jogos do trimestre (só cadeados de casos, Trilha e treinos).
    const hab = new Map();
    alunos.forEach((a) => observacoes(a.email, t.serie, dctx).forEach((o) => {
      if (!FONTES_JOGO.has(o.fonte) || !o.quando || !dentro(isoSP(new Date(o.quando)))) return;
      if (!hab.has(o.hab)) hab.set(o.hab, { soma: 0, n: 0 });
      const h = hab.get(o.hab);
      h.soma += o.valor; h.n++;
    }));
    const nomes = new Map(catalogoDaSerie(t.serie).map((h) => [h.id, h.nome.replace(/^Base: /, '')]));
    const fracas = [...hab].filter(([k, h]) => h.n >= 5 && nomes.has(k))
      .map(([k, h]) => ({ nome: nomes.get(k), pct: Math.round((h.soma / h.n) * 1000) / 10, n: h.n }))
      .filter((h) => h.pct < 70).sort((a, b) => a.pct - b.pct).slice(0, 3);
    return {
      turma: t.turma, serie: t.serie, alunos: alunos.length, participantes: participantes.size,
      participacao: alunos.length ? Math.round((participantes.size / alunos.length) * 1000) / 10 : null,
      ciclos: ids.size, comNota: notasT.length, mediaCiclos: media1(notasT.map((r) => r.percentual)),
      casosAno: ano.length, mediaCasos: media1(ano.map((j) => Number(j.pontos) || 0)), trilha: trilha.length, reforco: reforco.length,
      degraus, fracas,
    };
  });

  const series = [...new Set(turmas.map((t) => t.serie))].map((s) => {
    const ts = turmas.filter((t) => t.serie === s);
    const soma = (campo) => ts.reduce((acc, t) => acc + t[campo], 0);
    const comNota = ts.filter((t) => t.mediaCiclos !== null);
    const alunos = soma('alunos'), part = soma('participantes'), nNotas = comNota.reduce((acc, t) => acc + t.comNota, 0);
    return {
      serie: s, turmas: ts.length, alunos, participantes: part, participacao: alunos ? Math.round((part / alunos) * 1000) / 10 : null,
      mediaCiclos: nNotas ? Math.round((comNota.reduce((acc, t) => acc + t.mediaCiclos * t.comNota, 0) / nNotas) * 10) / 10 : null,
      casosAno: soma('casosAno'), trilha: soma('trilha'), reforco: soma('reforco'),
    };
  });
  const v = { trimestre: tri, indice: i, gerado: dataBr(new Date()), temTrilha: ctx.casos.some((c) => c.serie === SERIE_TODAS), turmas, series };
  if (cacheAtivo()) cacheCoord.set(chave, { v, ate: Date.now() + CACHE_MS });
  return v;
}

// ---------- 4. Planilha (o navegador monta o .xlsx) ----------

const TIPOS = { ano: 'Caso do ano', trilha: 'Trilha Base', reforco: 'Meu reforço' };
const SITUACAO = { concluido: 'Concluído', andamento: 'Em andamento' };

/** As abas da planilha, iguais às da exportação do app atual: [{ nome, cabecalho, linhas }]. */
export async function profDadosJogos(eu) {
  exigirProfessor(eu);
  const ctx = await contexto(true);
  // Os casos com o JSON (cadeados), inclusive os do Meu reforço.
  const ids = [...new Set(ctx.jogadas.map((j) => j.casoId))];
  const dados = new Map();
  for (let i = 0; i < ids.length; i += 300) {
    (await db().getAll(...ids.slice(i, i + 300).map((id) => db().collection('casos').doc(id)))).forEach((s) => {
      if (s.exists) dados.set(s.id, { titulo: s.get('titulo'), mes: s.get('mes') || '', numero: s.get('numero') || '', degrau: Number(s.get('degrau')) || 0, dados: json(s.get('dadosJson'), {}) });
    });
  }
  const jogadas = ctx.jogadas.filter((j) => dados.has(j.casoId)).sort((x, y) => {
    const a = ctx.alunoDe.get(x.email), b = ctx.alunoDe.get(y.email);
    return a.turma.localeCompare(b.turma) || a.nome.localeCompare(b.nome, 'pt-BR') || ((dataDe(x.iniciadoEm) || 0) - (dataDe(y.iniciadoEm) || 0));
  });
  const abas = [];
  const cad = [];
  abas.push({
    nome: 'Jogadas',
    cabecalho: ['Turma', 'Aluno', 'E-mail', 'Tipo', 'Caso', 'Nº', 'Mês', 'Degrau', 'Tentativa', 'Situação', 'Pontos', 'Erros', 'Dicas', 'Revelados', 'Iniciado em', 'Concluído em'],
    linhas: jogadas.map((j) => {
      const a = ctx.alunoDe.get(j.email), c = dados.get(j.casoId), r = resumoJogada(j);
      const n = Number(j.numero) || 1;
      if (n === 1 && r.estado) {
        r.estado.travas.forEach((t, i) => {
          const tr = (c.dados.travas || [])[i];
          if (!tr || !(t.aberta || t.erros || t.dicas)) return;
          const e = (tr.etiquetas || [])[0] || {};
          cad.push([a.turma, a.nome, c.titulo, c.degrau || '', i + 1, tr.titulo || '', habilidadeDaTrava(a.serie, tr), e.codigo || '',
            t.valor, t.aberta ? t.pontos : '', t.erros, t.dicas, t.aberta ? 'sim' : 'não', t.revelada ? 'sim' : 'não']);
        });
      }
      return [a.turma, a.nome, a.email, TIPOS[tipoDe(j.casoId, ctx.porId)] || '', c.titulo, c.numero, c.mes, c.degrau || '',
        n === 1 ? '1ª (vale)' : `${n}ª (treino)`, SITUACAO[j.status] || j.status, r.pontos, r.erros, r.dicas, r.revelados, dataBr(j.iniciadoEm), dataBr(j.concluidoEm)];
    }),
  });
  abas.push({ nome: 'Cadeados', cabecalho: ['Turma', 'Aluno', 'Caso', 'Degrau', 'Cadeado', 'Título', 'Habilidade', 'Código', 'Valor', 'Pontos', 'Erros', 'Dicas', 'Aberto', 'Revelado'], linhas: cad });

  const missoes = new Map(agruparMissoes(ctx.casos.filter((c) => c.serie !== SERIE_TODAS)).map((m) => [m.missao, m]));
  const notas = new Map((await db().collection('respostas').where('origem', '==', 'jogos').select('questionarioId', 'email', 'percentual').get())
    .docs.map((d) => [d.get('questionarioId') + '~' + d.get('email'), d.get('percentual')]));
  const linhasCic = [];
  ctx.ciclos.slice().sort((a, b) => a.turma.localeCompare(b.turma) || a.mes.localeCompare(b.mes)).forEach((c) => {
    ctx.alunos.filter((a) => a.turma === c.turma).forEach((a) => {
      const r = resultadoNoCiclo(c, a.email, missoes, primeirasDe(ctx.jogadas, a.email));
      const n = notas.get(c.id + '~' + a.email);
      linhasCic.push([c.turma, c.titulo, c.mes, r.prazo, c.status === 'fechado' ? 'Fechado' : 'Aberto', a.nome,
        n != null ? n : '', r.nota != null ? r.nota : '', `${r.itens.filter((x) => x.noPrazo).length} de ${r.itens.length}`]);
    });
  });
  abas.push({ nome: 'Ciclos', cabecalho: ['Turma', 'Ciclo', 'Mês', 'Prazo', 'Situação', 'Aluno', 'Nota (no nível)', 'Média parcial', 'Casos no prazo'], linhas: linhasCic });

  const dctx = await contextoDificuldades(ctx.alunos.map((a) => a.email));
  const linhasHab = [];
  ctx.alunos.forEach((a) => perfilDe(a.email, a.serie, dctx).forEach((p) => linhasHab.push([a.turma, a.nome, p.nome, p.codigo, p.pct, p.n, p.dificuldade ? 'sim' : ''])));
  abas.push({ nome: 'Habilidades', cabecalho: ['Turma', 'Aluno', 'Habilidade', 'Código', 'Acerto (%)', 'Itens', 'Dificuldade'], linhas: linhasHab });

  abas.forEach((x) => { if (!x.linhas.length) x.linhas = [x.cabecalho.map((_, i) => (i === 0 ? 'Sem dados' : ''))]; });
  return { abas, gerado: dataBr(new Date()) };
}
