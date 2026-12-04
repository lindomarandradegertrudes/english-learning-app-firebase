/**
 * Correção de uma TDA: entregas por turma, correção pela rubrica (um nível por critério + comentário), entrega no papel
 * e correção com apoio da IA (pedidos de até 10 alunos para colar no claude.ai; a resposta vira rascunho que o professor
 * revisa e publica com o feedback detalhado) e a reescrita (abrir por turma e corrigir; vale a maior nota).
 * TDA em grupo: a correção vale para todo o grupo (ou só para um aluno, como ajuste), o pedido da IA leva cada grupo
 * uma vez e o 📜 Registro mostra quem escreveu o quê.
 */
import { $, esc, exigirLogin, mostrarConta } from './comum.js';
import { chamar } from './servidor.js';
import { htmlFeedback, textoPuroHtml } from './feedback.js';
import { htmlCorrecaoRec } from './rec-correcao.js';
import { listaAnexosHtml } from './anexos-lista.js';

const params = new URLSearchParams(location.search);
const id = params.get('id') || '';
let dados = null;
let turma = params.get('turma') || '';
// Painel aberto: { email, modo: 'corrigir' | 'reescrita' | 'papel', entrega?, primeira?, niveis?, comentario?, fb?, previa? }
let aberto = null;
let aberturas = 0;
// Correção com IA: alunos marcados, pedidos (lotes) e os textos já buscados de cada pedido.
// alvo: 'tda' (1ª entrega) ou 'reescrita'.
const ia = { aberto: false, alvo: 'tda', marcados: new Set(), lotes: [], textos: [], copiados: new Set(), resposta: '', avisos: null };
let minutosRw = 60;
// Recuperação (2ª chance): alunos marcados, pedido já buscado, resposta colada, pacote em edição e respostas abertas.
const rec = { marcados: new Set(), pedido: '', resposta: '', pacote: null, editando: false, resp: null };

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
const emGrupo = () => dados.tda.modo === 'grupo';
// Em grupo, os integrantes aparecem juntos (por turma e número do grupo; sem grupo no fim).
const daTurma = () => {
  const l = dados.alunos.filter((a) => !turma || a.turma === turma);
  if (!emGrupo()) return l;
  const n = (a) => (a.equipe ? a.equipe.numero : 999);
  return l.slice().sort((a, b) => a.turma.localeCompare(b.turma) || n(a) - n(b) || (a.equipe && b.equipe ? a.equipe.id.localeCompare(b.equipe.id) : 0) || a.nome.localeCompare(b.nome));
};
const ajustada = (c) => (c && c.ajustado ? ' <span class="chip-ia" title="Nota mudada só para este aluno">ajustada</span>' : '');

function situacaoReescrita(a) {
  const r = a.reescrita;
  if (!r) return a.podeReescrever ? '<div class="pt">✍️ pode reescrever</div>' : '';
  if (r.correcao) return `<div>✍️ Reescrita <b>${num(r.correcao.percentual)}%</b>${ajustada(r.correcao)} · vale <b>${num(a.correcao.vale)}%</b>${r.correcao.feedback ? ' <span class="chip-ia">🤖</span>' : ''}</div>`;
  return `<div><b>✍️ Reescrita enviada</b> <span class="pt">${r.palavras} palavras</span>${r.rascunhoIa ? ' <span class="chip-ia">🤖 rascunho pronto</span>' : ''}</div>`;
}

function situacao(a) {
  if (a.correcao) {
    const r = a.recuperacao;
    const rec = r && r.nota != null ? `<div>🔁 Recuperação <b>${r.nota}/10</b> · vale <b>${num(a.correcao.vale)}%</b></div>` : '';
    return `<span class="situacao aberto">Corrigida · ${num(a.correcao.percentual)}%</span>${ajustada(a.correcao)}${a.correcao.feedback ? ' <span class="chip-ia" title="Com feedback detalhado">🤖</span>' : ''}${situacaoReescrita(a)}${rec}`;
  }
  if (!a.entrega) return '<span class="pt">não entregou</span>';
  return `<b>${a.entrega.origem === 'papel' ? 'Papel' : 'Entregou'}</b> <span class="pt">${a.entrega.palavras} palavras${a.entrega.link ? ' · link' : ''}${a.entrega.anexos ? ` · 📎 ${a.entrega.anexos}` : ''}</span>`
    + (a.ia.rascunho ? ' <span class="chip-ia">🤖 rascunho pronto</span>' : '');
}

// ---------- Correção com IA: pedidos e importação ----------

/** Situação de cada aluno para a IA, conforme o alvo (1ª entrega ou reescrita). */
const iaDe = (a) => (ia.alvo === 'reescrita'
  ? { pendente: !!(a.reescrita && !a.reescrita.correcao), podePedir: !!(a.reescrita && a.reescrita.podePedirIa), rascunho: a.reescrita && a.reescrita.rascunhoIa }
  : { pendente: !!(a.entrega && !a.correcao), podePedir: a.ia.podePedir, rascunho: a.ia.rascunho });

function painelIa() {
  const rw = ia.alvo === 'reescrita';
  const nRw = daTurma().filter((a) => a.reescrita && !a.reescrita.correcao).length;
  // Em grupo, cada grupo aparece uma vez (o pedido leva o texto do grupo uma vez só).
  const vistos = new Set();
  const pendentes = daTurma().filter((a) => iaDe(a).pendente).filter((a) => {
    if (!a.equipe) return true;
    if (vistos.has(a.equipe.id)) return false;
    vistos.add(a.equipe.id);
    return true;
  }).sort((a, b) => a.turma.localeCompare(b.turma) || (a.equipe ? a.equipe.numero : 999) - (b.equipe ? b.equipe.numero : 999) || a.nome.localeCompare(b.nome));
  const podem = pendentes.filter((a) => iaDe(a).podePedir);
  const nRasc = pendentes.filter((a) => iaDe(a).rascunho).length;
  [...ia.marcados].forEach((e) => { if (!podem.some((a) => a.email === e)) ia.marcados.delete(e); });
  const todos = podem.length > 0 && podem.every((a) => ia.marcados.has(a.email));
  const linha = (a) => { const x = iaDe(a); return `<tr><td><input type="checkbox" data-ia-aluno="${esc(a.email)}"${x.podePedir ? '' : ' disabled'}${ia.marcados.has(a.email) ? ' checked' : ''}></td>
    <td><b>${a.equipe ? '👥 Grupo ' + esc(a.equipe.numero) : esc(a.nome)}</b>${a.equipe ? `<div class="pt">${a.equipe.nomes.map(esc).join(', ')}</div>` : ''}</td><td>${esc(a.turma)}</td>
    <td>${x.rascunho ? '<span class="chip-ia">🤖 rascunho pronto</span>' : x.podePedir ? '<span class="pt">sem rascunho</span>' : '<span class="pt">texto muito curto: corrija à mão</span>'}</td></tr>`; };
  return `<div class="panel caixa so-prof">
    <div class="linha-turma"><h2 style="margin:0">🤖 Corrigir com IA</h2>
      <button class="btn alt" type="button" data-ia="abrir">${ia.aberto ? 'Fechar' : 'Abrir'}</button></div>
    <p class="pt">Opcional. O app monta pedidos de até ${dados.ia.lote} alunos${emGrupo() ? ' ou grupos (cada grupo vai uma vez, e o rascunho vale para todos do grupo)' : ''} com a rubrica e os textos (cada aluno só com um código e o primeiro nome)
      para você colar no claude.ai. A resposta vira <b>rascunho</b>: nada chega ao aluno antes de você revisar e publicar.
      ${podem.length} ${rw ? 'reescrita(s) sem correção' : 'sem correção com texto'} · ${nRasc} com rascunho.</p>
    ${ia.aberto ? `<p class="linha-turma"><button class="btn ${rw ? 'alt' : ''}" type="button" data-ia-alvo="tda">📄 1ª entrega</button>
      <button class="btn ${rw ? '' : 'alt'}" type="button" data-ia-alvo="reescrita">✍️ Reescritas (${nRw})</button>
      ${rw ? '<span class="pt">O pedido leva a 1ª versão, a sua correção e a reescrita: a IA diz o que melhorou e só cobra o que foi apontado.</span>' : ''}</p>` : ''}
    ${!ia.aberto ? '' : !pendentes.length ? `<p class="vazio">${rw ? 'Nenhuma reescrita sem correção nesta turma.' : 'Todas as entregas desta turma já foram corrigidas.'}</p>` : `
      <div class="table-wrap"><table class="tabela-prof">
        <thead><tr><th><input type="checkbox" id="ia-todos" title="Marcar todos"${todos ? ' checked' : ''}${podem.length ? '' : ' disabled'}></th><th>${rw ? 'Aluno (reescrita sem correção)' : 'Aluno (sem correção)'}</th><th>Turma</th><th>Correção com IA</th></tr></thead>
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
      <p class="linha-turma"><button class="btn" type="button" data-ia="importar">Importar rascunhos</button></p>
      ${ia.avisos ? `<div class="pt">${ia.avisos}</div>` : ''}`}
  </div>`;
}

/** Busca os textos dos pedidos em segundo plano, para a cópia sair no próprio clique. */
async function buscarPedidos() {
  const lotes = ia.lotes;
  for (let i = 0; i < lotes.length; i++) {
    if (ia.lotes !== lotes) return;
    if (ia.textos[i]) continue;
    try { ia.textos[i] = await chamar('profPedidoCorrecaoIa', id, lotes[i], ia.alvo); } catch (e) { aviso(e.message, true); return; }
  }
}

function copiar(texto, campoId) {
  const campo = $(campoId || 'ia-pedido');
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
  if (!aberto || aberto.modo === 'papel' || aberto.modo === 'registro' || !$('comentario') || $('comentario').dataset.chave !== String(aberto.chave)) return;
  const n = dados.tda.rubrica.length;
  aberto.niveis = [...Array(n)].map((_, i) => { const r = document.querySelector(`input[name="c${i}"]:checked`); return r ? Number(r.value) : null; });
  aberto.comentario = $('comentario').value;
  const ap = document.querySelector('input[name="aplicar"]:checked');
  if (ap) aberto.soEste = ap.value === 'este';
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

/** Na reescrita: a 1ª entrega e o que foi pedido na 1ª correção (para comparar). */
function primeiraVersao(a) {
  const c = a.correcao;
  const p = aberto.primeira;
  const fb = c.feedback || {};
  return `<details class="primeira-versao"><summary><b>1ª entrega e 1ª correção (${num(c.percentual)}%)</b></summary>
    ${!p ? '<p class="carregando-mini">Carregando…</p>' : `${p.titulo ? `<p><b>${esc(p.titulo)}</b></p>` : ''}
      <div class="texto-entrega">${p.formato === 'html' ? p.texto : esc(p.texto).replace(/\n/g, '<br>')}</div>${listaAnexosHtml(p.anexos)}`}
    <p class="pt">${dados.tda.rubrica.map((r, i) => `${esc(r.criterio)}: nível ${c.niveis[i] || '?'}`).join(' · ')}</p>
    ${c.comentario ? `<p class="pt">💬 ${esc(c.comentario)}</p>` : ''}
    ${(fb.melhorar || []).length ? `<p class="pt">🎯 ${fb.melhorar.map((m) => esc(m.trecho) + ' → ' + esc(m.correcao)).join(' · ')}</p>` : ''}
  </details>`;
}

function painelCorrecao(a) {
  const tda = dados.tda;
  const rw = aberto.modo === 'reescrita';
  const e = aberto.entrega;
  const niveis = aberto.niveis || [];
  const rasc = aberto.fb && aberto.fb.origem === 'rascunho';
  const corrigida = rw ? a.reescrita.correcao : a.correcao;
  const rotulo = rasc ? (a.equipe && !aberto.soEste ? 'PUBLICAR PARA O GRUPO' : 'PUBLICAR PARA O ALUNO') : rw ? 'SALVAR REESCRITA' : 'SALVAR';
  return `<tr class="linha-abrir"><td colspan="6">
    <div class="corrigir">
      <div class="corrigir-texto">
        <h3 class="sub">${rw ? '✍️ Reescrita · ' : ''}${esc(a.nome)} · ${esc(a.turma)}${e && e.origem === 'papel' ? ' · <span class="pt">entregue no papel</span>' : ''}</h3>
        ${!e ? '<p class="carregando-mini">Carregando o texto…</p>' : `
          ${e.titulo ? `<p><b>${esc(e.titulo)}</b></p>` : ''}
          <div class="texto-entrega">${e.formato === 'html' ? e.texto : esc(e.texto).replace(/\n/g, '<br>')}</div>
          ${e.link ? `<p>🔗 <a href="${esc(e.link)}" target="_blank" rel="noopener">Abrir o link do trabalho ↗</a></p>` : ''}
          ${e.anexos && e.anexos.length ? `<p class="pt"><b>📎 Anexos</b> (clique para abrir):</p>${listaAnexosHtml(e.anexos)}` : ''}
          ${e.saidas && e.saidas.vezes ? `<p class="pt">Saiu da tela ${e.saidas.vezes}× (${Math.round(e.saidas.segundos / 60) || '<1'} min).</p>` : ''}`}
        ${rw ? primeiraVersao(a) : ''}
      </div>
      <div class="corrigir-rubrica">
        ${tda.rubrica.map((r, i) => `<fieldset class="criterio"><legend>${esc(r.criterio)}${rasc && r.soProfessor ? ' <b class="alerta">· só você avalia</b>' : ''}</legend>
          ${[4, 3, 2, 1].map((n) => `<label class="nivel-op"><input type="radio" name="c${i}" value="${n}"${niveis[i] === n ? ' checked' : ''}><span><b>${n}</b> ${esc(r['n' + n])}</span></label>`).join('')}
        </fieldset>`).join('')}
        <label class="campo">Comentário para ${a.equipe ? 'o grupo' : 'o aluno'} <textarea class="json curto" id="comentario" data-chave="${aberto.chave}">${esc(aberto.comentario || '')}</textarea></label>
        ${a.equipe ? `<fieldset class="criterio aplicar"><legend>Aplicar a correção a</legend>
          <label class="nivel-op"><input type="radio" name="aplicar" value="grupo"${aberto.soEste ? '' : ' checked'}><span><b>Todo o grupo ${esc(a.equipe.numero)}</b> (${a.equipe.nomes.map(esc).join(', ')})${corrigida ? '. Substitui os ajustes individuais.' : ''}</span></label>
          <label class="nivel-op"><input type="radio" name="aplicar" value="este"${aberto.soEste ? ' checked' : ''}><span><b>Só ${esc(a.nome)}</b> (ajuste individual, ex.: quem não contribuiu)</span></label>
          <p class="pt">✍️ ${esc(a.nome.split(' ')[0])} escreveu +${a.equipe.escreveu.mais} / −${a.equipe.escreveu.menos} palavras. Veja o 📜 Registro do grupo.</p></fieldset>` : ''}
      </div>
    </div>
    ${aberto.fb ? editorFeedback() : ''}
    ${aberto.fb && aberto.previa ? previa(a) : ''}
    <p class="linha-turma"><button class="btn" type="button" data-salvar="${esc(a.email)}">${rotulo}</button>
      <button class="btn" type="button" data-salvar="${esc(a.email)}" data-proximo="1">${rotulo} E PRÓXIMO</button>
      ${aberto.fb ? `<button class="btn alt" type="button" data-previa>${aberto.previa ? 'Fechar prévia' : '👁 Prévia do aluno'}</button>` : ''}
      ${rasc ? `<button class="btn alt" type="button" data-descartar="${esc(a.email)}">Descartar rascunho</button>` : ''}
      ${corrigida ? `<button class="btn alt" type="button" data-apagar="${esc(a.email)}">${rw ? 'Apagar correção da reescrita' : 'Apagar correção'}</button>` : ''}
      <button class="btn alt" type="button" data-fechar>Fechar</button></p>
  </td></tr>`;
}

/** ✍️ Reescrita por turma: quem pode, quem enviou, abrir com tempo e encerrar. */
function painelReescrita() {
  const linhas = dados.reescritaTurmas.filter((x) => !turma || x.turma === turma).map((x) => {
    const al = dados.alunos.filter((a) => a.turma === x.turma);
    const podem = al.filter((a) => a.podeReescrever).length;
    const enviaram = al.filter((a) => a.reescrita).length;
    const corrigidas = al.filter((a) => a.reescrita && a.reescrita.correcao).length;
    return `<tr><td><b>${esc(x.turma)}</b></td><td>${podem}</td><td>${enviaram}</td><td>${corrigidas}</td>
      <td>${x.aberta ? `<b class="situacao aberto">Aberta até ${esc(x.ate)}</b>` : '<span class="pt">fechada</span>'}</td>
      <td class="acoes"><button class="btn" type="button" data-rw-abrir="${esc(x.turma)}"${podem ? '' : ' disabled'}>${x.aberta ? 'Reabrir' : 'Abrir'}</button>
        ${x.aberta ? `<button class="btn alt" type="button" data-rw-encerrar="${esc(x.turma)}">Encerrar</button>` : ''}</td></tr>`;
  });
  return `<div class="panel caixa">
    <h2>✍️ Reescrita</h2>
    <p class="pt">1ª chance de recuperação: quem teve a TDA corrigida com nota menor que 10 refaz o texto usando o seu feedback.
      Abra na aula, por turma: o editor do aluno começa com o texto original e o trabalho fica salvo. Vale a maior nota entre a TDA e a reescrita.</p>
    <p class="linha-turma"><label>Tempo ao abrir <input class="filtro" type="number" id="rw-minutos" min="5" max="600" step="5" value="${minutosRw}" style="width:90px"> min</label></p>
    <div class="table-wrap"><table class="tabela-prof">
      <thead><tr><th>Turma</th><th>Podem reescrever</th><th>Enviaram</th><th>Corrigidas</th><th>Situação</th><th></th></tr></thead>
      <tbody>${linhas.join('')}</tbody></table></div>
  </div>`;
}

// ---------- 🔁 Recuperação (2ª chance): indicar, liberar por aluno, pacote de questões ----------

const TIPOS_REC = { leitura: 'Leitura', completar: 'Completar', erro: 'Achar o erro' };

function situacaoRec(x) {
  if (!x) return '<span class="pt">—</span>';
  const a = x.avaliacao;
  if (x.nota != null) return `<b>✅ ${x.nota}/10</b>${a && a.motivo === 'tempo' ? ` <span class="pt">(interrompida: ${a.respondidas}/${a.total} respondidas)</span>` : ''}`;
  if (x.liberada) return `<b class="situacao aberto">🟢 Liberada até ${esc(x.ate)}</b> <span class="pt">${a ? `respondeu ${a.respondidas}/${a.total}` : (x.treinos && x.treinos.concluidos ? 'treinos feitos · atividades não começadas' : x.treinos && x.treinos.habilidades.some((h) => h.tentativas) ? 'nos treinos' : 'ainda não começou')}</span>`;
  if (a && a.reaberta) return `↩ Reaberta <span class="pt">(libere para continuar da ${a.respondidas + 1}ª)</span>`;
  return 'Indicado <span class="pt">(não liberado)</span>';
}

/** Guarda o que está no editor do pacote antes de redesenhar. */
function lerEditorPacote() {
  if (!rec.editando || !rec.pacote || !document.querySelector('.pacote-q')) return;
  rec.pacote.itens = [...document.querySelectorAll('.pacote-q')].map((el) => {
    const v = (c) => el.querySelector(`[data-c="${c}"]`).value;
    const certa = el.querySelector('input[type=radio]:checked');
    return { tipo: v('tipo'), hab: v('hab'), contexto: v('contexto'), enunciado: v('enunciado'),
      opcoes: [0, 1, 2, 3].map((k) => el.querySelector(`[data-op="${k}"]`).value), certa: certa ? Number(certa.value) : -1, porque: v('porque') };
  });
}

function editorPacote() {
  const p = rec.pacote;
  const habs = p.habilidades;
  return `<div id="rec-editor">
    <h3 class="sub">✏️ Pacote de questões (${p.itens.length})</h3>
    <p class="pt">Cada aluno recebe ${10} sorteadas (equilibrando as habilidades), com as opções embaralhadas. Mínimo de 10 questões.
      ${p.comecaram ? `<b>${p.comecaram} aluno(s) já começaram</b> e continuam com as questões que receberam; a edição vale para quem ainda não começou.` : ''}
      Em "Completar", a frase precisa de uma lacuna <b>___</b>.</p>
    ${p.itens.map((x, i) => `<div class="pacote-q">
      <p class="linha-turma"><b>Questão ${i + 1}</b>
        <select class="filtro" data-c="tipo">${Object.keys(TIPOS_REC).map((t) => `<option value="${t}"${t === x.tipo ? ' selected' : ''}>${TIPOS_REC[t]}</option>`).join('')}</select>
        <select class="filtro" data-c="hab">${habs.map((h) => `<option value="${esc(h.id)}"${h.id === x.hab ? ' selected' : ''}>${esc(h.nome)}</option>`).join('')}</select>
        <button class="btn alt" type="button" data-rec-remover="${i}">🗑 Tirar</button></p>
      <label class="campo">Texto / situação <textarea class="json" data-c="contexto" rows="2">${esc(x.contexto)}</textarea></label>
      <label class="campo">${x.tipo === 'completar' ? 'Frase com ___' : 'Pergunta'} <input type="text" class="filtro largo" data-c="enunciado" value="${esc(x.enunciado)}"></label>
      ${x.opcoes.map((o, k) => `<div class="linha-op"><label title="Marque a certa"><input type="radio" name="certa-${i}" value="${k}"${k === x.certa ? ' checked' : ''}> ${'ABCD'[k]})</label>
        <input type="text" class="filtro largo" data-op="${k}" value="${esc(o)}"></div>`).join('')}
      <label class="campo">Por quê (o aluno vê depois de terminar) <input type="text" class="filtro largo" data-c="porque" value="${esc(x.porque)}"></label>
    </div>`).join('')}
    <p class="linha-turma"><button class="btn alt" type="button" data-rec="nova">+ Acrescentar questão</button>
      <button class="btn" type="button" data-rec="salvar-pacote">💾 SALVAR PACOTE</button>
      <button class="btn alt" type="button" data-rec="fechar-pacote">Fechar sem salvar</button></p>
  </div>`;
}

/** 🎯 Habilidades que a TDA cobra (1 a 3): montam a recuperação. Sem nenhuma, o painel pede para marcar. */
function blocoHabilidades(info) {
  const cat = dados.ia.habilidades.filter((h) => !/^b-/.test(h.id));
  const marcadas = cat.filter((h) => h.daTda);
  return `<h3 class="sub">🎯 Habilidades da TDA</h3>
    ${info.habilidades ? `<p>${marcadas.map((h) => `<span class="chip-ia">${esc(h.nome)}</span>`).join(' ')}</p>`
      : '<p class="aviso-pagina erro">Esta TDA ainda não tem habilidades marcadas. Marque de 1 a 3 abaixo (o que a TDA realmente cobra): a recuperação é montada com elas.</p>'}
    <details${info.habilidades ? '' : ' open'}><summary>${info.habilidades ? 'Mudar as habilidades' : 'Marcar as habilidades'}</summary>
      <p class="chips">${cat.map((h) => `<label class="opcao"><input type="checkbox" data-rec-hab="${esc(h.id)}"${h.daTda ? ' checked' : ''}> ${esc(h.nome)}</label>`).join('')}</p>
      <p><button class="btn" type="button" data-rec="salvar-habs">Salvar habilidades</button></p>
    </details>`;
}

/** Material dos treinos (antes das 10 atividades): ficha + pelo menos 2 itens no banco de cada habilidade da TDA. */
function blocoTreinos(info) {
  const m = info.material || [];
  if (!m.length) return '';
  const falta = m.filter((h) => !h.ok);
  return `<h3 class="sub">🏋️ Treinos (antes das atividades)</h3>
    <p class="pt">Cada aluno faz um treino de cada habilidade: a ficha 📖 e 4 cadeados com dicas, sem nota. 70 pontos ou mais ✅; abaixo, uma 2ª tentativa; abaixo de novo, segue com ⚠️.</p>
    <ul class="treinos-rec">${m.map((h) => `<li><b>${esc(h.nome)}</b> · ${h.ficha ? '📖 ficha' : '⚠️ sem ficha'} · ${h.banco} cadeado(s)/exercício(s) no banco${h.banco < 2 ? ' ⚠️ (mínimo 2)' : ''}</li>`).join('')}</ul>
    ${falta.length ? `<p class="aviso-pagina erro">⚠️ ${falta.map((h) => esc(h.nome)).join(', ')}: complete o material na aba <a href="./professor.html#habilidades">Habilidades</a>${falta.some((h) => h.banco < 2) ? ' (sem pelo menos 2 itens no banco, o treino trava com "Avise o professor")' : ''}.</p>` : ''}`;
}

function painelRecuperacao() {
  const info = dados.recuperacao;
  const lista = daTurma().filter((a) => a.recuperacao || (a.correcao && a.correcao.vale < 100));
  const marcaveis = lista.map((a) => a.email);
  [...rec.marcados].forEach((e) => { if (!marcaveis.includes(e)) rec.marcados.delete(e); });
  const p = info.pacote;
  const r = rec.resp;
  return `<div class="panel caixa" id="painel-rec">
    <h2>🔁 Recuperação (2ª chance)</h2>
    <p class="pt">Para quem ficou abaixo de 10 (contando a reescrita). Você indica quem faz e libera na aula, por aluno, por 1 hora.
      São 10 atividades de 1 ponto (sorteadas do pacote), uma resposta por questão, sem dicas; se a liberação acabar ou você encerrar, o que faltou vale zero.
      Vale a maior nota entre a TDA, a reescrita e a recuperação.</p>
    ${blocoHabilidades(info)}
    ${blocoTreinos(info)}
    <h3 class="sub">📦 Pacote de questões</h3>
    <p>${p ? `<b>${p.questoes} questões</b> <span class="pt">· importado ${esc(data(p.criado_em))}${p.editado_em ? ' · editado ' + esc(data(p.editado_em)) : ''}</span>` : '<span class="pt">Ainda sem pacote. Sem ele, o aluno liberado vê "o professor está preparando as atividades".</span>'}</p>
    ${info.habilidades ? `<p class="linha-turma"><button class="btn${p ? ' alt' : ''}" type="button" data-rec="copiar">📋 Copiar pedido</button>
      ${p ? `<button class="btn" type="button" data-rec="ver-pacote">✏️ Ver e editar o pacote</button><button class="btn alt" type="button" data-rec="apagar-pacote">🗑 Apagar pacote</button>` : ''}</p>
      <textarea id="rec-pedido" class="json" hidden readonly></textarea>
      <details${p ? '' : ' open'}><summary>${p ? 'Importar outro pacote (substitui o atual)' : 'Colar a resposta do claude.ai'}</summary>
        <p class="pt">1) Clique em 📋 Copiar pedido e cole no claude.ai. 2) Copie a resposta inteira e cole aqui. 3) Importar.</p>
        <textarea id="rec-resposta" class="json" rows="5" placeholder="Cole aqui a resposta do claude.ai">${esc(rec.resposta)}</textarea>
        <p><button class="btn" type="button" data-rec="importar">Importar</button></p>
      </details>` : ''}
    ${rec.editando && rec.pacote ? editorPacote() : ''}
    <h3 class="sub">Alunos</h3>
    ${lista.length ? `<div class="rec-acoes">
        <button class="btn alt" type="button" data-rec="indicar">Indicar</button>
        <button class="btn" type="button" data-rec="liberar">▶ Liberar agora (1 h)</button>
        <button class="btn alt" type="button" data-rec="encerrar">⏹ Encerrar</button>
        <button class="btn alt" type="button" data-rec="tirar">Tirar indicação</button>
        <span class="pt">${rec.marcados.size} marcado(s)</span></div>
      <div class="table-wrap"><table class="tabela-prof">
        <thead><tr><th><input type="checkbox" id="rec-todos" title="Marcar todos"${rec.marcados.size && rec.marcados.size === lista.length ? ' checked' : ''}></th><th>Aluno</th><th>Turma</th><th>Nota que vale</th><th>Recuperação</th><th>Treinos</th><th>Saídas</th><th></th></tr></thead>
        <tbody>${lista.map((a) => {
          const x = a.recuperacao;
          const av = x && x.avaliacao;
          return `<tr><td><input type="checkbox" data-rec-aluno="${esc(a.email)}"${rec.marcados.has(a.email) ? ' checked' : ''}></td>
            <td><b>${esc(a.nome)}</b></td><td>${esc(a.turma)}</td>
            <td>${a.correcao ? num(a.correcao.vale) + '%' : '—'}</td><td>${situacaoRec(x)}</td>
            <td class="pt">${x && x.treinosTexto ? esc(x.treinosTexto) : x && av && !(x.treinos && x.treinos.habilidades.some((h) => h.tentativas)) ? '—' : ''}</td>
            <td class="pt">${av && av.saidas && av.saidas.vezes ? `🚪 ${av.saidas.vezes}× · ${av.saidas.segundos}s` : ''}</td>
            <td class="acoes">${av ? `<button class="btn alt" type="button" data-rec-resp="${esc(a.email)}">👁 Ver respostas</button>` : ''}
              ${av && av.concluida && av.motivo === 'tempo' && av.respondidas < av.total ? `<button class="btn alt" type="button" data-rec-reabrir="${esc(a.email)}">↩ Reabrir</button>` : ''}
              ${x && a.teste ? `<button class="btn alt" type="button" data-rec-zerar="${esc(a.email)}" title="Só para alunos de teste">🔄 Zerar</button>` : ''}</td></tr>`;
        }).join('')}</tbody></table></div>`
      : '<p class="vazio">Ninguém abaixo de 10 nesta turma (ou ainda sem correção).</p>'}
    ${r ? `<div id="rec-respostas"><h3 class="sub">👁 Respostas de ${esc(r.nome)} · ${r.acertos} acertos em ${r.respondidas}/${r.total} respondidas${r.concluida ? '' : ' (em andamento)'}</h3>
      <p><button class="btn alt" type="button" data-rec="fechar-resp">Fechar</button></p>${htmlCorrecaoRec(r.questoes)}</div>` : ''}
  </div>`;
}

/** 📜 Registro do grupo: quanto cada um escreveu e a linha do tempo (só o professor vê). */
function painelRegistro(a) {
  const h = aberto.hist;
  if (!h) return '<tr class="linha-abrir"><td colspan="6"><p class="carregando-mini">Carregando o registro…</p></td></tr>';
  const soma = {};
  h.membros.forEach((m) => { soma[m.email] = { nome: m.nome, mais: 0, menos: 0, vezes: 0 }; });
  h.linhas.forEach((x) => { const c = soma[x.email] || (soma[x.email] = { nome: x.nome, mais: 0, menos: 0, vezes: 0 }); c.mais += x.mais; c.menos += x.menos; c.vezes++; });
  return `<tr class="linha-abrir"><td colspan="6">
    <h3 class="sub">📜 Registro · Grupo ${esc(h.numero)} · ${esc(h.turma)}</h3>
    <p class="pt">Só você vê. Salvamentos seguidos da mesma pessoa (até 5 min entre eles) aparecem numa linha só.</p>
    <div class="table-wrap"><table class="tabela-prof"><thead><tr><th>Aluno</th><th>Acrescentou</th><th>Apagou</th><th>Vezes que escreveu</th></tr></thead>
      <tbody>${Object.values(soma).map((c) => `<tr><td><b>${esc(c.nome)}</b></td><td>+${c.mais} palavras</td><td>−${c.menos}</td><td>${c.vezes}</td></tr>`).join('')}</tbody></table></div>
    ${h.linhas.length ? `<ul class="registro">${h.linhas.map((x) => `<li><span class="pt">${esc(data(x.fim))}${x.alvo === 'reescrita' ? ' · reescrita' : ''}</span>
      <b>${esc(x.nome)}</b> +${x.mais} −${x.menos}${x.enviou ? ' · 📨 enviou' : ''}
      ${x.adicionado ? `<div>➕ <span class="mais">${esc(x.adicionado)}</span></div>` : ''}
      ${x.removido ? `<div>➖ <span class="menos">${esc(x.removido)}</span></div>` : ''}</li>`).join('')}</ul>` : '<p class="vazio">Ninguém escreveu no app ainda.</p>'}
    <p><button class="btn alt" type="button" data-fechar>Fechar</button></p>
  </td></tr>`;
}

function painelPapel(a) {
  return `<tr class="linha-abrir"><td colspan="6">
    <h3 class="sub">Entrega no papel · ${a.equipe ? 'Grupo ' + esc(a.equipe.numero) + ' (' + a.equipe.nomes.map(esc).join(', ') + ')' : esc(a.nome)}</h3>
    <p class="pt">Digite o texto que ${a.equipe || emGrupo() ? 'o grupo' : 'o aluno'} escreveu no papel. ${emGrupo() ? 'Vale para todos do grupo do aluno. ' : ''}${a.entrega ? 'Isto substitui a entrega online.' : ''}</p>
    <label class="campo">Título <input class="filtro largo" id="papel-titulo" maxlength="200"></label>
    <label class="campo">Texto <textarea class="json" id="papel-texto"></textarea></label>
    <p class="linha-turma"><button class="btn" type="button" data-salvar-papel="${esc(a.email)}">Salvar entrega</button><button class="btn alt" type="button" data-fechar>Cancelar</button></p>
  </td></tr>`;
}

/** jaLido: quem chamou já leu o painel e mudou o estado (não reler a tela antiga por cima). */
function desenhar(rolar, jaLido) {
  if (!jaLido) { lerPainel(); lerEditorPacote(); }
  if ($('ia-resposta')) ia.resposta = $('ia-resposta').value;
  if ($('rec-resposta')) rec.resposta = $('rec-resposta').value;
  const tda = dados.tda;
  if (turma && !dados.turmas.includes(turma)) turma = '';
  const alunos = daTurma();
  const corr = alunos.filter((a) => a.correcao);
  // Média da nota que vale (a maior entre a TDA e a reescrita).
  const media = corr.length ? Math.round((corr.reduce((s, a) => s + a.correcao.vale, 0) / corr.length) * 10) / 10 : null;
  document.title = 'Correção · ' + tda.titulo;
  $('conteudo').innerHTML = `
    <p><a class="btn alt" href="./professor.html#tdas">← TDAs</a></p>
    <div class="panel caixa">
      <h2>${esc(tda.titulo)}</h2>
      <p>TDA ${emGrupo() ? '👥 em grupo' : 'individual'} · ${esc(tda.serie)} ano · ${esc(tda.mes)} · <b class="situacao ${tda.status === 'aberto' ? 'aberto' : ''}">${tda.status === 'aberto' ? 'Aberta' : tda.status === 'encerrado' ? 'Encerrada' : 'Rascunho'}</b></p>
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
        <div><b>${media === null ? '—' : num(media) + '%'}</b><span>média (nota que vale)</span></div>
      </div>
      <div class="aviso-pagina" id="aviso" aria-live="polite"></div>
    </div>
    ${painelReescrita()}
    ${painelRecuperacao()}
    ${painelIa()}
    <div class="panel caixa"><h2>Entregas</h2>
      ${alunos.length ? `<div class="table-wrap"><table class="tabela-prof">
        <thead><tr><th>Aluno</th><th>Turma</th><th>Situação</th><th>Começo do texto</th><th>Quando</th><th></th></tr></thead>
        <tbody>${alunos.map((a) => `<tr id="linha-${esc(a.email)}"><td><b>${esc(a.nome)}</b>${a.equipe ? `<div class="pt">👥 Grupo ${esc(a.equipe.numero)} · escreveu +${a.equipe.escreveu.mais}/−${a.equipe.escreveu.menos}</div>` : emGrupo() && a.entrega ? '<div class="pt">👤 fez sozinho</div>' : ''}</td><td>${esc(a.turma)}</td><td>${situacao(a)}</td>
          <td class="pt trecho">${a.entrega ? esc(a.entrega.titulo ? a.entrega.titulo + ' — ' : '') + esc(a.entrega.trecho.slice(0, 120)) : ''}</td>
          <td class="pt">${a.entrega ? esc(data(a.entrega.atualizado_em)) : ''}</td>
          <td class="acoes">${a.entrega ? `<button class="btn ${a.correcao ? 'alt' : ''}" type="button" data-corrigir="${esc(a.email)}">${a.correcao ? 'Ver correção' : a.ia.rascunho ? 'Revisar' : 'Corrigir'}</button>` : ''}
            ${!a.correcao ? `<button class="btn alt" type="button" data-papel="${esc(a.email)}" title="Digitar o texto de quem fez no papel">Papel</button>` : ''}
            ${a.equipe ? `<button class="btn alt" type="button" data-registro="${esc(a.email)}" title="Quem escreveu o quê">📜 Registro</button>` : ''}
            ${a.reescrita ? `<button class="btn ${a.reescrita.correcao ? 'alt' : ''}" type="button" data-reescrita="${esc(a.email)}">${a.reescrita.correcao ? '✍️ Ver reescrita' : a.reescrita.rascunhoIa ? '✍️ Revisar reescrita' : '✍️ Corrigir reescrita'}</button>` : ''}</td></tr>
          ${aberto && aberto.email === a.email ? (aberto.modo === 'papel' ? painelPapel(a) : aberto.modo === 'registro' ? painelRegistro(a) : painelCorrecao(a)) : ''}`).join('')}</tbody></table></div>`
        : '<p class="vazio">Nenhum aluno desta série na lista.</p>'}
    </div>`;
  aviso(ultimoAviso.texto, ultimoAviso.ehErro);
  if (aberto && rolar) {
    const el = document.getElementById('linha-' + aberto.email);
    if (el) el.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
}

async function carregar() {
  dados = await chamar('profResultadosTda', id);
  desenhar();
  // O pedido da recuperação já fica pronto: o Chrome só copia no próprio clique.
  if (dados.recuperacao.habilidades && !rec.pedido) chamar('profPedidoRecuperacao', id).then((t) => { rec.pedido = t; }, () => {});
}

/** Abre a correção: com o rascunho da IA (de quem ainda não foi corrigido) ou com o feedback já publicado. */
async function abrirCorrecao(email, alvo) {
  const a = alunoDe(email);
  const rw = alvo === 'reescrita';
  const corr = rw ? a.reescrita.correcao : a.correcao;
  const rasc = !corr && (rw ? a.reescrita.rascunhoIa : a.ia.rascunho);
  const pub = corr && corr.feedback;
  aberto = {
    email, modo: rw ? 'reescrita' : 'corrigir', entrega: null, primeira: null, previa: false, chave: ++aberturas, soEste: !!(corr && corr.ajustado),
    niveis: corr ? corr.niveis.slice() : rasc ? rasc.criterios.map((c) => c.nivel) : [],
    comentario: corr ? corr.comentario : '',
    fb: rasc ? {
      origem: 'rascunho', criado_em: rasc.criado_em, porques: rasc.criterios.map((c) => c.porque), pontos_fortes: rasc.pontos_fortes.slice(),
      melhorar: rasc.melhorar.map((m) => ({ ...m })), estudar: rasc.estudar.map((s) => ({ ...s })), versao_corrigida: rasc.versao_corrigida,
    } : pub ? { origem: 'publicado', ...JSON.parse(JSON.stringify(pub)) } : null,
  };
  desenhar(true);
  const meu = aberto;
  try {
    if (rw) [meu.entrega, meu.primeira] = await Promise.all([chamar('profReescritaTda', id, email), chamar('profEntregaTda', id, email).catch(() => null)]);
    else meu.entrega = await chamar('profEntregaTda', id, email);
  } catch (e) { aviso(e.message, true); if (aberto === meu) aberto = null; }
  if (aberto === meu || !aberto) desenhar();
}

/** Próximo aluno (na turma vista) que entregou e ainda não tem correção (na reescrita: reescrita sem correção). */
function proximo(depoisDe, rw) {
  const lista = daTurma();
  const i = lista.findIndex((a) => a.email === depoisDe);
  return lista.slice(i + 1).concat(lista.slice(0, i)).find((a) => (rw ? a.reescrita && !a.reescrita.correcao : a.entrega && !a.correcao));
}

(async () => {
  const u = await exigirLogin();
  mostrarConta(u, ' · <a href="./professor.html#tdas">Painel</a>');
  try { await carregar(); } catch (e) {
    $('conteudo').innerHTML = `<div class="panel caixa"><h2>Ops!</h2><p>${esc(e.message)}</p><p><a class="btn alt" href="./professor.html#tdas">← TDAs</a></p></div>`;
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
    if (el.id === 'rw-minutos') { minutosRw = Number(el.value) || 60; return; }
    if (el.id === 'rec-todos') {
      document.querySelectorAll('[data-rec-aluno]').forEach((c) => { if (el.checked) rec.marcados.add(c.dataset.recAluno); else rec.marcados.delete(c.dataset.recAluno); });
      desenhar();
      return;
    }
    if (el.dataset.recAluno) { if (el.checked) rec.marcados.add(el.dataset.recAluno); else rec.marcados.delete(el.dataset.recAluno); desenhar(); return; }
    if (el.dataset.c === 'tipo') { desenhar(); return; }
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
    if (b.dataset.registro) {
      const a = alunoDe(b.dataset.registro);
      const meu = { email: a.email, modo: 'registro', hist: null };
      aberto = meu;
      desenhar(true);
      try { meu.hist = await chamar('profHistoricoEquipe', id, a.equipe.id); } catch (err) { aviso(err.message, true); if (aberto === meu) aberto = null; }
      if (aberto === meu || !aberto) desenhar();
      return;
    }
    if (b.dataset.reescrita) { ultimoAviso = { texto: '', ehErro: false }; abrirCorrecao(b.dataset.reescrita, 'reescrita'); return; }

    // ----- 🔁 Recuperação -----
    if (b.dataset.rec || b.dataset.recResp || b.dataset.recReabrir || b.dataset.recZerar || b.dataset.recRemover !== undefined) {
      const acao = b.dataset.rec;
      const marcados = [...rec.marcados];
      const nomes = (l) => l.map((e) => (alunoDe(e) || { nome: e }).nome).join(', ');
      if (['indicar', 'liberar', 'encerrar', 'tirar'].includes(acao)) {
        if (!marcados.length) { aviso('Marque pelo menos um aluno na lista da recuperação.', true); return; }
        const fn = { indicar: 'profIndicarRecuperacao', liberar: 'profLiberarRecuperacao', encerrar: 'profEncerrarRecuperacao', tirar: 'profTirarRecuperacao' }[acao];
        if (acao === 'encerrar' && !confirm(`Encerrar a recuperação de ${nomes(marcados)}? Quem estiver no meio fecha agora: as questões que faltarem valem zero.`)) return;
        const ok = { indicar: '✅ Indicado(s) para a recuperação.', liberar: '▶ Recuperação liberada por 1 hora.', encerrar: '⏹ Recuperação encerrada.', tirar: 'Indicação retirada.' }[acao];
        rodar(async () => { dados = await chamar(fn, id, marcados); if (acao !== 'indicar') rec.marcados.clear(); desenhar(); }, ok);
        return;
      }
      if (acao === 'salvar-habs') {
        const ids = [...document.querySelectorAll('[data-rec-hab]:checked')].map((c) => c.dataset.recHab);
        if (ids.length > 3) { aviso('Marque no máximo 3 habilidades.', true); return; }
        rodar(async () => { dados = await chamar('profHabilidadesTda', id, ids); rec.pedido = ''; desenhar(); rec.pedido = await chamar('profPedidoRecuperacao', id); }, '🎯 Habilidades da TDA salvas.');
        return;
      }
      if (acao === 'copiar') {
        if (rec.pedido) { aviso(copiar(rec.pedido, 'rec-pedido') ? '📋 Pedido copiado. Cole no claude.ai.' : 'Selecione o texto abaixo e copie (Ctrl+C).'); return; }
        rodar(async () => {
          rec.pedido = await chamar('profPedidoRecuperacao', id);
          $('rec-pedido').hidden = false;
          $('rec-pedido').value = rec.pedido;
        }, 'Pedido pronto: clique de novo em 📋 Copiar pedido.');
        return;
      }
      if (acao === 'importar') {
        const t = $('rec-resposta').value;
        if (!t.trim()) { aviso('Cole a resposta do claude.ai antes de importar.', true); return; }
        rodar(async () => { dados = await chamar('profImportarPacoteRec', id, t); rec.resposta = ''; rec.editando = false; rec.pacote = null; desenhar(); }, `📦 Pacote importado.`);
        return;
      }
      if (acao === 'ver-pacote') { rodar(async () => { rec.pacote = await chamar('profVerPacoteRec', id); rec.editando = true; desenhar(); document.getElementById('rec-editor').scrollIntoView({ behavior: 'smooth' }); }); return; }
      if (acao === 'fechar-pacote') { rec.editando = false; rec.pacote = null; desenhar(); return; }
      if (acao === 'nova') {
        lerEditorPacote();
        const h = rec.pacote.habilidades[0];
        rec.pacote.itens.push({ tipo: 'leitura', hab: h ? h.id : '', contexto: '', enunciado: '', opcoes: ['', '', '', ''], certa: 0, porque: '' });
        desenhar(false, true);
        return;
      }
      if (b.dataset.recRemover !== undefined) { lerEditorPacote(); rec.pacote.itens.splice(Number(b.dataset.recRemover), 1); desenhar(false, true); return; }
      if (acao === 'salvar-pacote') {
        lerEditorPacote();
        rodar(async () => {
          rec.pacote = await chamar('profSalvarPacoteRec', id, rec.pacote.itens);
          rec.editando = false;
          rec.pacote = null;
          dados = await chamar('profResultadosTda', id);
          desenhar();
        }, '💾 Pacote salvo. Vale para quem ainda não começou.');
        return;
      }
      if (acao === 'apagar-pacote') {
        if (!confirm('Apagar o pacote de questões? Quem já começou continua com as suas questões; os outros só começam depois de um novo pacote.')) return;
        rodar(async () => { dados = await chamar('profApagarPacoteRec', id); rec.editando = false; rec.pacote = null; desenhar(); }, 'Pacote apagado.');
        return;
      }
      if (acao === 'fechar-resp') { rec.resp = null; desenhar(); return; }
      if (b.dataset.recResp) {
        rodar(async () => { rec.resp = await chamar('profRespostasRecuperacao', id, b.dataset.recResp); desenhar(); document.getElementById('rec-respostas').scrollIntoView({ behavior: 'smooth' }); });
        return;
      }
      if (b.dataset.recReabrir) {
        if (!confirm(`Reabrir as atividades de ${nomes([b.dataset.recReabrir])}? As respostas dadas continuam valendo; ele faz só as que faltaram quando você liberar de novo. Até lá, vale a nota anterior.`)) return;
        rodar(async () => { dados = await chamar('profReabrirAvaliacaoRec', id, b.dataset.recReabrir); desenhar(); }, '↩ Atividades reabertas: libere para o aluno continuar.');
        return;
      }
      if (b.dataset.recZerar) {
        if (!confirm(`Zerar a recuperação de ${nomes([b.dataset.recZerar])}? Apaga tudo o que ele fez nela e a nota volta à anterior.`)) return;
        rodar(async () => { dados = await chamar('profZerarRecuperacao', id, b.dataset.recZerar); rec.resp = null; desenhar(); }, '🔄 Recuperação zerada.');
        return;
      }
      return;
    }

    // ----- Reescrita por turma -----
    if (b.dataset.rwAbrir || b.dataset.rwEncerrar) {
      const abrir = !!b.dataset.rwAbrir;
      const t = abrir ? b.dataset.rwAbrir : b.dataset.rwEncerrar;
      minutosRw = Number($('rw-minutos').value) || 60;
      rodar(async () => {
        dados = abrir ? await chamar('profAbrirReescritaTurmas', id, [t], minutosRw) : await chamar('profEncerrarReescritaTurmas', id, [t]);
        desenhar();
      }, abrir ? `✍️ Reescrita aberta para ${t} por ${minutosRw} min.` : `Reescrita de ${t} encerrada.`);
      return;
    }
    if (b.dataset.iaAlvo) {
      ia.alvo = b.dataset.iaAlvo;
      ia.marcados.clear(); ia.lotes = []; ia.textos = []; ia.copiados.clear(); ia.avisos = null;
      desenhar();
      return;
    }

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
        const texto = await chamar('profPedidoCorrecaoIa', id, lotes[i], ia.alvo);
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
        const { importados, avisos, reescrita, ...resto } = await chamar('profImportarCorrecaoIa', id, texto);
        dados = resto;
        ia.alvo = reescrita ? 'reescrita' : 'tda';
        ia.resposta = '';
        ia.avisos = `<p>✅ ${importados} rascunho(s) importado(s). Clique em <b>Revisar</b> em cada aluno para conferir e publicar.</p>`
          + (avisos.length ? `<ul>${avisos.map((x) => `<li>⚠️ ${esc(x)}</li>`).join('')}</ul>` : '');
        if (reescrita) ia.avisos = ia.avisos.replace('<b>Revisar</b>', '<b>✍️ Revisar reescrita</b>');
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
      const alvo = aberto.modo === 'reescrita' ? 'reescrita' : 'tda';
      rodar(async () => {
        dados = await chamar('profDescartarRascunhoIa', id, email, alvo);
        await abrirCorrecao(email, alvo);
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
      const rw = aberto.modo === 'reescrita';
      const a0 = alunoDe(email);
      const soEste = !!aberto.soEste;
      const quem = a0 && a0.equipe && !soEste ? 'do Grupo ' + a0.equipe.numero + ' (' + a0.equipe.nomes.join(', ') + ')' : 'de ' + nome;
      rodar(async () => {
        dados = await chamar(rw ? 'profCorrigirReescrita' : 'profCorrigirTda', id, email, niveis, aberto.comentario, feedback, soEste);
        const prox = b.dataset.proximo ? proximo(email, rw) : null;
        aberto = null;
        desenhar();
        const qual = (rw ? 'da reescrita ' : '') + quem;
        aviso(`✅ ${fb && fb.origem === 'rascunho' ? 'Correção ' + qual + ' publicada com o feedback.' : 'Correção ' + qual + ' salva.'}${a0 && a0.equipe && soEste ? ' (ajuste só deste aluno)' : ''}${rw ? ' Vale a maior nota; a reescrita fechou para o aluno.' : ''}${b.dataset.proximo && !prox ? (rw ? ' Não há mais reescritas sem correção nesta turma.' : ' Não há mais entregas sem correção nesta turma.') : ''}`);
        if (prox) await abrirCorrecao(prox.email, rw ? 'reescrita' : 'tda');
      });
      return;
    }
    if (b.dataset.apagar) {
      const rw = aberto && aberto.modo === 'reescrita';
      lerPainel();
      const a0 = alunoDe(b.dataset.apagar);
      const soEste = !!(aberto && aberto.soEste);
      if (a0 && a0.equipe && !soEste && !confirm(`A correção será apagada de todo o Grupo ${a0.equipe.numero} (${a0.equipe.nomes.join(', ')}). Para apagar só de ${a0.nome}, marque "Só ${a0.nome}" antes. Continuar?`)) return;
      if (!confirm(rw ? 'Apagar a correção da reescrita? Volta a valer a nota da TDA, e o aluno pode atualizar a reescrita se ela estiver aberta.'
        : 'Apagar esta correção? A nota sai da média, e o aluno pode mexer na entrega de novo se a TDA estiver aberta.')) return;
      rodar(async () => { dados = await chamar(rw ? 'profApagarCorrecaoReescrita' : 'profApagarCorrecaoTda', id, b.dataset.apagar, soEste); aberto = null; desenhar(); },
        rw ? 'Correção da reescrita apagada.' : 'Correção apagada.');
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
