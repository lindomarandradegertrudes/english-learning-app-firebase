/**
 * Entregas diárias (igual ao app atual): o professor registra as aulas e marca, para cada aluno, se entregou a tarefa do dia.
 * O percentual de entregas no período vira um bônus (vermelho 0 · laranja 0,2 · amarelo 0,5 · verde 1,0).
 * O bônus não altera o nível nem os grupos.
 *
 * Status de cada marcação: 'E' entregou · 'N' não entregou · 'D' dispensado (não conta) · '' pendente (não conta).
 *
 *   periodos/{id}         { id, nome, inicio, fim ('aaaa-mm-dd'), status ('aberto'|'fechado'), fechadoEm }
 *   aulas/{id}            { id, turma, data, descricao, criadoEm }
 *   marcacoes/{aula~email} { aulaId, email, turma, data, status, atualizadoEm }
 *   config/geral          { diariaVerde, diariaAmarelo, diariaLaranja } (percentual mínimo de cada faixa)
 */
import { randomUUID } from 'node:crypto';
import { db, erro } from './base.js';
import { turmasPorSerie } from './questionarios.js';

export const STATUS_DIARIA = ['E', 'N', 'D', ''];
const FAIXAS_BONUS = [
  { cor: 'verde', rotulo: 'Verde', bonus: 1.0, chave: 'diariaVerde', padrao: 100 },
  { cor: 'amarelo', rotulo: 'Amarelo', bonus: 0.5, chave: 'diariaAmarelo', padrao: 80 },
  { cor: 'laranja', rotulo: 'Laranja', bonus: 0.2, chave: 'diariaLaranja', padrao: 50 },
  { cor: 'vermelho', rotulo: 'Vermelho', bonus: 0, chave: null, padrao: 0 },
];

function exigirProfessor(eu) { if (!eu.professor) throw erro('Só o professor pode fazer isso.', 403); }

/** Hoje em Joinville, 'aaaa-mm-dd'. */
export function hoje() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

function validarData(s, rotulo) {
  s = String(s || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || isNaN(Date.parse(s))) throw erro('Informe ' + rotulo + ' válida.');
  return s;
}

const br = (s) => s.split('-').reverse().join('/');
const novoId = (letra) => letra + randomUUID().replace(/-/g, '').slice(0, 10);
const quando = (t) => (t && t.toDate ? t.toDate().toISOString() : '');

export async function lerFaixasDiarias() {
  const s = await db().collection('config').doc('geral').get();
  const cfg = s.exists ? s.data() : {};
  return FAIXAS_BONUS.map((f) => ({ cor: f.cor, rotulo: f.rotulo, bonus: f.bonus, minimo: f.chave ? (Number(cfg[f.chave]) || f.padrao) : 0 }));
}

function faixaDe(percentual, faixas) {
  return faixas.find((f) => percentual >= f.minimo) || faixas[faixas.length - 1];
}

/** Resumo de um aluno num conjunto de aulas. marcacaoDe: (aulaId) -> status. */
export function resumoDiarias(aulas, marcacaoDe, faixas) {
  const c = { entregues: 0, naoEntregues: 0, dispensadas: 0, pendentes: 0 };
  aulas.forEach((a) => {
    const s = marcacaoDe(a.id);
    if (s === 'E') c.entregues++;
    else if (s === 'N') c.naoEntregues++;
    else if (s === 'D') c.dispensadas++;
    else c.pendentes++;
  });
  const validas = c.entregues + c.naoEntregues;
  c.total = validas;
  c.percentual = validas ? Math.round((c.entregues / validas) * 1000) / 10 : null;
  const f = validas ? faixaDe(c.percentual, faixas) : null;
  c.cor = f ? f.cor : null;
  c.bonus = f ? f.bonus : null;
  // Próxima faixa alcançável: quantas entregas seguidas faltam (verde fica impossível depois de um ❌).
  c.proxima = null;
  if (f) {
    const idx = faixas.indexOf(f);
    for (let i = idx - 1; i >= 0; i--) {
      const alvo = faixas[i];
      if (alvo.minimo >= 100 && c.naoEntregues > 0) continue;
      // Contas em inteiros (percentuais) para não errar por arredondamento: (m·v − 100·e) / (100 − m).
      const m = alvo.minimo;
      const faltam = m >= 100 ? 0 : Math.max(0, Math.ceil((m * validas - 100 * c.entregues) / (100 - m)));
      c.proxima = { cor: alvo.cor, rotulo: alvo.rotulo, bonus: alvo.bonus, faltam };
      break;
    }
  }
  return c;
}

async function lerPeriodos() {
  const s = await db().collection('periodos').get();
  return s.docs.map((d) => {
    const p = d.data();
    return { id: p.id, nome: p.nome, inicio: p.inicio, fim: p.fim, status: p.status || 'aberto', fechado_em: quando(p.fechadoEm) };
  }).sort((a, b) => a.inicio.localeCompare(b.inicio));
}

const periodoDaData = (data, periodos) => periodos.find((p) => p.inicio <= data && data <= p.fim) || null;
const periodoAtual = (periodos) => periodoDaData(hoje(), periodos) || periodos.filter((p) => p.inicio <= hoje()).pop() || null;

async function aulasDaTurma(turma, periodo) {
  if (!periodo) return [];
  const s = await db().collection('aulas').where('turma', '==', turma).get();
  return s.docs.map((d) => d.data()).filter((a) => a.data >= periodo.inicio && a.data <= periodo.fim)
    .map((a) => ({ id: a.id, turma: a.turma, data: a.data, descricao: a.descricao || '' }))
    .sort((a, b) => a.data.localeCompare(b.data) || a.id.localeCompare(b.id));
}

// ---------- Aluno ----------

/** Período em andamento (ou o mais recente já iniciado) com as aulas da turma e o bônus atual. */
export async function alunoDiarias(eu) {
  if (eu.professor) return null;
  const periodos = await lerPeriodos();
  const periodo = periodoAtual(periodos);
  if (!periodo) return null;
  const [aulas, minhasSnap, faixas] = await Promise.all([
    aulasDaTurma(eu.turma, periodo),
    db().collection('marcacoes').where('email', '==', eu.email).get(),
    lerFaixasDiarias(),
  ]);
  const minhas = {};
  minhasSnap.docs.forEach((d) => { minhas[d.data().aulaId] = d.data().status; });
  return {
    periodo: { nome: periodo.nome, inicio: periodo.inicio, fim: periodo.fim, fechado: periodo.status === 'fechado' },
    faixas, resumo: resumoDiarias(aulas, (id) => minhas[id] || '', faixas),
    aulas: aulas.map((a) => ({ data: a.data, descricao: a.descricao, status: minhas[a.id] || '' })),
  };
}

// ---------- Professor ----------

async function turmasValidas() {
  const porSerie = await turmasPorSerie();
  return Object.values(porSerie).flat().sort();
}

export async function profDiariasDados(eu, turma, periodoId) {
  exigirProfessor(eu);
  const [periodos, turmas, faixas] = await Promise.all([lerPeriodos(), turmasValidas(), lerFaixasDiarias()]);
  turma = turmas.includes(turma) ? turma : turmas[0] || '';
  const periodo = periodos.find((p) => p.id === periodoId) || periodoAtual(periodos) || periodos[0] || null;
  const [alunosSnap, aulas, marcSnap] = await Promise.all([
    turma ? db().collection('alunos').where('turma', '==', turma).get() : null,
    turma ? aulasDaTurma(turma, periodo) : [],
    turma ? db().collection('marcacoes').where('turma', '==', turma).get() : null,
  ]);
  const ids = new Set(aulas.map((a) => a.id));
  const marcacoes = {};
  if (marcSnap) marcSnap.docs.forEach((d) => { const m = d.data(); if (ids.has(m.aulaId) && m.status) marcacoes[m.aulaId + '|' + m.email] = m.status; });
  return {
    turma, turmas, periodos, periodo, hoje: hoje(), faixas, aulas, marcacoes,
    alunos: alunosSnap ? alunosSnap.docs.map((d) => ({ email: d.data().email, nome: d.data().nome })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')) : [],
  };
}

// ---------- Períodos ----------

export async function profSalvarPeriodo(eu, dados) {
  exigirProfessor(eu);
  dados = dados || {};
  const nome = String(dados.nome || '').trim().slice(0, 80);
  if (!nome) throw erro('Dê um nome ao período (ex.: 1º trimestre, Outubro).');
  const inicio = validarData(dados.inicio, 'a data de início');
  const fim = validarData(dados.fim, 'a data de fim');
  if (fim < inicio) throw erro('A data de fim deve ser depois da data de início.');
  const id = String(dados.id || '');
  const periodos = await lerPeriodos();
  const conflito = periodos.find((p) => p.id !== id && !(fim < p.inicio || inicio > p.fim));
  if (conflito) throw erro(`As datas se sobrepõem ao período "${conflito.nome}" (${br(conflito.inicio)} a ${br(conflito.fim)}).`);
  if (id) {
    const atual = periodos.find((p) => p.id === id);
    if (!atual) throw erro('Período não encontrado. Recarregue a página.');
    if (atual.status === 'fechado') throw erro('Reabra o período antes de alterar as datas.');
    await db().collection('periodos').doc(id).update({ nome, inicio, fim });
  } else {
    const novo = novoId('P');
    await db().collection('periodos').doc(novo).set({ id: novo, nome, inicio, fim, status: 'aberto', criadoEm: new Date() });
  }
  return lerPeriodos();
}

export async function profExcluirPeriodo(eu, id) {
  exigirProfessor(eu);
  const p = (await lerPeriodos()).find((x) => x.id === id);
  if (!p) throw erro('Período não encontrado.');
  if (p.status === 'fechado') throw erro('Reabra o período antes de excluí-lo.');
  await db().collection('periodos').doc(id).delete();
  return lerPeriodos();
}

/** Fecha (marcações ficam bloqueadas) ou reabre o período. */
export async function profFecharPeriodo(eu, id, fechar) {
  exigirProfessor(eu);
  const ref = db().collection('periodos').doc(String(id || ''));
  if (!(await ref.get()).exists) throw erro('Período não encontrado.');
  await ref.update(fechar === false ? { status: 'aberto' } : { status: 'fechado', fechadoEm: new Date() });
  return lerPeriodos();
}

async function periodoAbertoDaData(data) {
  const p = periodoDaData(data, await lerPeriodos());
  if (!p) throw erro(`A data ${br(data)} não está em nenhum período. Crie o período em "Períodos" primeiro.`);
  if (p.status === 'fechado') throw erro(`O período "${p.nome}" está fechado. Reabra-o para alterar.`);
  return p;
}

// ---------- Aulas ----------

export async function profSalvarAula(eu, dados) {
  exigirProfessor(eu);
  dados = dados || {};
  const turma = String(dados.turma || '');
  if (!(await turmasValidas()).includes(turma)) throw erro('Escolha uma turma.');
  const data = validarData(dados.data, 'a data da aula');
  const periodo = await periodoAbertoDaData(data);
  const descricao = String(dados.descricao || '').trim().slice(0, 300);
  const id = String(dados.id || '');
  if (id) {
    const ref = db().collection('aulas').doc(id);
    const atual = await ref.get();
    if (!atual.exists) throw erro('Aula não encontrada. Recarregue a página.');
    await periodoAbertoDaData(atual.data().data);
    await ref.update({ data, descricao });
    // As marcações guardam a data (para a planilha): acompanha a mudança.
    const ms = await db().collection('marcacoes').where('aulaId', '==', id).get();
    if (!ms.empty) { const lote = db().batch(); ms.docs.forEach((d) => lote.update(d.ref, { data })); await lote.commit(); }
  } else {
    const novo = novoId('A');
    await db().collection('aulas').doc(novo).set({ id: novo, turma, data, descricao, criadoEm: new Date() });
  }
  return profDiariasDados(eu, turma, String(dados.periodoId || periodo.id));
}

export async function profExcluirAula(eu, id, periodoId) {
  exigirProfessor(eu);
  const ref = db().collection('aulas').doc(String(id || ''));
  const s = await ref.get();
  if (!s.exists) throw erro('Aula não encontrada.');
  const aula = s.data();
  await periodoAbertoDaData(aula.data);
  const ms = await db().collection('marcacoes').where('aulaId', '==', aula.id).get();
  const docs = ms.docs.map((d) => d.ref).concat([ref]);
  for (let i = 0; i < docs.length; i += 400) {
    const lote = db().batch();
    docs.slice(i, i + 400).forEach((r) => lote.delete(r));
    await lote.commit();
  }
  return profDiariasDados(eu, aula.turma, periodoId);
}

// ---------- Marcações ----------

/** Salva várias marcações de uma vez: [{ aula_id, email, status }]. A última da lista vale. */
export async function profSalvarMarcacoes(eu, lista) {
  exigirProfessor(eu);
  if (!Array.isArray(lista) || !lista.length) return { salvas: 0 };
  if (lista.length > 2000) throw erro('Marcações demais de uma vez.');
  const ultimas = {};
  lista.forEach((m) => { ultimas[String(m && m.aula_id) + '|' + String(m && m.email || '').toLowerCase()] = m; });
  const idsAulas = [...new Set(Object.values(ultimas).map((m) => String(m.aula_id)))];
  const [aulaDocs, periodos] = await Promise.all([
    Promise.all(idsAulas.map((x) => db().collection('aulas').doc(x).get())),
    lerPeriodos(),
  ]);
  const aulas = {};
  aulaDocs.forEach((d) => { if (d.exists) aulas[d.id] = d.data(); });
  const turmas = [...new Set(Object.values(aulas).map((a) => a.turma))];
  const daTurma = {};
  for (const t of turmas) {
    (await db().collection('alunos').where('turma', '==', t).select('email').get()).docs.forEach((d) => { daTurma[d.data().email] = t; });
  }
  const limpas = Object.values(ultimas).map((m) => {
    const aula = aulas[String(m.aula_id)];
    const email = String(m.email || '').toLowerCase();
    const status = String(m.status || '');
    if (!aula) throw erro('Aula não encontrada. Recarregue a página.');
    if (!STATUS_DIARIA.includes(status)) throw erro('Marcação inválida.');
    if (daTurma[email] !== aula.turma) throw erro(`Aluno fora da turma ${aula.turma}. Recarregue a página.`);
    const p = periodoDaData(aula.data, periodos);
    if (!p || p.status === 'fechado') throw erro('Esta aula está num período fechado.');
    return { aula, email, status };
  });
  const agora = new Date();
  for (let i = 0; i < limpas.length; i += 400) {
    const lote = db().batch();
    limpas.slice(i, i + 400).forEach(({ aula, email, status }) => {
      const ref = db().collection('marcacoes').doc(aula.id + '~' + email);
      if (status) lote.set(ref, { aulaId: aula.id, email, turma: aula.turma, data: aula.data, status, atualizadoEm: agora });
      else lote.delete(ref);
    });
    await lote.commit();
  }
  return { salvas: limpas.length };
}

// ---------- Faixas e planilha ----------

/** Percentual mínimo de cada faixa (verde ≥ amarelo ≥ laranja). */
export async function profSalvarFaixasDiarias(eu, verde, amarelo, laranja) {
  exigirProfessor(eu);
  const [v, a, l] = [verde, amarelo, laranja].map(Number);
  if (![v, a, l].every((x) => Number.isFinite(x) && x > 0 && x <= 100)) throw erro('Use percentuais entre 1 e 100.');
  if (!(v > a && a > l)) throw erro('As faixas precisam diminuir: Verde > Amarelo > Laranja.');
  await db().collection('config').doc('geral').set({ diariaVerde: v, diariaAmarelo: a, diariaLaranja: l }, { merge: true });
  return lerFaixasDiarias();
}

/** Tudo do período, de todas as turmas (para o arquivo Excel montado no navegador). */
export async function profPlanilhaDiarias(eu, periodoId) {
  exigirProfessor(eu);
  const p = (await lerPeriodos()).find((x) => x.id === periodoId);
  if (!p) throw erro('Escolha um período.');
  const [turmas, faixas, alunosSnap, aulasSnap, marcSnap] = await Promise.all([
    turmasValidas(), lerFaixasDiarias(), db().collection('alunos').select('email', 'nome', 'turma', 'serie').get(),
    db().collection('aulas').where('data', '>=', p.inicio).where('data', '<=', p.fim).select('id', 'turma', 'data', 'descricao', 'periodoId').get(),
    db().collection('marcacoes').where('data', '>=', p.inicio).where('data', '<=', p.fim).select('aulaId', 'email', 'status', 'turma', 'data').get(),
  ]);
  const marc = {};
  marcSnap.docs.forEach((d) => { marc[d.data().aulaId + '|' + d.data().email] = d.data().status; });
  const aulas = aulasSnap.docs.map((d) => d.data()).sort((a, b) => a.data.localeCompare(b.data) || a.id.localeCompare(b.id));
  const alunos = alunosSnap.docs.map((d) => d.data());
  return {
    periodo: p, faixas,
    turmas: turmas.map((t) => {
      const aulasT = aulas.filter((a) => a.turma === t).map((a) => ({ id: a.id, data: a.data, descricao: a.descricao || '' }));
      return {
        turma: t, aulas: aulasT,
        alunos: alunos.filter((a) => a.turma === t).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map((a) => {
          const st = aulasT.map((x) => marc[x.id + '|' + a.email] || '');
          return { nome: a.nome, status: st, resumo: resumoDiarias(aulasT, (id) => marc[id + '|' + a.email] || '', faixas) };
        }),
      };
    }).filter((t) => t.alunos.length),
  };
}
