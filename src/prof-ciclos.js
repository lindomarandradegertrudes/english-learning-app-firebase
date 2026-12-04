/** Aba CASOS › Ciclos (valem nota): criar por turma, lista, abrir/fechar, editar, excluir, resultados e prazo especial por aluno. */
import { $, esc } from './comum.js';
import { chamar } from './servidor.js';

let estado = { ciclos: [], turmas: [] };
let obterCasos = () => [];
let editando = null;
let res = null;

const estrelas = (n) => (n ? '★'.repeat(n) + '☆'.repeat(3 - n) : '');
const dataBr = (iso) => { const [a, m, d] = String(iso || '').split('-'); return d ? `${d}/${m}/${a}` : ''; };
const hoje = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
const num = (v) => (v == null ? '—' : String(v).replace('.', ','));

function aviso(texto, ehErro) {
  $('ci-aviso').className = 'aviso-pagina' + (ehErro ? ' erro' : '');
  $('ci-aviso').textContent = texto;
}

async function acao(botao, fn) {
  if (botao) botao.disabled = true;
  try { await fn(); } catch (e) { aviso(e.message, true); } finally { if (botao) botao.disabled = false; }
}

/** Missões do banco (as versões juntas) de uma série. */
function missoesDaSerie(serie) {
  const m = new Map();
  obterCasos().filter((c) => c.serie === serie).forEach((c) => {
    if (!m.has(c.missao)) m.set(c.missao, { missao: c.missao, titulo: c.titulo, mes: c.mes, degraus: [] });
    if (c.degrau) m.get(c.missao).degraus.push(c.degrau);
  });
  return [...m.values()].sort((a, b) => b.mes.localeCompare(a.mes) || a.titulo.localeCompare(b.titulo));
}

function desenharLista() {
  const cs = estado.ciclos;
  $('ci-lista').innerHTML = cs.length ? `<div class="table-wrap"><table class="tabela-prof">
    <thead><tr><th>Turma</th><th>Ciclo</th><th>Casos</th><th>Prazo</th><th>Situação</th><th>Notas</th><th></th></tr></thead>
    <tbody>${cs.map((c) => `<tr>
      <td><b>${esc(c.turma)}</b></td>
      <td><b>${esc(c.titulo)}</b><div class="pt">${esc(c.mes)}</div></td>
      <td>${c.missoes.map((m) => `<span class="ci-chip">${esc(m.titulo)}</span>`).join('')}${c.reforco ? `<div class="pt">+ ${c.reforco} de reforço por aluno</div>` : ''}</td>
      <td>${dataBr(c.prazo)}${c.prazo < hoje() ? '<div class="pt">vencido</div>' : ''}${c.extensoes ? `<div class="pt">${c.extensoes} prorrogado(s)</div>` : ''}</td>
      <td><select class="filtro" data-ci-status="${esc(c.id)}">
        <option value="aberto"${c.status === 'aberto' ? ' selected' : ''}>Aberto</option>
        <option value="fechado"${c.status === 'fechado' ? ' selected' : ''}>Fechado</option></select></td>
      <td>${c.comNota} / ${c.alunos} com nota${c.media != null ? `<div class="pt">média ${num(c.media)}</div>` : ''}</td>
      <td class="acoes">
        <button class="btn" type="button" data-ci-res="${esc(c.id)}">Resultados</button>
        <button class="btn alt" type="button" data-ci-editar="${esc(c.id)}">Editar</button>
        <button class="btn alt" type="button" data-ci-excluir="${esc(c.id)}">Excluir</button>
      </td></tr>`).join('')}</tbody></table></div>`
    : '<p class="vazio">Nenhum ciclo ainda. Clique em "+ Novo ciclo".</p>';
}

/** Formulário: novo (série + turmas) ou editar (a turma não muda). */
function desenharForm(serie) {
  const c = editando;
  const series = [...new Set(estado.turmas.map((t) => t.serie))].sort();
  serie = c ? c.serie : (serie || series[0] || '');
  const marcados = c ? c.missoes.map((m) => m.missao) : [];
  const ms = missoesDaSerie(serie);
  $('ci-form').hidden = false;
  $('ci-form').innerHTML = `<div class="ci-form">
    <h3>${c ? `Editar ciclo · ${esc(c.turma)}` : 'Novo ciclo'}</h3>
    ${c ? '' : `<p class="linha-turma"><label>Série <select class="filtro" id="ci-serie">${series.map((s) => `<option${s === serie ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select></label></p>
    <p><b>Turmas</b> (um ciclo para cada turma marcada):<br>${estado.turmas.filter((t) => t.serie === serie).map((t) => `<label class="ci-marca"><input type="checkbox" name="ci-turma" value="${esc(t.turma)}"> ${esc(t.turma)}</label>`).join('') || '<span class="pt">Nenhuma turma desta série.</span>'}</p>`}
    <p class="linha-turma"><label>Título <input class="filtro" id="ci-titulo" maxlength="80" value="${esc(c ? c.titulo : '')}" placeholder="Jogos de março"></label>
      <label>Mês <input class="filtro" type="month" id="ci-mes" value="${esc(c ? c.mes : hoje().slice(0, 7))}"></label>
      <label>Prazo <input class="filtro" type="date" id="ci-prazo" value="${esc(c ? c.prazo : '')}"></label>
      <label>Reforço por aluno <select class="filtro" id="ci-reforco">${[0, 1, 2].map((n) => `<option value="${n}"${(c ? c.reforco : 0) === n ? ' selected' : ''}>${n === 0 ? 'nenhum' : n + (n === 1 ? ' caso' : ' casos')}</option>`).join('')}</select></label></p>
    <p class="pt">Reforço: cada aluno recebe mais 1 ou 2 casos do banco da série (fora do ciclo, de meses até o do ciclo) que treinam as habilidades mais fracas dele. Eles entram na nota do ciclo.${c && c.reforco ? ' Mudar a quantidade faz uma escolha nova para cada aluno.' : ''}</p>
    <p><b>Casos</b> (de 1 a 3; cada aluno joga a versão do seu degrau):</p>
    <div class="ci-casos">${ms.map((m) => `<label class="ci-marca"><input type="checkbox" name="ci-missao" value="${esc(m.missao)}"${marcados.includes(m.missao) ? ' checked' : ''}>
      <b>${esc(m.titulo)}</b> <span class="pt">${esc(m.mes)}</span> <span class="estrelas">${m.degraus.map((d) => '★'.repeat(d)).join(' ')}</span></label>`).join('') || `<p class="vazio">Nenhum caso do ${esc(serie)} ano. Importe os casos abaixo.</p>`}</div>
    <p><button class="btn" type="button" id="ci-salvar">${c ? 'Salvar' : 'Criar ciclo'}</button> <button class="btn alt" type="button" id="ci-cancelar">Cancelar</button></p>
  </div>`;
}

function fecharForm() { editando = null; $('ci-form').hidden = true; $('ci-form').innerHTML = ''; }

function desenharResultados() {
  if (!res) { $('ci-res').innerHTML = ''; return; }
  const c = res.ciclo;
  const marca = (i) => {
    if (i.situacao === 'nao') return '<span class="pt">não começou</span>';
    const s = `<span class="estrelas">${estrelas(i.degrau)}</span> <b>${i.pontos}</b>`;
    if (i.situacao !== 'concluido') return s + ' <span class="pt">jogando…</span>';
    return s + (i.noPrazo ? ' ✔' : ' ⏰');
  };
  $('ci-res').innerHTML = `<div class="ci-res">
    <h3>Resultados · ${esc(c.titulo)} · ${esc(c.turma)} <button class="btn alt" type="button" id="ci-res-fechar">✕ Fechar</button></h3>
    <p class="pt">Prazo da turma: ${dataBr(c.prazo)} · ${c.status === 'aberto' ? 'aberto' : 'fechado (notas congeladas)'}. Em cada caso: degrau jogado e pontos.
      ✔ = concluído no prazo · ⏰ = concluído depois do prazo (vale 0). <b>Nota</b> = a que entrou no nível; <b>parcial</b> = a média até agora (o que falta vale 0).</p>
    <div class="table-wrap"><table class="tabela-prof">
      <thead><tr><th>Aluno</th><th>Degrau atual</th>${res.missoes.map((m) => `<th>${esc(m.titulo)}</th>`).join('')}${c.reforco ? '<th>💪 Reforço</th>' : ''}<th>Prazo do aluno</th><th>Nota</th></tr></thead>
      <tbody>${res.linhas.map((l) => `<tr>
        <td><b>${esc(l.nome)}</b></td>
        <td><span class="estrelas">${estrelas(l.degrauAtual)}</span></td>
        ${res.missoes.map((m) => { const i = l.itens.find((x) => x.missao === m.missao && !x.reforco); return `<td>${i ? marca(i) : ''}</td>`; }).join('')}
        ${c.reforco ? `<td>${l.semReforco ? '<span class="pt">escolhido quando o aluno abrir o app</span>' : l.itens.filter((x) => x.reforco).map((i) => `<div><b>${esc(i.titulo)}</b>: ${marca(i)}</div>`).join('') || '<span class="pt">nenhum caso disponível</span>'}</td>` : ''}
        <td><input class="filtro" type="date" value="${esc(l.prazo)}" data-ci-prazo="${esc(l.email)}">
          ${l.prorrogado ? `<button class="btn alt" type="button" data-ci-volta="${esc(l.email)}" title="Voltar ao prazo da turma">↺</button><div class="pt">prazo especial</div>` : ''}</td>
        <td>${l.nota != null ? `<b>${num(l.nota)}</b>` : l.parcial != null ? `<span class="pt">parcial ${num(l.parcial)}</span>` : '—'}</td></tr>`).join('')}</tbody>
    </table></div></div>`;
  $('ci-res').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function carregar() {
  estado = await chamar('profListarCiclos');
  desenharLista();
}

export async function montarCiclos(el, casos) {
  obterCasos = casos;
  el.innerHTML = `<div class="panel caixa"><h2>Ciclos · <span class="serie-num">valem nota</span></h2>
    <p>Um ciclo reúne de 1 a 3 casos para uma turma, com prazo. Cada aluno joga a versão do seu degrau, e todos valem 100 pontos.
      A nota do ciclo é a média dos casos (o que não for concluído no prazo vale 0; quem não concluiu nenhum fica sem nota).
      Ela entra no nível quando o aluno conclui todos no prazo ou quando você <b>fecha</b> o ciclo. Os casos do ciclo aparecem para a turma mesmo em Rascunho.</p>
    <p><button class="btn" type="button" id="ci-novo">+ Novo ciclo</button></p>
    <div id="ci-form" hidden></div>
    <div class="aviso-pagina" id="ci-aviso" aria-live="polite"></div>
    <div id="ci-lista"><div class="carregando">Carregando…</div></div>
    <div id="ci-res"></div></div>`;

  el.addEventListener('change', (e) => {
    const x = e.target;
    if (x.id === 'ci-serie') { desenharForm(x.value); return; }
    if (x.dataset.ciStatus) {
      acao(x, async () => {
        estado = await chamar('profStatusCiclo', x.dataset.ciStatus, x.value);
        desenharLista();
        aviso(x.value === 'fechado' ? '✅ Ciclo fechado: as notas foram gravadas (os casos que faltaram valem 0).' : '✅ Ciclo reaberto.');
        if (res && res.ciclo.id === x.dataset.ciStatus) { res = await chamar('profResultadosCiclo', res.ciclo.id); desenharResultados(); }
      });
      return;
    }
    if (x.dataset.ciPrazo && x.value) {
      acao(x, async () => { res = await chamar('profProrrogarCiclo', res.ciclo.id, x.dataset.ciPrazo, x.value); desenharResultados(); await carregar(); aviso('✅ Prazo do aluno salvo.'); });
    }
  });

  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'ci-novo') { editando = null; desenharForm(); return; }
    if (b.id === 'ci-cancelar') { fecharForm(); return; }
    if (b.id === 'ci-res-fechar') { res = null; desenharResultados(); return; }
    if (b.id === 'ci-salvar') {
      acao(b, async () => {
        const dados = {
          id: editando ? editando.id : '', titulo: $('ci-titulo').value, mes: $('ci-mes').value, prazo: $('ci-prazo').value, reforco: Number($('ci-reforco').value),
          missoes: [...el.querySelectorAll('input[name="ci-missao"]:checked')].map((i) => i.value),
          turmas: [...el.querySelectorAll('input[name="ci-turma"]:checked')].map((i) => i.value),
        };
        estado = await chamar('profSalvarCiclo', dados);
        const novo = !editando;
        fecharForm();
        desenharLista();
        aviso(novo ? `✅ ${dados.turmas.length === 1 ? 'Ciclo criado' : dados.turmas.length + ' ciclos criados (um por turma)'}.` : '✅ Ciclo salvo e notas recalculadas.');
      });
      return;
    }
    if (b.dataset.ciEditar) { editando = estado.ciclos.find((c) => c.id === b.dataset.ciEditar); desenharForm(); $('ci-form').scrollIntoView({ block: 'start' }); return; }
    if (b.dataset.ciExcluir) {
      const c = estado.ciclos.find((x) => x.id === b.dataset.ciExcluir);
      if (!confirm(`Excluir o ciclo "${c.titulo}" da turma ${c.turma}? As notas de jogos deste ciclo são apagadas (as jogadas dos alunos continuam guardadas).`)) return;
      acao(b, async () => { estado = await chamar('profExcluirCiclo', c.id); if (res && res.ciclo.id === c.id) { res = null; desenharResultados(); } desenharLista(); aviso('Ciclo excluído.'); });
      return;
    }
    if (b.dataset.ciRes) { acao(b, async () => { res = await chamar('profResultadosCiclo', b.dataset.ciRes); desenharResultados(); }); return; }
    if (b.dataset.ciVolta) {
      acao(b, async () => { res = await chamar('profProrrogarCiclo', res.ciclo.id, b.dataset.ciVolta, ''); desenharResultados(); await carregar(); aviso('Prazo do aluno voltou ao da turma.'); });
    }
  });

  try { await carregar(); } catch (e) { $('ci-lista').innerHTML = `<p class="aviso-pagina erro">${esc(e.message)}</p>`; }
}
