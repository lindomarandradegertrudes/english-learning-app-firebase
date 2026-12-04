/**
 * Aba JOGOS › "🤖 Criar caso com IA" (como no app antigo): escolher série, período do Mapa, habilidades, tema e observações →
 * copiar o pedido → colar no claude.ai → colar a resposta aqui → importar.
 * Caso completo: 3 degraus em Rascunho na lista de casos. Pacote de exercícios: vai oculto para o banco das habilidades
 * (aba Habilidades) e só entra no reforço depois de "Liberar para o reforço".
 */
import { $, esc } from './comum.js';
import { chamar } from './servidor.js';

let op = null; // { periodos, habilidades, min, max }
let pacotes = [];
let aoImportarCaso = null;
const abertos = new Set();

function aviso(texto, ehErro) {
  const el = $('ger-aviso');
  el.className = 'aviso-pagina' + (ehErro ? ' erro' : '');
  el.textContent = texto;
}

async function acao(botao, fn) {
  if (botao) botao.disabled = true;
  try { await fn(); } catch (e) { aviso(e.message, true); } finally { if (botao) botao.disabled = false; }
}

const serie = () => $('ger-serie').value;
const tipo = () => (document.querySelector('input[name="ger-tipo"]:checked') || {}).value || 'caso';

function desenharPeriodos() {
  $('ger-periodo').innerHTML = op.periodos[serie()].map((p) => `<option value="${p.indice}">${esc(p.nome)} · ${esc(p.foco)}</option>`).join('');
  desenharHabilidades();
}

/** As do período vêm marcadas; dá para marcar outras da série ou desmarcar. */
function desenharHabilidades() {
  const p = op.periodos[serie()][Number($('ger-periodo').value) || 0];
  const marcadas = new Set(p.habilidades);
  const lista = op.habilidades[serie()].slice().sort((a, b) => (marcadas.has(b.id) - marcadas.has(a.id)) || (p.habilidades.indexOf(a.id) - p.habilidades.indexOf(b.id)));
  $('ger-habs').innerHTML = lista.map((h) => `<label class="ger-hab${marcadas.has(h.id) ? ' do-periodo' : ''}"><input type="checkbox" value="${esc(h.id)}"${marcadas.has(h.id) ? ' checked' : ''}> ${esc(h.nome)} <span class="pt">${esc(h.codigo)}</span></label>`).join('');
}

function desenharTipo() {
  $('ger-qtd-linha').hidden = tipo() !== 'exercicios';
}

function copiar(texto) {
  const campo = $('ger-pedido');
  campo.hidden = false;
  campo.value = texto;
  campo.focus();
  campo.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
  if (!ok && navigator.clipboard) navigator.clipboard.writeText(texto).then(() => {}, () => {});
  return ok;
}

const itemTxt = (x) => (x.tipo === 'leitura'
  ? `📖 ${esc(x.texto)} <i>${esc(x.pergunta)}</i> → <b>${esc(x.opcoes[x.certa])}</b>`
  : `🧩 ${esc(x.frase).replace('___', `<b>${esc(x.opcoes[x.certa])}</b>`)} <span class="pt">(${x.opcoes.map(esc).join(' / ')})</span>`);

function desenharPacotes() {
  $('ger-pacotes').innerHTML = pacotes.length ? `<div class="table-wrap"><table class="tabela-prof">
    <thead><tr><th>Série</th><th>Pacote</th><th>Situação</th><th></th></tr></thead>
    <tbody>${pacotes.map((p) => `<tr>
      <td>${esc(p.serie)}</td>
      <td><b>${esc(p.tema)}</b> · ${p.total} exercícios<div class="pt">${p.habilidades.map((h) => `${esc(h.nome)} (${h.n})`).join(' · ')} · ${esc(p.criadoEm.slice(0, 10).split('-').reverse().join('/'))}</div>
        ${abertos.has(p.pacote) ? `<ol class="ger-itens">${p.itens.map((x) => `<li>${itemTxt(x)}</li>`).join('')}</ol>` : ''}</td>
      <td><span class="situacao ${p.liberado ? 'aberto' : ''}">${p.liberado ? 'No reforço' : p.liberados ? 'Em parte' : 'Oculto'}</span></td>
      <td class="acoes">
        <button class="btn alt" type="button" data-ger-ver="${esc(p.pacote)}">${abertos.has(p.pacote) ? 'Esconder' : 'Ver'}</button>
        <button class="btn ${p.liberado ? 'alt' : ''}" type="button" data-ger-liberar="${esc(p.pacote)}" data-para="${p.liberado ? '0' : '1'}">${p.liberado ? 'Recolher' : 'Liberar para o reforço'}</button>
        <button class="btn alt" type="button" data-ger-excluir="${esc(p.pacote)}">Excluir</button>
      </td></tr>`).join('')}</tbody></table></div>`
    : '<p class="vazio">Nenhum pacote de exercícios ainda.</p>';
}

/** el = onde desenhar; aoCaso(casos) = atualiza a lista de casos depois de importar um caso. */
export async function montarGerador(el, aoCaso) {
  aoImportarCaso = aoCaso;
  el.innerHTML = `<div class="panel caixa so-prof">
    <h2>🤖 Criar caso com IA</h2>
    <p>1) Escolha o que criar. 2) Clique em <b>📋 Copiar pedido</b> e cole no <a href="https://claude.ai" target="_blank" rel="noopener">claude.ai</a>.
      3) Copie a resposta inteira, cole na caixa de baixo e clique em <b>Importar resposta</b>.
      O <b>caso</b> entra em Rascunho (3 degraus ★/★★/★★★): teste com ▶ antes de abrir.
      O <b>pacote de exercícios</b> vai oculto para a aba Habilidades (cada exercício na sua habilidade) e só entra no reforço depois de <b>Liberar para o reforço</b>.</p>
    <p class="linha-turma">
      <label><input type="radio" name="ger-tipo" value="caso" checked> Caso completo (3 degraus)</label>
      <label><input type="radio" name="ger-tipo" value="exercicios"> Pacote de exercícios</label>
      <span id="ger-qtd-linha" hidden><label>Quantos? <input class="filtro num" type="number" id="ger-qtd" value="10"></label></span>
    </p>
    <p class="linha-turma"><label>Série <select class="filtro" id="ger-serie"></select></label>
      <label style="flex:1;min-width:240px">Período do Mapa <select class="filtro" id="ger-periodo" style="width:100%"></select></label></p>
    <p class="pt">Habilidades (as do período já vêm marcadas; marque ou desmarque à vontade):</p>
    <div class="ger-habs" id="ger-habs"></div>
    <p class="linha-turma"><input class="filtro" id="ger-tema" placeholder="Tema (opcional): ex.: Festa das Flores, futebol, animais" style="flex:1;min-width:240px" maxlength="200"></p>
    <textarea class="json ger-obs" id="ger-obs" placeholder="Observações para a IA (opcional): ex.: turma com muitos alunos Iniciantes; usar vocabulário de comida."></textarea>
    <p class="linha-turma"><button class="btn" type="button" id="ger-copiar">📋 Copiar pedido</button></p>
    <textarea class="json" id="ger-pedido" hidden readonly></textarea>
    <textarea class="json" id="ger-resposta" spellcheck="false" placeholder="Cole aqui a resposta do claude.ai (pode colar tudo, com o texto em volta do JSON)."></textarea>
    <p><button class="btn" type="button" id="ger-importar">Importar resposta</button></p>
    <p class="aviso-pagina" id="ger-aviso" aria-live="polite"></p>
    <h3>Pacotes de exercícios</h3>
    <div id="ger-pacotes"><div class="carregando">Carregando…</div></div>
  </div>`;
  try {
    [op, pacotes] = await Promise.all([chamar('profGeradorOpcoes'), chamar('profListarPacotes')]);
  } catch (e) { aviso(e.message, true); return; }
  $('ger-qtd').min = op.min;
  $('ger-qtd').max = op.max;
  $('ger-serie').innerHTML = Object.keys(op.periodos).map((s) => `<option>${esc(s)}</option>`).join('');
  desenharPeriodos();
  desenharPacotes();
  $('ger-serie').onchange = desenharPeriodos;
  $('ger-periodo').onchange = desenharHabilidades;
  el.querySelectorAll('input[name="ger-tipo"]').forEach((r) => { r.onchange = desenharTipo; });

  $('ger-copiar').onclick = () => acao($('ger-copiar'), async () => {
    const habilidades = [...document.querySelectorAll('#ger-habs input:checked')].map((c) => c.value);
    const texto = await chamar('profMontarPedido', {
      tipo: tipo(), serie: serie(), periodo: Number($('ger-periodo').value), habilidades,
      tema: $('ger-tema').value, observacoes: $('ger-obs').value, quantidade: Number($('ger-qtd').value),
    });
    aviso(copiar(texto) ? '✅ Pedido copiado. Cole no claude.ai e depois traga a resposta para a caixa de baixo.'
      : 'O pedido está na caixa acima: selecione tudo (Ctrl+A), copie (Ctrl+C) e cole no claude.ai.');
  });

  $('ger-importar').onclick = () => acao($('ger-importar'), async () => {
    const texto = $('ger-resposta').value.trim();
    if (!texto) { aviso('Cole a resposta do claude.ai primeiro.', true); return; }
    const r = await chamar('profImportarGerado', texto);
    $('ger-resposta').value = '';
    $('ger-pedido').hidden = true;
    if (r.tipo === 'caso') {
      if (aoImportarCaso) aoImportarCaso(r.casos);
      aviso(`✅ Caso "${r.titulo}" (${r.serie}) importado em Rascunho, com ${r.versoes.length} degraus (${r.versoes.map((v) => v.travas).join(' + ')} cadeados). Teste cada degrau com ▶ na lista de casos antes de abrir.`);
    } else {
      pacotes = r.pacotes;
      desenharPacotes();
      aviso(`✅ Pacote "${r.tema}" (${r.serie}) importado: ${r.exercicios} exercícios, ocultos. Confira e clique em "Liberar para o reforço".`);
    }
  });

  $('ger-pacotes').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.gerVer) {
      if (abertos.has(b.dataset.gerVer)) abertos.delete(b.dataset.gerVer); else abertos.add(b.dataset.gerVer);
      desenharPacotes();
      return;
    }
    if (b.dataset.gerLiberar) {
      const liberar = b.dataset.para === '1';
      acao(b, async () => {
        pacotes = await chamar('profLiberarPacote', b.dataset.gerLiberar, liberar);
        desenharPacotes();
        aviso(liberar ? '✅ Pacote liberado: os exercícios já entram nos treinos de reforço.' : 'Pacote recolhido (oculto de novo).');
      });
    }
    if (b.dataset.gerExcluir) {
      const p = pacotes.find((x) => x.pacote === b.dataset.gerExcluir);
      if (!confirm(`Excluir o pacote "${p ? p.tema : ''}" (${p ? p.total : ''} exercícios)? Eles saem do banco das habilidades.`)) return;
      acao(b, async () => { pacotes = await chamar('profExcluirPacote', b.dataset.gerExcluir); desenharPacotes(); aviso('Pacote excluído.'); });
    }
  });
}
