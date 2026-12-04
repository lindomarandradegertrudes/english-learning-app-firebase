/**
 * Chamada ao servidor (função /api/app na Vercel), no lugar do google.script.run do app atual.
 * Queda de conexão: tenta de novo sozinho (até 3 vezes) só nas ações que podem repetir sem risco
 * (o cadeado leva um número de pedido e não cobra duas vezes).
 */
import { auth } from './firebase.js';

const SEGURAS = new Set(['alunoListarCasos', 'alunoAbrirCaso', 'alunoVerificar', 'profListarCasos']);
const SEM_CONEXAO = 'Sem conexão com o servidor agora (a internet pode ter oscilado). Tente de novo em alguns segundos.';

async function umaVez(acao, args) {
  const u = auth.currentUser;
  if (!u) throw new Error('Entre com a sua conta Google da escola.');
  const token = await u.getIdToken();
  let r;
  try {
    r = await fetch('/api/app', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ acao, args }),
    });
  } catch (e) { throw Object.assign(new Error(SEM_CONEXAO), { rede: true }); }
  let j = null;
  try { j = await r.json(); } catch (e) { /* resposta sem JSON: servidor fora do ar */ }
  if (!j) throw Object.assign(new Error(SEM_CONEXAO), { rede: true });
  if (!j.ok) throw Object.assign(new Error(j.erro || 'Erro no servidor.'), j.codigo ? { codigo: j.codigo } : {});
  return j.r;
}

export async function chamar(acao, ...args) {
  for (let n = 0; ; n++) {
    try { return await umaVez(acao, args); } catch (e) {
      if (!e.rede || n >= 2 || !SEGURAS.has(acao)) throw e;
      await new Promise((ok) => setTimeout(ok, 1000 + Math.random() * 1000));
    }
  }
}

window.chamarServidor = chamar;
