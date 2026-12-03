/**
 * Conexão com o Firebase (lado do servidor) e quem está chamando.
 * Na Vercel, a chave da conta de serviço fica na variável FIREBASE_SERVICE_ACCOUNT (JSON em base64) — nunca no código.
 * No computador, com os emuladores do Firebase ligados, nenhuma chave é necessária.
 */
import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';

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
      const json = JSON.parse(Buffer.from(conta, 'base64').toString('utf8'));
      initializeApp({ credential: cert(json), projectId: json.project_id });
    } else {
      // Emuladores (computador): basta o id do projeto.
      initializeApp({ projectId: process.env.GCLOUD_PROJECT || 'demo-english-app' });
    }
  }
  const db = getFirestore();
  try { db.settings({ ignoreUndefinedProperties: true }); } catch (e) { /* já configurado */ }
  iniciado = { db, auth: getAuth() };
  return iniciado;
}
export const db = () => iniciar().db;

const lista = (v) => String(v || '').split(/[,;\s]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);

/** Confere o login (token do Firebase) e devolve { email, nome, professor }. */
export async function quem(req) {
  const h = String((req.headers && (req.headers.authorization || req.headers.Authorization)) || '');
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!token) throw erro('Entre com a sua conta Google da escola.', 401);
  let d;
  try { d = await iniciar().auth.verifyIdToken(token); } catch (e) { throw erro('Sua sessão expirou. Recarregue a página e entre de novo.', 401); }
  const email = String(d.email || '').toLowerCase();
  if (!email || d.email_verified === false) throw erro('Esta conta Google não tem e-mail confirmado.', 403);
  const professor = lista(process.env.PROFESSORES).includes(email);
  const dominios = lista(process.env.DOMINIOS_ALUNOS);
  if (!professor) {
    if (!dominios.length) throw erro('O app ainda não foi configurado (falta DOMINIOS_ALUNOS).', 500);
    if (!dominios.includes(email.split('@')[1])) throw erro('Use a sua conta Google da escola.', 403);
  }
  return { email, nome: String(d.name || ''), professor };
}
