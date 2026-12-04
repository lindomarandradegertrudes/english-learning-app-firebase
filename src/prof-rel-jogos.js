/**
 * Aba RELATÓRIOS DE JOGOS (5e-2), igual ao app atual (ProfRelJogos.html): turma por caso, evolução do aluno nos jogos,
 * resumo para a coordenação por trimestre (com as datas editáveis) e a planilha dos jogos em Excel
 * (abas Jogadas, Cadeados, Ciclos e Habilidades). Só conta a 1ª jogada de cada aluno (a que vale).
 */
import { $, esc } from './comum.js';
import { imprimirVista } from './prof-relatorios.js';
import { chamar } from './servidor.js';
import { baixarAbasDoServidor } from './xlsx.js';

const VISTAS_JOGOS = [['jcaso', 'Turma por caso'], ['jaluno', 'Evolução nos jogos'], ['jcoord', 'Coordenação (trimestre)']];
let vistaJogos = 'jcaso';
const SIT = { nao: 'Não jogou', andamento: 'Em andamento', concluido: 'Concluído' };
const TEND = { melhorou: '▲ melhorou', piorou: '▼ piorou', estavel: '= estável', poucos: 'poucos dados' };
const LOADING = '<div class="carregando">Carregando…</div>';

const rj = { cache: new Map(), pend: new Set(), turmaCaso: '', missao: '', turmaAluno: '', email: '', tri: null, datas: false, redesenhar: () => {} };

/** Lê uma vez (por chave) e redesenha quando chega. Devolve o valor, ou null enquanto carrega. */
function pedir(chave, fn) {
  const c = rj.cache.get(chave);
  if (c) { if (c.erro) throw new Error(c.erro); return c.v; }
  if (!rj.pend.has(chave)) {
    rj.pend.add(chave);
    fn().then((v) => rj.cache.set(chave, { v })).catch((e) => rj.cache.set(chave, { erro: e.message }))
      .finally(() => { rj.pend.delete(chave); rj.redesenhar(); });
  }
  return null;
}

/** Ao abrir a aba: os números mudam com as jogadas, então lê tudo de novo. */
function limparJogos() { rj.cache.clear(); }

const estrelas = (d) => (d ? `<span class="rj-estrela">${'★'.repeat(d)}</span>` : '–');
function pts(p, sufixo) {
  if (p == null) return '–';
  return `<span class="rj-pts ${p >= 80 ? 'verde' : p >= 60 ? 'amarelo' : 'vermelho'}">${Math.round(p)}${sufixo || ''}</span>`;
}
function mesTxt(m) {
  const nomes = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const p = String(m || '').split('-');
  return p.length >= 2 ? `${nomes[Number(p[1]) - 1] || p[1]}/${p[0].slice(2)}` : esc(m);
}
const dataTxt = (iso) => { const p = String(iso || '').split('-'); return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : esc(iso); };
const kpi = (rotulo, valor, extra) => `<div class="rel-kpi"><span class="pt">${rotulo}</span><b>${valor}</b>${extra ? `<span class="pt">${extra}</span>` : ''}</div>`;
function degraus(d, total) {
  const t = total || (d[1] + d[2] + d[3]) || 1;
  return `<div class="rj-deg" title="★ ${d[1]} · ★★ ${d[2]} · ★★★ ${d[3]}">${[1, 2, 3].map((k) => (d[k] ? `<span class="rj-d${k}" style="width:${(d[k] / t) * 100}%"></span>` : '')).join('')}</div>
    <span class="pt">★ ${d[1]} · ★★ ${d[2]} · ★★★ ${d[3]}</span>`;
}
const opcoesTurma = (o, atual) => o.turmas.map((t) => `<option${t.turma === atual ? ' selected' : ''}>${esc(t.turma)}</option>`).join('');
const erroHtml = (e) => `<p class="aviso-pagina erro">${esc(e.message)}</p>`;
/** Parte da tela que depende de dados: em caso de erro, só ela mostra a mensagem (os seletores continuam). */
const parte = (fn) => { try { return fn(); } catch (e) { return erroHtml(e); } };

// ---------- Turma por caso ----------

function casoHtml(d) {
  const r = d.resumo;
  const cad = d.cadeados.map((v) => `
    <h3 class="sub">${d.cadeados.length > 1 || v.degrau ? `Versão ${estrelas(v.degrau)}` : 'Cadeados'} <span class="pt">${v.jogadas} aluno(s)</span></h3>
    <div class="table-wrap"><table class="tabela-prof rj-tab">
      <thead><tr><th>Cadeado</th><th>Habilidade</th><th>Chegaram</th><th>Acerto médio</th><th>Erros</th><th>Dicas</th><th>Resposta revelada</th></tr></thead>
      <tbody>${v.travas.map((t) => `<tr class="${t.retomar ? 'rj-retomar' : ''}">
        <td class="esq">${t.n}. ${esc(t.titulo)} ${t.retomar ? '<span class="rj-selo">retomar em aula</span>' : ''}</td>
        <td class="esq pt">${esc(t.habilidade)}</td><td>${t.chegaram}</td><td>${pts(t.acerto, '%')}</td><td>${t.erros}</td><td>${t.dicas}</td><td>${t.revelados}</td></tr>`).join('')}</tbody>
    </table></div>`).join('');
  return `<h3 class="sub">${d.caso.numero ? esc(d.caso.numero) + ' · ' : ''}${esc(d.caso.titulo)} <span class="pt">${esc(d.turma)} · ${d.caso.tipo === 'trilha' ? 'Trilha Base (sem nota)' : 'caso do ano'}</span></h3>
    ${d.ciclo ? `<p class="pt">Ciclo <b>${esc(d.ciclo.titulo)}</b> · prazo ${dataTxt(d.ciclo.prazo)} · ${d.ciclo.status === 'fechado' ? 'fechado' : 'aberto'}</p>` : ''}
    <div class="rel-kpis">
      ${kpi('Jogaram', `${r.jogaram}/${r.alunos}`, `${r.concluiram} concluíram`)}
      ${kpi('Média (concluídos)', r.media == null ? '–' : Math.round(r.media))}
      ${d.ciclo ? kpi('No prazo', r.noPrazo) : ''}
      ${kpi('Dicas por aluno', r.dicas == null ? '–' : String(r.dicas).replace('.', ','))}
      ${kpi('Erros por aluno', r.erros == null ? '–' : String(r.erros).replace('.', ','))}
      ${d.temDegrau ? `<div class="rel-kpi"><span class="pt">Versão jogada</span>${degraus(r.porDegrau)}</div>` : ''}
    </div>
    ${cad}
    <h3 class="sub">Alunos</h3>
    <div class="table-wrap"><table class="tabela-prof rj-tab">
      <thead><tr><th>Aluno</th><th>Situação</th>${d.temDegrau ? '<th>Versão</th>' : ''}<th>Pontos</th><th>Erros</th><th>Dicas</th><th>Revelados</th>${d.ciclo ? '<th>No prazo</th>' : ''}<th>Treinos</th>${d.temDegrau ? '<th>Degrau atual</th>' : ''}</tr></thead>
      <tbody>${d.linhas.map((l) => `<tr>
        <td>${esc(l.nome)}</td><td class="pt">${SIT[l.situacao] || esc(l.situacao)}</td>${d.temDegrau ? `<td>${estrelas(l.degrau)}</td>` : ''}
        <td>${l.situacao === 'nao' ? '–' : l.situacao === 'concluido' ? pts(l.pontos) : `<span class="pt">${l.pontos} (parcial)</span>`}</td>
        <td>${l.situacao === 'nao' ? '' : l.erros}</td><td>${l.situacao === 'nao' ? '' : l.dicas}</td><td>${l.situacao === 'nao' ? '' : l.revelados}</td>
        ${d.ciclo ? `<td>${l.noPrazo == null ? '' : l.noPrazo ? '✔' : 'fora'}</td>` : ''}
        <td>${l.treinos || ''}</td>${d.temDegrau ? `<td>${estrelas(l.degrauAtual)}</td>` : ''}</tr>`).join('')}</tbody>
    </table></div>
    <p class="pt">Só conta a 1ª jogada de cada aluno (a que vale). "Treinos" = vezes que jogou de novo. "Retomar em aula" marca os 2 cadeados com menor acerto (abaixo de 70%).</p>`;
}

function vistaCaso(o) {
  const turma = o.turmas.some((t) => t.turma === rj.turmaCaso) ? rj.turmaCaso : (o.turmas[0] || {}).turma || '';
  rj.turmaCaso = turma;
  if (!turma) return '<p class="vazio">Nenhum aluno cadastrado ainda.</p>';
  let lista = null, erroLista = '';
  try { lista = pedir('missoes|' + turma, () => chamar('profRelJogosMissoes', turma)); } catch (e) { erroLista = erroHtml(e); lista = []; }
  if (lista && !lista.some((m) => m.missao === rj.missao)) rj.missao = lista.length ? lista[0].missao : '';
  const op = (m) => `<option value="${esc(m.missao)}"${m.missao === rj.missao ? ' selected' : ''}>${m.numero ? esc(m.numero) + ' · ' : ''}${esc(m.titulo)}${m.ciclos.length ? ' · ciclo: ' + esc(m.ciclos.join(', ')) : ''} (${m.jogaram} jogaram)</option>`;
  const grupo = (rotulo, ms) => (ms.length ? `<optgroup label="${rotulo}">${ms.map(op).join('')}</optgroup>` : '');
  const select = !lista ? '<option>Carregando…</option>' : !lista.length ? '<option value="">Nenhum caso jogado</option>'
    : grupo('Casos do ano', lista.filter((m) => m.tipo === 'ano')) + grupo('Trilha Base', lista.filter((m) => m.tipo === 'trilha'));
  let corpo = LOADING;
  if (erroLista) corpo = erroLista;
  else if (lista && !lista.length) corpo = '<p class="vazio">Esta turma ainda não jogou nenhum caso e não tem ciclos.</p>';
  else if (lista) corpo = parte(() => { const d = pedir(`caso|${turma}|${rj.missao}`, () => chamar('profRelTurmaCaso', turma, rj.missao)); return d ? casoHtml(d) : LOADING; });
  return `<p class="linha-turma"><label>Turma <select class="filtro" id="rj-caso-turma">${opcoesTurma(o, turma)}</select></label>
      <label>Caso <select class="filtro" id="rj-caso-missao">${select}</select></label></p>${corpo}`;
}

// ---------- Evolução do aluno ----------

function alunoHtml(d) {
  const meses = d.degrau.meses;
  return `<div class="rel-kpis">
      ${kpi('Aluno', esc(d.nome), `${esc(d.turma)} · nível ${esc(d.nivel || 'sem nível')}`)}
      ${kpi('Degrau atual', estrelas(d.degrau.final), `começou em ${'★'.repeat(d.degrau.inicial)}`)}
      ${kpi('Casos do ano', d.casosAno.concluidos, d.casosAno.media == null ? '' : `média ${Math.round(d.casosAno.media)}`)}
      ${d.trilha ? kpi('Trilha Base', `${d.trilha.feitas}/${d.trilha.total}`, 'missões') : ''}
      ${kpi('Meu reforço', d.reforco.concluidas, `de ${d.reforco.sessoes} sessões`)}
    </div>
    <h3 class="sub">Degrau mês a mês</h3>
    ${meses.length ? `<div class="rj-linha-tempo">${meses.map((m) => `<div class="rj-mes"><b>${mesTxt(m.mes)}</b>${estrelas(m.degrau)}<span class="pt">${m.jogos} jogo(s) · ${Math.round(m.media)}</span></div>`).join('')}</div>`
      : '<p class="vazio">Ainda não concluiu casos com degrau.</p>'}
    <p class="pt">Degrau ao fim de cada mês e média de pontos dos jogos concluídos (1ª jogada). Sobe com 80+ em 2 casos seguidos; desce com menos de 40.</p>
    <h3 class="sub">Ciclos</h3>
    ${d.ciclos.length ? `<div class="table-wrap"><table class="tabela-prof rj-tab"><thead><tr><th>Ciclo</th><th>Mês</th><th>Prazo</th><th>Casos no prazo</th><th>Nota no nível</th><th>Situação</th></tr></thead>
      <tbody>${d.ciclos.map((c) => `<tr><td>${esc(c.titulo)}</td><td>${mesTxt(c.mes)}</td><td>${dataTxt(c.prazo)}</td><td>${c.noPrazo}/${c.casos}</td>
        <td>${c.nota != null ? pts(c.nota) : c.parcial != null ? `<span class="pt">${Math.round(c.parcial)} (parcial)</span>` : '–'}</td>
        <td class="pt">${c.status === 'fechado' ? 'fechado' : 'aberto'}</td></tr>`).join('')}</tbody></table></div>`
      : '<p class="vazio">A turma ainda não tem ciclos.</p>'}
    <h3 class="sub">Habilidades: começo × agora</h3>
    ${d.habilidades.length ? `<div class="table-wrap"><table class="tabela-prof rj-tab"><thead><tr><th>Habilidade</th><th>Itens</th><th>Começo</th><th>Agora</th><th>Mudança</th></tr></thead>
      <tbody>${d.habilidades.map((h) => `<tr><td class="esq">${esc(h.nome)} <span class="pt">${esc(h.codigo)}</span></td><td>${h.n}</td>
        <td>${h.inicio == null ? '–' : Math.round(h.inicio) + '%'}</td><td>${h.agora == null ? '–' : Math.round(h.agora) + '%'}</td>
        <td><span class="rj-tend ${h.tendencia}">${TEND[h.tendencia]}${h.delta != null && h.tendencia !== 'estavel' ? ` (${h.delta > 0 ? '+' : ''}${Math.round(h.delta)})` : ''}</span></td></tr>`).join('')}</tbody></table></div>
      <p class="pt">Compara a 1ª metade com a 2ª metade dos itens de cada habilidade (questões, TDAs e cadeados), em ordem de data. Melhorou/piorou = mudança de 10 pontos ou mais; com menos de 4 itens aparece "poucos dados".</p>`
      : '<p class="vazio">Sem dados de habilidades ainda.</p>'}`;
}

function vistaAluno(o) {
  const turma = o.turmas.some((t) => t.turma === rj.turmaAluno) ? rj.turmaAluno : (o.turmas[0] || {}).turma || '';
  rj.turmaAluno = turma;
  const alunos = o.alunos.filter((a) => a.turma === turma);
  if (!alunos.some((a) => a.email === rj.email)) rj.email = '';
  let corpo = '';
  if (rj.email) corpo = parte(() => { const d = pedir('aluno|' + rj.email, () => chamar('profRelEvolucaoJogos', rj.email)); return d ? alunoHtml(d) : LOADING; });
  return `<p class="linha-turma"><label>Turma <select class="filtro" id="rj-al-turma">${opcoesTurma(o, turma)}</select></label>
      <label>Aluno <select class="filtro" id="rj-al-aluno"><option value="">Selecione o aluno…</option>${alunos.map((a) =>
        `<option value="${esc(a.email)}"${a.email === rj.email ? ' selected' : ''}>${esc(a.nome)}</option>`).join('')}</select></label></p>${corpo}`;
}

// ---------- Coordenação ----------

function trimestreDeHoje(o) {
  const i = o.trimestres.findIndex((t) => t.inicio <= o.hoje && o.hoje <= t.fim);
  if (i !== -1) return i;
  const passados = o.trimestres.map((t, k) => (t.fim < o.hoje ? k : -1)).filter((k) => k !== -1);
  return passados.length ? passados[passados.length - 1] : 0;
}

function coordHtml(d) {
  const trilha = d.temTrilha;
  const tab = `<div class="table-wrap"><table class="tabela-prof rj-tab"><thead><tr><th>Turma</th><th>Alunos</th><th>Participação</th><th>Ciclos</th><th>Média dos ciclos</th><th>Casos do ano</th><th>Média dos casos</th>${trilha ? '<th>Trilha</th>' : ''}<th>Reforço</th><th>Degraus</th><th>Maiores dificuldades</th></tr></thead>
    <tbody>${d.turmas.map((t) => `<tr><td><b>${esc(t.turma)}</b></td><td>${t.alunos}</td>
      <td>${t.participacao == null ? '–' : `${t.participantes} (${Math.round(t.participacao)}%)`}</td>
      <td>${t.ciclos}</td><td>${pts(t.mediaCiclos)}${t.comNota ? `<br><span class="pt">${t.comNota} nota(s)</span>` : ''}</td>
      <td>${t.casosAno}</td><td>${pts(t.mediaCasos)}</td>${trilha ? `<td>${t.trilha}</td>` : ''}<td>${t.reforco}</td>
      <td>${degraus(t.degraus, t.alunos)}</td>
      <td class="esq pt">${t.fracas.length ? t.fracas.map((h) => `${esc(h.nome)} (${Math.round(h.pct)}%)`).join('<br>') : '–'}</td></tr>`).join('')}</tbody></table></div>`;
  const ser = `<div class="table-wrap"><table class="tabela-prof rj-tab"><thead><tr><th>Série</th><th>Turmas</th><th>Alunos</th><th>Participação</th><th>Média dos ciclos</th><th>Casos do ano concluídos</th>${trilha ? '<th>Missões da Trilha</th>' : ''}<th>Sessões de reforço</th></tr></thead>
    <tbody>${d.series.map((s) => `<tr><td><b>${esc(s.serie)} ano</b></td><td>${s.turmas}</td><td>${s.alunos}</td>
      <td>${s.participacao == null ? '–' : `${s.participantes} (${Math.round(s.participacao)}%)`}</td>
      <td>${s.mediaCiclos == null ? '–' : Math.round(s.mediaCiclos)}</td><td>${s.casosAno}</td>${trilha ? `<td>${s.trilha}</td>` : ''}<td>${s.reforco}</td></tr>`).join('')}</tbody></table></div>`;
  return `<h3 class="sub">Jogos de Língua Inglesa – ${esc(d.trimestre.nome)} (${dataTxt(d.trimestre.inicio)} a ${dataTxt(d.trimestre.fim)})</h3>
    <p class="pt">Gerado em ${esc(d.gerado)}</p>
    <h3 class="sub">Por série</h3>${ser}
    <h3 class="sub">Por turma</h3>${tab}
    <p class="pt">Participação = alunos que concluíram ao menos um caso do ano${trilha ? ' ou missão da Trilha Base' : ''} no trimestre. Média dos ciclos = notas de jogos que entraram no nível (ciclos do mês ou com prazo no trimestre).
      Degraus = situação dos alunos ao fim do trimestre (★ mais simples, ★★★ mais desafiador). Dificuldades = habilidades com acerto abaixo de 70% nos jogos do trimestre (mín. 5 itens).</p>`;
}

function vistaCoord(o) {
  if (rj.tri == null) rj.tri = trimestreDeHoje(o);
  const datas = rj.datas ? `<div class="ci-form" id="rj-datas-form"><b>Datas dos trimestres</b>
      <p class="pt">O resumo junta os jogos concluídos e os ciclos com mês ou prazo dentro de cada trimestre. Ajuste quando o calendário da rede sair.</p>
      ${o.trimestres.map((t, i) => `<p><b>${i + 1}º trimestre</b> <input type="date" data-rj-ini="${i}" value="${esc(t.inicio)}"> a <input type="date" data-rj-fim="${i}" value="${esc(t.fim)}"></p>`).join('')}
      <p><button class="btn" type="button" id="rj-datas-salvar">Salvar</button> <button class="btn alt" type="button" id="rj-datas-cancelar">Cancelar</button></p></div>` : '';
  return `<div class="linha-turma"><nav class="rel-vistas">${o.trimestres.map((t, i) => `<button class="btn${i === rj.tri ? '' : ' alt'}" type="button" data-rj-tri="${i}" title="${dataTxt(t.inicio)} a ${dataTxt(t.fim)}">${esc(t.nome)}</button>`).join('')}</nav>
      <span class="espaco"></span><button class="btn alt" type="button" id="rj-datas">📅 Datas dos trimestres</button></div>
    ${datas}${parte(() => { const d = pedir('coord|' + rj.tri, () => chamar('profRelCoordenacao', rj.tri)); return d ? coordHtml(d) : LOADING; })}`;
}

// ---------- Ligação com a aba ----------

/** HTML da vista de jogos (os dados chegam depois e a aba é redesenhada). */
function htmlJogos(vista, redesenhar) {
  rj.redesenhar = redesenhar;
  try {
    const o = pedir('opcoes', () => chamar('profRelJogosOpcoes'));
    if (!o) return LOADING;
    return { jcaso: vistaCaso, jaluno: vistaAluno, jcoord: vistaCoord }[vista](o);
  } catch (e) { return erroHtml(e); }
}

/** Subtítulo para a impressão. */
function subtituloJogos(vista) {
  if (vista === 'jcaso') return rj.turmaCaso;
  if (vista === 'jaluno') { const d = (rj.cache.get('aluno|' + rj.email) || {}).v; return d ? d.nome : ''; }
  const o = (rj.cache.get('opcoes') || {}).v;
  return o && rj.tri != null ? o.trimestres[rj.tri].nome : '';
}

function mudouJogos(ev) {
  const id = ev.target.id;
  if (id === 'rj-caso-turma') { rj.turmaCaso = ev.target.value; rj.missao = ''; }
  else if (id === 'rj-caso-missao') rj.missao = ev.target.value;
  else if (id === 'rj-al-turma') { rj.turmaAluno = ev.target.value; rj.email = ''; }
  else if (id === 'rj-al-aluno') rj.email = ev.target.value;
  else return false;
  rj.redesenhar();
  return true;
}

async function cliqueJogos(ev, aviso) {
  const b = ev.target.closest('button');
  if (!b) return false;
  if (b.dataset.rjTri != null) { rj.tri = Number(b.dataset.rjTri); rj.redesenhar(); return true; }
  if (b.id === 'rj-datas') { rj.datas = !rj.datas; rj.redesenhar(); return true; }
  if (b.id === 'rj-datas-cancelar') { rj.datas = false; rj.redesenhar(); return true; }
  if (b.id !== 'rj-datas-salvar') return false;
  const lista = [0, 1, 2].map((i) => ({
    inicio: document.querySelector(`[data-rj-ini="${i}"]`).value, fim: document.querySelector(`[data-rj-fim="${i}"]`).value,
  }));
  b.disabled = true;
  try {
    const t = await chamar('profSalvarTrimestres', lista);
    rj.cache.get('opcoes').v.trimestres = t;
    [...rj.cache.keys()].filter((k) => k.startsWith('coord|')).forEach((k) => rj.cache.delete(k));
    rj.datas = false;
    aviso('Datas dos trimestres salvas.');
    rj.redesenhar();
  } catch (e) { aviso(e.message, true); b.disabled = false; }
  return true;
}

/** Baixa a planilha dos jogos (abas Jogadas, Cadeados, Ciclos e Habilidades). */
async function exportarJogos(b, aviso) {
  b.disabled = true;
  aviso('Montando a planilha dos jogos…');
  try {
    const p = await chamar('profDadosJogos');
    const nome = baixarAbasDoServidor(p, 'Jogos');
    aviso(`📥 ${nome} baixado (abas Jogadas, Cadeados, Ciclos e Habilidades). Abra no Excel ou envie ao Google Drive.`);
  } catch (e) { aviso(e.message, true); } finally { b.disabled = false; }
}


// ---------- A aba ----------

function avisoRj(texto, ehErro) {
  const el = $('aviso-rj');
  el.className = 'aviso-pagina' + (ehErro ? ' erro' : '');
  el.textContent = texto;
}

const tituloJogos = () => VISTAS_JOGOS.find((x) => x[0] === vistaJogos)[1];

function desenharJogos() {
  document.querySelectorAll('[data-rj-vista]').forEach((b) => b.classList.toggle('alt', b.dataset.rjVista !== vistaJogos));
  $('rj-vista').innerHTML = `<h2>${esc(tituloJogos())}</h2>${htmlJogos(vistaJogos, desenharJogos)}`;
}

export function montarRelJogos(el) {
  el.innerHTML = `<div class="panel caixa">
      <div class="linha-turma"><nav class="rel-vistas">${VISTAS_JOGOS.map(([k, t]) => `<button class="btn${k === vistaJogos ? '' : ' alt'}" type="button" data-rj-vista="${k}">${t}</button>`).join('')}</nav>
        <span class="espaco"></span>
        <button class="btn alt" type="button" id="rj-imprimir">🖨 Imprimir / PDF</button>
        <button class="btn" type="button" id="rj-exportar">📥 Excel dos jogos</button></div>
      <div class="aviso-pagina" id="aviso-rj" aria-live="polite"></div>
    </div>
    <div class="panel caixa" id="rj-vista">${LOADING}</div>`;
  $('rj-imprimir').onclick = () => imprimirVista($('rj-vista'), 'Relatório de jogos · ' + tituloJogos(), subtituloJogos(vistaJogos));
  $('rj-exportar').onclick = () => exportarJogos($('rj-exportar'), avisoRj);
  el.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-rj-vista]');
    if (!b) { cliqueJogos(ev, avisoRj); return; }
    avisoRj('');
    vistaJogos = b.dataset.rjVista;
    desenharJogos();
  });
  el.addEventListener('change', (ev) => { mudouJogos(ev); });
}

/** Ao abrir a aba: recarrega sempre (os números mudam com as jogadas). */
export function abrirRelJogos() {
  limparJogos();
  desenharJogos();
}
