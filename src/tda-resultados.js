/**
 * Correção de uma TDA: entregas por turma, correção pela rubrica (um nível por critério + comentário), entrega no papel
 * e correção com apoio da IA (pedidos de até 10 alunos para colar no claude.ai; a resposta vira rascunho que o professor
 * revisa e publica com o feedback detalhado).
 */
import { $, esc, exigirLogin, mostrarConta } from './comum.js';
import { chamar } from './servidor.js';
import { htmlFeedback, textoPuroHtml } from './feedback.js';

const params = new URLSearchParams(location.search);
const id = params.get('id') || '';
let dados = null;
let turma = params.get('turma') || '';
// Painel aberto: { email, modo: 'corrigir' | 'papel', entrega?, niveis?, comentario?, fb?, previa? }
let aberto = null;
let aberturas = 0;
// Correção com IA: alunos marcados, pedidos (lotes) e os textos já buscados de cada pedido.
const ia = { aberto: false, marcados: new Set(), lotes: [], textos: [], copiados: new Set(), resposta: '', avisos: null };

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

const alunoDe = (email) => dados.alunos.find((a) => a.email === email);
const daTurma = () => dados.alunos.filter((a) => !turma || a.turma === turma);

function situacao(a) {
  if (a.correcao) return `<span class="situacao aberto">Corrigida · ${num(a.correcao.percentual)}%</span>${a.correcao.feedback ? ' <span class="chip-ia" title="Com feedback detalhado">🤖</span>' : ''}`;
  if (!a.entrega) return '<span class="pt">não entregou</span>';
  return `<b>${a.entrega.origem === 'papel' ? 'Papel' : 'Entregou'}</b> <span class="pt">${a.entrega.palavras} palavras${a.entrega.link ? ' · link' : ''}</span>`
    + (a.ia.rascunho ? ' <span class="chip-ia">🤖 rascunho pronto</span>' : '');
}

// ---------- Correção com IA: pedidos e importação ----------

function painelIa() {
  const pendentes = daTurma().filter((a) => a.entrega && !a.correcao).sort((a, b) => a.turma.localeCompare(b.turma) || a.nome.localeCompare(b.nome));
  const podem = pendentes.filter((a) => a.ia.podePedir);
  const nRasc = pendentes.filter((a) => a.ia.rascunho).length;
  [...ia.marcados].forEach((e) => { if (!podem.some((a) => a.email === e)) ia.marcados.delete(e); });
  const todos = podem.length > 0 && podem.every((a) => ia.marcados.has(a.email));
  const linha = (a) => `<tr><td><input type="checkbox" data-ia-aluno="${esc(a.email)}"${a.ia.podePedir ? '' : ' disabled'}${ia.marcados.has(a.email) ? ' checked' : ''}></td>
    <td><b>${esc(a.nome)}</b></td><td>${esc(a.turma)}</td>
    <td>${a.ia.rascunho ? '<span class="chip-ia">🤖 rascunho pronto</span>' : a.ia.podePedir ? '<span class="pt">sem rascunho</span>' : '<span class="pt">texto muito curto: corrija à mão</span>'}</td></tr>`;
  return `<div class="panel caixa">
    <div class="linha-turma"><h2 style="margin:0">🤖 CORRIGIR COM IA</h2>
      <button class="btn alt" type="button" data-ia="abrir">${ia.aberto ? 'Fechar' : 'Abrir'}</button></div>
    <p class="pt">Opcional. O app monta pedidos de até ${dados.ia.lote} alunos com a rubrica e os textos (cada aluno só com um código e o primeiro nome)
      para você colar no claude.ai. A resposta vira <b>rascunho</b>: nada chega ao aluno antes de você revisar e publicar.
      ${podem.length} sem correção com texto · ${nRasc} com rascunho.</p>
    ${!ia.aberto ? '' : !pendentes.length ? '<p class="vazio">Todas as entregas desta turma já foram corrigidas.</p>' : `
      <div class="table-wrap"><table class="tabela-prof">
        <thead><tr><th><input type="checkbox" id="ia-todos" title="Marcar todos"${todos ? ' checked' : ''}${podem.length ? '' : ' disabled'}></th><th>Aluno (sem correção)</th><th>Turma</th><th>Correção com IA</th></tr></thead>
        <tbody>${pendentes.map(linha).join('')}</tbody></table></div>
      <p class="linha-turma">
        <button class="btn" type="button" data-ia="preparar">PREPARAR PEDIDOS (${ia.marcados.size} marcado${ia.marcados.size === 1 ? '' : 's'})</button>
        <a class="btn alt" href="https://claude.ai/new" target="_blank" rel="noopener">Abrir claude.ai ↗</a></p>
      ${ia.lotes.length ? `<div class="ia-lotes">
        <p class="pt">Cole cada pedido numa conversa <b>nova</b> do claude.ai e traga a resposta de cada um para o campo abaixo.</p>
        <p class="linha-turma">${ia.lotes.map((l, i) => `<button class="btn ${ia.copiados.has(i) ? 'alt' : ''}" type="button" data-ia-lote="${i}">${ia.copiados.has(i) ? '✔ ' : '📋 '}Copiar pedido ${i + 1} de ${ia.lotes.length} (${l.length})</button>`).join('')}</p>
        <textarea class="json curto" id="ia-pedido" readonly hidden></textarea></div>` : ''}
      <label class="campo">Resposta do claude.ai (de um pedido por vez)
        <textarea class="json curto" id="ia-resposta" placeholder="Cole aqui a resposta inteira do claude.ai e clique em Importar.">${esc(ia.resposta)}</textarea></label>
      <p class="linha-turma"><button class="btn" type="button" data-ia="importar">IMPORTAR RASCUNHOS</button></p>
      ${ia.avisos ? `<div class="pt">${ia.avisos}</div>` : ''}`}
  </div>`;
}

/** Busca os textos dos pedidos em segundo plano, para a cópia sair no próprio clique. */
async function buscarPedidos() {
  const lotes = ia.lotes;
  for (let i = 0; i < lotes.length; i++) {
    if (ia.lotes !== lotes) return;
    if (ia.textos[i]) continue;
    try { ia.textos[i] = await chamar('profPedidoCorrecaoIa', id, lotes[i]); } catch (e) { aviso(e.message, true); return; }
  }
}

function copiar(texto) {
  const campo = $('ia-pedido');
  campo.hidden = false;
  campo.value = texto;
  campo.focus();
  campo.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
  if (!ok && navigator.clipboard) navigator.clipboard.writeText(texto).then(() => {}, () => {});
  return ok;
}

// ---------- Painel de correção (com o feedback da IA, quando houver) ----------

/** Guarda o que está na tela (níveis, comentário e feedback) antes de redesenhar. */
function lerPainel() {
  // Só lê o painel desenhado para esta abertura (ao trocar de aluno, a tela antiga não passa para o novo).
  if (!aberto || aberto.modo !== 'corrigir' || !$('comentario') || $('comentario').dataset.chave !== String(aberto.chave)) return;
  const n = dados.tda.rubrica.length;
  aberto.niveis = [...Array(n)].map((_, i) => { const r = document.querySelector(`input[name="c${i}"]:checked`); return r ? Number(r.value) : null; });
  aberto.comentario = $('comentario').value;
  const fb = aberto.fb;
  if (!fb || !$('fb-editor')) return;
  const q = (sel) => [...document.querySelectorAll('#fb-editor ' + sel)];
  fb.porques = q('[data-fb-porque]').map((x) => x.value.trim());
  fb.pontos_fortes = q('[data-fb-forte]').map((x) => x.value.trim()).filter(Boolean);
  fb.melhorar = q('[data-fb-item]').map((d) => ({
    trecho: d.querySelector('[data-campo="trecho"]').value.trim(), correcao: d.querySelector('[data-campo="correcao"]').value.trim(),
    explicacao: d.querySelector('[data-campo="explicacao"]').value.trim(),
  }));
  fb.estudar = q('[data-fb-hab]:checked').map((c) => ({ habilidade: c.dataset.fbHab, motivo: document.querySelector(`#fb-editor [data-fb-motivo="${CSS.escape(c.dataset.fbHab)}"]`).value.trim() }));
  fb.versao_corrigida = $('fb-corrigida').value.trim();
}

function editorFeedback() {
  const fb = aberto.fb;
  const rub = dados.tda.rubrica;
  const marcadas = Object.fromEntries(fb.estudar.map((s) => [s.habilidade, s.motivo]));
  const hab = (h) => `<label class="fb-hab"><input type="checkbox" data-fb-hab="${esc(h.id)}"${h.id in marcadas ? ' checked' : ''}>
    <span>${esc(h.nome)}${h.daTda ? ' <span class="pt">(da TDA)</span>' : ''}</span>
    <input class="filtro" data-fb-motivo="${esc(h.id)}" value="${esc(marcadas[h.id] || '')}" placeholder="motivo (opcional)"${h.id in marcadas ? '' : ' hidden'}></label>`;
  const habs = dados.ia.habilidades;
  const primeiro = habs.filter((h) => h.id in marcadas || h.daTda), outras = habs.filter((h) => !(h.id in marcadas) && !h.daTda);
  return `<div class="fb-editor ${fb.origem === 'rascunho' ? 'rascunho' : ''}" id="fb-editor">
    <h3 class="sub">${fb.origem === 'rascunho' ? `🤖 Rascunho da IA <span class="pt">· ${esc(data(fb.criado_em))} · revise e edite antes de publicar</span>`
      : 'Feedback detalhado publicado <span class="pt">· edite e salve para atualizar o que o aluno vê</span>'}</h3>
    <div class="fb-bloco"><h4>Por que cada nível</h4>${rub.map((r, i) => `<label class="campo">${esc(r.criterio)}${r.soProfessor
      ? ' <b class="alerta">· só você avalia: marque o nível na rubrica (o porquê é opcional)</b>' : ''}
      <textarea class="json mini-texto" data-fb-porque="${i}">${esc(fb.porques[i] || '')}</textarea></label>`).join('')}</div>
    <div class="fb-bloco"><h4>💪 Pontos fortes</h4>${[0, 1, 2].map((k) => `<input class="filtro largo" data-fb-forte="${k}" value="${esc(fb.pontos_fortes[k] || '')}" placeholder="${k ? '(opcional)' : 'Ex.: Você se apresentou de forma clara.'}">`).join('')}</div>
    <div class="fb-bloco"><h4>🎯 Correções</h4>
      ${fb.melhorar.map((m, k) => `<div class="fb-item" data-fb-item="${k}">
        <input class="filtro" data-campo="trecho" value="${esc(m.trecho)}" placeholder="como o aluno escreveu">
        <input class="filtro" data-campo="correcao" value="${esc(m.correcao)}" placeholder="forma certa">
        <input class="filtro" data-campo="explicacao" value="${esc(m.explicacao)}" placeholder="explicação (português)">
        <button class="btn alt" type="button" data-fb-remover="${k}" title="Remover">✕</button></div>`).join('')}
      <button class="btn alt" type="button" data-fb-add>+ correção</button></div>
    <div class="fb-bloco"><h4>📚 O que estudar <span class="pt">(até 3)</span></h4>
      ${primeiro.map(hab).join('')}
      <details><summary class="pt">Outras habilidades da série e da Trilha Base</summary>${outras.map(hab).join('')}</details></div>
    <div class="fb-bloco"><h4>✍️ Seu texto ficaria melhor assim</h4>
      ${dados.tda.mostrarCorrigida ? '' : '<p class="pt">Esta TDA não mostra a versão corrigida ao aluno (opção "mostrarCorrigida" do planejamento).</p>'}
      <textarea class="json" id="fb-corrigida">${esc(fb.versao_corrigida || '')}</textarea></div>
  </div>`;
}

function previa(a) {
  const fb = aberto.fb;
  const niveis = aberto.niveis || [];
  const rub = dados.tda.rubrica;
  const nomes = Object.fromEntries(dados.ia.habilidades.map((h) => [h.id, h.nome]));
  const e = aberto.entrega;
  const original = e ? (e.formato === 'html' ? textoPuroHtml(e.texto) : e.texto) : '';
  const soma = niveis.reduce((s, v) => s + (v || 0), 0);
  const fbAluno = { ...fb, estudar: fb.estudar.map((s) => ({ ...s, nome: nomes[s.habilidade] })), versao_corrigida: dados.tda.mostrarCorrigida ? fb.versao_corrigida : '' };
  return `<div class="fb-previa"><p class="pt">👁 Prévia: é assim que ${esc(a.nome.split(' ')[0])} vai ver a correção.</p>
    <p><b>Nota: ${niveis.some((v) => !v) || niveis.length < rub.length ? '— (marque todos os níveis)' : num(Math.round((soma / (4 * rub.length)) * 1000) / 10) + '%'}</b></p>
    ${aberto.comentario && aberto.comentario.trim() ? `<h3 class="sub">💬 Comentário do professor</h3><p class="quebra">${esc(aberto.comentario.trim())}</p>` : ''}
    ${htmlFeedback(rub, niveis, fbAluno, original)}</div>`;
}

function painelCorrecao(a) {
  const tda = dados.tda;
  const e = aberto.entrega;
  const niveis = aberto.niveis || [];
  const rasc = aberto.fb && aberto.fb.origem === 'rascunho';
  const rotulo = rasc ? 'PUBLICAR PARA O ALUNO' : 'SALVAR';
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
        ${tda.rubrica.map((r, i) => `<fieldset class="criterio"><legend>${esc(r.criterio)}${rasc && r.soProfessor ? ' <b class="alerta">· só você avalia</b>' : ''}</legend>
          ${[4, 3, 2, 1].map((n) => `<label class="nivel-op"><input type="radio" name="c${i}" value="${n}"${niveis[i] === n ? ' checked' : ''}><span><b>${n}</b> ${esc(r['n' + n])}</span></label>`).join('')}
        </fieldset>`).join('')}
        <label class="campo">Comentário para o aluno <textarea class="json curto" id="comentario" data-chave="${aberto.chave}">${esc(aberto.comentario || '')}</textarea></label>
      </div>
    </div>
    ${aberto.fb ? editorFeedback() : ''}
    ${aberto.fb && aberto.previa ? previa(a) : ''}
    <p class="linha-turma"><button class="btn" type="button" data-salvar="${esc(a.email)}">${rotulo}</button>
      <button class="btn" type="button" data-salvar="${esc(a.email)}" data-proximo="1">${rotulo} E PRÓXIMO</button>
      ${aberto.fb ? `<button class="btn alt" type="button" data-previa>${aberto.previa ? 'Fechar prévia' : '👁 Prévia do aluno'}</button>` : ''}
      ${rasc ? `<button class="btn alt" type="button" data-descartar="${esc(a.email)}">Descartar rascunho</button>` : ''}
      ${a.correcao ? `<button class="btn alt" type="button" data-apagar="${esc(a.email)}">Apagar correção</button>` : ''}
      <button class="btn alt" type="button" data-fechar>Fechar</button></p>
  </td></tr>`;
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

/** jaLido: quem chamou já leu o painel e mudou o estado (não reler a tela antiga por cima). */
function desenhar(rolar, jaLido) {
  if (!jaLido) lerPainel();
  if ($('ia-resposta')) ia.resposta = $('ia-resposta').value;
  const tda = dados.tda;
  if (turma && !dados.turmas.includes(turma)) turma = '';
  const alunos = daTurma();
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
          <tbody>${tda.rubrica.map((r) => `<tr><td><b>${esc(r.criterio)}</b>${r.soProfessor ? '<div class="pt">só o professor avalia</div>' : ''}</td><td>${esc(r.n4)}</td><td>${esc(r.n3)}</td><td>${esc(r.n2)}</td><td>${esc(r.n1)}</td></tr>`).join('')}</tbody></table></div>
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
    ${painelIa()}
    <div class="panel caixa"><h2>ENTREGAS</h2>
      ${alunos.length ? `<div class="table-wrap"><table class="tabela-prof">
        <thead><tr><th>Aluno</th><th>Turma</th><th>Situação</th><th>Começo do texto</th><th>Quando</th><th></th></tr></thead>
        <tbody>${alunos.map((a) => `<tr id="linha-${esc(a.email)}"><td><b>${esc(a.nome)}</b></td><td>${esc(a.turma)}</td><td>${situacao(a)}</td>
          <td class="pt trecho">${a.entrega ? esc(a.entrega.titulo ? a.entrega.titulo + ' — ' : '') + esc(a.entrega.trecho.slice(0, 120)) : ''}</td>
          <td class="pt">${a.entrega ? esc(data(a.entrega.atualizado_em)) : ''}</td>
          <td class="acoes">${a.entrega ? `<button class="btn ${a.correcao ? 'alt' : ''}" type="button" data-corrigir="${esc(a.email)}">${a.correcao ? 'Ver correção' : a.ia.rascunho ? 'Revisar' : 'Corrigir'}</button>` : ''}
            ${!a.correcao ? `<button class="btn alt" type="button" data-papel="${esc(a.email)}" title="Digitar o texto de quem fez no papel">Papel</button>` : ''}</td></tr>
          ${aberto && aberto.email === a.email ? (aberto.modo === 'papel' ? painelPapel(a) : painelCorrecao(a)) : ''}`).join('')}</tbody></table></div>`
        : '<p class="vazio">Nenhum aluno desta série na lista.</p>'}
    </div>`;
  aviso(ultimoAviso.texto, ultimoAviso.ehErro);
  if (aberto && rolar) {
    const el = document.getElementById('linha-' + aberto.email);
    if (el) el.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
}

async function carregar() { dados = await chamar('profResultadosTda', id); desenhar(); }

/** Abre a correção: com o rascunho da IA (de quem ainda não foi corrigido) ou com o feedback já publicado. */
async function abrirCorrecao(email) {
  const a = alunoDe(email);
  const rasc = !a.correcao && a.ia.rascunho;
  const pub = a.correcao && a.correcao.feedback;
  aberto = {
    email, modo: 'corrigir', entrega: null, previa: false, chave: ++aberturas,
    niveis: a.correcao ? a.correcao.niveis.slice() : rasc ? rasc.criterios.map((c) => c.nivel) : [],
    comentario: a.correcao ? a.correcao.comentario : '',
    fb: rasc ? {
      origem: 'rascunho', criado_em: rasc.criado_em, porques: rasc.criterios.map((c) => c.porque), pontos_fortes: rasc.pontos_fortes.slice(),
      melhorar: rasc.melhorar.map((m) => ({ ...m })), estudar: rasc.estudar.map((s) => ({ ...s })), versao_corrigida: rasc.versao_corrigida,
    } : pub ? { origem: 'publicado', ...JSON.parse(JSON.stringify(pub)) } : null,
  };
  desenhar(true);
  try { aberto.entrega = await chamar('profEntregaTda', id, email); } catch (e) { aviso(e.message, true); aberto = null; }
  desenhar();
}

/** Próximo aluno (na turma vista) que entregou e ainda não tem correção. */
function proximo(depoisDe) {
  const lista = daTurma();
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
    const el = e.target;
    if (el.id === 'turma') {
      turma = el.value;
      aberto = null;
      ia.marcados.clear();
      ia.lotes = []; ia.textos = []; ia.copiados.clear();
      history.replaceState(null, '', `?id=${encodeURIComponent(id)}${turma ? '&turma=' + encodeURIComponent(turma) : ''}`);
      desenhar();
      return;
    }
    if (el.id === 'ia-todos') {
      document.querySelectorAll('[data-ia-aluno]:not(:disabled)').forEach((c) => { if (el.checked) ia.marcados.add(c.dataset.iaAluno); else ia.marcados.delete(c.dataset.iaAluno); });
      desenhar();
      return;
    }
    if (el.dataset.iaAluno) { if (el.checked) ia.marcados.add(el.dataset.iaAluno); else ia.marcados.delete(el.dataset.iaAluno); desenhar(); return; }
    if (el.dataset.fbHab) {
      if (el.checked && document.querySelectorAll('#fb-editor [data-fb-hab]:checked').length > 3) { el.checked = false; aviso('Marque no máximo 3 habilidades.', true); return; }
      document.querySelector(`#fb-editor [data-fb-motivo="${CSS.escape(el.dataset.fbHab)}"]`).hidden = !el.checked;
    }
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
    if (b.dataset.papel) { aberto = { email: b.dataset.papel, modo: 'papel' }; desenhar(true); return; }

    // ----- Correção com IA -----
    if (b.dataset.ia === 'abrir') { ia.aberto = !ia.aberto; desenhar(); return; }
    if (b.dataset.ia === 'preparar') {
      const emails = dados.alunos.filter((a) => ia.marcados.has(a.email)).map((a) => a.email);
      if (!emails.length) { aviso('Marque pelo menos um aluno (ou "Marcar todos").', true); return; }
      ia.lotes = [];
      ia.textos = [];
      ia.copiados.clear();
      for (let i = 0; i < emails.length; i += dados.ia.lote) ia.lotes.push(emails.slice(i, i + dados.ia.lote));
      desenhar();
      aviso(`${ia.lotes.length} pedido(s) pronto(s). Clique em "Copiar pedido 1" e cole numa conversa nova do claude.ai.`);
      buscarPedidos();
      return;
    }
    if (b.dataset.iaLote !== undefined) {
      const i = Number(b.dataset.iaLote);
      const lotes = ia.lotes;
      if (ia.textos[i]) {
        const ok = copiar(ia.textos[i]);
        ia.copiados.add(i);
        b.className = 'btn alt';
        b.textContent = `✔ Copiar pedido ${i + 1} de ${ia.lotes.length} (${ia.lotes[i].length})`;
        aviso(ok ? `Pedido ${i + 1} copiado. Cole numa conversa NOVA do claude.ai (Ctrl+V) e depois cole a resposta aqui.` : 'O pedido está selecionado no campo abaixo: copie com Ctrl+C.');
        return;
      }
      // O navegador só deixa copiar logo depois do clique: busca o texto e pede um 2º clique.
      rodar(async () => {
        const texto = await chamar('profPedidoCorrecaoIa', id, lotes[i]);
        if (ia.lotes !== lotes) return;
        ia.textos[i] = texto;
        aviso(`Pedido ${i + 1} pronto. Clique de novo no botão para copiar.`);
      });
      return;
    }
    if (b.dataset.ia === 'importar') {
      const texto = $('ia-resposta').value.trim();
      if (!texto) { aviso('Cole a resposta do claude.ai no campo.', true); return; }
      rodar(async () => {
        const { importados, avisos, ...resto } = await chamar('profImportarCorrecaoIa', id, texto);
        dados = resto;
        ia.resposta = '';
        ia.avisos = `<p>✅ ${importados} rascunho(s) importado(s). Clique em <b>Revisar</b> em cada aluno para conferir e publicar.</p>`
          + (avisos.length ? `<ul>${avisos.map((x) => `<li>⚠️ ${esc(x)}</li>`).join('')}</ul>` : '');
        $('ia-resposta').value = '';
        desenhar();
        aviso(`✅ ${importados} rascunho(s) importado(s).${avisos.length ? ' Veja os avisos no painel da IA.' : ''}`);
      });
      return;
    }

    // ----- Feedback detalhado -----
    if (b.hasAttribute('data-fb-add')) { lerPainel(); aberto.fb.melhorar.push({ trecho: '', correcao: '', explicacao: '' }); desenhar(false, true); return; }
    if (b.dataset.fbRemover !== undefined) { lerPainel(); aberto.fb.melhorar.splice(Number(b.dataset.fbRemover), 1); desenhar(false, true); return; }
    if (b.hasAttribute('data-previa')) { lerPainel(); aberto.previa = !aberto.previa; desenhar(false, true); return; }
    if (b.dataset.descartar) {
      if (!confirm('Descartar o rascunho da IA deste aluno? Você pode corrigir à mão ou pedir de novo.')) return;
      const email = b.dataset.descartar;
      rodar(async () => {
        dados = await chamar('profDescartarRascunhoIa', id, email);
        await abrirCorrecao(email);
      }, 'Rascunho descartado.');
      return;
    }

    if (b.dataset.salvar) {
      lerPainel();
      const n = dados.tda.rubrica.length;
      const niveis = aberto.niveis;
      if (niveis.length < n || niveis.some((v) => !v)) { aviso(`Marque um nível em todos os ${n} critérios.`, true); return; }
      const email = b.dataset.salvar;
      const nome = (alunoDe(email) || {}).nome || '';
      const fb = aberto.fb;
      const feedback = fb ? { porques: fb.porques, pontos_fortes: fb.pontos_fortes, melhorar: fb.melhorar, estudar: fb.estudar, versao_corrigida: fb.versao_corrigida } : null;
      rodar(async () => {
        dados = await chamar('profCorrigirTda', id, email, niveis, aberto.comentario, feedback);
        const prox = b.dataset.proximo ? proximo(email) : null;
        aberto = null;
        desenhar();
        aviso(`✅ ${fb && fb.origem === 'rascunho' ? 'Correção de ' + nome + ' publicada com o feedback.' : 'Correção de ' + nome + ' salva.'}${b.dataset.proximo && !prox ? ' Não há mais entregas sem correção nesta turma.' : ''}`);
        if (prox) await abrirCorrecao(prox.email);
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
