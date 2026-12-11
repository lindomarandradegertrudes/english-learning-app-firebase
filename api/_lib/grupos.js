/**
 * Grupos do mês (igual ao app atual): o professor forma os grupos de cada turma (sugestão calculada no painel),
 * aplica e pode manter os do mês anterior. Os alunos veem sempre os grupos mais recentes da turma, sem níveis nem notas.
 * O tamanho do grupo é escolhido na hora; passar do tamanho só gera aviso no painel (não bloqueia).
 *
 *   grupos/{turma~mes}  { turma, mes ('aaaa-mm'), tamanho, grupos: [{ numero, membros: [emails] }], aplicadoEm }
 */
import { db, erro } from './base.js';
import { turmasPorSerie, calcularNiveis } from './questionarios.js';

export const TAMANHO_PADRAO = 5;
const idGrupos = (turma, mes) => turma + '~' + mes;

function exigirProfessor(eu) { if (!eu.professor) throw erro('Só o professor pode fazer isso.', 403); }

function validarMes(mes) {
  mes = String(mes || '');
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) throw erro('Escolha o mês.');
  return mes;
}

const quando = (t) => (t && t.toDate ? t.toDate() : null);
const dataHora = (d) => (d ? d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');

async function docsDaTurma(turma) {
  const s = await db().collection('grupos').where('turma', '==', turma).get();
  return s.docs.map((d) => d.data()).sort((a, b) => a.mes.localeCompare(b.mes));
}

async function alunosDaTurma(turma) {
  const s = await db().collection('alunos').where('turma', '==', turma).get();
  return s.docs.map((d) => ({ email: d.data().email, nome: d.data().nome, resumoNivel: d.data().resumoNivel }));
}

/** Grupos mais recentes da turma (só com quem ainda está na turma): { mes, grupos: [{ numero, membros }] } ou null. */
export async function gruposAtuaisDaTurma(turma, ate) {
  const [docs, alunos] = await Promise.all([docsDaTurma(turma), alunosDaTurma(turma)]);
  const validos = docs.filter((d) => !ate || d.mes <= ate);
  const d = validos[validos.length - 1];
  if (!d) return null;
  const naTurma = new Set(alunos.map((a) => a.email));
  return {
    mes: d.mes, tamanho: d.tamanho || TAMANHO_PADRAO, aplicadoEm: quando(d.aplicadoEm),
    grupos: d.grupos.map((g) => ({ numero: g.numero, membros: g.membros.filter((e) => naTurma.has(e)) })).filter((g) => g.membros.length),
    nomes: Object.fromEntries(alunos.map((a) => [a.email, a.nome])),
  };
}

/** Grupo mais recente do aluno: { numero, membros: [emails], nomes: [nomes] } ou null. */
export async function grupoAtualDoAluno(email, turma) {
  const g = await gruposAtuaisDaTurma(turma);
  if (!g) return null;
  const meu = g.grupos.find((x) => x.membros.includes(email));
  return meu ? { numero: meu.numero, membros: meu.membros, nomes: meu.membros.map((e) => g.nomes[e] || e) } : null;
}

// ---------- Aluno ----------

/** "Meu grupo": número e nomes dos colegas (sem níveis nem notas). */
export async function alunoMeuGrupo(eu) {
  if (eu.professor || !eu.turma) return null;
  const g = await grupoAtualDoAluno(eu.email, eu.turma);
  return g ? { numero: g.numero, colegas: g.nomes } : null;
}

// ---------- Professor ----------

/** Situação dos grupos de todas as turmas num mês. */
export async function profGruposResumo(eu, mes) {
  exigirProfessor(eu);
  mes = validarMes(mes);
  const [porSerie, alunosSnap, gruposSnap] = await Promise.all([
    turmasPorSerie(),
    db().collection('alunos').select('turma', 'email', 'resumoNivel').get(),
    db().collection('grupos').select('turma', 'mes', 'aplicadoEm').get(),
  ]);
  const n = await calcularNiveis(alunosSnap.docs);
  const alunos = alunosSnap.docs.map((d) => d.data());
  const docs = gruposSnap.docs.map((d) => d.data());
  return Object.keys(porSerie).sort().flatMap((serie) => porSerie[serie].map((turma) => {
    const daTurma = alunos.filter((a) => a.turma === turma);
    const meses = docs.filter((d) => d.turma === turma).map((d) => d.mes).sort();
    const doMes = docs.find((d) => d.turma === turma && d.mes === mes);
    return {
      turma, serie, alunos: daTurma.length,
      avaliados: daTurma.filter((a) => n.niveis[a.email]).length,
      definido: !!doMes, aplicado_em: doMes ? dataHora(quando(doMes.aplicadoEm)) : '',
      ultimoMes: meses.filter((m) => m <= mes).pop() || '',
    };
  }));
}

/** Alunos da turma com média/nível atuais e os grupos em vigor no mês (do mês ou do último mês anterior). */
export async function profGruposTurma(eu, turma, mes) {
  exigirProfessor(eu);
  mes = validarMes(mes);
  const turmas = Object.values(await turmasPorSerie()).flat();
  if (!turmas.includes(turma)) throw erro('Turma não encontrada.');
  const [alunos, atuais] = await Promise.all([alunosDaTurma(turma), gruposAtuaisDaTurma(turma, mes)]);
  const n = await calcularNiveis(alunos);
  return {
    turma, mes,
    tamanho: atuais ? atuais.tamanho : TAMANHO_PADRAO,
    alunos: alunos.map((a) => {
      const x = n.niveis[a.email];
      return { email: a.email, nome: a.nome, media: x ? x.media : null, nivel: x ? x.nivel : '' };
    }).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
    mesVigente: atuais ? atuais.mes : '',
    definidoNoMes: !!atuais && atuais.mes === mes,
    aplicado_em: atuais && atuais.mes === mes ? dataHora(atuais.aplicadoEm) : '',
    grupos: atuais ? atuais.grupos : [],
  };
}

/**
 * Grava os grupos da turma no mês (substitui os desse mês). grupos: lista de listas de e-mails.
 * Serve para "Aplicar grupos" e para "Manter os grupos atuais neste mês". tamanho: o escolhido na sugestão.
 */
export async function profSalvarGrupos(eu, turma, mes, grupos, tamanho) {
  exigirProfessor(eu);
  mes = validarMes(mes);
  const alunos = await alunosDaTurma(turma);
  if (!alunos.length) throw erro('Turma não encontrada.');
  const nomes = Object.fromEntries(alunos.map((a) => [a.email, a.nome]));
  if (!Array.isArray(grupos)) throw erro('Nenhum grupo para salvar.');
  const vistos = new Set();
  const limpos = grupos.map((g) => (Array.isArray(g) ? g : []).map((e) => String(e).toLowerCase())).filter((g) => g.length);
  if (!limpos.length) throw erro('Nenhum grupo para salvar.');
  limpos.forEach((g) => g.forEach((e) => {
    if (!nomes[e]) throw erro(`Há um aluno que não pertence à turma ${turma}. Recarregue a página.`);
    if (vistos.has(e)) throw erro(`${nomes[e]} está em mais de um grupo.`);
    vistos.add(e);
  }));
  const t = Math.round(Number(tamanho));
  await db().collection('grupos').doc(idGrupos(turma, mes)).set({
    turma, mes, tamanho: t >= 2 && t <= 15 ? t : TAMANHO_PADRAO,
    grupos: limpos.map((membros, i) => ({ numero: i + 1, membros })),
    aplicadoEm: new Date(),
  });
  return profGruposTurma(eu, turma, mes);
}
