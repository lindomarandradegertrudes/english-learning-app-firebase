/** Partes comuns das páginas de lista: login, cabeçalho com a conta e utilidades. */
import './caso.css';
import './paginas.css';
import './limpo.css';
import { entrar, sair, usuarioAtual } from './firebase.js';
import './servidor.js';

export const $ = (id) => document.getElementById(id);
export const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Para onde voltar depois do login: só endereços deste site. */
export function destinoVolta() {
  const v = new URLSearchParams(location.search).get('volta') || '';
  return v.startsWith('/') && !v.startsWith('//') ? v : '';
}

/** Mostra o botão "Entrar com Google" até haver alguém logado; devolve o usuário. */
export async function exigirLogin() {
  let u = await usuarioAtual();
  if (u) return u;
  $('conteudo').innerHTML = `<div class="panel caixa"><h2>WELCOME!</h2>
    <p>Entre com a sua <b>conta Google da escola</b> para jogar.</p>
    <p><button class="btn" id="entrar" type="button">ENTRAR COM GOOGLE</button></p><p class="aviso-pagina erro" id="aviso-login"></p></div>`;
  return new Promise((ok) => {
    $('entrar').onclick = async () => {
      $('entrar').disabled = true;
      try { u = (await entrar()).user; ok(u); } catch (e) {
        $('entrar').disabled = false;
        $('aviso-login').textContent = /popup/i.test(e.code || '') ? 'A janela do Google foi fechada ou bloqueada. Tente de novo.' : 'Não deu para entrar: ' + (e.message || e);
      }
    };
  });
}

/** Mostra a conta logada e o "Sair" no cabeçalho. */
export function mostrarConta(u, extra) {
  $('quem').hidden = false;
  $('quem').innerHTML = `<span>${esc(u.email)}</span>${extra || ''}<button type="button" id="sair">Sair</button>`;
  $('sair').onclick = async () => { await sair(); location.reload(); };
}
