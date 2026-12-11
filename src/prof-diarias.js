/**
 * Aba DIÁRIAS do professor: aulas da turma no período, grade de entregas (clique: ✅ → ❌ → ➖ → vazio), salva sozinha,
 * períodos do bônus, faixas e o Excel (.xlsx) com uma aba por turma.
 */
import { $, esc } from './comum.js';
import { chamar } from './servidor.js';
import { baixarXlsx } from './xlsx.js';

const SIMBOLO = { E: '✅', N: '❌', D: '➖', '': '·' };
const PROXIMO = { '': 'E', E: 'N', N: 'D', D: '' };
const NOME_STATUS = { E: 'entregou', N: 'não entregou', D: 'dispensado', '': 'pendente' };
const CORES_XLSX = { cabecalho: 'e9ecef', E: 'd3f9d8', N: 'ffe3e3', D: 'f1f3f5', verde: 'b2f2bb', amarelo: 'ffec99', laranja: 'ffd8a8', vermelho: 'ffc9c9' };
const EMOJI_COR = { verde: '🟢', amarelo: '🟡', laranja: '🟠', vermelho: '🔴' };

let raiz = null;
let dados = null;
let pendentes = {}; // 'aulaId|email' -> status ainda não salvo
let timer = null;
let salvando = null;
let editandoAula = '';
let editandoPeriodo = '';
const cacheDiarias = new Map();

function registrarDadosCache() {
  if (!dados) return;
  cacheDiarias.set(`${dados.turma || ''}|${dados.periodo ? dados.periodo.id : ''}`, dados);
  cacheDiarias.set('__inicial', dados);
}

function invalidarCacheDiarias() {
  cacheDiarias.clear();
}

const dataBr = (s) => (s ? s.split('-').reverse().join('/') : '');
const diaMes = (s) => dataBr(s).slice(0, 5);
const num = (x) => String(x).replace('.', ',');

function aviso(texto, ehErro, id) {
  const el = $(id || 'aviso-diarias');
  if (!el) return;
  el.className = 'aviso-pagina' + (ehErro ? ' erro' : '');
  el.textContent = texto;
}

async function acao(botao, fn, idAviso) {
  if (botao) botao.disabled = true;
  try { await fn(); } catch (e) { aviso(e.message, true, idAviso); } finally { if (botao) botao.disabled = false; }
}

/** Mesmo cálculo do servidor (para a grade atualizar na hora). */
function resumo(aulas, statusDe, faixas) {
  const c = { entregues: 0, naoEntregues: 0, dispensadas: 0, pendentes: 0 };
  aulas.forEach((a) => {
    const s = statusDe(a.id);
    if (s === 'E') c.entregues++; else if (s === 'N') c.naoEntregues++; else if (s === 'D') c.dispensadas++; else c.pendentes++;
  });
  const validas = c.entregues + c.naoEntregues;
  c.total = validas;
  c.percentual = validas ? Math.round((c.entregues / validas) * 1000) / 10 : null;
  const f = validas ? (faixas.find((x) => c.percentual >= x.minimo) || faixas[faixas.length - 1]) : null;
  c.cor = f ? f.cor : null;
  c.bonus = f ? f.bonus : null;
  return c;
}

const statusDe = (aulaId, email) => {
  const k = aulaId + '|' + email;
  return Object.prototype.hasOwnProperty.call(pendentes, k) ? pendentes[k] : (dados.marcacoes[k] || '');
};
const fechado = () => !dados.periodo || dados.periodo.status === 'fechado';

// ---------- Desenho ----------

function htmlResumo(r) {
  if (r.percentual === null) return '<td class="pt">—</td><td></td>';
  const f = dados.faixas.find((x) => x.cor === r.cor);
  return `<td>${num(r.percentual)}%<div class="pt">${r.entregues}/${r.total}</div></td>
    <td><span class="cor-bonus ${r.cor}">${EMOJI_COR[r.cor]} ${esc(f ? f.rotulo : r.cor)} · +${num(r.bonus.toFixed(1))}</span></td>`;
}

function desenharGrade() {
  const el = $('grade-diarias');
  if (!dados.periodo) { el.innerHTML = '<p class="vazio">Crie um período em "Períodos do bônus" (abaixo) para começar.</p>'; return; }
  if (!dados.alunos.length) { el.innerHTML = '<p class="vazio">Nenhum aluno nesta turma.</p>'; return; }
  if (!dados.aulas.length) { el.innerHTML = '<p class="vazio">Nenhuma aula registrada nesta turma neste período. Adicione a primeira acima.</p>'; return; }
  const trava = fechado();
  el.innerHTML = `<div class="table-wrap"><table class="tabela-prof grade-diarias">
    <thead><tr><th>Aluno</th>${dados.aulas.map((a) => `<th class="col-aula" title="${esc(a.descricao)}">
      <b>${diaMes(a.data)}</b>${a.descricao ? `<div class="pt desc-aula">${esc(a.descricao)}</div>` : ''}
      ${trava ? '' : `<div class="acoes-aula"><button class="mini" type="button" data-todos="${esc(a.id)}" title="Marcar ✅ em todos">✅ todos</button>
      <button class="mini" type="button" data-editar-aula="${esc(a.id)}" title="Editar">✏️</button><button class="mini" type="button" data-excluir-aula="${esc(a.id)}" title="Excluir">🗑</button></div>`}
    </th>`).join('')}<th>Entregas</th><th>Bônus</th></tr></thead>
    <tbody>${dados.alunos.map((al) => `<tr><td class="nome-aluno">${esc(al.nome)}</td>${dados.aulas.map((a) => {
      const s = statusDe(a.id, al.email);
      return `<td class="cel-diaria s${s || 'P'}"><button type="button" data-aula="${esc(a.id)}" data-email="${esc(al.email)}"${trava ? ' disabled' : ''} title="${esc(al.nome)} · ${dataBr(a.data)}: ${NOME_STATUS[s]}">${SIMBOLO[s]}</button></td>`;
    }).join('')}${htmlResumo(resumo(dados.aulas, (id) => statusDe(id, al.email), dados.faixas))}</tr>`).join('')}</tbody></table></div>
    <p class="pt">Clique para trocar: ✅ entregou → ❌ não entregou → ➖ dispensado (não conta) → · pendente (não conta). Salva sozinho.</p>`;
}

function desenharTopo() {
  const p = dados.periodo;
  $('dia-turma').innerHTML = dados.turmas.map((t) => `<option${t === dados.turma ? ' selected' : ''}>${esc(t)}</option>`).join('');
  $('dia-periodo').innerHTML = dados.periodos.length
    ? dados.periodos.map((x) => `<option value="${esc(x.id)}"${p && x.id === p.id ? ' selected' : ''}>${esc(x.nome)}${x.status === 'fechado' ? ' 🔒' : ''}</option>`).join('')
    : '<option value="">(nenhum período)</option>';
  $('dia-situacao').innerHTML = p
    ? `${dataBr(p.inicio)} a ${dataBr(p.fim)} · ${p.status === 'fechado' ? '<span class="situacao">🔒 Fechado</span>' : '<span class="situacao aberto">Aberto</span>'}
       <button class="btn alt" type="button" id="dia-fechar">${p.status === 'fechado' ? 'Reabrir período' : 'Fechar período'}</button>
       <button class="btn" type="button" id="dia-excel">📥 Baixar Excel</button>`
    : '';
  const trava = fechado();
  $('form-aula').hidden = trava;
  $('dia-trava').hidden = !p || !trava;
  if (!editandoAula && !$('aula-data').value) $('aula-data').value = dados.hoje;
  $('salvar-aula').textContent = editandoAula ? 'Salvar aula' : '+ Aula';
  $('cancelar-aula').hidden = !editandoAula;
}

function desenharPeriodos() {
  $('lista-periodos').innerHTML = dados.periodos.length ? `<div class="table-wrap"><table class="tabela-prof">
    <thead><tr><th>Período</th><th>Datas</th><th>Situação</th><th></th></tr></thead>
    <tbody>${dados.periodos.map((p) => `<tr><td><b>${esc(p.nome)}</b></td><td>${dataBr(p.inicio)} a ${dataBr(p.fim)}</td>
      <td>${p.status === 'fechado' ? '<span class="situacao">🔒 Fechado</span>' : '<span class="situacao aberto">Aberto</span>'}</td>
      <td class="acoes">${p.status === 'fechado' ? '' : `<button class="btn alt" type="button" data-editar-periodo="${esc(p.id)}">Editar</button><button class="btn alt" type="button" data-excluir-periodo="${esc(p.id)}">Excluir</button>`}</td></tr>`).join('')}</tbody></table></div>`
    : '<p class="vazio">Nenhum período ainda.</p>';
  $('salvar-periodo').textContent = editandoPeriodo ? 'Salvar período' : '+ Período';
  $('cancelar-periodo').hidden = !editandoPeriodo;
  const [v, a, l] = dados.faixas;
  $('fx-verde').value = v.minimo;
  $('fx-amarelo').value = a.minimo;
  $('fx-laranja').value = l.minimo;
}

function desenhar() { desenharTopo(); desenharGrade(); desenharPeriodos(); }

async function carregar(turma, periodoId) {
  await salvarAgora();
  const chave = `${turma || ''}|${periodoId || ''}`;
  if (!turma && !periodoId) {
    if (dados) {
      pendentes = {};
      desenhar();
      return;
    }
  } else if (cacheDiarias.has(chave)) {
    dados = cacheDiarias.get(chave);
    pendentes = {};
    desenhar();
    return;
  }
  dados = await chamar('profDiariasDados', turma || localStorage.getItem('diarias:turma') || '', periodoId || '');
  if (dados.turma) localStorage.setItem('diarias:turma', dados.turma);
  pendentes = {};
  cacheDiarias.set(`${dados.turma || ''}|${dados.periodo ? dados.periodo.id : ''}`, dados);
  if (!turma && !periodoId) cacheDiarias.set('__inicial', dados);
  cacheDiarias.set(chave, dados);
  desenhar();
}

// ---------- Salvar marcações ----------

function estadoSalvar(texto) { const el = $('dia-salvo'); if (el) el.textContent = texto; }

function agendar() {
  clearTimeout(timer);
  estadoSalvar('…');
  timer = setTimeout(salvarAgora, 1200);
}

async function salvarAgora() {
  clearTimeout(timer);
  if (salvando) await salvando;
  const lista = Object.entries(pendentes).map(([k, status]) => { const [aula_id, email] = k.split('|'); return { aula_id, email, status }; });
  if (!lista.length) return;
  const enviados = { ...pendentes };
  estadoSalvar('Salvando…');
  salvando = (async () => {
    try {
      await chamar('profSalvarMarcacoes', lista);
      Object.entries(enviados).forEach(([k, s]) => {
        if (s) dados.marcacoes[k] = s; else delete dados.marcacoes[k];
        if (pendentes[k] === s) delete pendentes[k];
      });
      registrarDadosCache();
      estadoSalvar(Object.keys(pendentes).length ? '…' : '✅ Salvo');
      aviso('');
    } catch (e) {
      estadoSalvar('⚠️ Não salvou');
      aviso(e.message + ' (as marcações não salvas continuam na tela; clique em uma célula para tentar de novo)', true);
    } finally { salvando = null; }
  })();
  await salvando;
}

function marcar(aulaId, email, status) {
  pendentes[aulaId + '|' + email] = status;
}

// ---------- Excel ----------

async function baixarExcel(botao) {
  await acao(botao, async () => {
    await salvarAgora();
    const r = await chamar('profPlanilhaDiarias', dados.periodo.id);
    if (!r.turmas.length) throw new Error('Nenhuma turma com alunos.');
    const legenda = r.faixas.map((f, i) => `${f.rotulo} ${f.minimo ? '≥ ' + f.minimo + '%' : 'abaixo de ' + r.faixas[i - 1].minimo + '%'} = +${num(f.bonus.toFixed(1))}`).join(' · ');
    // Só as turmas com aulas no período (se nenhuma tiver, vai tudo).
    const comAulas = r.turmas.filter((t) => t.aulas.length);
    const abas = (comAulas.length ? comAulas : r.turmas).map((t) => {
      const cab = [{ v: 'Aluno', cor: 'cabecalho', negrito: true }]
        .concat(t.aulas.map((a) => ({ v: diaMes(a.data), cor: 'cabecalho', negrito: true })))
        .concat(['Entregues', 'Aulas válidas', 'Dispensadas', 'Pendentes', 'Entregas (%)', 'Cor', 'Bônus'].map((v) => ({ v, cor: 'cabecalho', negrito: true })));
      const desc = t.aulas.some((a) => a.descricao) ? [[{ v: 'Tarefa', negrito: true }].concat(t.aulas.map((a) => a.descricao || ''))] : [];
      const linhas = t.alunos.map((al) => {
        const rs = al.resumo;
        const f = r.faixas.find((x) => x.cor === rs.cor);
        return [al.nome].concat(al.status.map((s) => (s ? { v: SIMBOLO[s], cor: s } : '')))
          .concat([rs.entregues, rs.total, rs.dispensadas, rs.pendentes,
            rs.percentual === null ? '' : rs.percentual,
            rs.cor ? { v: f ? f.rotulo : rs.cor, cor: rs.cor, negrito: true } : '',
            rs.bonus === null ? '' : rs.bonus]);
      });
      return {
        nome: t.turma, congelar: [1, 1],
        larguras: [34].concat(t.aulas.map(() => 7)).concat([10, 12, 12, 10, 13, 11, 8]),
        linhas: [cab].concat(desc, linhas, [[], [`Período: ${r.periodo.nome} (${dataBr(r.periodo.inicio)} a ${dataBr(r.periodo.fim)})${r.periodo.status === 'fechado' ? ' · fechado' : ''}`],
          ['✅ entregou · ❌ não entregou · ➖ dispensado (não conta) · vazio = pendente (não conta)'], [legenda]]),
      };
    });
    const nome = `Entregas diárias - ${r.periodo.nome}`.replace(/[\\/:*?"<>|]/g, '-') + '.xlsx';
    baixarXlsx(nome, abas, CORES_XLSX);
    aviso(`📥 ${nome} baixado (${abas.length} ${abas.length === 1 ? 'turma' : 'turmas'}).`);
  });
}

// ---------- Montagem ----------

export function montarDiarias(el) {
  raiz = el;
  raiz.innerHTML = `
    <div class="panel caixa"><h2>Entregas diárias</h2>
      <p class="linha-turma"><label>Turma <select class="filtro" id="dia-turma"></select></label>
        <label>Período <select class="filtro" id="dia-periodo"></select></label></p>
      <p class="linha-turma" id="dia-situacao"></p>
      <p class="pt" id="dia-trava" hidden>🔒 Período fechado: as marcações estão travadas. Reabra o período para alterar.</p>
      <div class="linha-turma" id="form-aula">
        <label>Data <input class="filtro" type="date" id="aula-data"></label>
        <label class="cresce">Tarefa (opcional) <input class="filtro" type="text" id="aula-desc" maxlength="300" placeholder="ex.: Workbook p. 12"></label>
        <button class="btn" type="button" id="salvar-aula">+ Aula</button>
        <button class="btn alt" type="button" id="cancelar-aula" hidden>Cancelar</button>
      </div>
      <div class="aviso-pagina" id="aviso-diarias" aria-live="polite"></div>
      <p class="pt">Salvamento: <span id="dia-salvo">—</span></p>
      <div id="grade-diarias"><div class="carregando">Carregando…</div></div>
    </div>
    <div class="panel caixa"><h2>Períodos do bônus</h2>
      <p>Cada período (trimestre, mês…) tem seu próprio bônus. As datas não podem se sobrepor. <b>Fechar</b> o período trava as marcações.</p>
      <div id="lista-periodos"></div>
      <div class="linha-turma so-prof">
        <label>Nome <input class="filtro" type="text" id="per-nome" maxlength="80" placeholder="ex.: 1º trimestre"></label>
        <label>Início <input class="filtro" type="date" id="per-inicio"></label>
        <label>Fim <input class="filtro" type="date" id="per-fim"></label>
        <button class="btn" type="button" id="salvar-periodo">+ Período</button>
        <button class="btn alt" type="button" id="cancelar-periodo" hidden>Cancelar</button>
      </div>
      <div class="aviso-pagina" id="aviso-periodos" aria-live="polite"></div>
    </div>
    <div class="panel caixa so-prof"><h2>Faixas do bônus</h2>
      <p>Percentual mínimo de entregas para cada cor (dispensados e pendentes não contam). Abaixo do Laranja é Vermelho (+0). O bônus não muda o nível nem os grupos.</p>
      <p class="linha-turma">
        <label>🟢 Verde (+1,0) <input class="filtro num" type="number" id="fx-verde" min="1" max="100"></label>
        <label>🟡 Amarelo (+0,5) <input class="filtro num" type="number" id="fx-amarelo" min="1" max="100"></label>
        <label>🟠 Laranja (+0,2) <input class="filtro num" type="number" id="fx-laranja" min="1" max="100"></label>
        <button class="btn alt" type="button" id="salvar-fx">Salvar faixas</button></p>
      <div class="aviso-pagina" id="aviso-fx" aria-live="polite"></div>
    </div>`;

  $('dia-turma').onchange = () => acao(null, () => carregar($('dia-turma').value, dados.periodo && dados.periodo.id));
  $('dia-periodo').onchange = () => acao(null, () => carregar(dados.turma, $('dia-periodo').value));

  $('dia-situacao').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'dia-excel') baixarExcel(b);
    if (b.id === 'dia-fechar') {
      const p = dados.periodo;
      const fechar = p.status !== 'fechado';
      if (fechar && !confirm(`Fechar o período "${p.nome}"? As marcações ficam travadas (dá para reabrir depois).`)) return;
      acao(b, async () => { await salvarAgora(); await chamar('profFecharPeriodo', p.id, fechar); invalidarCacheDiarias(); await carregar(dados.turma, p.id); aviso(fechar ? '🔒 Período fechado.' : 'Período reaberto.'); });
    }
  });

  const limparAula = () => { editandoAula = ''; $('aula-desc').value = ''; $('aula-data').value = dados.hoje; };
  $('cancelar-aula').onclick = () => { limparAula(); desenharTopo(); };
  $('salvar-aula').onclick = () => acao($('salvar-aula'), async () => {
    await salvarAgora();
    const era = editandoAula;
    dados = await chamar('profSalvarAula', { id: editandoAula, turma: dados.turma, data: $('aula-data').value, descricao: $('aula-desc').value, periodoId: dados.periodo && dados.periodo.id });
    invalidarCacheDiarias();
    registrarDadosCache();
    pendentes = {};
    limparAula();
    desenhar();
    aviso(era ? '✅ Aula alterada.' : '✅ Aula adicionada.');
  });

  $('grade-diarias').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    if (b.dataset.aula) {
      marcar(b.dataset.aula, b.dataset.email, PROXIMO[statusDe(b.dataset.aula, b.dataset.email)]);
      desenharGrade();
      agendar();
    } else if (b.dataset.todos) {
      const id = b.dataset.todos;
      const vazios = dados.alunos.filter((al) => !statusDe(id, al.email));
      (vazios.length ? vazios : dados.alunos).forEach((al) => marcar(id, al.email, 'E'));
      desenharGrade();
      agendar();
    } else if (b.dataset.editarAula) {
      const a = dados.aulas.find((x) => x.id === b.dataset.editarAula);
      editandoAula = a.id;
      $('aula-data').value = a.data;
      $('aula-desc').value = a.descricao;
      desenharTopo();
      $('aula-desc').focus();
    } else if (b.dataset.excluirAula) {
      const a = dados.aulas.find((x) => x.id === b.dataset.excluirAula);
      if (!confirm(`Excluir a aula de ${dataBr(a.data)}${a.descricao ? ' (' + a.descricao + ')' : ''}? As marcações dela também serão apagadas.`)) return;
      acao(b, async () => {
        await salvarAgora();
        dados = await chamar('profExcluirAula', a.id, dados.periodo.id);
        invalidarCacheDiarias();
        registrarDadosCache();
        pendentes = {};
        if (editandoAula === a.id) limparAula();
        desenhar();
        aviso('Aula excluída.');
      });
    }
  });

  const limparPeriodo = () => { editandoPeriodo = ''; $('per-nome').value = ''; $('per-inicio').value = ''; $('per-fim').value = ''; };
  $('cancelar-periodo').onclick = () => { limparPeriodo(); desenharPeriodos(); };
  $('salvar-periodo').onclick = () => acao($('salvar-periodo'), async () => {
    const era = editandoPeriodo;
    await chamar('profSalvarPeriodo', { id: editandoPeriodo, nome: $('per-nome').value, inicio: $('per-inicio').value, fim: $('per-fim').value });
    invalidarCacheDiarias();
    limparPeriodo();
    await carregar(dados.turma, era || (dados.periodo && dados.periodo.id));
    aviso(era ? '✅ Período alterado.' : '✅ Período criado.', false, 'aviso-periodos');
  }, 'aviso-periodos');
  $('lista-periodos').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.editarPeriodo) {
      const p = dados.periodos.find((x) => x.id === b.dataset.editarPeriodo);
      editandoPeriodo = p.id;
      $('per-nome').value = p.nome;
      $('per-inicio').value = p.inicio;
      $('per-fim').value = p.fim;
      desenharPeriodos();
      $('per-nome').focus();
    } else if (b.dataset.excluirPeriodo) {
      const p = dados.periodos.find((x) => x.id === b.dataset.excluirPeriodo);
      if (!confirm(`Excluir o período "${p.nome}"? As aulas e marcações continuam guardadas (aparecem de novo se você criar um período com essas datas).`)) return;
      acao(b, async () => {
        await chamar('profExcluirPeriodo', p.id);
        invalidarCacheDiarias();
        if (editandoPeriodo === p.id) limparPeriodo();
        await carregar(dados.turma, '');
        aviso('Período excluído.', false, 'aviso-periodos');
      }, 'aviso-periodos');
    }
  });

  $('salvar-fx').onclick = () => acao($('salvar-fx'), async () => {
    dados.faixas = await chamar('profSalvarFaixasDiarias', $('fx-verde').value, $('fx-amarelo').value, $('fx-laranja').value);
    registrarDadosCache();
    desenhar();
    aviso('✅ Faixas salvas.', false, 'aviso-fx');
  }, 'aviso-fx');

  window.addEventListener('beforeunload', (e) => {
    if (Object.keys(pendentes).length) { salvarAgora(); e.preventDefault(); e.returnValue = ''; }
  });
}

export async function abrirDiarias() {
  if (abrirDiarias.feito) return;
  abrirDiarias.feito = true;
  try { await carregar('', ''); } catch (e) {
    abrirDiarias.feito = false;
    $('grade-diarias').innerHTML = `<p class="aviso-pagina erro">${esc(e.message)}</p>`;
  }
}
