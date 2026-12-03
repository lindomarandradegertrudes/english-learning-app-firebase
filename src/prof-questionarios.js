/** Aba Questionários do painel: importar, pedir questões ao claude.ai, abrir por turma com tempo, encerrar, resultados. */
import { $, esc } from './comum.js';
import { chamar } from './servidor.js';

let lista = [];
let carregado = false;
let abrindo = '';

const TIPO = { diagnostico: 'Diagnóstico', mensal: 'Mensal' };
const SITUACAO = { rascunho: 'Rascunho', aberto: 'Aberto', encerrado: 'Encerrado' };

function aviso(texto, ehErro) {
  $('aviso-q').className = 'aviso-pagina' + (ehErro ? ' erro' : '');
  $('aviso-q').textContent = texto;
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
    <p><b>Abrir "${esc(q.titulo)}"</b> para as turmas marcadas, por um tempo a partir de agora. Quando o tempo acaba, o que o aluno marcou é enviado sozinho.</p>
    <p class="linha-turma">${q.turmas.map((t) => `<label class="marca"><input type="checkbox" data-turma-abrir="${esc(t.turma)}" ${t.aberta ? '' : 'checked'}> ${esc(t.turma)}</label>`).join('')}
      <label>Tempo <input class="filtro num" type="number" id="minutos-abrir" min="1" max="600" value="${q.tempo || 60}"> min</label></p>
    <p class="linha-turma"><button class="btn" type="button" data-confirmar-abrir="${esc(q.id)}">ABRIR AGORA</button>
      <button class="btn alt" type="button" data-liberar="${esc(q.id)}" title="Fica aberto para todas as turmas da série até você encerrar">Liberar sem tempo</button>
      <button class="btn alt" type="button" data-cancelar-abrir>Cancelar</button></p>
  </td></tr>`;
}

function desenhar() {
  $('lista-q').innerHTML = lista.length ? `<div class="table-wrap"><table class="tabela-prof">
    <thead><tr><th>Questionário</th><th>Situação</th><th>Turmas</th><th>Respostas</th><th></th></tr></thead>
    <tbody>${lista.map((q) => `<tr>
      <td><b>${esc(q.titulo)}</b><div class="pt">${esc(TIPO[q.tipo] || q.tipo)} · ${esc(q.serie)} · ${esc(q.mes)} · ${q.total} questões · ${q.tempo ? q.tempo + ' min' : 'sem limite de tempo'}${q.monitorar ? '' : ' · sem monitorar saídas'}</div></td>
      <td><span class="situacao ${q.status === 'aberto' ? 'aberto' : ''}">${SITUACAO[q.status] || q.status}</span></td>
      <td>${turmasHtml(q)}</td>
      <td>${q.respostas}</td>
      <td class="acoes">
        <a class="btn" href="./quest-resultados.html?id=${encodeURIComponent(q.id)}">Resultados</a>
        <button class="btn" type="button" data-abrir="${esc(q.id)}">Abrir</button>
        ${q.status === 'aberto' ? `<button class="btn alt" type="button" data-status="${esc(q.id)}" data-para="encerrado">Encerrar</button>` : ''}
        <a class="btn alt" href="./questionario.html?id=${encodeURIComponent(q.id)}" title="Responder como aluno, sem gravar">Testar</a>
        <button class="btn alt" type="button" data-excluir="${esc(q.id)}">Excluir</button>
      </td></tr>${abrindo === q.id ? linhaAbrir(q) : ''}`).join('')}</tbody></table></div>`
    : '<p class="vazio">Nenhum questionário ainda. Cole o JSON acima e clique em Importar.</p>';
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

export function montarQuestionarios(el) {
  el.innerHTML = `
    <div class="panel caixa">
      <h2>IMPORTAR QUESTIONÁRIOS</h2>
      <p>Cole o JSON de um ou mais questionários (o mesmo formato do app atual e do planejamento). Cada um entra como <b>rascunho</b>. TDAs ficam para a próxima parte.</p>
      <textarea class="json" id="json-q" spellcheck="false" placeholder='{ "tipo": "mensal", "serie": "7º", "mes": "2027-03", "titulo": "...", "questoes": [ ... ] }'></textarea>
      <p><button class="btn" type="button" id="importar-q">IMPORTAR</button></p>
      <details class="ia"><summary><b>Pedir questões ao claude.ai</b> (copiar e colar, sem custo)</summary>
        <p class="linha-turma">
          <label>Tipo <select id="ia-tipo" class="filtro"><option value="mensal">Mensal</option><option value="diagnostico">Diagnóstico</option></select></label>
          <label>Série <select id="ia-serie" class="filtro"><option>6º</option><option>7º</option><option>8º</option><option>9º</option></select></label>
          <label>Questões <input id="ia-qtd" class="filtro num" type="number" min="3" max="25" value="10"></label></p>
        <textarea class="json curto" id="ia-conteudo" placeholder="Conteúdo a avaliar (ex.: simple past de verbos regulares e irregulares; leitura de diário pessoal)"></textarea>
        <p>1) Clique em <b>Copiar pedido</b>. 2) Abra o claude.ai e cole. 3) Copie o JSON da resposta, cole na caixa de cima e clique em <b>Importar</b>. Revise as questões em <b>Testar</b> antes de abrir para a turma.</p>
        <p class="linha-turma"><button class="btn alt" type="button" id="copiar-pedido">Copiar pedido</button>
          <a class="btn alt" href="https://claude.ai/new" target="_blank" rel="noopener">Abrir claude.ai ↗</a></p>
      </details>
      <div class="aviso-pagina" id="aviso-q" aria-live="polite"></div>
    </div>
    <div class="panel caixa"><h2>QUESTIONÁRIOS</h2>
      <p>Clique numa turma aberta (com o horário) para encerrar só ela. <b>Encerrar</b> fecha para todas.</p>
      <div id="lista-q"><div class="carregando">LOADING…</div></div></div>`;

  $('importar-q').onclick = () => acao($('importar-q'), async () => {
    const texto = $('json-q').value.trim();
    if (!texto) { aviso('Cole o JSON primeiro.', true); return; }
    const r = await chamar('profImportarQuestionarios', texto);
    lista = r.questionarios;
    desenhar();
    $('json-q').value = '';
    const ok = r.importados ? (r.importados === 1 ? '✅ 1 questionário importado (fica como rascunho até você abrir).' : `✅ ${r.importados} questionários importados (ficam como rascunho até você abrir).`) : '';
    aviso([ok].concat(r.avisos.map((a) => '⚠️ ' + a)).filter(Boolean).join(' '), !r.importados);
  });

  $('copiar-pedido').onclick = async () => {
    if (!$('ia-conteudo').value.trim()) { aviso('Descreva o conteúdo a avaliar antes de copiar o pedido.', true); return; }
    try { await navigator.clipboard.writeText(pedidoIa()); aviso('✅ Pedido copiado. Cole no claude.ai.'); } catch (e) { aviso('Não deu para copiar automaticamente. Tente de novo.', true); }
  };

  $('lista-q').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.abrir) { abrindo = abrindo === b.dataset.abrir ? '' : b.dataset.abrir; desenhar(); return; }
    if (b.hasAttribute('data-cancelar-abrir')) { abrindo = ''; desenhar(); return; }
    if (b.dataset.confirmarAbrir) {
      const turmas = [...document.querySelectorAll('[data-turma-abrir]:checked')].map((x) => x.dataset.turmaAbrir);
      const min = Number($('minutos-abrir').value);
      if (!(min >= 1)) { aviso('Informe o tempo em minutos.', true); return; }
      acao(b, async () => { lista = await chamar('profAbrirQuestionarioTurmas', b.dataset.confirmarAbrir, turmas, min); abrindo = ''; desenhar(); aviso(`✅ Aberto para ${turmas.join(', ')} por ${min} min.`); });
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
      if (!confirm(`Excluir "${q ? q.titulo : ''}"? ${q && q.respostas ? `As ${q.respostas} respostas dos alunos também são apagadas e saem da média. ` : ''}Não dá para desfazer.`)) return;
      acao(b, async () => { lista = await chamar('profExcluirQuestionario', b.dataset.excluir); desenhar(); aviso('Questionário excluído.'); });
    }
  });
}

export async function abrirQuestionarios() {
  if (carregado) return;
  carregado = true;
  try { lista = await chamar('profListarQuestionarios'); desenhar(); } catch (e) {
    carregado = false;
    $('lista-q').innerHTML = `<p class="aviso-pagina erro">${esc(e.message)}</p>`;
  }
}
