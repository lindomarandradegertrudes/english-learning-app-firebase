/**
 * Conexão com o Firebase (lado do servidor) e quem está chamando.
 * Na Vercel, a chave da conta de serviço fica na variável FIREBASE_SERVICE_ACCOUNT (JSON em base64) — nunca no código.
 * No computador, com os emuladores do Firebase ligados, nenhuma chave é necessária.
 */
import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { getStorage } from 'firebase-admin/storage';

/** Erro com mensagem para mostrar ao aluno/professor. */
export class ErroApp extends Error {
  constructor(msg, status) { super(msg); this.status = status || 400; this.publico = true; }
}
export const erro = (msg, status) => new ErroApp(msg, status);

let iniciado = null;
function iniciar() {
  if (iniciado) return iniciado;
  if (!getApps().length) {
    const conta = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (conta) {
      const json = JSON.parse(Buffer.from(conta.trim(), 'base64').toString('utf8'));
      initializeApp({ credential: cert(json), projectId: json.project_id, storageBucket: nomeBucket(json.project_id) });
    } else {
      // Emuladores (computador): basta o id do projeto.
      const projeto = process.env.GCLOUD_PROJECT || 'demo-english-app';
      initializeApp({ projectId: projeto, storageBucket: nomeBucket(projeto) });
    }
  }
  const db = getFirestore();
  try { db.settings({ ignoreUndefinedProperties: true }); } catch (e) { /* já configurado */ }
  iniciado = { db, auth: getAuth() };
  return iniciado;
}
export const db = () => iniciar().db;

/** Bucket do Firebase Storage (anexos das TDAs): FIREBASE_STORAGE_BUCKET ou o padrão do projeto. */
function nomeBucket(projeto) { return process.env.FIREBASE_STORAGE_BUCKET || `${projeto}.firebasestorage.app`; }
export const bucket = () => { iniciar(); return getStorage().bucket(); };

/** Diagnóstico sem segredos: a chave existe, é lida e é de qual projeto (o id do projeto é público). */
export function situacaoChave() {
  const conta = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!conta) return { chave: 'faltando' };
  let json;
  try { json = JSON.parse(Buffer.from(conta.trim(), 'base64').toString('utf8')); } catch (e) { return { chave: 'ilegível (não é o arquivo .json convertido em base64)', tamanho: conta.length }; }
  return {
    chave: json.private_key && json.client_email ? 'ok' : 'incompleta', projeto: json.project_id || '?',
    professores: lista(process.env.PROFESSORES).length, dominios: lista(process.env.DOMINIOS_ALUNOS),
  };
}

const lista = (v) => String(v || '').split(/[,;\s]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);

/**
 * Confere o login (token do Firebase) e devolve { email, nome, professor }.
 * semCadastro = true (só nas ações do cadastro pelo link): aluno da escola que ainda não está na lista
 * passa, com cadastrado: false e o nome da conta Google.
 */
export async function quem(req, semCadastro) {
  const h = String((req.headers && (req.headers.authorization || req.headers.Authorization)) || '');
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!token) throw erro('Entre com a sua conta Google da escola.', 401);
  let svc;
  try { svc = iniciar(); } catch (e) {
    console.error('Chave do Firebase (FIREBASE_SERVICE_ACCOUNT) não pôde ser lida: ' + e.name);
    throw erro('O servidor está sem a chave do Firebase certa. Avise o professor.', 500);
  }
  let d;
  try { d = await svc.auth.verifyIdToken(token); } catch (e) {
    console.error('Login recusado: ' + (e.code || e.name) + ' — ' + String(e.message || '').slice(0, 300));
    throw erro('Sua sessão expirou. Recarregue a página e entre de novo.', 401);
  }
  const email = String(d.email || '').toLowerCase();
  if (!email || d.email_verified === false) throw erro('Esta conta Google não tem e-mail confirmado.', 403);
  // Professores: os da Vercel (fixos) + os da aba Configurações. Equipe diretiva: só leitura (app.js recusa o resto).
  let professor = professoresFixos().includes(email), equipe = false;
  if (!professor) {
    const c = await configPainel();
    professor = c.professores.includes(email);
    equipe = !professor && c.equipe.includes(email);
  }
  const dominios = lista(process.env.DOMINIOS_ALUNOS);
  if (!professor && !equipe && (await configPainel()).demo.includes(email) && !(await buscarAluno(email))) {
    return { email, nome: String(d.name || ''), professor: false, visitante: true, turma: '', serie: '' }; // só o link de demonstração
  }
  if (professor || equipe) return { email, nome: String(d.name || ''), professor: true, equipe, turma: '', serie: '' };
  if (!dominios.length) throw erro('O app ainda não foi configurado (falta DOMINIOS_ALUNOS).', 500);
  if (!dominios.includes(email.split('@')[1])) throw erro('Use a sua conta Google da escola.', 403);
  const a = await buscarAluno(email);
  if (!a && semCadastro) return { email, nome: String(d.name || ''), professor: false, turma: '', serie: '', cadastrado: false };
  if (!a) throw Object.assign(erro('Você ainda não está cadastrado. Abra a página inicial do app (Missions) para fazer o seu cadastro.', 403), { codigo: 'semCadastro' });
  return { email, nome: a.nome, professor: false, turma: a.turma, serie: a.serie, cadastrado: true };
}

// ---------- Configurações do painel (config/painel): professores, equipe diretiva, Canva ----------
// Cópia na memória por 5 min (dados administrativos mudam pouco). Quem salva esquece a cópia deste servidor.
export const professoresFixos = () => lista(process.env.PROFESSORES);
let PAINEL = null;
export async function configPainel(forcar) {
  if (!forcar && PAINEL && PAINEL.ate > Date.now()) return PAINEL.v;
  const s = await db().collection('config').doc('painel').get();
  const d = s.exists ? s.data() : {};
  const v = {
    professores: lista((d.professores || []).join(',')), equipe: lista((d.equipe || []).join(',')), canvaBloqueado: d.canvaBloqueado === true,
    // Link de demonstração (modo Aluno teste): ligado (padrão) e e-mails extras autorizados (além de professores e equipe).
    demoLigado: d.demoLigado !== false, demo: lista((d.demo || []).join(',')),
  };
  PAINEL = { v, ate: Date.now() + 300000 };
  return v;
}
export const esquecerConfigPainel = () => { PAINEL = null; };

// ---------- Aluno Teste (um por série, turma "TESTE 7º"): fora da coleção alunos, então fora de listas e relatórios ----------
export const ehEmailTeste = (e) => /@teste\.invalid$/.test(String(e || ''));
export const ehTurmaTeste = (t) => /^TESTE( |$)/.test(String(t || ''));
export function alunoTeste(serie) {
  const n = String(serie || '').match(/[6-9]/);
  if (!n) return null;
  const s = n[0] + 'º';
  return { email: `aluno.teste.${n[0]}@teste.invalid`, nome: `Aluno Teste ${s}`, turma: `TESTE ${s}`, serie: s };
}
export const alunoTesteDoEmail = (email) => { const m = /^aluno\.teste\.([6-9])@teste\.invalid$/.exec(String(email || '')); return m ? alunoTeste(m[1]) : null; };
export const EMAILS_TESTE = ['6', '7', '8', '9'].map((n) => alunoTeste(n).email);
/** Resultados de uma TDA/questionário: entra o Aluno Teste da série quando ele tem algo ali. */
export function comAlunoTeste(alunos, serie, temDados) {
  const t = alunoTeste(serie);
  return t && temDados(t.email) ? alunos.concat(t) : alunos;
}

// ---------- Lista de alunos (coleção "alunos", id = e-mail) ----------
// Cópia na memória do servidor por 5 min: cada clique do aluno não precisa reler o cadastro.
// Só guarda quem foi achado: aluno recém-colado na lista entra na hora.
const ALUNOS = new Map();
const ALUNOS_MS = 300000;

export async function buscarAluno(email) {
  const m = ALUNOS.get(email);
  if (m && m.ate > Date.now()) return m.aluno;
  const s = await db().collection('alunos').doc(email).get();
  if (!s.exists) return null;
  const d = s.data();
  const aluno = { email, nome: String(d.nome || ''), turma: String(d.turma || ''), serie: String(d.serie || '') };
  ALUNOS.set(email, { aluno, ate: Date.now() + ALUNOS_MS });
  return aluno;
}

// Lista única de todos os alunos (campos leves). Painéis, relatórios, ciclos, grupos e questionários liam a coleção
// inteira cada um com seus próprios campos (~1 leitura por aluno em cada consulta); agora dividem esta leitura.
let COMPACTOS = null;
const COMPACTOS_MS = 300000;

const EM_VOO = new Map();
/** Pedidos simultâneos iguais (uma tela dispara vários de uma vez) dividem a mesma leitura em vez de cada um ler o banco. */
export function umaVez(chave, produzir) {
  if (EM_VOO.has(chave)) return EM_VOO.get(chave);
  const p = Promise.resolve().then(produzir).finally(() => EM_VOO.delete(chave));
  EM_VOO.set(chave, p);
  return p;
}

const cacheLigado = () => String(process.env.GCLOUD_PROJECT || '') !== 'demo-english-app';
const compactoDoDoc = (d) => ({
  email: d.id, nome: d.get('nome'), turma: d.get('turma'), serie: d.get('serie'), porLink: d.get('porLink'), resumoNivel: d.get('resumoNivel'),
});

export async function alunosCompactos(forcar) {
  const cache = cacheLigado();
  if (cache && !forcar && COMPACTOS && COMPACTOS.ate > Date.now()) return COMPACTOS.v.slice();
  const v = await umaVez('alunos-compactos' + (forcar ? '!' : ''), async () => {
    const s = await db().collection('alunos').select('nome', 'turma', 'serie', 'porLink', 'resumoNivel').get();
    const lista = s.docs.map(compactoDoDoc);
    if (cache) COMPACTOS = { v: lista, ate: Date.now() + COMPACTOS_MS };
    return lista;
  });
  return v.slice();
}

/** Alunos de uma turma: usa a lista completa se já estiver em memória; senão lê só a turma (≈35 leituras em vez de todos). */
export async function alunosDaTurmaCompactos(turma) {
  if (cacheLigado() && COMPACTOS && COMPACTOS.ate > Date.now()) return COMPACTOS.v.filter((a) => a.turma === turma);
  const s = await db().collection('alunos').where('turma', '==', turma).select('nome', 'turma', 'serie', 'porLink', 'resumoNivel').get();
  return s.docs.map(compactoDoDoc);
}
export const esquecerAlunosCompactos = () => { COMPACTOS = null; };

/** Depois de mudar a lista: esquece a cópia deste servidor (os outros esquecem em até 60 s). */
export const esquecerAlunos = () => { ALUNOS.clear(); COMPACTOS = null; };

export const dominiosAlunos = () => lista(process.env.DOMINIOS_ALUNOS);
