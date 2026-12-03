/** Correção de uma TDA: entregas por turma, correção pela rubrica (um nível por critério + comentário) e entrega no papel. */
import { $, esc, exigirLogin, mostrarConta } from './comum.js';
import { chamar } from './servidor.js';

const params = new URLSearchParams(location.search);
const id = params.get('id') || '';
let dados = null;
let turma = params.get('turma') || '';
let aberto = null; // { email, modo: 'corrigir' | 'papel', entrega? }

const num = (v) => String(v).replace('.', ',');
const data = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');

// O último aviso é redesenhado junto com a tela (abrir a próxima correção não o apaga).
let ultimoAviso = { texto: '', ehErro: false };
function aviso(texto, ehErro) {
  ultimoAviso = { texto, ehErro };
  if (!$('aviso')) return;
  $('aviso').className = 'aviso-pagina' + (ehErro ? ' erro' : '');
  $('aviso').textContent = texto;
}

function situacao(a) {
  if (a.correcao) return `<span class="situacao aberto">Corrigida · ${num(a.correcao.percentual)}%</span>`;
  if (!a.entrega) return '<span class="pt">não entregou</span>';
  return `<b>${a.entrega.origem === 'papel' ? 'Papel' : 'Entregou'}</b> <span class="pt">${a.entrega.palavras} palavras${a.entrega.link ? ' · link' : ''}</span>`;
}

function painelCorrecao(a) {
  const tda = dados.tda;
  const e = aberto.entrega;
  const niveis = a.correcao ? a.correcao.niveis : [];
  return `<tr class="linha-abrir"><td colspan="6">
    <div class="corrigir">
      <div class="corrigir-texto">
        <h3 class="sub">${esc(a.nome)} · ${esc(a.turma)}${e && e.origem === 'papel' ? ' · <span class="pt">entregue no papel</span>' : ''}</h3>
        ${!e ? '<p class="carregando-mini">Carregando o texto…</p>' : `
          ${e.titulo ? `<p><b>${esc(e.titulo)}</b></p>` : ''}
          <div class="texto-entrega">${e.formato === 'html' ? e.texto : esc(e.texto).replace(/\n/g, '<br>')}</div>
          ${e.link ? `<p>🔗 <a href="${esc(e.link)}" target="_blank" rel="noopener">Abrir o link do trabalho ↗</a></p>` : ''}
          ${e.saidas && e.saidas.vezes ? `<p class="pt">Saiu da tela ${e.saidas.vezes}× (${Math.round(e.saidas.segundos / 60) || '<1'} min).</p>` : ''}`}
      </div>
      <div class="corrigir-rubrica">
        ${tda.rubrica.map((r, i) => `<fieldset class="criterio"><legend>${esc(r.criterio)}</legend>
          ${[4, 3, 2, 1].map((n) => `<label class="nivel-op"><input type="radio" name="c${i}" value="${n}"${niveis[i] === n ? ' checked' : ''}><span><b>${n}</b> ${esc(r['n' + n])}</span></label>`).join('')}
        </fieldset>`).join('')}
        <label class="campo">Comentário para o aluno <textarea class="json curto" id="comentario">${esc(a.correcao ? a.correcao.comentario : '')}</textarea></label>
        <p class="linha-turma"><button class="btn" type="button" data-salvar="${esc(a.email)}">SALVAR</button>
          <button class="btn" type="button" data-salvar="${esc(a.email)}" data-proximo="1">SALVAR E PRÓXIMO</button>
          ${a.correcao ? `<button class="btn alt" type="button" data-apagar="${esc(a.email)}">Apagar correção</button>` : ''}
          <button class="btn alt" type="button" data-fechar>Fechar</button></p>
      </div>
    </div></td></tr>`;
}

function painelPapel(a) {
  return `<tr class="linha-abrir"><td colspan="6">
    <h3 class="sub">Entrega no papel · ${esc(a.nome)}</h3>
    <p class="pt">Digite o texto que o aluno escreveu no papel. ${a.entrega ? 'Isto substitui a entrega online dele.' : ''}</p>
    <label class="campo">Título <input class="filtro largo" id="papel-titulo" maxlength="200"></label>
    <label class="campo">Texto <textarea class="json" id="papel-texto"></textarea></label>
    <p class="linha-turma"><button class="btn" type="button" data-salvar-papel="${esc(a.email)}">SALVAR ENTREGA</button><button class="btn alt" type="button" data-fechar>Cancelar</button></p>
  </td></tr>`;
}

function desenhar() {
  const tda = dados.tda;
  if (turma && !dados.turmas.includes(turma)) turma = '';
  const alunos = dados.alunos.filter((a) => !turma || a.turma === turma);
  const corr = alunos.filter((a) => a.correcao);
  const media = corr.length ? Math.round((corr.reduce((s, a) => s + a.correcao.percentual, 0) / corr.length) * 10) / 10 : null;
  document.title = 'Correção · ' + tda.titulo;
  $('conteudo').innerHTML = `
    <p><a class="btn alt" href="./professor.html#tdas">← TDAs</a></p>
    <div class="panel caixa">
      <h2>${esc(tda.titulo)}</h2>
      <p>TDA · ${esc(tda.serie)} ano · ${esc(tda.mes)} · <b class="situacao ${tda.status === 'aberto' ? 'aberto' : ''}">${tda.status === 'aberto' ? 'Aberta' : tda.status === 'encerrado' ? 'Encerrada' : 'Rascunho'}</b></p>
      <details><summary><b>Proposta e rubrica</b></summary>
        <h3 class="sub">Situação</h3><p class="quebra">${esc(tda.situacao)}</p>
        <h3 class="sub">Produto final</h3><p class="quebra">${esc(tda.produto)}</p>
        <div class="table-wrap"><table class="tabela-prof"><thead><tr><th>Critério</th><th>4</th><th>3</th><th>2</th><th>1</th></tr></thead>
          <tbody>${tda.rubrica.map((r) => `<tr><td><b>${esc(r.criterio)}</b></td><td>${esc(r.n4)}</td><td>${esc(r.n3)}</td><td>${esc(r.n2)}</td><td>${esc(r.n1)}</td></tr>`).join('')}</tbody></table></div>
      </details>
      <p class="linha-turma"><label>Turma <select id="turma" class="filtro"><option value="">Todas (${dados.alunos.length})</option>${dados.turmas.map((t) => `<option${t === turma ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
        <button class="btn alt" type="button" id="atualizar">↻ Atualizar</button></p>
      <div class="resumo">
        <div><b>${alunos.filter((a) => a.entrega).length} / ${alunos.length}</b><span>entregaram</span></div>
        <div><b>${corr.length}</b><span>corrigidas</span></div>
        <div><b>${media === null ? '—' : num(media) + '%'}</b><span>média</span></div>
      </div>
      <div class="aviso-pagina" id="aviso" aria-live="polite"></div>
    </div>
    <div class="panel caixa"><h2>ENTREGAS</h2>
      ${alunos.length ? `<div class="table-wrap"><table class="tabela-prof">
        <thead><tr><th>Aluno</th><th>Turma</th><th>Situação</th><th>Começo do texto</th><th>Quando</th><th></th></tr></thead>
        <tbody>${alunos.map((a) => `<tr id="linha-${esc(a.email)}"><td><b>${esc(a.nome)}</b></td><td>${esc(a.turma)}</td><td>${situacao(a)}</td>
          <td class="pt trecho">${a.entrega ? esc(a.entrega.titulo ? a.entrega.titulo + ' — ' : '') + esc(a.entrega.trecho.slice(0, 120)) : ''}</td>
          <td class="pt">${a.entrega ? esc(data(a.entrega.atualizado_em)) : ''}</td>
          <td class="acoes">${a.entrega ? `<button class="btn ${a.correcao ? 'alt' : ''}" type="button" data-corrigir="${esc(a.email)}">${a.correcao ? 'Ver correção' : 'Corrigir'}</button>` : ''}
            ${!a.correcao ? `<button class="btn alt" type="button" data-papel="${esc(a.email)}" title="Digitar o texto de quem fez no papel">Papel</button>` : ''}</td></tr>
          ${aberto && aberto.email === a.email ? (aberto.modo === 'papel' ? painelPapel(a) : painelCorrecao(a)) : ''}`).join('')}</tbody></table></div>`
        : '<p class="vazio">Nenhum aluno desta série na lista.</p>'}
    </div>`;
  aviso(ultimoAviso.texto, ultimoAviso.ehErro);
  if (aberto) {
    const el = document.getElementById('linha-' + aberto.email);
    if (el) el.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
}

async function carregar() { dados = await chamar('profResultadosTda', id); desenhar(); }

async function abrirCorrecao(email) {
  aberto = { email, modo: 'corrigir', entrega: null };
  desenhar();
  try { aberto.entrega = await chamar('profEntregaTda', id, email); } catch (e) { aviso(e.message, true); aberto = null; }
  desenhar();
}

/** Próximo aluno (na turma vista) que entregou e ainda não tem correção. */
function proximo(depoisDe) {
  const lista = dados.alunos.filter((a) => (!turma || a.turma === turma));
  const i = lista.findIndex((a) => a.email === depoisDe);
  return lista.slice(i + 1).concat(lista.slice(0, i)).find((a) => a.entrega && !a.correcao);
}

(async () => {
  const u = await exigirLogin();
  mostrarConta(u, ' · <a href="./professor.html#tdas">Painel</a>');
  try { await carregar(); } catch (e) {
    $('conteudo').innerHTML = `<div class="panel caixa"><h2>OOPS!</h2><p>${esc(e.message)}</p><p><a class="btn alt" href="./professor.html#tdas">← TDAs</a></p></div>`;
    return;
  }
  $('conteudo').addEventListener('change', (e) => {
    if (e.target.id !== 'turma') return;
    turma = e.target.value;
    aberto = null;
    history.replaceState(null, '', `?id=${encodeURIComponent(id)}${turma ? '&turma=' + encodeURIComponent(turma) : ''}`);
    desenhar();
  });
  $('conteudo').addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const rodar = async (fn, ok) => {
      b.disabled = true;
      try { await fn(); if (ok) aviso(ok); } catch (err) { aviso(err.message, true); } finally { b.disabled = false; }
    };
    if (b.id === 'atualizar') { aberto = null; rodar(carregar); return; }
    if (b.hasAttribute('data-fechar')) { aberto = null; desenhar(); return; }
    if (b.dataset.corrigir) { ultimoAviso = { texto: '', ehErro: false }; abrirCorrecao(b.dataset.corrigir); return; }
    if (b.dataset.papel) { aberto = { email: b.dataset.papel, modo: 'papel' }; desenhar(); return; }
    if (b.dataset.salvar) {
      const n = dados.tda.rubrica.length;
      const niveis = [...Array(n)].map((_, i) => { const r = document.querySelector(`input[name="c${i}"]:checked`); return r ? Number(r.value) : null; });
      if (niveis.some((v) => v === null)) { aviso(`Marque um nível em todos os ${n} critérios.`, true); return; }
      const email = b.dataset.salvar;
      const nome = (dados.alunos.find((a) => a.email === email) || {}).nome || '';
      rodar(async () => {
        dados = await chamar('profCorrigirTda', id, email, niveis, $('comentario').value);
        const prox = b.dataset.proximo ? proximo(email) : null;
        aberto = null;
        desenhar();
        aviso(`✅ Correção de ${nome} salva.${b.dataset.proximo && !prox ? ' Não há mais entregas sem correção nesta turma.' : ''}`);
        if (prox) abrirCorrecao(prox.email);
      });
      return;
    }
    if (b.dataset.apagar) {
      if (!confirm('Apagar esta correção? A nota sai da média, e o aluno pode mexer na entrega de novo se a TDA estiver aberta.')) return;
      rodar(async () => { dados = await chamar('profApagarCorrecaoTda', id, b.dataset.apagar); aberto = null; desenhar(); }, 'Correção apagada.');
      return;
    }
    if (b.dataset.salvarPapel) {
      const texto = $('papel-texto').value.trim();
      if (!texto) { aviso('Digite o texto da entrega.', true); return; }
      const email = b.dataset.salvarPapel;
      rodar(async () => {
        dados = await chamar('profEntregaPapel', id, email, $('papel-titulo').value, texto);
        await abrirCorrecao(email);
      }, '✅ Entrega do papel salva. Agora é só corrigir.');
    }
  });
})();
