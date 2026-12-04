/**
 * Janela "📖 ficha" (como no app antigo): o aluno abre a teoria de uma habilidade pelo "O que estudar" da TDA corrigida
 * ou pela correção da recuperação. Mesmo conteúdo do Study do Meu reforço: regra, atenção, exemplos, erro comum e Check sem nota.
 * Não marca a ficha como lida.
 */
import { esc } from './comum.js';
import { chamar } from './servidor.js';

const fmt = (s) => esc(s).replace(/\[\[([^|\]]+)\|([^\]]+)\]\]/g, '<span class="fx-glossa" title="$2">$1</span>')
  .replace(/==(.+?)==/g, '<mark>$1</mark>').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/~~(.+?)~~/g, '<s>$1</s>').replace(/\*([^*]+?)\*/g, '<i>$1</i>');

let dlg = null;
let aberta = null;

function janela() {
  if (dlg) return dlg;
  dlg = document.createElement('dialog');
  dlg.className = 'ficha-janela';
  dlg.innerHTML = `<div class="fx-topo"><h2 id="fx-titulo">📖</h2><button class="btn" type="button" id="fx-fechar">Fechar</button></div>
    <div id="fx-corpo"></div>`;
  document.body.appendChild(dlg);
  dlg.querySelector('#fx-fechar').onclick = () => dlg.close();
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg) { dlg.close(); return; } // clique fora da janela
    const op = e.target.closest('[data-fx-op]');
    if (!op || !aberta) return;
    const c = aberta.ficha.check, k = Number(op.dataset.fxOp);
    dlg.querySelectorAll('[data-fx-op]').forEach((b, n) => {
      b.disabled = true;
      if (n === c.correta) b.classList.add('certo'); else if (n === k) b.classList.add('errado');
    });
    dlg.querySelector('#fx-resp').innerHTML = (k === c.correta ? '✔ <b>Isso mesmo!</b> ' : '✘ <b>Quase!</b> ') + fmt(c.explicacao || '');
  });
  return dlg;
}

/** Abre a ficha da habilidade (botao fica desabilitado enquanto carrega). */
export async function abrirFicha(id, botao) {
  if (botao) botao.disabled = true;
  try {
    const f = await chamar('alunoFichaHabilidade', id);
    aberta = f;
    const x = f.ficha;
    const d = janela();
    d.querySelector('#fx-titulo').textContent = '📖 ' + f.nome;
    d.querySelector('#fx-corpo').innerHTML = `<p>${fmt(x.regra)}</p>
      ${(x.atencao || []).length ? `<div class="fx-bloco fx-atencao"><b>⚠️ Atenção</b><ul>${x.atencao.map((a) => `<li>${fmt(a)}</li>`).join('')}</ul></div>` : ''}
      ${(x.exemplos || []).length ? `<div class="fx-bloco"><b>💬 Exemplos</b><ul>${x.exemplos.map((e) => `<li><b>${fmt(e.en)}</b><br><span class="pt">${fmt(e.pt)}</span></li>`).join('')}</ul></div>` : ''}
      ${x.erro && x.erro.errado ? `<div class="fx-bloco fx-erro"><b>🚫 Erro comum</b><p><s>${fmt(x.erro.errado)}</s> → <b>${fmt(x.erro.certo)}</b></p>${x.erro.porque ? `<p class="pt">${fmt(x.erro.porque)}</p>` : ''}</div>` : ''}
      ${x.check && x.check.pergunta ? `<div class="fx-bloco fx-check"><b>✅ Check</b> <span class="pt">(sem nota)</span><p>${fmt(x.check.pergunta)}</p>
        <div>${x.check.opcoes.map((o, k) => `<button type="button" class="btn alt fx-op" data-fx-op="${k}">${fmt(o)}</button>`).join('')}</div><p id="fx-resp" aria-live="polite"></p></div>` : ''}`;
    d.showModal();
    d.querySelector('#fx-corpo').scrollTop = 0;
  } catch (e) {
    alert(e.message);
  } finally {
    if (botao) botao.disabled = false;
  }
}

/** "💪 Ir para o Meu reforço": monta o treino (ou continua o que está aberto) e vai para ele. */
export async function irParaReforco(botao) {
  const antes = botao.textContent;
  botao.disabled = true;
  botao.textContent = 'Montando…';
  try {
    const r = await chamar('alunoNovoReforco');
    location.href = r.url;
  } catch (e) {
    alert(e.message);
    botao.disabled = false;
    botao.textContent = antes;
  }
}
