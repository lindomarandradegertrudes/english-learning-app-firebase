/**
 * Turmas e alunos. O professor cola a lista (nome, e-mail e turma, em qualquer ordem); só quem está nela entra no app.
 *
 * Coleção (só o servidor lê e grava):
 *   alunos/{email}  { email, nome, turma, serie, criadoEm, atualizadoEm }
 * A turma é "6ºA", "7ºB"...; a série ("6º") vem da turma e decide quais casos o aluno vê.
 */
import { db, erro, esquecerAlunos, dominiosAlunos } from './base.js';
import { calcularNiveis } from './questionarios.js';

const MINUSCULAS = ['da', 'de', 'do', 'das', 'dos', 'e'];
const MAX_LINHAS = 2000;

function exigirProfessor(eu) { if (!eu.professor) throw erro('Só o professor pode fazer isso.', 403); }

/** "ANA  maria DA silva" → "Ana Maria da Silva" (igual ao app atual). */
export function formatarNome(nome) {
  return String(nome || '').trim().replace(/\s+/g, ' ').toLowerCase().split(' ')
    .map((p, i) => (i > 0 && MINUSCULAS.includes(p) ? p : p.charAt(0).toUpperCase() + p.slice(1)))
    .join(' ');
}

/** "6A", "6º A", "6° ano A", "6oa" → "6ºA". Devolve '' se não for uma turma. */
export function formatarTurma(t) {
  const m = String(t || '').trim().match(/^([6-9])\s*[º°o]?\s*(?:ano)?\s*([a-z])$/i);
  return m ? m[1] + 'º' + m[2].toUpperCase() : '';
}

/**
 * Lê a lista colada: uma pessoa por linha, separada por Tab (copiar da planilha), ponto e vírgula ou vírgula.
 * Sem separador, aceita "Nome Sobrenome email@escola 6ºA". Cabeçalho e linhas vazias são pulados.
 */
export function lerLista(texto, dominios) {
  const alunos = new Map();
  const problemas = [];
  const linhas = String(texto || '').split(/\r?\n/);
  if (linhas.length > MAX_LINHAS) throw erro(`Lista grande demais (mais de ${MAX_LINHAS} linhas). Cole por partes.`);
  linhas.forEach((bruta, i) => {
    const linha = bruta.trim();
    if (!linha) return;
    let partes = linha.split(/\t|;|,/).map((p) => p.trim()).filter(Boolean);
    if (partes.length < 3) partes = linha.split(/\s+/);
    const email = (partes.find((p) => p.includes('@')) || '').toLowerCase();
    if (!email) {
      if (i === 0) return; // cabeçalho (nome / e-mail / turma)
      problemas.push({ linha: i + 1, texto: linha, motivo: 'sem e-mail' });
      return;
    }
    const resto = partes.filter((p) => p.toLowerCase() !== email);
    // A turma pode ter vindo em dois pedaços ("6º" "A") quando a linha foi separada por espaços.
    let turma = '';
    let usados = [];
    for (let k = resto.length - 1; k >= 0 && !turma; k--) {
      if (formatarTurma(resto[k])) { turma = formatarTurma(resto[k]); usados = [k]; } else if (k > 0 && formatarTurma(resto[k - 1] + resto[k])) {
        turma = formatarTurma(resto[k - 1] + resto[k]); usados = [k - 1, k];
      }
    }
    const nome = formatarNome(resto.filter((_, k) => !usados.includes(k)).join(' '));
    let motivo = '';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) motivo = 'e-mail inválido';
    else if (dominios.length && !dominios.includes(email.split('@')[1])) motivo = 'e-mail de fora da escola';
    else if (!turma) motivo = 'sem turma (use 6ºA, 7ºB...)';
    else if (nome.split(' ').length < 2 || nome.length < 5) motivo = 'falta nome e sobrenome';
    if (motivo) { problemas.push({ linha: i + 1, texto: linha, motivo }); return; }
    alunos.set(email, { email, nome, turma, serie: turma.slice(0, 2) });
  });
  return { alunos: [...alunos.values()], problemas };
}

async function lista() {
  const s = await db().collection('alunos').get();
  return s.docs.map((d) => d.data())
    .map((a) => ({ email: a.email, nome: a.nome, turma: a.turma }))
    .sort((a, b) => a.turma.localeCompare(b.turma) || a.nome.localeCompare(b.nome));
}

/** Lista com a média e o nível de cada aluno (questionários) e as faixas dos níveis. */
export async function profListarAlunos(eu) {
  exigirProfessor(eu);
  const [alunos, n] = await Promise.all([lista(), calcularNiveis()]);
  return {
    faixas: n.faixas,
    alunos: alunos.map((a) => ({ ...a, ...(n.niveis[a.email] || { media: null, nivel: '', avaliacoes: 0 }) })),
  };
}

/** Acrescenta os novos e atualiza nome/turma de quem já estava (o e-mail é a chave). Ninguém é apagado. */
export async function profImportarAlunos(eu, texto) {
  exigirProfessor(eu);
  const { alunos, problemas } = lerLista(texto, dominiosAlunos());
  if (!alunos.length && !problemas.length) throw erro('Cole a lista primeiro.');
  const col = db().collection('alunos');
  const existentes = new Set((await col.select().get()).docs.map((d) => d.id));
  const agora = new Date();
  for (let i = 0; i < alunos.length; i += 400) {
    const lote = db().batch();
    alunos.slice(i, i + 400).forEach((a) => {
      const dados = { ...a, atualizadoEm: agora };
      if (!existentes.has(a.email)) dados.criadoEm = agora;
      lote.set(col.doc(a.email), dados, { merge: true });
    });
    await lote.commit();
  }
  esquecerAlunos();
  const novos = alunos.filter((a) => !existentes.has(a.email)).length;
  return { novos, atualizados: alunos.length - novos, problemas: problemas.slice(0, 30), totalProblemas: problemas.length, ...(await profListarAlunos(eu)) };
}

export async function profExcluirAluno(eu, email) {
  exigirProfessor(eu);
  email = String(email || '').toLowerCase();
  if (!email.includes('@') || email.includes('/')) throw erro('Aluno não encontrado.');
  await db().collection('alunos').doc(email).delete();
  esquecerAlunos();
  return profListarAlunos(eu);
}
