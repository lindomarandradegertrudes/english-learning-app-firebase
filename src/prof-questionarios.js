/**
 * Aba Questionários do painel: questionários e TDAs juntos (como no app antigo), com textos e botões de cada tipo:
 * importar, pedir questões ao claude.ai (só questionários), abrir por turma com tempo, encerrar, resultados/correção.
 */
import { $, esc } from './comum.js';
import { chamar } from './servidor.js';
import { montarEditor, abrirEditor } from './prof-editor-quest.js';

const ABAS = {};

function criarAba(tipo) {
const ehTda = tipo === 'tda';
const p = ehTda ? 't-' : 'q-';
const ACAO_LISTAR = ehTda ? 'profListarTdas' : 'profListarQuestionarios';
let lista = [];
let carregado = false;
let carregando = false;
let abrindo = '';

const TIPO = { diagnostico: 'Diagnóstico', mensal: 'Mensal', tda: 'TDA' };
const SITUACAO = { rascunho: 'Rascunho', aberto: 'Aberto', encerrado: 'Encerrado' };

function aviso(texto, ehErro) {
  $(p + 'aviso').className = 'aviso-pagina' + (ehErro ? ' erro' : '');
  $(p + 'aviso').textContent = texto;
}

async function acao(botao, fn) {
  botao.disabled = true;
  try { await fn(); } catch (e) { aviso(e.message, true); } finally { botao.disabled = false; }
}

function turmasHtml(q) {
  if (!q.turmas.length) return '<span class="pt">sem alunos desta série</span>';
  if (q.status === 'aberto' && !q.tempo) return '<span class="selo-missao feito">liberado para a série, sem tempo</span>';
  return q.turmas.map((t) => (t.aberta
    ? `<button class="chip-turma aberta" type="button" data-encerrar-turma="${esc(t.turma)}" data-q="${esc(q.id)}" title="Clique para encerrar agora nesta turma">${esc(t.turma)} até ${esc(t.ate)} ✕</button>`
    : `<span class="chip-turma">${esc(t.turma)}</span>`)).join(' ');
}

function linhaAbrir(q) {
  return `<tr class="linha-abrir"><td colspan="5">
    <p><b>Abrir "${esc(q.titulo)}"</b> para as turmas marcadas, por um tempo a partir de agora. ${ehTda ? 'Quando o tempo acaba, o trabalho do aluno fica salvo (não enviado) para continuar na próxima aula.' : 'Quando o tempo acaba, o que o aluno marcou é enviado sozinho.'}</p>
    <p class="linha-turma">${q.turmas.map((t) => `<label class="marca"><input type="checkbox" data-turma-abrir="${esc(t.turma)}" ${t.aberta ? '' : 'checked'}> ${esc(t.turma)}</label>`).join('')}
      <label>Tempo <input class="filtro num" type="number" id="${p}minutos" min="1" max="600" value="${q.tempo || 60}"> min</label></p>
    <p class="linha-turma"><button class="btn" type="button" data-confirmar-abrir="${esc(q.id)}">Abrir agora</button>
      <button class="btn alt" type="button" data-liberar="${esc(q.id)}" title="Fica aberto para todas as turmas da série até você encerrar">Liberar sem tempo</button>
      <button class="btn alt" type="button" data-cancelar-abrir>Cancelar</button></p>
  </td></tr>`;
}

function desenhar() {
  $(p + 'lista').innerHTML = lista.length ? `<div class="table-wrap"><table class="tabela-prof">
    <thead><tr><th>${ehTda ? 'TDA' : 'Questionário'}</th><th>Situação</th><th>Turmas</th><th>${ehTda ? 'Entregas' : 'Respostas'}</th><th></th></tr></thead>
    <tbody>${lista.map((q) => `<tr${q.cor ? ` class="cor-${esc(q.cor)}"` : ''}>
      <td><b>${esc(q.titulo)}</b><div class="pt">${esc(TIPO[q.tipo] || q.tipo)} · ${esc(q.serie)} · ${esc(q.mes)}${ehTda ? (q.modo === 'grupo' ? ' · 👥 em grupo' : ' · individual') : ' · ' + q.total + ' questões'} · ${q.tempo ? q.tempo + ' min' : 'sem limite de tempo'}${q.monitorar ? '' : ' · sem monitorar saídas'}</div></td>
      <td><span class="situacao ${q.status === 'aberto' ? 'aberto' : ''}">${SITUACAO[q.status] || q.status}</span></td>
      <td>${turmasHtml(q)}</td>
      <td>${ehTda ? `${q.entregas}<div class="pt">${q.corrigidas} corrigida${q.corrigidas === 1 ? '' : 's'}</div>` : q.respostas}</td>
      <td class="acoes">
        <a class="btn" href="./${ehTda ? 'tda-resultados' : 'quest-resultados'}.html?id=${encodeURIComponent(q.id)}">${ehTda ? 'Corrigir' : 'Resultados'}</a>
        <button class="btn" type="button" data-abrir="${esc(q.id)}">Abrir</button>
        <button class="btn alt" type="button" data-editar="${esc(q.id)}">Editar</button>
        ${q.status === 'aberto' ? `<button class="btn alt" type="button" data-status="${esc(q.id)}" data-para="encerrado">Encerrar</button>` : ''}
        <a class="btn alt" href="./${ehTda ? 'tda' : 'questionario'}.html?id=${encodeURIComponent(q.id)}" title="Ver como aluno, sem gravar">${ehTda ? 'Ver' : 'Testar'}</a>
        ${ehTda && q.podeMudarModo ? `<button class="btn alt" type="button" data-modo="${esc(q.id)}" data-para="${q.modo === 'grupo' ? 'individual' : 'grupo'}" title="Só enquanto nenhum aluno começou">${q.modo === 'grupo' ? '👤 Tornar individual' : '👥 Tornar em grupo'}</button>` : ''}
        <button class="btn alt" type="button" data-excluir="${esc(q.id)}">Excluir</button>
      </td></tr>${abrindo === q.id ? linhaAbrir(q) : ''}`).join('')}</tbody></table></div>`
    : `<p class="vazio">Nenhum${ehTda ? 'a TDA' : ' questionário'} ainda.<span class="so-prof"> Cole o JSON acima e clique em Importar.</span></p>`;
}

/** Pedido para colar no claude.ai: devolve o JSON no formato que o painel importa. */
function pedidoIa() {
  const tipo = $('ia-tipo').value;
  const serie = $('ia-serie').value;
  const qtd = Math.min(Math.max(Number($('ia-qtd').value) || 10, 3), 25);
  const conteudo = $('ia-conteudo').value.trim();
  const mes = new Date().toISOString().slice(0, 7);
  return [
    `Você é professor de Língua Inglesa da Rede Municipal de Joinville (SC). Elabore ${tipo === 'diagnostico' ? 'um teste diagnóstico' : 'um questionário mensal de verificação'} para alunos do ${serie} ano do Ensino Fundamental II, com ${qtd} questões de múltipla escolha.`,
    '',
    'Conteúdo a avaliar:',
    conteudo || '(descreva aqui o conteúdo)',
    '',
    'Regras:',
    '- 4 alternativas por questão, apenas uma correta; distratores plausíveis, baseados em erros comuns de alunos brasileiros.',
    '- Varie a posição da alternativa correta ("correta" é o índice 0–3).',
    '- O objetivo é separar os alunos em 4 níveis (Iniciante, Básico, Intermediário, Avançado): cerca de 30% fáceis, 40% médias e 30% difíceis.',
    '- Inclua questões de leitura com um texto curto em inglês em "texto_apoio" (localizar informação explícita, inferir informação implícita, identificar assunto); nas demais deixe "texto_apoio" vazio.',
    '- Nada de áudio, imagem ou vídeo: tudo deve funcionar em texto, online e impresso.',
    '- Comandos (enunciados) em português, claros e curtos; frases, textos e alternativas em inglês quando avaliarem a língua.',
    '- Vocabulário e extensão adequados à série. Textos de apoio com no máximo 80 palavras.',
    '- "topico": rótulo curto do que a questão avalia (ex.: "Verb to be", "Leitura – informação implícita"). "dificuldade": "facil", "media" ou "dificil".',
    '',
    'Responda SOMENTE com um bloco de código JSON, sem nenhum texto antes ou depois, exatamente neste formato:',
    JSON.stringify({ tipo, serie, mes, titulo: 'Título curto do questionário', monitorar: true, tempo: 60,
      questoes: [{ texto_apoio: '', enunciado: 'Enunciado em português', alternativas: ['...', '...', '...', '...'], correta: 0, topico: '...', dificuldade: 'media' }] }, null, 2),
  ].join('\n');
}

function montar(el) {
  el.innerHTML = `
    <div class="panel caixa so-prof" id="${p}painel-importar"${ehTda ? ' hidden' : ''}>
      <h2>Importar questionários e TDAs</h2>
      <p>Cole o JSON (o mesmo formato do app atual e do planejamento). Questionários e TDAs podem vir juntos: cada um vai para a sua lista e entra como <b>rascunho</b>.
        Do planejamento, só a TDA final de cada série/mês entra. TDA com "modo": "grupo" entra em grupo (dá para trocar no botão enquanto ninguém começou).</p>
      <textarea class="json" id="${p}json" spellcheck="false" placeholder='${ehTda ? '{ "serie": "7º", "mes": "2027-03", "tdas": [ { "titulo": "...", "situacao": "...", "produto": "...", "rubrica": [ ... ] } ] }' : '{ "tipo": "mensal", "serie": "7º", "mes": "2027-03", "titulo": "...", "questoes": [ ... ] }'}'></textarea>
      <p><button class="btn" type="button" id="${p}importar">Importar</button></p>
      ${ehTda ? '' : `<details class="ia"><summary><b>Pedir questões ao claude.ai</b> (copiar e colar, sem custo)</summary>
        <p class="linha-turma">
          <label>Tipo <select id="ia-tipo" class="filtro"><option value="mensal">Mensal</option><option value="diagnostico">Diagnóstico</option></select></label>
          <label>Série <select id="ia-serie" class="filtro"><option>6º</option><option>7º</option><option>8º</option><option>9º</option></select></label>
          <label>Questões <input id="ia-qtd" class="filtro num" type="number" min="3" max="25" value="10"></label></p>
        <textarea class="json curto" id="ia-conteudo" placeholder="Conteúdo a avaliar (ex.: simple past de verbos regulares e irregulares; leitura de diário pessoal)"></textarea>
        <p>1) Clique em <b>Copiar pedido</b>. 2) Abra o claude.ai e cole. 3) Copie o JSON da resposta, cole na caixa de cima e clique em <b>Importar</b>. Revise as questões em <b>Testar</b> antes de abrir para a turma.</p>
        <p class="linha-turma"><button class="btn alt" type="button" id="copiar-pedido">Copiar pedido</button>
          <a class="btn alt" href="https://claude.ai/new" target="_blank" rel="noopener">Abrir claude.ai ↗</a></p>
      </details>`}
      <div class="aviso-pagina" id="${p}aviso" aria-live="polite"></div>
    </div>
    <div class="panel caixa" id="${p}painel-lista"><div class="linha-turma"><h2>${ehTda ? 'TDAs' : 'Questionários'}</h2><span class="espaco"></span>
      <button class="btn so-prof" type="button" id="${p}novo">${ehTda ? '+ Nova TDA' : '+ Novo questionário'}</button></div>
      <p class="so-prof">Clique numa turma aberta (com o horário) para encerrar só ela. <b>Encerrar</b> fecha para todas.</p>
      <div id="${p}lista"><div class="carregando">Carregando…</div></div></div>`;

  $(p + 'importar').onclick = () => acao($(p + 'importar'), async () => {
    const texto = $(p + 'json').value.trim();
    if (!texto) { aviso('Cole o JSON primeiro.', true); return; }
    const r = await chamar('profImportarQuestionarios', texto);
    ABAS.quest.receber(r.questionarios);
    ABAS.tda.receber(r.listaTdas);
    $(p + 'json').value = '';
    const partes = [];
    if (r.importados) partes.push(r.importados === 1 ? '1 questionário' : r.importados + ' questionários');
    if (r.tdas) partes.push(r.tdas === 1 ? '1 TDA' : r.tdas + ' TDAs');
    const ok = partes.length ? `✅ Importado: ${partes.join(' e ')} (ficam como rascunho até você abrir).` : '';
    aviso([ok].concat(r.avisos.map((a) => '⚠️ ' + a)).filter(Boolean).join(' '), !partes.length);
  });

  if (!ehTda) $('copiar-pedido').onclick = async () => {
    if (!$('ia-conteudo').value.trim()) { aviso('Descreva o conteúdo a avaliar antes de copiar o pedido.', true); return; }
    try { await navigator.clipboard.writeText(pedidoIa()); aviso('✅ Pedido copiado. Cole no claude.ai.'); } catch (e) { aviso('Não deu para copiar automaticamente. Tente de novo.', true); }
  };

  $(p + 'novo').onclick = () => editar('', ehTda ? 'tda' : 'mensal');
  $(p + 'lista').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.editar) { editar(b.dataset.editar); return; }
    if (b.dataset.abrir) { abrindo = abrindo === b.dataset.abrir ? '' : b.dataset.abrir; desenhar(); return; }
    if (b.hasAttribute('data-cancelar-abrir')) { abrindo = ''; desenhar(); return; }
    if (b.dataset.confirmarAbrir) {
      const turmas = [...$(p + 'lista').querySelectorAll('[data-turma-abrir]:checked')].map((x) => x.dataset.turmaAbrir);
      const min = Number($(p + 'minutos').value);
      if (!(min >= 1)) { aviso('Informe o tempo em minutos.', true); return; }
      acao(b, async () => { lista = await chamar('profAbrirQuestionarioTurmas', b.dataset.confirmarAbrir, turmas, min); abrindo = ''; desenhar(); aviso(`✅ Aberto para ${turmas.join(', ')} por ${min} min.`); });
      return;
    }
    if (b.dataset.modo) {
      acao(b, async () => { lista = await chamar('profModoTda', b.dataset.modo, b.dataset.para); desenhar(); aviso(b.dataset.para === 'grupo' ? '👥 TDA em grupo: cada grupo escreve um texto (usa os grupos da aba Grupos).' : '👤 TDA individual.'); });
      return;
    }
    if (b.dataset.liberar) {
      acao(b, async () => { lista = await chamar('profAbrirQuestionarioTurmas', b.dataset.liberar, [], 0); abrindo = ''; desenhar(); aviso('✅ Liberado para a série toda, sem limite de tempo, até você encerrar.'); });
      return;
    }
    if (b.dataset.encerrarTurma) {
      if (!confirm(`Encerrar agora na turma ${b.dataset.encerrarTurma}? Quem estiver respondendo tem o que marcou enviado.`)) return;
      acao(b, async () => { lista = await chamar('profEncerrarQuestionarioTurmas', b.dataset.q, [b.dataset.encerrarTurma]); desenhar(); aviso(`Encerrado na turma ${b.dataset.encerrarTurma}.`); });
      return;
    }
    if (b.dataset.status) {
      if (!confirm('Encerrar para todas as turmas?')) return;
      acao(b, async () => { lista = await chamar('profStatusQuestionario', b.dataset.status, b.dataset.para); desenhar(); aviso('Questionário encerrado.'); });
      return;
    }
    if (b.dataset.excluir) {
      const q = lista.find((x) => x.id === b.dataset.excluir);
      const n = q ? (ehTda ? q.entregas : q.respostas) : 0;
      if (!confirm(`Excluir "${q ? q.titulo : ''}"? ${n ? (ehTda ? `As ${n} entregas e as correções também são apagadas, e as notas saem da média. ` : `As ${n} respostas dos alunos também são apagadas e saem da média. `) : ''}Não dá para desfazer.`)) return;
      acao(b, async () => { lista = await chamar('profExcluirQuestionario', b.dataset.excluir); desenhar(); aviso('Questionário excluído.'); });
    }
  });
}

async function abrir() {
  if (carregado || carregando) return;
  carregando = true;
  carregado = true;
  try { lista = await chamar(ACAO_LISTAR); desenhar(); } catch (e) {
    carregado = false;
    $(p + 'lista').innerHTML = `<p class="aviso-pagina erro">${esc(e.message)}</p>`;
  } finally {
    carregando = false;
  }
}

/** Lista que veio de outra aba (importação conjunta): só desenha se a aba já foi montada. */
function receber(nova) {
  if (!Array.isArray(nova)) return;
  lista = nova;
  if ($(p + 'lista')) { carregado = true; desenhar(); }
}

return { montar, abrir, receber };
}

ABAS.quest = criarAba('quest');
ABAS.tda = criarAba('tda');

/** Aba Questionários (como no app antigo): questionários e TDAs juntos, com um filtro. */
let filtro = 'todos';

function aplicarFiltro() {
  $('q-painel-lista').hidden = filtro === 'tdas';
  $('t-painel-lista').hidden = filtro === 'quest';
  if (filtro !== 'tdas') ABAS.quest.abrir();
  if (filtro !== 'quest') ABAS.tda.abrir();
}

/** Troca as listas pelo editor (e volta). */
function listasVisiveis(sim) { ['caixa-filtro-quest', 'area-quest', 'area-tdas'].forEach((id) => { $(id).hidden = !sim; }); }
function editar(id, tipo) { listasVisiveis(false); abrirEditor(id, tipo); }

export function montarQuestionarios(el) {
  el.innerHTML = `<div class="panel caixa filtro-quest" id="caixa-filtro-quest"><label>Mostrar <select class="filtro" id="filtro-quest">
      <option value="todos">TDAs e questionários</option><option value="quest">Só questionários</option><option value="tdas">Só TDAs</option></select></label></div>
    <div id="area-quest"></div><div id="area-tdas"></div><div id="area-editor"></div>`;
  ABAS.quest.montar($('area-quest'));
  ABAS.tda.montar($('area-tdas'));
  montarEditor($('area-editor'), (r) => { ABAS.quest.receber(r.questionarios); ABAS.tda.receber(r.listaTdas); }, () => { listasVisiveis(true); window.scrollTo(0, 0); });
  $('filtro-quest').onchange = () => { filtro = $('filtro-quest').value; aplicarFiltro(); };
}

/** Ao abrir a aba; "so" escolhe o filtro (ex.: 'tdas' quando o endereço é #tdas). */
export function abrirQuestionarios(so) {
  if (so) { filtro = so; $('filtro-quest').value = so; }
  aplicarFiltro();
}
