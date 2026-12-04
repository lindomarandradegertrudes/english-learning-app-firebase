/**
 * Chamada ao servidor (função /api/app na Vercel), no lugar do google.script.run do app atual.
 * Queda de conexão: tenta de novo sozinho (até 3 vezes) só nas ações que podem repetir sem risco
 * (o cadeado leva um número de pedido e não cobra duas vezes).
 */
import { auth } from './firebase.js';

// ---------- Aluno teste (aba do painel) ----------
// "Entrar como Aluno Teste": o painel abre "./?como=7"; a aba inteira (sessionStorage) vira o Aluno Teste do 7º.
// Link de demonstração: teste.html guarda a série escolhida em "demo". As duas marcas só valem nesta aba do navegador.
const MARCAS = { como: 'ela-como', demo: 'ela-demo' };
(() => {
  const p = new URLSearchParams(location.search);
  if (/^[6-9]$/.test(p.get('como') || '')) {
    sessionStorage.setItem(MARCAS.como, p.get('como'));
    sessionStorage.removeItem(MARCAS.demo);
    p.delete('como');
    history.replaceState(null, '', location.pathname + (p.toString() ? '?' + p : '') + location.hash);
  }
})();
export const modoTeste = () => ({ como: sessionStorage.getItem(MARCAS.como) || '', demo: sessionStorage.getItem(MARCAS.demo) || '' });
export function marcarDemo(serie) { sessionStorage.removeItem(MARCAS.como); if (serie) sessionStorage.setItem(MARCAS.demo, serie); else sessionStorage.removeItem(MARCAS.demo); }
export function sairDosTestes() { sessionStorage.removeItem(MARCAS.como); sessionStorage.removeItem(MARCAS.demo); }

/** Faixa no topo das telas do aluno enquanto estiver como Aluno Teste ou no link de demonstração. */
function faixaTeste() {
  if (/professor\.html$|teste\.html$/.test(location.pathname)) return;
  const { como, demo } = modoTeste();
  if (!como && !demo) return;
  const html = como
    ? `<div class="faixa-teste" style="background:#fff3bf;color:#7a5b00;text-align:center;padding:6px 12px;font:600 14px system-ui,sans-serif">🧪 Aluno Teste ${como}º · grava de verdade (fora das listas e relatórios) · <a href="./professor.html" id="sair-teste">Sair do teste</a></div>`
    : `<div class="faixa-teste" style="background:#fff3bf;color:#7a5b00;text-align:center;padding:6px 12px;font:600 14px system-ui,sans-serif">🧪 Modo Aluno teste (${demo}º ano) · nada vale nota · <a href="./teste.html">Voltar ao teste</a></div>`;
  const pronto = () => {
    if (document.querySelector('.faixa-teste')) return;
    document.body.insertAdjacentHTML('afterbegin', html);
    const s = document.getElementById('sair-teste');
    if (s) s.onclick = () => sairDosTestes();
  };
  if (document.body) pronto(); else document.addEventListener('DOMContentLoaded', pronto);
}
faixaTeste();

const SEGURAS = new Set(['alunoListarCasos', 'alunoAbrirCaso', 'alunoVerificar', 'profListarCasos']);
const SEM_CONEXAO = 'Sem conexão com o servidor agora (a internet pode ter oscilado). Tente de novo em alguns segundos.';

function extraTeste(acao) {
  const { como, demo } = modoTeste();
  if (como && /^aluno[A-Z]/.test(acao)) return { como };
  if (demo && /^(aluno|demo)[A-Z]/.test(acao)) return { demo };
  return {};
}

async function umaVez(acao, args) {
  const u = auth.currentUser;
  if (!u) throw new Error('Entre com a sua conta Google da escola.');
  const token = await u.getIdToken();
  let r;
  try {
    r = await fetch('/api/app', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ acao, args, ...extraTeste(acao) }),
    });
  } catch (e) { throw Object.assign(new Error(SEM_CONEXAO), { rede: true }); }
  let j = null;
  try { j = await r.json(); } catch (e) { /* resposta sem JSON: servidor fora do ar */ }
  if (!j) throw Object.assign(new Error(SEM_CONEXAO), { rede: true });
  if (j.equipe) marcarEquipe();
  if (!j.ok) throw Object.assign(new Error(j.erro || 'Erro no servidor.'), j.codigo ? { codigo: j.codigo } : {});
  return j.r;
}

/** Equipe diretiva: a página esconde o que altera dados (limpo.css) e mostra a faixa "somente leitura". */
export function marcarEquipe() {
  if (document.body.dataset.equipe === '1') return;
  document.body.dataset.equipe = '1';
  const top = document.querySelector('header.top');
  const faixa = '<div class="faixa-equipe">👀 Acesso da equipe diretiva: somente leitura (turmas, alunos, questionários, TDAs, entregas diárias e relatórios).</div>';
  if (top) top.insertAdjacentHTML('afterend', faixa); else document.body.insertAdjacentHTML('afterbegin', faixa);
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
