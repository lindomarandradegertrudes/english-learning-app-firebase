/**
 * Ciclos de jogos (Ciclos, parte 2). Mesmas regras do app atual (Ciclos.gs):
 * - Um ciclo é de uma turma, tem mês, prazo e de 1 a 3 casos (missões) da série. Cada caso vale 100 em qualquer degrau.
 * - Os casos do ciclo aparecem para a turma do ciclo mesmo em Rascunho (só enquanto o ciclo está aberto).
 * - Nota do ciclo = média dos casos; caso não concluído no prazo (fim do dia, horário de Brasília) vale 0;
 *   quem não concluiu nenhum no prazo fica sem nota. Vale a 1ª jogada de qualquer versão do caso.
 * - A nota vai para respostas/{ciclo~email} (origem "jogos") e entra no nível como um questionário,
 *   mas só quando o aluno conclui todos os casos no prazo ou quando o professor fecha o ciclo (aí os que faltam valem 0).
 * - Prazo especial por aluno (prorrogação). Reabrir volta a aceitar conclusões no prazo.
 *
 * - Reforço no ciclo (0, 1 ou 2 casos a mais por aluno): escolhidos uma vez para cada aluno (quando ele abre a lista), no banco da série:
 *   casos fora do ciclo, de meses até o do ciclo, que treinam as habilidades mais fracas dele. Entram na nota como os outros.
 *
 * Coleção: ciclos/{id} { id, turma, serie, mes, titulo, missoes:[missao], prazo:'AAAA-MM-DD', status, extensoes:[{email, prazo}],
 *                        reforco: 0|1|2, reforcos:[{email, missoes}], criadoEm, fechadoEm }
 */
import { randomUUID } from 'node:crypto';
import { db, erro, ehTurmaTeste, ehEmailTeste } from './base.js';
import { casosDaLista } from './casos.js';
import { agruparMissoes, degrauDoAluno } from './degraus.js';
import { idResposta, calcularNiveis, recalcularResumosNiveis } from './questionarios.js';
import { habilidadeDe } from './habilidades.js';
import { LIMIAR_DIFICULDADE } from './dificuldades.js';

export const MAX_CASOS_CICLO = 3;
const STATUS_CICLO = ['aberto', 'fechado'];
const FUSO = 'America/Sao_Paulo';

function exigirProfessor(eu) { if (!eu.professor) throw erro('Só o professor pode fazer isso.', 403); }
export const isoSP = (d) => d.toLocaleDateString('en-CA', { timeZone: FUSO });
export const hojeIso = () => isoSP(new Date());
const dataDe = (t) => (!t ? null : t.toDate ? t.toDate() : new Date(t));
const um = (v) => Math.round(v * 10) / 10;

/** Concluído até o fim do dia do prazo (horário de Brasília). */
export function dentroDoPrazo(concluidoEm, prazo) {
  const d = dataDe(concluidoEm);
  return !!(d && prazo && isoSP(d) <= prazo);
}

/** itens: [{ pontos, noPrazo }] de todos os casos do ciclo. Nenhum no prazo → null (sem nota). */
export function notaDoCiclo(itens) {
  if (!itens.length || !itens.some((i) => i.noPrazo)) return null;
  return um(itens.reduce((s, i) => s + (i.noPrazo ? Number(i.pontos) || 0 : 0), 0) / itens.length);
}

export function cicloDoDoc(d) {
  return {
    id: d.id, turma: d.turma, serie: d.serie, mes: d.mes, titulo: d.titulo, missoes: d.missoes || [], prazo: d.prazo,
    status: d.status || 'aberto', extensoes: d.extensoes || [], fechadoEm: d.fechadoEm || null,
    reforco: Math.min(Math.max(Number(d.reforco) || 0, 0), 2), reforcos: d.reforcos || [],
  };
}

/** Todos os casos de um ciclo: os comuns e os de reforço de qualquer aluno. */
export const missoesDoCiclo = (c) => [...new Set(c.missoes.concat(...c.reforcos.map((r) => r.missoes)))];

/** Casos de reforço já escolhidos para o aluno (null = ainda não escolhidos). */
export const reforcosDe = (c, email) => { const r = c.reforcos.find((x) => x.email === email); return r ? r.missoes : null; };
/** Casos do aluno no ciclo: os comuns + os de reforço escolhidos para ele. */
export const missoesDoAluno = (c, email) => c.missoes.concat(reforcosDe(c, email) || []);

export const prazoDoAluno = (c, email) => (c.extensoes.find((x) => x.email === email) || {}).prazo || c.prazo;

async function lerCiclo(id) {
  const s = await db().collection('ciclos').doc(String(id || '')).get();
  if (!s.exists) throw erro('Ciclo não encontrado. Recarregue a página.');
  return cicloDoDoc(s.data());
}

export async function ciclosDaTurma(turma, soAbertos) {
  if (!turma) return [];
  // Aluno Teste (turma "TESTE 7º"): os ciclos de todas as turmas da série.
  const s = ehTurmaTeste(turma) ? await db().collection('ciclos').where('serie', '==', turma.slice(6)).get() : await db().collection('ciclos').where('turma', '==', turma).get();
  return s.docs.map((d) => cicloDoDoc(d.data())).filter((c) => !soAbertos || c.status === 'aberto');
}

/** Missões do banco (sem os treinos da recuperação): Map missao → { titulo, serie, mes, versoes }. */
async function missoesDoBanco(casos) {
  return new Map(agruparMissoes(casos || await casosDaLista()).map((m) => [m.missao, m]));
}

/** 1ªs jogadas dos alunos: Map email → Map casoId → jogada (só os campos leves). */
async function primeirasDos(emails) {
  const res = new Map(emails.map((e) => [e, new Map()]));
  for (let i = 0; i < emails.length; i += 30) {
    const s = await db().collection('jogadas').where('email', 'in', emails.slice(i, i + 30))
      .select('casoId', 'email', 'numero', 'status', 'pontos', 'concluidoEm').get();
    s.docs.forEach((d) => { const j = d.data(); if (Number(j.numero) === 1) res.get(j.email).set(j.casoId, j); });
  }
  return res;
}

/** Situação de um aluno num ciclo: a 1ª jogada de qualquer versão de cada caso. */
export function resultadoNoCiclo(ciclo, email, missoes, primeiras) {
  const prazo = prazoDoAluno(ciclo, email);
  const reforcos = reforcosDe(ciclo, email) || [];
  const itens = missoesDoAluno(ciclo, email).filter((k) => missoes.has(k)).map((k) => {
    const m = missoes.get(k);
    const v = m.versoes.find((c) => primeiras.has(c.id));
    const j = v ? primeiras.get(v.id) : null;
    const feita = !!(j && j.status === 'concluido');
    return {
      missao: k, titulo: m.titulo, reforco: reforcos.includes(k), degrau: v ? Number(v.degrau) || 0 : null, situacao: !j ? 'nao' : j.status,
      pontos: j ? Number(j.pontos) || 0 : null, noPrazo: feita && dentroDoPrazo(j.concluidoEm, prazo),
      concluido_em: feita && dataDe(j.concluidoEm) ? dataDe(j.concluidoEm).toISOString() : '',
    };
  });
  return { prazo, itens, nota: notaDoCiclo(itens) };
}

/**
 * Grava (ou apaga) a nota de jogos dos alunos num ciclo aberto.
 * fechando = true: é o fechamento; grava também quem fez só parte (os casos que faltam valem 0).
 * Sem fechar, só grava quem concluiu todos os casos no prazo.
 */
async function gravarNotasCiclo(ciclo, emails, fechando) {
  if (ciclo.status !== 'aberto' || !emails.length) return;
  const [missoes, prim] = await Promise.all([missoesDoBanco(), primeirasDos(emails)]);
  const refs = emails.map((e) => db().collection('respostas').doc(idResposta(ciclo.id, e)));
  const existentes = await db().getAll(...refs);
  const lote = db().batch();
  const emailsAlterados = [];
  emails.forEach((email, i) => {
    const r = resultadoNoCiclo(ciclo, email, missoes, prim.get(email));
    const semReforco = ciclo.reforco > 0 && !reforcosDe(ciclo, email);
    const completo = !semReforco && r.itens.length > 0 && r.itens.every((x) => x.noPrazo);
    if (r.nota === null || (!fechando && !completo)) {
      if (existentes[i].exists) {
        lote.delete(refs[i]);
        if (typeof existentes[i].get('percentual') === 'number') emailsAlterados.push(email);
      }
      return;
    }
    const antes = existentes[i].exists ? existentes[i].data() : null;
    if (!antes || typeof antes.percentual !== 'number' || antes.percentual !== r.nota) emailsAlterados.push(email);
    lote.set(refs[i], {
      questionarioId: ciclo.id, email, turma: ciclo.turma, pontuacao: Math.round(r.nota * r.itens.length), total: 100 * r.itens.length,
      percentual: r.nota, origem: 'jogos', respondidoEm: antes ? antes.respondidoEm : new Date(),
      detalheJson: JSON.stringify({ casos: r.itens.map((x) => ({ missao: x.missao, degrau: x.degrau, reforco: x.reforco, pontos: x.noPrazo ? x.pontos : 0 })) }),
    });
  });
  await lote.commit();
  await recalcularResumosNiveis(emailsAlterados);
}

/** Quando o aluno conclui a 1ª jogada de um caso: atualiza as notas dos ciclos abertos da turma que têm esse caso. */
export async function atualizarNotasDoAluno(eu, missao) {
  const cs = (await ciclosDaTurma(eu.turma, true)).filter((c) => missoesDoAluno(c, eu.email).includes(missao));
  for (const c of cs) await gravarNotasCiclo(c, [eu.email]);
}

/** O caso (missão) está num ciclo aberto da turma do aluno? Então ele joga mesmo em Rascunho. */
export async function cicloLibera(eu, missao) {
  if (eu.professor || !eu.turma) return false;
  return (await ciclosDaTurma(eu.turma, true)).some((c) => missoesDoAluno(c, eu.email).includes(missao));
}

/**
 * Escolhe os casos de reforço de um aluno num ciclo (uma vez): no banco da série, casos fora do ciclo, de meses até o do ciclo,
 * cujos cadeados treinam as habilidades em que ele tem menor acerto; primeiro os que ele ainda não fez. Sem dados, os mais recentes.
 * perfil: perfilDoAluno; feitas: Set dos casos (ids) que ele já concluiu. Devolve a lista gravada no ciclo.
 */
export async function atribuirReforcos(ciclo, email, perfil, feitas) {
  const pct = new Map(perfil.map((p) => [p.id, p]));
  const s = await db().collection('casos').where('serie', '==', ciclo.serie).get();
  const grupos = new Map();
  s.docs.forEach((d) => {
    const c = d.data();
    if (c.status === 'rec' || c.status === 'reforco') return;
    let dados = {};
    try { dados = JSON.parse(c.dadosJson || '{}'); } catch (e) { return; }
    const k = dados.missao || c.id;
    if (ciclo.missoes.includes(k) || String(dados.mes || c.mes) > ciclo.mes) return;
    if (!grupos.has(k)) grupos.set(k, { missao: k, mes: String(dados.mes || c.mes), habs: new Set(), feito: false });
    const g = grupos.get(k);
    (dados.travas || []).forEach((t) => (t.etiquetas || []).forEach((e) => { const h = habilidadeDe(ciclo.serie, e.foco, e.codigo); if (h) g.habs.add(h.id); }));
    if (feitas.has(c.id)) g.feito = true;
  });
  const candidatos = [...grupos.values()].map((g) => {
    let pontos = 0;
    g.habs.forEach((h) => { const p = pct.get(h); if (p) pontos += Math.max(0, LIMIAR_DIFICULDADE + 20 - p.pct) + (p.dificuldade ? 40 : 0); });
    return { ...g, pontos };
  }).sort((a, b) => (a.feito - b.feito) || (b.pontos - a.pontos) || b.mes.localeCompare(a.mes));
  const escolhidos = candidatos.slice(0, ciclo.reforco).map((c) => c.missao);
  return db().runTransaction(async (tx) => {
    const ref = db().collection('ciclos').doc(ciclo.id);
    const atual = cicloDoDoc((await tx.get(ref)).data());
    const ja = reforcosDe(atual, email);
    if (ja) return ja;
    tx.update(ref, { reforcos: [...atual.reforcos, { email, missoes: escolhidos }] });
    return escolhidos;
  });
}

const emailsDaTurma = async (turma) => (await db().collection('alunos').where('turma', '==', turma).select('email').get()).docs.map((d) => d.id);

/** Ciclos como "avaliações" do tipo Jogos (relatórios). */
export async function ciclosComoAvaliacoes() {
  return (await db().collection('ciclos').select('id', 'serie', 'mes', 'titulo', 'turma').get()).docs.map((d) => {
    const c = d.data();
    return { id: c.id, tipo: 'jogos', serie: c.serie, mes: c.mes, titulo: c.titulo + ' · ' + c.turma, questoes: [], tda: null };
  });
}

// ---------- Professor ----------

export async function profListarCiclos(eu) {
  exigirProfessor(eu);
  const [cs, missoes, alunos, notas] = await Promise.all([
    db().collection('ciclos').get(), missoesDoBanco(), db().collection('alunos').select('turma', 'serie').get(),
    db().collection('respostas').where('origem', '==', 'jogos').select('questionarioId', 'percentual', 'email').get(),
  ]);
  const porTurma = {}, turmas = new Map();
  alunos.docs.forEach((d) => { const a = d.data(); porTurma[a.turma] = (porTurma[a.turma] || 0) + 1; turmas.set(a.turma, a.serie); });
  const ns = notas.docs.map((d) => d.data()).filter((r) => !ehEmailTeste(r.email));
  return {
    turmas: [...turmas].map(([turma, serie]) => ({ turma, serie })).sort((a, b) => a.serie.localeCompare(b.serie) || a.turma.localeCompare(b.turma)),
    ciclos: cs.docs.map((d) => cicloDoDoc(d.data())).map((c) => {
      const deste = ns.filter((r) => r.questionarioId === c.id);
      return {
        id: c.id, turma: c.turma, serie: c.serie, mes: c.mes, titulo: c.titulo, prazo: c.prazo, status: c.status,
        missoes: c.missoes.map((k) => ({ missao: k, titulo: missoes.has(k) ? missoes.get(k).titulo : '(caso excluído)' })),
        alunos: porTurma[c.turma] || 0, comNota: deste.length, extensoes: c.extensoes.length, reforco: c.reforco,
        media: deste.length ? um(deste.reduce((s, r) => s + r.percentual, 0) / deste.length) : null,
      };
    }).sort((a, b) => b.mes.localeCompare(a.mes) || a.turma.localeCompare(b.turma)),
  };
}

/**
 * Cria um ciclo para cada turma marcada (todas da série dos casos) ou edita um ciclo (dados.id).
 * dados: { id?, turmas:[...], titulo, mes:'AAAA-MM', missoes:[missao], prazo:'AAAA-MM-DD' }
 */
export async function profSalvarCiclo(eu, dados) {
  exigirProfessor(eu);
  dados = dados || {};
  const titulo = String(dados.titulo || '').trim().slice(0, 80);
  const mes = String(dados.mes || '').trim();
  const prazo = String(dados.prazo || '').trim();
  const lista = [...new Set((dados.missoes || []).map(String))];
  const reforco = Math.min(Math.max(Number(dados.reforco) || 0, 0), 2);
  if (!titulo) throw erro('Dê um título ao ciclo (ex.: "Jogos de março").');
  if (!/^\d{4}-\d{2}$/.test(mes)) throw erro('Escolha o mês do ciclo.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(prazo)) throw erro('Escolha a data do prazo.');
  if (!lista.length || lista.length > MAX_CASOS_CICLO) throw erro(`Escolha de 1 a ${MAX_CASOS_CICLO} casos.`);
  const missoes = await missoesDoBanco();
  lista.forEach((k) => { if (!missoes.has(k)) throw erro('Caso não encontrado. Recarregue a página.'); });
  const series = new Set(lista.map((k) => missoes.get(k).serie));
  if (series.size !== 1) throw erro('Os casos do ciclo precisam ser da mesma série.');
  const serie = [...series][0];
  if (serie === 'todas') throw erro('Os casos da Trilha Base não entram em ciclos.');
  const col = db().collection('ciclos');

  if (dados.id) {
    const c = await lerCiclo(dados.id);
    if (c.serie !== serie) throw erro(`Os casos precisam ser do ${c.serie} ano, a série da turma ${c.turma}.`);
    // Mudou a quantidade de reforço: cada aluno recebe uma escolha nova.
    await col.doc(c.id).update({ titulo, mes, prazo, missoes: lista, reforco, ...(reforco !== c.reforco ? { reforcos: [] } : {}), atualizadoEm: new Date() });
    await gravarNotasCiclo(await lerCiclo(c.id), await emailsDaTurma(c.turma));
    return profListarCiclos(eu);
  }

  const turmas = [...new Set((dados.turmas || []).map(String))];
  if (!turmas.length) throw erro('Marque pelo menos uma turma.');
  const daSerie = new Map((await db().collection('alunos').select('turma', 'serie').get()).docs.map((d) => [d.get('turma'), d.get('serie')]));
  turmas.forEach((t) => {
    if (!daSerie.has(t)) throw erro('Turma inválida: ' + t);
    if (daSerie.get(t) !== serie) throw erro(`A turma ${t} não é do ${serie} ano.`);
  });
  for (const t of turmas) {
    const c = { id: 'ciclo-' + randomUUID().slice(0, 8), turma: t, serie, mes, titulo, missoes: lista, prazo, status: 'aberto', extensoes: [], reforco, reforcos: [], criadoEm: new Date(), fechadoEm: null };
    await col.doc(c.id).set(c);
    // Quem já concluiu algum desses casos (no prazo) já recebe a nota.
    await gravarNotasCiclo(cicloDoDoc(c), await emailsDaTurma(t));
  }
  return profListarCiclos(eu);
}

/** Fechar congela as notas (depois de recalcular); reabrir volta a aceitar conclusões dentro do prazo. */
export async function profStatusCiclo(eu, id, status) {
  exigirProfessor(eu);
  if (!STATUS_CICLO.includes(status)) throw erro('Situação inválida.');
  const c = await lerCiclo(id);
  const emails = await emailsDaTurma(c.turma);
  if (status === 'fechado') await gravarNotasCiclo(c, emails, true);
  await db().collection('ciclos').doc(c.id).update({ status, fechadoEm: status === 'fechado' ? new Date() : null });
  if (status === 'aberto') await gravarNotasCiclo({ ...c, status }, emails);
  return profListarCiclos(eu);
}

/** Exclui o ciclo e as notas de jogos dele (as jogadas dos alunos continuam guardadas). */
export async function profExcluirCiclo(eu, id) {
  exigirProfessor(eu);
  const c = await lerCiclo(id);
  const notas = await db().collection('respostas').where('questionarioId', '==', c.id).get();
  const lote = db().batch();
  notas.docs.forEach((d) => lote.delete(d.ref));
  lote.delete(db().collection('ciclos').doc(c.id));
  await lote.commit();
  return profListarCiclos(eu);
}

/** Prazo especial para um aluno (data vazia = volta ao prazo da turma). */
export async function profProrrogarCiclo(eu, id, email, data) {
  exigirProfessor(eu);
  email = String(email || '').toLowerCase();
  data = String(data || '').trim();
  if (data && !/^\d{4}-\d{2}-\d{2}$/.test(data)) throw erro('Data inválida.');
  const c = await lerCiclo(id);
  const extensoes = c.extensoes.filter((x) => x.email !== email).concat(data ? [{ email, prazo: data }] : []);
  await db().collection('ciclos').doc(c.id).update({ extensoes });
  await gravarNotasCiclo({ ...c, extensoes }, [email]);
  return profResultadosCiclo(eu, id);
}

export async function profResultadosCiclo(eu, id) {
  exigirProfessor(eu);
  const c = await lerCiclo(id);
  const [casos, alunosSnap, notasSnap] = await Promise.all([
    casosDaLista(), db().collection('alunos').where('turma', '==', c.turma).get(),
    db().collection('respostas').where('questionarioId', '==', c.id).get(),
  ]);
  const niv = await calcularNiveis(alunosSnap.docs);
  const missoes = await missoesDoBanco(casos);
  const alunos = alunosSnap.docs.map((d) => d.data()).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const prim = await primeirasDos(alunos.map((a) => a.email));
  const notas = Object.fromEntries(notasSnap.docs.map((d) => [d.get('email'), d.get('percentual')]));
  const comDegrau = new Set(casos.filter((x) => Number(x.degrau)).map((x) => x.id));
  return {
    ciclo: { id: c.id, titulo: c.titulo, turma: c.turma, serie: c.serie, prazo: c.prazo, status: c.status, mes: c.mes, hoje: hojeIso(), reforco: c.reforco },
    missoes: c.missoes.map((k) => ({ missao: k, titulo: missoes.has(k) ? missoes.get(k).titulo : '(caso excluído)' })),
    linhas: alunos.map((a) => {
      const r = resultadoNoCiclo(c, a.email, missoes, prim.get(a.email));
      return {
        email: a.email, nome: a.nome, prazo: r.prazo, prorrogado: r.prazo !== c.prazo,
        degrauAtual: degrauDoAluno((niv.niveis[a.email] || {}).nivel || '', [...prim.get(a.email).values()], comDegrau),
        itens: r.itens, parcial: r.nota, nota: notas[a.email] != null ? notas[a.email] : null,
        semReforco: c.reforco > 0 && !reforcosDe(c, a.email),
      };
    }),
  };
}
