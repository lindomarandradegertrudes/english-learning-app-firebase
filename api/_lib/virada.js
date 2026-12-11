/**
 * Virada de ano letivo, igual ao app atual (Virada.gs), em 3 passos:
 *  1) Arquivar: o navegador baixa um .json com todas as coleções (por partes) e os 2 Excel dos relatórios. Nada muda no app.
 *  2) Promoção: rascunho com a turma do ano que vem de cada aluno (sugestão: 7ºA → 8ºA; 9º sai). Os alunos só mudam no passo 3.
 *  3) Virar: exige o arquivo das últimas 24 h, a promoção completa e a frase "VIRAR <ano+1>". Aplica a promoção, tira quem sai,
 *     apaga os registros dos alunos (ficam só no arquivo), volta questionários e TDAs a Rascunho e as datas dos trimestres ao padrão.
 *     O conteúdo do professor fica (casos, Trilha Base, fichas, exercícios, pacotes da recuperação, faixas).
 *     Feito por partes (limite de 10 s de cada chamada na Vercel): o navegador chama de novo até "pronto". Repetir não estraga:
 *     cada aluno só muda se ainda estiver na turma de quando o rascunho foi salvo.
 * Alunos com "Teste" no nome ficam como estão.
 *
 * Documento: config/virada { plano: [{ email, de, nova }], planoSalvoEm, arquivo: { em, quando, docs }, feita: { ano, em, quando } }
 */
import { FieldPath, FieldValue } from 'firebase-admin/firestore';
import { db, erro, esquecerAlunos } from './base.js';
import { formatarTurma } from './alunos.js';

export const SAI = 'SAI';
export const VALIDADE_ARQUIVO_MS = 24 * 60 * 60 * 1000;
const SERIES = ['6º', '7º', '8º', '9º'];
/** Tudo o que vai para o arquivo. */
export const COLECOES_ARQUIVO = ['alunos', 'turmas', 'questionarios', 'respostas', 'casos', 'jogadas', 'ciclos', 'grupos', 'equipes', 'historicoTda', 'entregas', 'rascunhos',
  'rascunhosIa', 'reescritas', 'anexos', 'recuperacoes', 'pacotesRec', 'periodos', 'aulas', 'marcacoes', 'fichas', 'fichasLidas', 'exercicios', 'habilidadesExtras', 'config'];
/** Registros dos alunos do ano: vão para o arquivo e são apagados na virada. */
export const COLECOES_LIMPAR = ['respostas', 'jogadas', 'ciclos', 'grupos', 'equipes', 'historicoTda', 'entregas', 'rascunhos', 'rascunhosIa',
  'reescritas', 'anexos', 'recuperacoes', 'periodos', 'aulas', 'marcacoes', 'fichasLidas'];
const POR_PARTE = 150;
const TEMPO_MS = 7000;

function exigirProfessor(eu) { if (!eu.professor) throw erro('Só o professor pode fazer isso.', 403); }
const ehTeste = (a) => /teste/i.test((a && a.nome) || '');
const ref = () => db().collection('config').doc('virada');
const quandoBr = (d) => d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

async function lerEstado() {
  const s = await ref().get();
  const d = s.exists ? s.data() : {};
  return { plano: d.plano || [], planoSalvoEm: d.planoSalvoEm || null, arquivo: d.arquivo || null, feita: d.feita || null };
}

/** Ano letivo dos dados: em janeiro e fevereiro ainda é o ano anterior; depois da virada, já é o seguinte. */
export function anoLetivo(feita, hoje) {
  const [ano, mes] = (hoje || new Date()).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }).split('-').map(Number);
  const base = mes <= 2 ? ano - 1 : ano;
  return feita && feita.ano >= base ? feita.ano + 1 : base;
}

const arquivoValido = (a) => !!(a && Date.now() - Number(a.em) < VALIDADE_ARQUIVO_MS);

/** Sugestão: 9º sai; nas outras séries, a turma da série seguinte com a mesma letra (7ºA → 8ºA). */
export function sugestao(turma) {
  const i = SERIES.indexOf(String(turma).slice(0, 2));
  if (i === -1) return '';
  if (i === SERIES.length - 1) return SAI;
  return SERIES[i + 1] + String(turma).slice(2);
}

async function alunosReais() {
  return (await db().collection('alunos').select('email', 'nome', 'turma', 'serie', 'porLink').get()).docs.map((d) => d.data()).filter((a) => !ehTeste(a));
}

/** Quantos continuam, saem e estão sem turma no rascunho (em relação aos alunos de hoje). */
function situacao(alunos, plano) {
  const p = new Map(plano.map((x) => [x.email, x.nova]));
  const res = { total: alunos.length, ficam: 0, saem: 0, sem: 0, salvo: plano.length > 0 };
  alunos.forEach((a) => {
    const nova = p.get(a.email);
    if (nova === SAI) res.saem++; else if (nova && formatarTurma(nova)) res.ficam++; else res.sem++;
  });
  return res;
}

export async function profInfoVirada(eu) {
  exigirProfessor(eu);
  const [e, alunos] = await Promise.all([lerEstado(), alunosReais()]);
  return { ano: anoLetivo(e.feita), arquivo: e.arquivo, arquivoValido: arquivoValido(e.arquivo), plano: situacao(alunos, e.plano), virada: e.feita, colecoes: COLECOES_ARQUIVO };
}

// ---------- Passo 1: arquivo ----------

/** Datas do Firestore viram { _data: 'ISO' } (o resto vai como está). */
function paraJson(v) {
  if (v === null || typeof v !== 'object') return v;
  if (typeof v.toDate === 'function') return { _data: v.toDate().toISOString() };
  if (v instanceof Date) return { _data: v.toISOString() };
  if (Array.isArray(v)) return v.map(paraJson);
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, paraJson(x)]));
}

/** Uma parte de uma coleção (em ordem de id). proximo = id para continuar, ou null se acabou. */
export async function profArquivoParte(eu, colecao, depois) {
  exigirProfessor(eu);
  if (!COLECOES_ARQUIVO.includes(colecao)) throw erro('Coleção inválida.');
  let q = db().collection(colecao).orderBy(FieldPath.documentId()).limit(POR_PARTE);
  if (depois) q = q.startAfter(String(depois));
  const s = await q.get();
  return { docs: s.docs.map((d) => ({ id: d.id, dados: paraJson(d.data()) })), proximo: s.size === POR_PARTE ? s.docs[s.size - 1].id : null };
}

/** O navegador terminou de baixar o arquivo: registra (vale 24 h para virar o ano). */
export async function profArquivoFeito(eu, docs) {
  exigirProfessor(eu);
  const agora = new Date();
  const arquivo = { em: agora.getTime(), quando: quandoBr(agora), docs: Number(docs) || 0 };
  await ref().set({ arquivo }, { merge: true });
  return arquivo;
}

// ---------- Passo 2: promoção ----------

export async function profPlanoVirada(eu) {
  exigirProfessor(eu);
  const [e, alunos] = await Promise.all([lerEstado(), alunosReais()]);
  const plano = new Map(e.plano.map((x) => [x.email, x.nova]));
  const lista = alunos.map((a) => {
    const sug = sugestao(a.turma);
    return { email: a.email, nome: a.nome, turma: a.turma, sugestao: sug, nova: plano.has(a.email) ? plano.get(a.email) : sug, salvo: plano.has(a.email) };
  }).sort((a, b) => a.turma.localeCompare(b.turma) || a.nome.localeCompare(b.nome, 'pt-BR'));
  // Turmas para escolher: as de hoje e as sugeridas (ex.: 8ºD, se hoje só existe 7ºD).
  const turmas = [...new Set(alunos.map((a) => a.turma).concat(lista.map((a) => a.sugestao)).filter((t) => t && t !== SAI))]
    .sort((a, b) => a.localeCompare(b));
  return { ano: anoLetivo(e.feita), turmas, alunos: lista, temRascunho: e.plano.length > 0 };
}

/** Salva o rascunho (não muda os alunos). itens = [{ email, nova }]; nova = turma (6ºA…9ºZ), "SAI" ou vazio. */
export async function profSalvarPlanoVirada(eu, itens) {
  exigirProfessor(eu);
  if (!Array.isArray(itens)) throw erro('Plano inválido.');
  const alunos = new Map((await alunosReais()).map((a) => [a.email, a]));
  const plano = [];
  itens.forEach((it) => {
    const email = String((it && it.email) || '').trim().toLowerCase();
    const a = alunos.get(email);
    if (!a) return;
    let nova = String((it && it.nova) || '').trim();
    if (nova && nova.toUpperCase() !== SAI) {
      const t = formatarTurma(nova);
      if (!t) throw erro(`Turma "${nova}" inválida (${a.nome}). Use 6ºA, 7ºB…`);
      nova = t;
    } else if (nova) nova = SAI;
    plano.push({ email, de: a.turma, nova });
  });
  await ref().set({ plano, planoSalvoEm: new Date() }, { merge: true });
  return profPlanoVirada(eu);
}

// ---------- Passo 3: virar o ano ----------

/** Apaga os documentos da consulta até acabar ou até o tempo. true = acabou. */
async function apagarTudo(q, ate) {
  while (Date.now() < ate) {
    const s = await q.limit(400).select().get();
    if (s.empty) return true;
    const lote = db().batch();
    s.docs.forEach((d) => lote.delete(d.ref));
    await lote.commit();
  }
  return false;
}

export async function profVirarAno(eu, confirmacao) {
  exigirProfessor(eu);
  const ate = Date.now() + TEMPO_MS;
  const e = await lerEstado();
  const ano = anoLetivo(e.feita);
  const frase = 'VIRAR ' + (ano + 1);
  if (String(confirmacao || '').trim().toUpperCase() !== frase) throw erro('Confirmação incorreta: digite ' + frase + '.');
  if (!arquivoValido(e.arquivo)) throw erro('Baixe o arquivo do ano (passo 1) antes: ele precisa ter sido feito nas últimas 24 horas.');
  if (!e.plano.length) throw erro('Monte e salve a promoção (passo 2) antes de virar o ano.');
  const alunos = await db().collection('alunos').select('email', 'nome', 'turma', 'serie', 'porLink').get();
  const reais = alunos.docs.map((d) => d.data()).filter((a) => !ehTeste(a));
  const sit = situacao(reais, e.plano);
  if (sit.sem) throw erro(`${sit.sem} aluno(s) sem turma no rascunho da promoção (alunos novos ou sem escolha). Abra a promoção, escolha e salve.`);

  // 1) Registros do ano (ficam só no arquivo) e os treinos montados para cada aluno.
  for (const col of COLECOES_LIMPAR) {
    if (!(await apagarTudo(db().collection(col), ate))) return { pronto: false, etapa: `Apagando ${col}…` };
  }
  if (!(await apagarTudo(db().collection('casos').where('status', 'in', ['rec', 'reforco']), ate))) return { pronto: false, etapa: 'Apagando os treinos…' };

  // 2) Questionários e TDAs: voltam a Rascunho, sem aberturas (prontos para reaproveitar).
  const qs = await db().collection('questionarios').select('status').get();
  for (let i = 0; i < qs.size; i += 400) {
    const lote = db().batch();
    qs.docs.slice(i, i + 400).forEach((d) => lote.update(d.ref, { status: 'rascunho', aberturas: {}, aberturasReescrita: {} }));
    await lote.commit();
  }
  if (Date.now() > ate) return { pronto: false, etapa: 'Questionários e TDAs voltaram a Rascunho…' };

  // 3) Alunos: aplica a promoção e tira quem sai (só quem ainda está na turma de quando o rascunho foi salvo).
  const plano = new Map(e.plano.map((x) => [x.email, x]));
  const mudar = alunos.docs.filter((d) => { const p = plano.get(d.id); return p && !ehTeste(d.data()) && d.get('turma') === p.de; });
  const agora = new Date();
  for (let i = 0; i < mudar.length; i += 400) {
    const lote = db().batch();
    mudar.slice(i, i + 400).forEach((d) => {
      const nova = plano.get(d.id).nova;
      if (nova === SAI) lote.delete(d.ref); else lote.update(d.ref, { turma: nova, serie: nova.slice(0, 2), atualizadoEm: agora });
    });
    await lote.commit();
  }
  esquecerAlunos();

  // 4) Datas dos trimestres voltam ao padrão do ano novo; o rascunho já usado é limpo; registra a virada.
  await db().collection('config').doc('geral').set({ trimestresJogos: FieldValue.delete() }, { merge: true });
  const feita = { ano, em: agora.getTime(), quando: quandoBr(agora) };
  await ref().set({ plano: [], planoSalvoEm: null, feita }, { merge: true });
  return { pronto: true, ano, novoAno: ano + 1, promovidos: sit.ficam, sairam: sit.saem, questionarios: qs.size, limpas: COLECOES_LIMPAR.length, quando: feita.quando };
}
