/**
 * Turmas e alunos. O professor cola a lista (nome, e-mail e turma, em qualquer ordem), e o aluno da escola
 * também pode se cadastrar sozinho pelo link do app (nome + turma), como no app antigo, enquanto o cadastro estiver aberto.
 *
 * Coleção (só o servidor lê e grava):
 *   alunos/{email}  { email, nome, turma, serie, criadoEm, atualizadoEm, porLink?, resumoNivel? }
 *   turmas/{turma}  { turma, serie, criadaEm } — turmas criadas na aba Turmas (a turma também existe se tiver aluno)
 *   config/geral.cadastroFechado = true quando o professor fecha o cadastro pelo link (começa aberto)
 * A turma é "6ºA", "7ºB"...; a série ("6º") vem da turma e decide quais casos o aluno vê.
 */
import { db, erro, esquecerAlunos, dominiosAlunos } from './base.js';
import { calcularNiveis, recalcularResumosNiveis } from './questionarios.js';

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

export function combinarTurmas(turmasAlunos, turmasRegistradas) {
  return [...new Set((turmasAlunos || []).map(formatarTurma).concat((turmasRegistradas || []).map(formatarTurma)).filter(Boolean))]
    .sort((x, y) => x.localeCompare(y));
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
  const s = await db().collection('alunos').select('nome', 'turma', 'resumoNivel').get();
  return s.docs.map((d) => ({
    email: d.id, nome: d.get('nome'), turma: d.get('turma'), resumoNivel: d.get('resumoNivel'),
  }))
    .sort((a, b) => a.turma.localeCompare(b.turma) || a.nome.localeCompare(b.nome));
}

let cadastroCache = null;
const CACHE_LISTA_MS = 300000;
let listaAlunosCache = null;
let listaAlunosBrutaCache = null;
export const esquecerCacheAlunosPainel = () => { listaAlunosCache = null; listaAlunosBrutaCache = null; };
export async function cadastroAberto() {
  if (cadastroCache && cadastroCache.ate > Date.now()) return cadastroCache.v;
  const s = await db().collection('config').doc('geral').get();
  cadastroCache = { v: !(s.exists && s.data().cadastroFechado === true), ate: Date.now() + 60000 };
  return cadastroCache.v;
}

/**
 * Lista crua da coleção "alunos" (nome, turma, e-mail e resumoNivel), com o mesmo cache de 5 min de profListarAlunos.
 * profTurmas usa esta mesma função: assim, quando o professor abre as abas Turmas e Alunos, a coleção inteira
 * só é lida uma vez (a 2ª aba reaproveita o cache), em vez de cada aba ler a coleção por conta própria.
 */
export async function listaAlunosBruta() {
  if (String(process.env.GCLOUD_PROJECT || '') !== 'demo-english-app' && listaAlunosBrutaCache && listaAlunosBrutaCache.ate > Date.now()) return listaAlunosBrutaCache.v;
  const v = await lista();
  if (String(process.env.GCLOUD_PROJECT || '') !== 'demo-english-app') listaAlunosBrutaCache = { v, ate: Date.now() + CACHE_LISTA_MS };
  return v;
}

/** Lista com a média e o nível de cada aluno (questionários), as faixas dos níveis e se o cadastro pelo link está aberto. */
export async function profListarAlunos(eu) {
  exigirProfessor(eu);
  if (String(process.env.GCLOUD_PROJECT || '') !== 'demo-english-app' && listaAlunosCache && listaAlunosCache.ate > Date.now()) return listaAlunosCache.v;
  const [alunos, aberto, turmasIds] = await Promise.all([listaAlunosBruta(), cadastroAberto(), turmasRegistradas()]);
  const n = await calcularNiveis(alunos);
  const turmas = combinarTurmas(alunos.map((a) => a.turma), turmasIds);
  cachearTurmas(turmas);
  const v = {
    faixas: n.faixas,
    cadastroAberto: aberto,
    turmas,
    alunos: alunos.map((a) => {
      const { resumoNivel, ...publico } = a;
      return { ...publico, ...(n.niveis[a.email] || { media: null, nivel: '', avaliacoes: 0 }) };
    }),
  };
  if (String(process.env.GCLOUD_PROJECT || '') !== 'demo-english-app') listaAlunosCache = { v, ate: Date.now() + CACHE_LISTA_MS };
  return v;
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
  await recalcularResumosNiveis(alunos.filter((a) => !existentes.has(a.email)).map((a) => a.email));
  await garantirTurmas(alunos.map((a) => a.turma));
  esquecerAlunos();
  esquecerTurmas();
  esquecerCacheAlunosPainel();
  const { esquecerResumoTurmas } = await import('./turmas.js');
  esquecerResumoTurmas();
  const novos = alunos.filter((a) => !existentes.has(a.email)).length;
  return { novos, atualizados: alunos.length - novos, problemas: problemas.slice(0, 30), totalProblemas: problemas.length, ...(await profListarAlunos(eu)) };
}

export async function profExcluirAluno(eu, email) {
  exigirProfessor(eu);
  email = String(email || '').toLowerCase();
  if (!email.includes('@') || email.includes('/')) throw erro('Aluno não encontrado.');
  await db().collection('alunos').doc(email).delete();
  esquecerAlunos();
  esquecerCacheAlunosPainel();
  const { esquecerResumoTurmas } = await import('./turmas.js');
  esquecerResumoTurmas();
  return profListarAlunos(eu);
}

// ---------- Cadastro pelo link (como no app antigo) ----------

/**
 * Turmas que existem: as criadas na aba Turmas (coleção turmas/{turma}, mesmo vazias) e as que têm alunos.
 * Cópia de 60 s para o cadastro pelo link; quem precisa de certeza (criar/renomear/excluir turma) usa forcar.
 */
let turmasCache = null;
export function cachearTurmas(turmas) {
  turmasCache = { turmas, ate: Date.now() + 60000 };
}

let turmasRegistradasCache = null;
/** Só os ids da coleção "turmas", com cache de 60 s — profListarAlunos e profTurmas usam esta mesma cópia em vez de
 * cada um ler a coleção por conta própria. */
export async function turmasRegistradas(forcar) {
  if (!forcar && turmasRegistradasCache && turmasRegistradasCache.ate > Date.now()) return turmasRegistradasCache.v;
  const t = await db().collection('turmas').select().get();
  const v = t.docs.map((d) => d.id);
  turmasRegistradasCache = { v, ate: Date.now() + 60000 };
  return v;
}

export async function listarTurmas(forcar) {
  if (!forcar && turmasCache && turmasCache.ate > Date.now()) return turmasCache.turmas;
  const [a, t] = await Promise.all([db().collection('alunos').select('turma').get(), turmasRegistradas(forcar)]);
  const turmas = combinarTurmas(a.docs.map((d) => d.get('turma')), t);
  cachearTurmas(turmas);
  return turmas;
}
export const esquecerTurmas = () => { turmasCache = null; turmasRegistradasCache = null; };

/** Garante o registro turmas/{turma} (assim a turma não some quando o último aluno sai ou troca de turma). */
export async function garantirTurmas(lista) {
  const ts = [...new Set((lista || []).map(formatarTurma).filter(Boolean))];
  if (!ts.length) return;
  const lote = db().batch();
  ts.forEach((t) => lote.set(db().collection('turmas').doc(t), { turma: t, serie: t.slice(0, 2) }, { merge: true }));
  await lote.commit();
}
const turmasExistentes = () => listarTurmas();

export async function profCadastroAberto(eu, aberto) {
  exigirProfessor(eu);
  await db().collection('config').doc('geral').set({ cadastroFechado: !aberto }, { merge: true });
  cadastroCache = { v: !!aberto, ate: Date.now() + 60000 };
  return { cadastroAberto: !!aberto };
}

/** 1º acesso do aluno: o cadastro está aberto? quais turmas? (o nome vem da conta Google, para sugerir) */
export async function alunoCadastroInfo(eu) {
  if (eu.professor) throw erro('Você é professor: use o painel.');
  if (eu.cadastrado) return { cadastrado: true };
  const [aberto, turmas] = await Promise.all([cadastroAberto(), turmasExistentes()]);
  return { cadastrado: false, aberto, turmas: aberto ? turmas : [], nome: formatarNome(eu.nome) };
}

export async function alunoCadastrar(eu, nome, turma) {
  if (eu.professor) throw erro('Você é professor: use o painel.');
  if (eu.cadastrado) throw erro('Você já está cadastrado. Recarregue a página.');
  if (!(await cadastroAberto())) throw erro('O cadastro está fechado. Fale com o professor.');
  nome = formatarNome(nome);
  if (nome.split(' ').length < 2 || nome.length < 5) throw erro('Informe nome e sobrenome.');
  if (nome.length > 80 || /[<>@\d]/.test(nome)) throw erro('Escreva só o seu nome completo.');
  turma = formatarTurma(turma);
  if (!turma || !(await turmasExistentes()).includes(turma)) throw erro('Turma inválida.');
  const agora = new Date();
  try {
    await db().collection('alunos').doc(eu.email).create({ email: eu.email, nome, turma, serie: turma.slice(0, 2), criadoEm: agora, atualizadoEm: agora, porLink: true });
  } catch (e) {
    if (e && (e.code === 6 || /already exists/i.test(e.message || ''))) throw erro('Você já está cadastrado. Recarregue a página.');
    throw e;
  }
  await recalcularResumosNiveis([eu.email]);
  esquecerCacheAlunosPainel();
  const { esquecerResumoTurmas } = await import('./turmas.js');
  esquecerResumoTurmas();
  return { nome, turma };
}
