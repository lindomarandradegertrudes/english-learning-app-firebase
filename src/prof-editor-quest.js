/**
 * Editor de questionários e TDAs (aba Questionários), igual ao app antigo: "+ Novo questionário", "+ Nova TDA" e "Editar".
 * Todos os campos (título, tipo, série, mês, cor, conteúdo, tempo, monitorar; questões uma a uma; na TDA modo, Canva,
 * habilidades, observações da IA, versão corrigida, situação, produto, tarefas, critérios e rubrica),
 * "Colar questões / TDA (JSON)" e "Imprimir prova / TDA". As travas (respostas, correções, alunos que começaram) vêm do servidor.
 */
import { $, esc } from './comum.js';
import { chamar } from './servidor.js';

const SERIES = ['6º', '7º', '8º', '9º'];
const LETRAS = ['A', 'B', 'C', 'D', 'E'];
const DIFS = { facil: 'Fácil', media: 'Média', dificil: 'Difícil' };
const CORES = [['', 'Sem cor'], ['azul', 'Azul'], ['verde', 'Verde'], ['amarelo', 'Amarelo'], ['laranja', 'Laranja'], ['rosa', 'Rosa'], ['lilas', 'Lilás'], ['ciano', 'Ciano'], ['cinza', 'Cinza']];

let ed = null;            // { id, respostas, comecou, questoes, rubrica, habilidades }
let catalogo = {};        // série → habilidades
let aoSalvar = () => {};
let aoVoltar = () => {};

function aviso(texto, ehErro) {
  $('ed-aviso').className = 'aviso-pagina' + (ehErro ? ' erro' : '');
  $('ed-aviso').textContent = texto;
}

const ehTda = () => $('ed-tipo').value === 'tda';

function normalizarQuestao(q) {
  q = q || {};
  const alternativas = Array.isArray(q.alternativas) ? q.alternativas.slice(0, 5).map((a) => String(a == null ? '' : a)) : [];
  while (alternativas.length < 4) alternativas.push('');
  return {
    texto_apoio: q.texto_apoio || '', enunciado: q.enunciado || '', alternativas,
    correta: Number.isInteger(q.correta) ? q.correta : 0, topico: q.topico || '', dificuldade: DIFS[q.dificuldade] ? q.dificuldade : 'media',
  };
}

const rubricaVazia = () => [{ criterio: '', n4: '', n3: '', n2: '', n1: '', soProfessor: false }];

// ---------- Desenho ----------

function desenharQuestoes() {
  const trava = ed.respostas;
  const dis = trava ? 'disabled' : '';
  $('ed-contagem').textContent = `(${ed.questoes.length})`;
  ['ed-add', 'ed-colar-abrir'].forEach((id) => { $(id).disabled = trava && !ehTda(); });
  $('ed-questoes').innerHTML = ed.questoes.length ? ed.questoes.map((q, i) => `
    <div class="panel caixa ed-questao" data-q="${i}">
      <div class="linha-turma"><b>${i + 1}.</b>
        <input class="filtro" data-campo="topico" value="${esc(q.topico)}" placeholder="Tópico (ex.: Verb to be)" style="flex:1;min-width:160px" ${dis}>
        <select class="filtro" data-campo="dificuldade" ${dis}>${Object.keys(DIFS).map((d) => `<option value="${d}"${q.dificuldade === d ? ' selected' : ''}>${DIFS[d]}</option>`).join('')}</select>
        <button class="btn alt" type="button" data-remover="${i}" ${dis}>Remover</button></div>
      <textarea class="json curto" data-campo="texto_apoio" placeholder="Texto de apoio (opcional)" ${dis}>${esc(q.texto_apoio)}</textarea>
      <textarea class="json curto" data-campo="enunciado" placeholder="Enunciado" ${dis}>${esc(q.enunciado)}</textarea>
      ${q.alternativas.map((a, j) => `<label class="ed-alt"><input type="radio" name="correta-${i}" value="${j}"${q.correta === j ? ' checked' : ''} ${dis} title="Alternativa correta">
        <b>${LETRAS[j]}</b><input class="filtro" data-alt="${j}" value="${esc(a)}" placeholder="Alternativa ${LETRAS[j]}" ${dis}></label>`).join('')}
    </div>`).join('') : '<p class="vazio">Nenhuma questão. Cole um JSON ou clique em "+ Questão".</p>';
}

function desenharRubrica() {
  const trava = ed.respostas;
  const dis = trava ? 'disabled' : '';
  $('ed-tda-add').disabled = trava;
  $('ed-rubrica').innerHTML = ed.rubrica.map((r, i) => `<tr data-r="${i}">
    ${['criterio', 'n4', 'n3', 'n2', 'n1'].map((c) => `<td><textarea class="json curto" data-rub="${c}" ${dis}>${esc(r[c] || '')}</textarea>${c === 'criterio'
      ? `<label class="marca pt" title="A correção com IA não avalia este critério: você marca o nível na revisão."><input type="checkbox" data-rub-prof${r.soProfessor ? ' checked' : ''}> 👩‍🏫 só o professor avalia</label>` : ''}</td>`).join('')}
    <td><button class="btn alt" type="button" data-rub-remover="${i}" ${dis} title="Remover critério">×</button></td></tr>`).join('');
}

function desenharHabilidades() {
  const lista = catalogo[$('ed-serie').value] || [];
  $('ed-habilidades').innerHTML = (lista.length ? lista.map((h) => `<label class="marca"><input type="checkbox" data-hab="${esc(h.id)}"${ed.habilidades.includes(h.id) ? ' checked' : ''}>
      ${esc(h.nome)} <span class="pt">${esc(h.codigo)}</span>${h.extra ? ' <span class="pt" title="Criada por você">✏️</span>' : ''}</label>`).join('')
    : '<span class="pt">Nenhuma habilidade nesta série.</span>') +
    `<p class="linha-turma"><input class="filtro" id="hab-nova-nome" placeholder="Nova habilidade (ex.: Should / shouldn't)" style="width:260px">
      <input class="filtro" id="hab-nova-codigo" placeholder="Código BNCC (opcional)" style="width:180px">
      <button class="btn alt" type="button" id="hab-nova">+ Nova habilidade</button></p>`;
}

/** Mostra só as partes do tipo escolhido e aplica as travas. */
function aplicarTipo() {
  const tda = ehTda();
  document.querySelectorAll('#editor-quest .so-quest').forEach((el) => { el.hidden = tda; });
  document.querySelectorAll('#editor-quest .so-tda').forEach((el) => { el.hidden = !tda; });
  $('ed-colar-abrir').textContent = tda ? 'Colar TDA (JSON)' : 'Colar questões (JSON)';
  $('ed-imprimir').textContent = tda ? '🖨 Imprimir TDA' : '🖨 Imprimir prova';
  const comecou = ed.respostas || ed.comecou;
  $('ed-tipo').disabled = !!(ed.id && comecou);
  $('ed-serie').disabled = !!(ed.id && comecou);
  $('ed-tda-modo').disabled = !!ed.comecou;
  const travas = [];
  if (ed.respostas) travas.push(tda ? 'Esta TDA já tem correções: a rubrica, a série e o tipo não podem mais ser alterados (o resto pode).' : 'Este questionário já tem respostas: as questões, a série e o tipo não podem mais ser alterados.');
  if (ed.comecou && !ed.respostas) travas.push('Alunos já começaram esta TDA: a série, o tipo e o modo (individual/em grupo) não mudam mais.');
  else if (ed.comecou) travas.push('Alunos já começaram: o modo (individual/em grupo) também não muda.');
  $('ed-bloqueado').hidden = !travas.length;
  $('ed-bloqueado').textContent = travas.join(' ');
  $('ed-conteudo').placeholder = tda ? 'Opcional: conteúdo trabalhado no mês (aparece só para você).'
    : 'Conteúdo/expectativas trabalhados (ex.: Simple past – verbos regulares; leitura de biografias).';
  desenharQuestoes();
  desenharRubrica();
  desenharHabilidades();
}

function preencher(q) {
  const t = (q && q.tda) || {};
  $('ed-titulo-tela').textContent = q && q.id ? (q.tipo === 'tda' ? 'Editar TDA' : 'Editar questionário') : (q && q.tipo === 'tda' ? 'Nova TDA' : 'Novo questionário');
  $('ed-titulo').value = (q && q.titulo) || '';
  $('ed-tipo').value = (q && q.tipo) || 'mensal';
  $('ed-serie').value = (q && q.serie) || '6º';
  $('ed-mes').value = (q && q.mes) || new Date().toISOString().slice(0, 7);
  $('ed-conteudo').value = (q && q.conteudo) || '';
  $('ed-tempo').value = q && q.id ? (q.tempo || 0) : 60;
  $('ed-monitorar').checked = !q || q.monitorar !== false;
  document.querySelectorAll('#ed-cor input').forEach((r) => { r.checked = r.value === ((q && q.cor) || ''); });
  $('ed-tda-modo').value = t.modo === 'grupo' ? 'grupo' : 'individual';
  $('ed-tda-canva').checked = t.canva !== false;
  $('ed-tda-situacao').value = t.situacao || '';
  $('ed-tda-produto').value = t.produto || '';
  $('ed-tda-tarefas').value = (t.tarefas || []).join('\n');
  $('ed-tda-criterios').value = (t.criterios || []).join('\n');
  $('ed-tda-obsia').value = t.obsIa || '';
  $('ed-tda-corrigida').checked = t.mostrarCorrigida === true;
  ed.questoes = ((q && q.questoes) || []).map(normalizarQuestao);
  ed.rubrica = t.rubrica && t.rubrica.length ? t.rubrica.map((r) => ({ ...r })) : rubricaVazia();
  ed.habilidades = (t.habilidades || []).slice();
  aplicarTipo();
}

// ---------- Leitura ----------

function lerRubrica() {
  return [...$('ed-rubrica').querySelectorAll('tr')].map((tr) => {
    const r = {};
    tr.querySelectorAll('[data-rub]').forEach((el) => { r[el.dataset.rub] = el.value; });
    r.soProfessor = !!(tr.querySelector('[data-rub-prof]') || {}).checked;
    return r;
  });
}

const linhas = (id) => $(id).value.split('\n').map((s) => s.trim()).filter(Boolean);

function dados() {
  ed.rubrica = lerRubrica();
  return {
    id: ed.id, titulo: $('ed-titulo').value, tipo: $('ed-tipo').value, serie: $('ed-serie').value, mes: $('ed-mes').value,
    conteudo: $('ed-conteudo').value, monitorar: $('ed-monitorar').checked, tempo: Number($('ed-tempo').value || 0),
    cor: (document.querySelector('#ed-cor input:checked') || { value: '' }).value,
    questoes: ed.questoes,
    tda: ehTda() ? {
      modo: $('ed-tda-modo').value, canva: $('ed-tda-canva').checked, situacao: $('ed-tda-situacao').value, produto: $('ed-tda-produto').value,
      tarefas: linhas('ed-tda-tarefas'), criterios: linhas('ed-tda-criterios'), rubrica: ed.rubrica.filter((r) => String(r.criterio).trim()),
      habilidades: ed.habilidades.slice(), obsIa: $('ed-tda-obsia').value, mostrarCorrigida: $('ed-tda-corrigida').checked,
    } : null,
  };
}

// ---------- Ações ----------

/** id vazio = novo (tipo 'mensal' ou 'tda'). */
export async function abrirEditor(id, tipo) {
  $('editor-quest').hidden = false;
  $('ed-corpo').hidden = true;
  $('ed-carregando').hidden = false;
  aviso('');
  window.scrollTo(0, 0);
  try {
    const r = await chamar('profEditorQuestionario', id || '');
    catalogo = r.catalogo;
    ed = { id: id || '', respostas: r.respostas, comecou: r.comecou, questoes: [], rubrica: [], habilidades: [] };
    preencher(r.q || { tipo: tipo === 'tda' ? 'tda' : 'mensal' });
    $('ed-corpo').hidden = false;
  } catch (e) { aviso(e.message, true); } finally { $('ed-carregando').hidden = true; }
}

async function salvar(b) {
  b.disabled = true;
  aviso('Salvando…');
  try {
    const r = await chamar('profSalvarQuestionario', dados());
    const novo = !ed.id;
    ed.id = r.id;
    aoSalvar(r);
    if (novo) $('ed-titulo-tela').textContent = ehTda() ? 'Editar TDA' : 'Editar questionário';
    aviso(`✅ ${ehTda() ? 'TDA salva' : 'Questionário salvo'}${novo ? ' (entra como rascunho até você abrir)' : ''}.`);
  } catch (e) { aviso(e.message, true); } finally { b.disabled = false; }
}

/** Cola o JSON no editor: questões (substituem as atuais) ou uma TDA (preenche os campos). Nada é salvo até "Salvar". */
function colar() {
  let d;
  try { d = JSON.parse($('ed-colar-texto').value.trim()); } catch (e) { aviso('JSON inválido: ' + e.message, true); return; }
  const listaTda = Array.isArray(d) ? d : d && Array.isArray(d.tdas) ? d.tdas : [d];
  const tda = listaTda.filter((x) => x && Array.isArray(x.rubrica)).pop();
  if (tda) {
    const atual = dados();
    preencher({
      ...atual, tipo: 'tda', titulo: atual.titulo || tda.titulo || '', serie: ed.id ? atual.serie : (tda.serie || d.serie || atual.serie),
      tda: { ...tda, modo: tda.modo || d.modo, habilidades: ed.habilidades },
    });
  } else {
    const questoes = Array.isArray(d) ? d : d && d.questoes;
    if (!Array.isArray(questoes)) { aviso('Não encontrei a lista de questões nem uma TDA (com "rubrica") no JSON.', true); return; }
    const atual = dados();
    if (!Array.isArray(d)) {
      if (d.titulo && !atual.titulo) atual.titulo = d.titulo;
      if (d.serie && !ed.id) atual.serie = d.serie;
      if (d.tipo === 'mensal' || d.tipo === 'diagnostico') atual.tipo = d.tipo;
    }
    if (atual.tipo === 'tda') atual.tipo = 'mensal';
    preencher({ ...atual, questoes });
  }
  $('ed-colar').hidden = true;
  $('ed-colar-texto').value = '';
  aviso(tda ? 'TDA colada. Revise e clique em Salvar.' : 'Questões coladas. Revise e clique em Salvar.');
}

function imprimir() {
  const d = dados();
  const nl = (s) => esc(s).replace(/\n/g, '<br>');
  const titulo = esc(d.titulo || (d.tda ? 'TDA' : 'Questionário'));
  const cab = `<div class="ed-imp-cab"><div><b>${titulo}</b> – Língua Inglesa – ${esc(d.serie)} ano${d.tda && d.tda.modo === 'grupo' ? ' – atividade em grupo' : ''}</div>
    <div>Nome: ____________________________________________ Turma: ________ Data: ___/___/______</div></div>`;
  let html;
  if (d.tda) {
    const t = d.tda;
    const lista = (itens, ol) => `<${ol ? 'ol' : 'ul'}>${itens.map((i) => `<li>${esc(i)}</li>`).join('')}</${ol ? 'ol' : 'ul'}>`;
    html = cab + `<h3>🌍 Situação-problema</h3><p>${nl(t.situacao)}</p><h3>🎯 Produto final</h3><p>${nl(t.produto)}</p>
      ${t.tarefas.length ? '<h3>📝 Tarefas de apoio</h3>' + lista(t.tarefas, true) : ''}${t.criterios.length ? '<h3>✅ Critérios de avaliação</h3>' + lista(t.criterios) : ''}`;
  } else {
    if (!d.questoes.length) { aviso('Nenhuma questão para imprimir.', true); return; }
    html = cab + `<p><em>Leia com atenção e marque apenas uma alternativa em cada questão.</em></p>
      ${d.questoes.map((x, i) => `<div class="ed-imp-q"><b>${i + 1}.</b> ${x.texto_apoio ? `<div class="ed-imp-apoio">${nl(x.texto_apoio)}</div>` : ''}
        <div>${nl(x.enunciado)}</div><ol type="A">${x.alternativas.filter((a) => a.trim()).map((a) => `<li>${esc(a)}</li>`).join('')}</ol></div>`).join('')}
      <div class="ed-imp-quebra"><h3>Folha de respostas – ${titulo}</h3><p>Nome: ____________________________________________ Turma: ________</p>
        <table class="ed-imp-folha"><tr><th>Questão</th>${d.questoes.map((_, i) => `<th>${i + 1}</th>`).join('')}</tr>
        <tr><th>Resposta</th>${d.questoes.map(() => '<td>&nbsp;</td>').join('')}</tr></table></div>`;
  }
  let caixa = $('impressao-rel');
  if (!caixa) { caixa = document.createElement('div'); caixa.id = 'impressao-rel'; document.body.appendChild(caixa); }
  caixa.innerHTML = html;
  document.body.classList.add('imprimindo-rel');
  setTimeout(() => { window.print(); document.body.classList.remove('imprimindo-rel'); }, 50);
}

export function montarEditor(el, salvo, voltar) {
  aoSalvar = salvo;
  aoVoltar = voltar;
  el.innerHTML = `<div id="editor-quest" hidden>
    <div class="panel caixa"><div class="linha-turma"><button class="btn alt" type="button" id="ed-voltar">← Voltar</button>
      <h2 id="ed-titulo-tela" style="margin:0">Questionário</h2><span class="espaco"></span>
      <button class="btn alt" type="button" id="ed-imprimir">🖨 Imprimir prova</button><button class="btn" type="button" id="ed-salvar">Salvar</button></div>
      <p class="aviso-pagina" id="ed-aviso" aria-live="polite"></p>
      <div class="carregando" id="ed-carregando">Carregando…</div></div>
    <div id="ed-corpo" hidden>
    <p class="panel caixa erro-texto" id="ed-bloqueado" hidden></p>
    <div class="panel caixa ed-campos">
      <p><label>Título<br><input class="filtro largo" id="ed-titulo" maxlength="200" placeholder="ex.: Diagnóstico 7º ano – 2027"></label></p>
      <p class="linha-turma"><label>Tipo <select class="filtro" id="ed-tipo"><option value="diagnostico">Diagnóstico</option><option value="mensal">Mensal</option><option value="tda">TDA</option></select></label>
        <label>Série <select class="filtro" id="ed-serie">${SERIES.map((s) => `<option>${s}</option>`).join('')}</select></label>
        <label>Mês de referência <input class="filtro" type="month" id="ed-mes"></label>
        <label>⏱ Tempo (min) <input class="filtro num" type="number" id="ed-tempo" min="0" max="600" step="5" title="Você abre por turma e ele fecha sozinho; 0 = sem limite"></label></p>
      <p>Cor na lista <span class="pt">(fundo na sua lista e na do aluno)</span></p>
      <div class="paleta-cores" id="ed-cor">${CORES.map(([v, n]) => `<label title="${n}"><input type="radio" name="ed-cor" value="${v}"><span class="${v ? 'cor-' + v : ''}">${v ? '' : '✕'}</span></label>`).join('')}</div>
      <p class="so-tda"><label>Como a TDA será feita <select class="filtro" id="ed-tda-modo"><option value="individual">Individual</option><option value="grupo">Em grupo (grupos do mês)</option></select></label></p>
      <p class="so-tda"><label class="marca"><input type="checkbox" id="ed-tda-canva"> <span><b>Permitir Canva e link</b> <span class="pt">— mostra o botão "Abrir o Canva" e o campo de link nesta TDA. Desmarcado, o aluno só escreve no editor.</span></span></label></p>
      <div class="so-tda"><p><b>🔁 Habilidades que a TDA cobra</b> <span class="pt">(de 1 a 3; a recuperação é montada com elas)</span></p><div id="ed-habilidades" class="ed-habs"></div></div>
      <div class="so-tda"><p><label><b>🤖 Observações para a correção com IA</b> <span class="pt">(opcional; vão em todos os pedidos desta TDA)</span><br>
        <textarea class="json curto" id="ed-tda-obsia" maxlength="2000" placeholder="Ex.: seja exigente com o simple past; não desconte a ortografia de nomes próprios."></textarea></label></p>
        <p><label class="marca"><input type="checkbox" id="ed-tda-corrigida"> <span><b>Mostrar a versão corrigida ao aluno</b> <span class="pt">— na correção com IA, o aluno vê o próprio texto reescrito sem erros.</span></span></label></p></div>
      <p><label>Conteúdo do mês<br><textarea class="json curto" id="ed-conteudo"></textarea></label></p>
      <p><label class="marca"><input type="checkbox" id="ed-monitorar"> <span><b>Monitorar saídas da tela</b> <span class="pt">— avisa o aluno e registra quando ele troca de aba ou de janela. Desmarque para permitir o Canva ou outros sites.</span></span></label></p>
      <p class="linha-turma"><button class="btn alt" type="button" id="ed-colar-abrir">Colar questões (JSON)</button></p>
      <div id="ed-colar" hidden><textarea class="json" id="ed-colar-texto" spellcheck="false" placeholder="Cole aqui o JSON (questões ou TDA). Substitui o que está no editor; nada é salvo até você clicar em Salvar."></textarea>
        <p class="linha-turma"><button class="btn" type="button" id="ed-colar-ok">Colocar no editor</button><button class="btn alt" type="button" id="ed-colar-cancelar">Cancelar</button></p></div>
    </div>
    <div class="so-quest"><div class="linha-turma"><h3 class="sub">Questões <span class="pt" id="ed-contagem"></span></h3><span class="espaco"></span>
      <button class="btn alt" type="button" id="ed-add">+ Questão</button></div>
      <div id="ed-questoes"></div></div>
    <div class="so-tda">
      <div class="panel caixa">
        <p><label><b>🌍 Situação-problema</b><br><textarea class="json curto" id="ed-tda-situacao"></textarea></label></p>
        <p><label><b>🎯 Produto final</b><br><textarea class="json curto" id="ed-tda-produto"></textarea></label></p>
        <div class="ed-2col"><p><label><b>📝 Tarefas de apoio</b> <span class="pt">(uma por linha)</span><br><textarea class="json curto" id="ed-tda-tarefas" rows="5"></textarea></label></p>
          <p><label><b>✅ Critérios para o aluno</b> <span class="pt">(um por linha)</span><br><textarea class="json curto" id="ed-tda-criterios" rows="5"></textarea></label></p></div>
      </div>
      <div class="panel caixa"><div class="linha-turma"><h3 class="sub">Rubrica do professor <span class="pt">(o aluno só vê depois da correção)</span></h3><span class="espaco"></span>
        <button class="btn alt" type="button" id="ed-tda-add">+ Critério</button></div>
        <div class="table-wrap"><table class="tabela-prof ed-rubrica"><thead><tr><th>Critério</th><th>4 – Excelente</th><th>3 – Satisfatório</th><th>2 – Em desenvolvimento</th><th>1 – Insuficiente</th><th></th></tr></thead>
          <tbody id="ed-rubrica"></tbody></table></div></div>
    </div>
    <div class="panel caixa"><div class="linha-turma"><span class="espaco"></span><button class="btn" type="button" id="ed-salvar2">Salvar</button></div></div>
    </div></div>`;

  $('ed-voltar').onclick = () => { $('editor-quest').hidden = true; ed = null; aoVoltar(); };
  $('ed-salvar').onclick = () => salvar($('ed-salvar'));
  $('ed-salvar2').onclick = () => salvar($('ed-salvar2'));
  $('ed-imprimir').onclick = imprimir;
  $('ed-tipo').onchange = () => { ed.rubrica = lerRubrica(); aplicarTipo(); };
  $('ed-serie').onchange = () => { ed.habilidades = []; desenharHabilidades(); };
  $('ed-colar-abrir').onclick = () => { $('ed-colar').hidden = !$('ed-colar').hidden; };
  $('ed-colar-cancelar').onclick = () => { $('ed-colar').hidden = true; };
  $('ed-colar-ok').onclick = colar;
  $('ed-add').onclick = () => {
    ed.questoes.push(normalizarQuestao({}));
    desenharQuestoes();
    $('ed-questoes').lastElementChild.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  $('ed-tda-add').onclick = () => { ed.rubrica = lerRubrica().concat(rubricaVazia()); desenharRubrica(); };

  const qs = $('ed-questoes');
  qs.addEventListener('input', (ev) => {
    const card = ev.target.closest('[data-q]');
    if (!card) return;
    const q = ed.questoes[Number(card.dataset.q)];
    if (ev.target.dataset.campo) q[ev.target.dataset.campo] = ev.target.value;
    if (ev.target.dataset.alt) q.alternativas[Number(ev.target.dataset.alt)] = ev.target.value;
  });
  qs.addEventListener('change', (ev) => {
    const card = ev.target.closest('[data-q]');
    if (!card) return;
    const q = ed.questoes[Number(card.dataset.q)];
    if (ev.target.type === 'radio') q.correta = Number(ev.target.value);
    if (ev.target.dataset.campo) q[ev.target.dataset.campo] = ev.target.value;
  });
  qs.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-remover]');
    if (!b || !confirm(`Remover a questão ${Number(b.dataset.remover) + 1}?`)) return;
    ed.questoes.splice(Number(b.dataset.remover), 1);
    desenharQuestoes();
  });
  $('ed-rubrica').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-rub-remover]');
    if (!b) return;
    ed.rubrica = lerRubrica();
    ed.rubrica.splice(Number(b.dataset.rubRemover), 1);
    if (!ed.rubrica.length) ed.rubrica = rubricaVazia();
    desenharRubrica();
  });
  $('ed-habilidades').addEventListener('change', (ev) => {
    const c = ev.target.closest('[data-hab]');
    if (!c) return;
    ed.habilidades = c.checked ? ed.habilidades.concat(c.dataset.hab) : ed.habilidades.filter((h) => h !== c.dataset.hab);
    if (ed.habilidades.length > 3) aviso('Marque no máximo 3 habilidades.', true); else aviso('');
  });
  $('ed-habilidades').addEventListener('click', async (ev) => {
    const b = ev.target.closest('#hab-nova');
    if (!b) return;
    b.disabled = true;
    try {
      const r = await chamar('profNovaHabilidade', $('ed-serie').value, $('hab-nova-nome').value, $('hab-nova-codigo').value);
      catalogo = r.catalogo;
      if (!ed.habilidades.includes(r.id)) ed.habilidades.push(r.id);
      desenharHabilidades();
      aviso('✅ Habilidade criada e marcada.');
    } catch (e) { aviso(e.message, true); b.disabled = false; }
  });
}
