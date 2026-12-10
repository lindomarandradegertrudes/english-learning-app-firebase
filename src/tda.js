/**
 * TDA do aluno: proposta (situação, produto, tarefas, critérios), editor com formatação, link do Canva, até 3 anexos,
 * rascunho salvo neste Chromebook (a cada tecla) e no servidor (no máximo 1 vez por minuto), tempo por turma,
 * registro de saídas da tela, envio e, depois da correção, a rubrica com os níveis recebidos e o comentário.
 * O professor abre qualquer TDA para ver como o aluno vê (nada é gravado).
 * TDA em grupo: um texto para o grupo, um de cada vez ("Escrever agora" / "Passar a vez"); quem não está escrevendo
 * vê o texto atualizar sozinho. O texto do grupo fica só no servidor (salvo a cada pausa de 2 s de quem escreve).
 */
import { $, esc, exigirLogin, mostrarConta } from './comum.js';
import { chamar } from './servidor.js';
import { iniciarMonitor, pararMonitor, saidasAtuais, zerarSaidas, liberarSaidaParaLink, liberarSaidaParaArquivo } from './saidas.js';
import { enviarArquivo, ACEITA, MAX_ANEXOS } from './anexos.js';
import { listaAnexosHtml } from './anexos-lista.js';
import { htmlFeedback, textoPuroHtml } from './feedback.js';
import { abrirFicha, irParaReforco } from './ficha-janela.js';

// "📚 O que estudar" da correção: abrir a ficha da habilidade ou ir para o Meu reforço (como no app antigo).
document.addEventListener('click', (e) => {
  const f = e.target.closest('[data-ficha]');
  if (f) { abrirFicha(f.dataset.ficha, f); return; }
  const r = e.target.closest('[data-ir-reforco]');
  if (r) irParaReforco(r);
});

const id = new URLSearchParams(location.search).get('id') || '';
const NIVEL = { 4: 'Nível 4', 3: 'Nível 3', 2: 'Nível 2', 1: 'Nível 1' };
let t = null;
// 'tda' = escrevendo a TDA; 'reescrita' = refazendo o texto depois da correção (o mesmo editor).
let modo = 'tda';

const data = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');
const palavras = (s) => String(s || '').trim().split(/\s+/).filter(Boolean).length;

/** O servidor já limpa o HTML; aqui limpamos de novo o que vem do rascunho deste navegador (tags e atributos permitidos). */
function limparLocal(html) {
  const tmp = document.createElement('div');
  tmp.innerHTML = String(html || '');
  tmp.querySelectorAll('script,style,iframe,object,embed,img,svg,a,link,meta').forEach((n) => n.remove());
  tmp.querySelectorAll('*').forEach((n) => {
    [...n.attributes].forEach((a) => { if (!['style', 'color', 'align'].includes(a.name)) n.removeAttribute(a.name); });
  });
  return tmp.innerHTML;
}

function conteudoEntrega(e) {
  return e.formato === 'html' ? e.texto : esc(e.texto).replace(/\n/g, '<br>');
}

function proposta() {
  return `<div class="panel caixa">
    <h2>${esc(t.titulo)}</h2>
    ${t.teste ? '<p class="aviso-pagina">Visão do professor: é assim que o aluno vê. Nada é gravado.</p>' : ''}
    ${t.grupo ? `<p class="linha-grupo">👥 <b>Trabalho em grupo · Grupo ${esc(t.grupo.numero)}:</b> ${t.grupo.nomes.map(esc).join(', ')}</p>`
      : t.modoTda === 'grupo' && !t.teste ? '<p class="linha-grupo">👥 Esta TDA é em grupo, mas você não está em um grupo: faça o trabalho sozinho.</p>' : ''}
    <h3 class="sub">🧩 Situação</h3><p class="quebra">${esc(t.situacao)}</p>
    <h3 class="sub">🎯 Produto final</h3><p class="quebra">${esc(t.produto)}</p>
    ${t.tarefas.length ? `<h3 class="sub">📋 Tarefas</h3><ol>${t.tarefas.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}
    ${t.criterios.length ? `<h3 class="sub">✅ Você será avaliado por</h3><ul>${t.criterios.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
  </div>`;
}

const pctTxt = (v) => String(v).replace('.', ',') + '%';
const textoDe = (e) => (e ? (e.formato === 'html' ? textoPuroHtml(e.texto) : e.texto) : '');

/** Nota, níveis da rubrica, comentário e feedback de uma correção (da TDA ou da reescrita). */
function corpoCorrecao(c, base) {
  return `
    <div class="resumo"><div><b>${pctTxt(c.percentual)}</b><span>${c.pontuacao} de ${c.total} pontos</span></div></div>
    <div class="table-wrap"><table class="tabela-prof rubrica">
      <thead><tr><th>Critério</th><th>Seu nível</th></tr></thead>
      <tbody>${t.rubrica.map((r, i) => {
        const n = c.niveis[i];
        return `<tr><td><b>${esc(r.criterio)}</b></td><td><span class="nivel n${n - 1}">${NIVEL[n] || '—'}</span><div class="pt">${esc(r['n' + n] || '')}</div></td></tr>`;
      }).join('')}</tbody></table></div>
    ${c.comentario ? `<h3 class="sub">💬 Comentário do professor</h3><p class="quebra">${esc(c.comentario)}</p>` : ''}
    ${c.feedback ? htmlFeedback(t.rubrica, c.niveis, c.feedback, textoDe(base), { botoes: true, reforco: !t.teste }) : ''}`;
}

function correcaoHtml() {
  const c = t.correcao;
  const w = t.reescrita;
  const cr = w && w.correcao;
  // Reescrita corrigida: as duas notas, qual vale, a correção da reescrita; a 1ª correção fica em "ver a 1ª correção".
  if (cr) {
    return `<div class="panel caixa">
      <h2>✍️ CORREÇÃO DA REESCRITA</h2>
      <p>Nota da 1ª entrega: <b>${pctTxt(c.percentual)}</b> · Nota da reescrita: <b>${pctTxt(cr.percentual)}</b> ·
        Vale: <b>${pctTxt(Math.max(c.percentual, cr.percentual))}</b> <span class="pt">(a maior)</span></p>
      ${corpoCorrecao(cr, w.entrega)}
    </div>
    <details class="panel caixa"><summary><b>Ver a 1ª correção (${pctTxt(c.percentual)})</b></summary>${corpoCorrecao(c, t.entrega)}</details>`;
  }
  return `<div class="panel caixa"><h2>CORREÇÃO</h2>${corpoCorrecao(c, t.entrega)}</div>`;
}

/** ✍️ Reescrita (1ª chance): refazer o texto com o feedback, aberta pelo professor na aula. */
function reescritaHtml() {
  const w = t.reescrita;
  if (!w || w.corrigida) return '';
  return `<div class="panel caixa caixa-reescrita">
    <h2>✍️ REESCRITA</h2>
    <p>${w.aberta ? `🟢 Aberta agora, até <b>${esc(w.ate)}</b>. Refaça o seu texto no editor abaixo, usando o feedback e as correções do professor.`
      : w.entrega ? 'Você já enviou a reescrita. Se o professor abrir de novo antes de corrigir, você ainda pode atualizar.'
      : 'Você pode reescrever o seu texto usando o feedback do professor. O professor abre a reescrita durante a aula.'}</p>
    <p class="pt">Fica valendo a maior nota entre a TDA e a reescrita. Dá para atualizar a reescrita até o professor corrigir.</p>
    ${!w.aberta && w.entrega ? `<p class="pt">📨 Enviada em ${esc(data(w.entrega.atualizado_em))}</p>
      ${w.entrega.titulo ? `<h3 class="sub">${esc(w.entrega.titulo)}</h3>` : ''}<div class="texto-entrega">${conteudoEntrega(w.entrega)}</div>` : ''}
    ${!w.aberta && w.rascunho ? `<p class="pt">📝 Seu trabalho está salvo (ainda não enviado) · ${esc(data(w.rascunho.atualizado_em))}. Você continua quando o professor abrir de novo, em qualquer Chromebook.</p>` : ''}
  </div>`;
}

function entregaHtml(titulo, outra, anexos) {
  const e = outra || t.entrega;
  return `<div class="panel caixa"><h2>${titulo}</h2>
    <p class="pt">${e.origem === 'papel' ? 'Entregue no papel (digitado pelo professor)' : 'Enviado em ' + esc(data(e.atualizado_em))}</p>
    ${e.titulo ? `<h3 class="sub">${esc(e.titulo)}</h3>` : ''}
    <div class="texto-entrega">${conteudoEntrega(e) || '<i>(sem texto)</i>'}</div>
    ${e.link ? `<p>🔗 <a href="${esc(e.link)}" target="_blank" rel="noopener">${esc(e.link)}</a></p>` : ''}
    ${listaAnexosHtml(anexos || (outra ? [] : t.anexos))}
  </div>`;
}

function formularioHtml() {
  const rw = modo === 'reescrita';
  const w = t.reescrita;
  const enviada = rw ? w.entrega : t.entrega;
  const ate = rw ? w.ate : t.ate;
  const barra = [['bold', '<b>B</b>', 'Negrito'], ['italic', '<i>I</i>', 'Itálico'], ['underline', '<u>U</u>', 'Sublinhado']]
    .map(([c, r, tt]) => `<button type="button" data-cmd="${c}" title="${tt}">${r}</button>`).join('') + '<span class="sep"></span>' +
    [['h2', '<strong>Título</strong>'], ['h3', 'Subtítulo'], ['p', 'Normal']].map(([b, r]) => `<button type="button" data-bloco="${b}">${r}</button>`).join('') + '<span class="sep"></span>' +
    '<button type="button" data-cmd="insertUnorderedList" title="Lista com marcadores">• Lista</button><button type="button" data-cmd="insertOrderedList" title="Lista numerada">1. Lista</button><span class="sep"></span>' +
    '<button type="button" data-cmd="justifyLeft" title="Alinhar à esquerda">⇤</button><button type="button" data-cmd="justifyCenter" title="Centralizar">↔</button><button type="button" data-cmd="justifyRight" title="Alinhar à direita">⇥</button><span class="sep"></span>' +
    ['#212529', '#1c7ed6', '#e03131', '#2f9e44', '#7048e8', '#f76707'].map((c) => `<button type="button" class="cor" data-cor="${c}" style="background:${c}" title="Cor"></button>`).join('');
  const g = grupoAtual();
  return `<div class="panel caixa">
    <h2>${rw ? (g ? '✍️ REESCRITA DO GRUPO' : '✍️ SUA REESCRITA') : g ? (enviada ? 'ATUALIZAR O TRABALHO DO GRUPO' : 'TRABALHO DO GRUPO') : enviada ? 'ATUALIZAR O TRABALHO' : 'SEU TRABALHO'}</h2>
    ${enviada ? `<p class="aviso-pagina">✅ ${g ? 'O grupo já enviou' : 'Você já enviou'} em ${esc(data(enviada.atualizado_em))}. Pode mudar e enviar de novo até o professor corrigir.</p>` : ''}
    ${g ? `<div class="caixa-grupo"><p><b>👥 Grupo ${esc(g.numero)}:</b> ${g.nomes.map(esc).join(', ')}</p>
      <p class="pt">Um de cada vez: quem clica em <b>Escrever agora</b> escreve; os outros veem o texto atualizar sozinho. O professor vê quem escreveu cada parte.</p>
      <p class="vez" id="vez"></p></div>` : ''}
    <p class="pt">${ate ? `⏱ Aberta até <b>${esc(ate)}</b>. Quando o tempo acaba, o trabalho fica salvo (não enviado) para a próxima aula.` : 'Aberta até o professor encerrar.'}
      ${t.monitorar && !t.teste ? ' ⚠️ Sair para outras abas ou janelas fica registrado para o professor.' : ''}</p>
    <p class="aviso-pagina erro aviso-saida" id="aviso-saida" hidden></p>
    <label class="campo">Título do trabalho <input class="filtro largo" id="titulo-trab" maxlength="200" autocomplete="off" spellcheck="false"></label>
    <div class="editor-tda">
      <div class="editor-barra" id="barra" role="toolbar" aria-label="Formatação do texto">${barra}</div>
      <div id="editor" class="editor-area" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Texto do trabalho"
        data-placeholder="Write your text here…" spellcheck="false" autocorrect="off" autocapitalize="off" data-gramm="false"></div>
    </div>
    <p class="linha-info pt"><span id="contagem">0 palavras</span><span id="rascunho-status"></span></p>
    ${t.canva && !rw ? `<label class="campo">Link do trabalho (Canva, Google Docs…) <input class="filtro largo" id="link" type="url" placeholder="https://…" spellcheck="false" autocomplete="off"></label>
      <p class="linha-turma"><button class="btn alt" type="button" id="abrir-canva">🎨 Abrir o Canva</button><span class="pt" id="link-status">Use este botão para ir ao Canva e copiar o link do seu trabalho (Compartilhar › Copiar link).</span></p>` : ''}
    ${t.canva ? `<div class="anexos-tda"><p><b>📎 Anexos</b> <span class="pt">até ${MAX_ANEXOS} arquivos (foto, PDF, Word ou PowerPoint), até 10 MB cada. Ficam guardados assim que você escolhe.</span></p>
      <div id="anexos-lista"></div>
      <p class="linha-turma"><label class="btn alt" id="anexar-rot">＋ Anexar arquivo<input type="file" id="anexar" accept="${ACEITA}" hidden></label><span class="pt" id="anexo-status"></span></p></div>` : ''}
    <p class="linha-turma"><button class="btn" type="button" id="enviar">${rw ? (enviada ? 'ATUALIZAR A REESCRITA' : 'ENVIAR A REESCRITA') : enviada ? 'ENVIAR DE NOVO' : 'ENVIAR'}</button><span class="pt" id="relogio"></span></p>
    <p class="aviso-pagina" id="aviso" aria-live="polite"></p>
  </div>`;
}

/** 🔁 Recuperação (2ª chance): 10 atividades, liberadas pelo professor na aula para quem ele indicou. */
/** Treinos da recuperação: uma linha por habilidade (✅ passou, ⚠️ abaixo de 70 nas 2 tentativas, 🔄 em andamento). */
function treinosHtml(tr) {
  if (!tr || !tr.habilidades.length) return '';
  return `<ul class="treinos-rec">${tr.habilidades.map((h) => {
    const sit = h.atingiu ? `✅ ${h.melhor} pontos` : h.encerrado ? `⚠️ ${h.melhor} pontos (abaixo de ${tr.minimo}, tudo bem: o professor vai ver)`
      : h.melhor != null ? `🔄 ${h.melhor} pontos na 1ª tentativa: falta a 2ª` : h.tentativas ? '🔄 em andamento' : '⏳ a fazer';
    return `<li><b>${esc(h.nome)}</b> · ${sit}</li>`;
  }).join('')}</ul>`;
}

function recuperacaoHtml() {
  const r = t.recuperacao;
  if (!r) return '';
  const a = r.avaliacao;
  const link = `./recuperacao.html?id=${encodeURIComponent(t.id)}`;
  const tr = r.treinos;
  let corpo;
  if (r.nota == null && !a && tr && !tr.concluidos) {
    const comecou = tr.habilidades.some((h) => h.tentativas);
    corpo = `<p>${r.liberada ? `🟢 Liberada agora, até <b>${esc(r.ate)}</b>.` : 'Você foi indicado para a recuperação desta TDA. O professor libera na aula.'}
      Primeiro vem <b>um treino de cada habilidade</b>: leia a ficha 📖 e abra 4 cadeados (com dicas, sem nota).
      Faça <b>${tr.minimo} pontos ou mais</b>; se não der, há uma 2ª tentativa. Depois vêm as <b>10 atividades</b>, que valem nota.</p>
      ${treinosHtml(tr)}
      ${r.liberada ? `<p><button class="btn" type="button" id="rec-treino">${comecou ? '▶ CONTINUAR OS TREINOS' : '▶ COMEÇAR OS TREINOS'}</button></p>` : ''}`;
    return `<div class="panel caixa caixa-reescrita"><h2>🔁 RECUPERAÇÃO</h2>${corpo}</div>`;
  }
  if (r.nota != null) {
    corpo = `<p>Nota da recuperação: <b>${r.nota} de 10</b>${a && a.motivo === 'tempo' ? ' <span class="pt">(o tempo acabou antes do fim: o que faltou valeu zero)</span>' : ''}.
      Fica valendo a maior nota${t.correcao ? `: <b>${pctTxt(t.correcao.vale)}</b>` : ''}.</p>
      <p><a class="btn alt" href="${link}">👁 Ver as respostas</a></p>`;
  } else if (r.liberada && !r.temPacote) {
    corpo = `<p>🟢 Liberada até <b>${esc(r.ate)}</b>, mas o professor ainda está preparando as atividades. Aguarde um pouco e clique em ↻.</p>
      <p><button class="btn alt" type="button" onclick="location.reload()">↻ Atualizar</button></p>`;
  } else if (r.liberada) {
    corpo = `<p>🟢 Liberada agora, até <b>${esc(r.ate)}</b>. São <b>10 atividades</b> (1 ponto cada), uma resposta por questão.</p>
      <p><a class="btn" href="${link}">${a ? `▶ CONTINUAR (${a.respondidas}/${a.total})` : '▶ COMEÇAR AS 10 ATIVIDADES'}</a></p>`;
  } else {
    corpo = `<p>${a && a.reaberta ? `↩ O professor reabriu as suas atividades: você continua da questão ${a.respondidas + 1} quando ele liberar na aula.`
      : 'Você foi indicado para a recuperação desta TDA. O professor libera na aula.'}</p>`;
  }
  const feitos = tr && tr.habilidades.some((h) => h.tentativas) ? `<p class="pt">Treinos:</p>${treinosHtml(tr)}` : '';
  return `<div class="panel caixa caixa-reescrita"><h2>🔁 RECUPERAÇÃO</h2>${corpo}${feitos}</div>`;
}

/** Leva ao próximo treino (ou, se acabaram, recarrega para mostrar as 10 atividades). */
async function proximoTreino(b) {
  b.disabled = true;
  b.textContent = 'Loading…';
  try {
    const r = await chamar('alunoRecuperacaoProximo', t.id);
    if (r.url) { location.href = r.url; return; }
    location.reload();
  } catch (e) {
    alert(e.message);
    b.disabled = false;
    b.textContent = '▶ CONTINUAR OS TREINOS';
  }
}
document.addEventListener('click', (e) => { if (e.target.id === 'rec-treino') proximoTreino(e.target); });

function desenhar(extraTopo) {
  pararTudo();
  let html = (extraTopo || '') + proposta();
  const w = t.reescrita;
  modo = t.correcao && w && w.aberta ? 'reescrita' : 'tda';
  if (t.correcao) {
    // Recuperação liberada agora: o cartão vem antes da correção, para o aluno achar logo.
    const recTopo = t.recuperacao && t.recuperacao.liberada && t.recuperacao.nota == null;
    html += recTopo ? recuperacaoHtml() + correcaoHtml() + reescritaHtml() : correcaoHtml() + recuperacaoHtml() + reescritaHtml();
    if (modo === 'reescrita') html += formularioHtml() + (t.entrega ? entregaHtml('PRIMEIRA ENTREGA (A QUE FOI CORRIGIDA)') : '');
    else if (t.entrega) html += entregaHtml(w && w.correcao ? 'PRIMEIRA ENTREGA' : 'SEU TRABALHO');
    if (w && w.correcao && w.entrega) html += entregaHtml('SUA REESCRITA', w.entrega, w.anexos);
  } else if (t.aberta) html += formularioHtml();
  else if (t.entrega) html += `<div class="panel caixa"><p class="aviso-pagina">✅ Enviada. Aguarde a correção do professor.</p></div>` + entregaHtml('SEU TRABALHO');
  else html += `<div class="panel caixa"><p>${t.comTempo ? '⏳ Esta TDA abre quando o professor liberar para a sua turma na aula.' : 'Esta TDA não está recebendo entregas agora.'}${t.rascunho ? ' O seu trabalho está salvo.' : ''}</p></div>`;
  html += '<p><a class="btn alt" href="./">← VOLTAR</a>'
    + (t.alunoTeste && (t.entrega || t.correcao || t.rascunho) ? ' <button class="btn alt" type="button" id="apagar-teste">🗑 Apagar o envio (teste)</button>' : '') + '</p>';
  $('conteudo').innerHTML = html;
  if ($('apagar-teste')) $('apagar-teste').onclick = apagarTeste;
  if ((!t.correcao && t.aberta) || modo === 'reescrita') prepararFormulario();
}

// ---------- TDA em grupo: a vez de escrever ----------
let consulta = null, parado = null, ultimaVersao = '', acompanharGrupo = null;
const CONSULTA_RAPIDA_MS = 4000, CONSULTA_OCIOSA_MS = 15000;
const grupoAtual = () => (t.teste ? null : modo === 'reescrita' ? t.reescrita && t.reescrita.grupo : t.grupo);
function guardarGrupo(g) { if (!g) return; if (modo === 'reescrita') t.reescrita.grupo = g; else t.grupo = g; }
const souEu = () => { const g = grupoAtual(); return !!(g && g.vez && g.vez.minha); };

function liberarEdicao(sim) {
  $('editor').contentEditable = sim ? 'true' : 'false';
  $('editor').classList.toggle('bloqueado', !sim);
  $('titulo-trab').disabled = !sim;
  if ($('link')) $('link').disabled = !sim;
  document.querySelectorAll('#barra button').forEach((b) => { b.disabled = !sim; });
}

function desenharVez() {
  const g = grupoAtual();
  if (!g || !$('vez')) return;
  const outro = g.vez && !g.vez.minha;
  $('vez').innerHTML = souEu()
    ? '✍️ <b>Você está escrevendo.</b> Quando terminar a sua parte, passe a vez (ela também passa sozinha depois de 1 minuto parado). <button class="btn alt" type="button" id="passar-vez">Passar a vez</button>'
    : outro ? `🔒 <b>${esc(g.vez.nome)} está escrevendo agora.</b> O texto atualiza sozinho aqui.`
    : `Ninguém está escrevendo agora. <button class="btn" type="button" id="pegar-vez">✍️ Escrever agora</button>`;
  liberarEdicao(souEu());
  $('enviar').disabled = !!outro;
  if ($('pegar-vez')) $('pegar-vez').onclick = () => mudarVez('pegar');
  if ($('passar-vez')) $('passar-vez').onclick = () => mudarVez('passar');
}

/** Põe no editor o texto do grupo que veio do servidor (quem não está escrevendo). */
function mostrarTextoDoGrupo(g) {
  const r = g && g.rascunho;
  if (!r || r.atualizado_em === ultimaVersao) return;
  ultimaVersao = r.atualizado_em;
  $('titulo-trab').value = r.titulo || '';
  $('editor').innerHTML = limparLocal(r.texto);
  if ($('link')) $('link').value = r.link || '';
  ultimoSalvo = JSON.stringify(conteudo());
  contar();
  $('rascunho-status').textContent = `💾 Última alteração de ${r.por} às ${data(r.atualizado_em).slice(-5)}.`;
}

async function mudarVez(acao) {
  try {
    if (acao === 'passar') await salvarServidor();
    const g = await chamar('alunoGrupoTda', t.id, modo, acao);
    if (g) guardarGrupo(g);
    if (g && acompanharGrupo) acompanharGrupo(g);
    if (acao === 'pegar' && g && !g.vez?.minha) mostrarTextoDoGrupo(g);
    desenharVez();
    if (souEu()) { $('editor').focus(); marcarAtividade(); }
  } catch (e) { $('aviso').className = 'aviso-pagina erro'; $('aviso').textContent = e.message; }
}

/** Quem escreve: 45 s sem mexer, salva e passa a vez (antes de o servidor liberar com 1 min). */
function marcarAtividade() {
  clearTimeout(parado);
  if (souEu()) parado = setTimeout(() => { if (souEu()) mudarVez('passar'); }, 45000);
}

function iniciarGrupo() {
  const g = grupoAtual();
  ultimaVersao = g.rascunho ? g.rascunho.atualizado_em : '';
  desenharVez();
  let consultando = false, ultimaConsulta = 0, intervalo = CONSULTA_RAPIDA_MS, estadoAtual = g;
  const pararConsulta = () => { clearTimeout(consulta); consulta = null; };
  const chaveEstado = (estado) => JSON.stringify({
    vez: estado && estado.vez ? [estado.vez.nome, estado.vez.minha] : null,
    atualizadoEm: estado && estado.rascunho ? estado.rascunho.atualizado_em : null,
  });
  const acompanharVez = (estado, depois = intervalo) => {
    if (estado && estado.vez && !estado.vez.minha && !document.hidden) {
      if (!consulta && !consultando) consulta = setTimeout(() => { consulta = null; consultar(); }, depois);
    } else pararConsulta();
  };
  acompanharGrupo = acompanharVez;
  const consultar = async () => {
    if (document.hidden || souEu() || !$('editor') || consultando) return;
    consultando = true;
    ultimaConsulta = Date.now();
    const chaveAnterior = chaveEstado(estadoAtual);
    let proximo = CONSULTA_RAPIDA_MS;
    try {
      const n = await chamar('alunoGrupoTda', t.id, modo, 'ver');
      if (n) {
        guardarGrupo(n);
        mostrarTextoDoGrupo(n);
        desenharVez();
        estadoAtual = n;
        proximo = chaveEstado(n) === chaveAnterior ? CONSULTA_OCIOSA_MS : CONSULTA_RAPIDA_MS;
        intervalo = proximo;
      }
    } catch (e) { /* tenta de novo na próxima */ }
    finally { consultando = false; acompanharVez(estadoAtual, proximo); }
  };
  const retomar = () => {
    pararConsulta();
    if (!document.hidden) consultar();
  };
  pararConsulta();
  if (aoMudarVisibilidade) document.removeEventListener('visibilitychange', aoMudarVisibilidade);
  if (aoInteragir) {
    document.removeEventListener('pointerdown', aoInteragir);
    document.removeEventListener('keydown', aoInteragir);
  }
  aoMudarVisibilidade = retomar;
  document.addEventListener('visibilitychange', aoMudarVisibilidade);
  aoInteragir = () => {
    if (!document.hidden && !souEu() && Date.now() - ultimaConsulta >= 15000) {
      pararConsulta();
      consultar();
    }
  };
  document.addEventListener('pointerdown', aoInteragir);
  document.addEventListener('keydown', aoInteragir);
  acompanharVez(g);
}

// ---------- Formulário: rascunho, servidor, relógio ----------
let temporizadorLocal = null, temporizadorServidor = null, relogio = null, ultimoSalvo = '', aoMudarVisibilidade = null, aoInteragir = null;
const chaveLocal = () => 'rascunhoTda:' + t.id + (modo === 'reescrita' ? ':r' : '');
function pararTudo() {
  clearTimeout(temporizadorLocal); clearTimeout(temporizadorServidor); clearInterval(relogio);
  clearTimeout(consulta); clearTimeout(parado);
  acompanharGrupo = null;
  if (aoMudarVisibilidade) document.removeEventListener('visibilitychange', aoMudarVisibilidade);
  aoMudarVisibilidade = null;
  if (aoInteragir) {
    document.removeEventListener('pointerdown', aoInteragir);
    document.removeEventListener('keydown', aoInteragir);
  }
  aoInteragir = null;
  temporizadorServidor = null;
}
const conteudo = () => ({
  titulo: $('titulo-trab').value, texto: $('editor').innerText.trim() ? $('editor').innerHTML : '', link: $('link') ? $('link').value.trim() : '',
});

function salvarLocal() {
  if (grupoAtual()) return; // em grupo, o texto fica só no servidor
  clearTimeout(temporizadorLocal);
  temporizadorLocal = setTimeout(() => {
    try { localStorage.setItem(chaveLocal(), JSON.stringify({ ...conteudo(), em: Date.now() })); $('rascunho-status').textContent = '💾 Salvo neste computador.'; } catch (e) { /* sem armazenamento */ }
  }, 700);
}
async function salvarServidor() {
  clearTimeout(temporizadorServidor);
  temporizadorServidor = null;
  if (!$('editor')) return;
  const dados = conteudo();
  const chave = JSON.stringify(dados);
  if (chave === ultimoSalvo) return;
  if (grupoAtual() && !souEu()) return;
  try {
    const r = await chamar(modo === 'reescrita' ? 'alunoSalvarRascunhoReescrita' : 'alunoSalvarRascunhoTda', t.id, dados);
    ultimoSalvo = chave;
    if (r.grupo) { guardarGrupo(r.grupo); ultimaVersao = r.grupo.rascunho ? r.grupo.rascunho.atualizado_em : ultimaVersao; }
    $('rascunho-status').textContent = `💾 Salvo às ${r.salvo_em}${t.teste ? ' (teste: não gravado)' : r.grupo ? ' (o grupo já vê)' : ' (continua de qualquer Chromebook)'}.`;
  } catch (e) {
    if (/não está aberta|não está mais recebendo|já foi corrigida/.test(e.message)) { $('rascunho-status').textContent = '⚠️ ' + e.message; return; }
    if (/está escrevendo/.test(e.message) && grupoAtual()) {
      // Perdeu a vez (ficou parado e outra pessoa pegou): mostra o texto do grupo.
      $('rascunho-status').textContent = '⚠️ ' + e.message;
      try { const g = await chamar('alunoGrupoTda', t.id, modo, 'ver'); guardarGrupo(g); ultimaVersao = ''; mostrarTextoDoGrupo(g); desenharVez(); } catch (x) { /* ignora */ }
      return;
    }
    $('rascunho-status').textContent = '⚠️ Não deu para salvar no servidor agora: o texto está guardado neste computador e o app tenta de novo em 1 minuto.';
    agendarServidor();
  }
}
// No máximo 1 vez por minuto (neste computador salva a cada tecla).
function agendarServidor() {
  if (grupoAtual()) {
    // Em grupo: salva 2 s depois de parar de digitar (o grupo vê logo e a vez é renovada).
    clearTimeout(temporizadorServidor);
    temporizadorServidor = setTimeout(() => { temporizadorServidor = null; salvarServidor(); }, 2000);
    marcarAtividade();
    return;
  }
  if (temporizadorServidor) return;
  temporizadorServidor = setTimeout(() => { temporizadorServidor = null; salvarServidor(); }, 60000);
}

function comando(cmd, valor) {
  $('editor').focus();
  try { document.execCommand('styleWithCSS', false, false); } catch (e) { /* navegador antigo */ }
  document.execCommand(cmd, false, valor || null);
  contar(); salvarLocal(); agendarServidor();
}
const contar = () => { const n = palavras($('editor').innerText); $('contagem').textContent = n + (n === 1 ? ' palavra' : ' palavras'); };

function prepararFormulario() {
  // Vale o mais recente entre o rascunho deste computador e o do servidor (de outro Chromebook); senão, a entrega já enviada.
  let local = null;
  if (!grupoAtual()) { try { local = JSON.parse(localStorage.getItem(chaveLocal())) || null; } catch (e) { local = null; } }
  // Na reescrita: o salvo no servidor, o deste computador, a reescrita já enviada ou o texto original (para corrigir).
  const rw = modo === 'reescrita';
  const enviada = rw ? t.reescrita.entrega : t.entrega;
  let servidor = grupoAtual() ? grupoAtual().rascunho : rw ? t.reescrita.rascunho : t.rascunho;
  if (local && servidor) {
    if ((local.em || 0) >= new Date(servidor.atualizado_em).getTime()) servidor = null; else local = null;
  }
  if (local && enviada && (local.em || 0) < new Date(enviada.atualizado_em).getTime()) local = null;
  const original = rw && !enviada && t.entrega ? { titulo: t.entrega.titulo, texto: conteudoEntrega(t.entrega) } : null;
  const base = local || servidor || (enviada ? { titulo: enviada.titulo, texto: conteudoEntrega(enviada), link: enviada.link } : null) || original;
  $('titulo-trab').value = base ? base.titulo || '' : '';
  $('editor').innerHTML = base ? limparLocal(base.texto) : '';
  if ($('link')) $('link').value = base ? base.link || '' : '';
  $('rascunho-status').textContent = local ? '📝 Rascunho recuperado deste computador (ainda não enviado).'
    : servidor && grupoAtual() ? `💾 Última alteração de ${servidor.por} em ${data(servidor.atualizado_em)}.`
    : servidor ? `📝 Trabalho salvo recuperado (${data(servidor.atualizado_em)}). Ainda não enviado.`
    : original ? '📝 O editor começa com o seu texto original: corrija usando o feedback.'
    : rw && enviada ? '📝 Esta é a reescrita que você enviou: atualize se quiser.' : '';
  ultimoSalvo = JSON.stringify(conteudo());
  contar();

  $('barra').addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
  $('barra').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.cmd) comando(b.dataset.cmd);
    else if (b.dataset.bloco) comando('formatBlock', '<' + b.dataset.bloco + '>');
    else if (b.dataset.cor) comando('foreColor', b.dataset.cor);
  });
  $('editor').addEventListener('focus', () => { try { document.execCommand('defaultParagraphSeparator', false, 'p'); } catch (e) { /* ignora */ } });
  // Colar texto de fora não é permitido no título e no texto (o professor, testando, pode). O link pode ser colado.
  const bloquear = (e) => {
    if (t.teste) return;
    e.preventDefault();
    $('rascunho-status').textContent = '🚫 Aqui não dá para colar texto: escreva com as suas palavras.';
  };
  [$('editor'), $('titulo-trab')].forEach((el) => { el.addEventListener('paste', bloquear); el.addEventListener('drop', bloquear); });
  $('editor').addEventListener('input', () => { contar(); salvarLocal(); agendarServidor(); });
  $('titulo-trab').addEventListener('input', () => { salvarLocal(); agendarServidor(); });
  if ($('link')) $('link').addEventListener('input', () => { salvarLocal(); agendarServidor(); });
  if ($('abrir-canva')) {
    $('abrir-canva').addEventListener('click', () => {
      liberarSaidaParaLink();
      $('link-status').textContent = '🎨 O Canva abriu em outra aba. Copie o link (Compartilhar › Copiar link) e volte para colar acima.';
      window.open('https://www.canva.com/', '_blank', 'noopener');
    });
  }
  $('enviar').addEventListener('click', enviar);
  if ($('anexar')) prepararAnexos();
  if (grupoAtual()) iniciarGrupo();

  if (t.monitorar && !t.teste) {
    iniciarMonitor((rw ? 'w:' : 't:') + t.id, () => $('aviso-saida'), () => { if ($('link-status')) $('link-status').textContent = '✅ Agora cole o link do trabalho no campo acima.'; });
  }
  const restante = rw ? t.reescrita.restanteMs : t.restanteMs;
  if (restante != null) {
    const fim = Date.now() + restante;
    const tick = async () => {
      const falta = fim - Date.now();
      if (falta <= 0) {
        clearInterval(relogio);
        await salvarServidor();
        pararMonitor(false);
        try { t = await chamar('alunoAbrirTda', id); } catch (e) { /* mostra o que tem */ t.aberta = false; }
        desenhar('<div class="panel caixa aviso-tempo"><b>⏱ O tempo acabou.</b> Seu trabalho foi salvo (não enviado): você continua quando o professor abrir de novo.</div>');
        return;
      }
      const min = Math.floor(falta / 60000), seg = Math.floor((falta % 60000) / 1000);
      $('relogio').textContent = `⏱ faltam ${min}:${String(seg).padStart(2, '0')}`;
    };
    tick();
    relogio = setInterval(tick, 1000);
  }
}

// ---------- Anexos (até 3, salvos assim que o aluno escolhe; valem até o professor corrigir) ----------
const anexosAtuais = () => (modo === 'reescrita' ? t.reescrita.anexos : t.anexos) || [];
function guardarAnexos(lista) { if (modo === 'reescrita') t.reescrita.anexos = lista; else t.anexos = lista; }

function desenharAnexos() {
  const lista = anexosAtuais();
  $('anexos-lista').innerHTML = listaAnexosHtml(lista, true);
  $('anexar-rot').hidden = lista.length >= MAX_ANEXOS;
  if (lista.length >= MAX_ANEXOS) $('anexo-status').textContent = `Já há ${MAX_ANEXOS} anexos. Para trocar, remova um.`;
}

function statusAnexo(texto, ehErro) {
  $('anexo-status').textContent = texto;
  $('anexo-status').className = ehErro ? 'pt erro-texto' : 'pt';
}

function prepararAnexos() {
  desenharAnexos();
  const alvo = modo === 'reescrita' ? 'reescrita' : 'tda';
  // Escolher o arquivo abre uma janela do sistema: não conta como saída da tela.
  $('anexar').addEventListener('click', () => liberarSaidaParaArquivo());
  $('anexar').addEventListener('change', async () => {
    const f = $('anexar').files[0];
    $('anexar').value = '';
    if (!f) return;
    if (t.teste) { statusAnexo('Teste do professor: o anexo funcionaria, mas nada é gravado.'); return; }
    if (anexosAtuais().length >= MAX_ANEXOS) { statusAnexo(`Já há ${MAX_ANEXOS} anexos. Remova um para anexar outro.`, true); return; }
    $('anexar-rot').classList.add('ocupado');
    $('anexar').disabled = true;
    try {
      statusAnexo('Enviando…');
      const arq = await enviarArquivo(f, (p) => statusAnexo(`Enviando… ${p}%`));
      const r = await chamar('alunoAnexoTda', t.id, alvo, 'anexar', arq);
      guardarAnexos(r.anexos);
      statusAnexo(`✅ "${arq.nome}" anexado e guardado.`);
      desenharAnexos();
    } catch (e) {
      statusAnexo(e.message, true);
    } finally {
      $('anexar').disabled = false;
      $('anexar-rot').classList.remove('ocupado');
    }
  });
  $('anexos-lista').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-remover-anexo]');
    if (!b) return;
    if (!confirm('Remover este anexo? O arquivo é apagado.')) return;
    b.disabled = true;
    try {
      const r = await chamar('alunoAnexoTda', t.id, alvo, 'remover', { id: b.dataset.removerAnexo });
      guardarAnexos(r.anexos);
      statusAnexo('Anexo removido.');
      desenharAnexos();
    } catch (err) { b.disabled = false; statusAnexo(err.message, true); }
  });
}

/** Só o Aluno Teste: a TDA volta a pendente (entrega, correção, reescrita e rascunhos). A recuperação não muda. */
async function apagarTeste() {
  if (!confirm('Apagar o envio deste Aluno Teste? A entrega, a correção, a reescrita e os rascunhos desta TDA somem e ela volta a ficar pendente. A recuperação não muda.')) return;
  $('apagar-teste').disabled = true;
  try {
    t = await chamar('alunoApagarTdaTeste', t.id);
    try { localStorage.removeItem(chaveLocal()); } catch (e) { /* ignora */ }
    desenhar('<div class="panel caixa aviso-ok"><b>🗑 Envio de teste apagado.</b> A TDA voltou a ficar pendente.</div>');
  } catch (e) { alert(e.message); $('apagar-teste').disabled = false; }
}

async function enviar() {
  const d = conteudo();
  if (!d.texto && !d.link && !anexosAtuais().length) { $('aviso').className = 'aviso-pagina erro'; $('aviso').textContent = 'Escreva o seu texto, cole o link do trabalho ou anexe um arquivo antes de enviar.'; return; }
  const rw = modo === 'reescrita';
  if (rw && !d.texto) { $('aviso').className = 'aviso-pagina erro'; $('aviso').textContent = 'Escreva o seu texto antes de enviar a reescrita.'; return; }
  const g = grupoAtual();
  const doGrupo = g ? ` Vale para todo o grupo: ${g.nomes.join(', ')}.` : '';
  if (!confirm((rw ? 'Enviar a reescrita? Dá para atualizar até o professor corrigir.'
    : t.entrega ? 'Enviar de novo? A versão nova substitui a anterior.' : 'Enviar o trabalho para o professor?') + doGrupo)) return;
  $('enviar').disabled = true;
  try {
    const r = await chamar(rw ? 'alunoEnviarReescrita' : 'alunoEnviarTda', t.id, { ...d, saidas: saidasAtuais() });
    if (r.teste) { $('aviso').className = 'aviso-pagina'; $('aviso').textContent = 'Teste do professor: o envio funcionaria, mas nada foi gravado.'; $('enviar').disabled = false; return; }
    try { localStorage.removeItem(chaveLocal()); } catch (e) { /* ignora */ }
    zerarSaidas();
    pararMonitor(true);
    t = r;
    desenhar(`<div class="panel caixa aviso-ok"><b>✅ ${rw ? 'Reescrita enviada!' : 'Trabalho enviado!'}</b>${g ? ' Vale para todo o grupo.' : ''} O professor vai corrigir e a correção aparece aqui.</div>`);
  } catch (e) {
    $('enviar').disabled = false;
    $('aviso').className = 'aviso-pagina erro';
    $('aviso').textContent = e.message;
  }
}

(async () => {
  const u = await exigirLogin();
  mostrarConta(u, ' · <a href="./">Início</a>');
  try { t = await chamar('alunoAbrirTda', id); } catch (e) {
    $('conteudo').innerHTML = `<div class="panel caixa"><h2>OOPS!</h2><p>${esc(e.message)}</p><p><a class="btn alt" href="./">VOLTAR</a></p></div>`;
    return;
  }
  desenhar();
})();
