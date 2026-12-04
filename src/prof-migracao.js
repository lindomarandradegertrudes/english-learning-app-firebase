/** Importar do app antigo (aba ALUNOS): lê o .json exportado no app antigo, mostra a prévia e manda cada aba por partes. */
import { $, esc } from './comum.js';
import { chamar } from './servidor.js';

const MAX_LINHAS = 300;          // linhas por parte
const MAX_TEXTO = 1200000;       // ~1,2 MB por parte (a Vercel aceita até 4,5 MB por chamada)
let info = null;                 // profMigracaoInfo
let arquivo = null;              // o .json lido
let limpar = [];                 // e-mails cujos registros de teste serão apagados antes
let depois = () => {};

function aviso(texto, ehErro) {
  const el = $('mg-aviso');
  el.className = 'aviso-pagina' + (ehErro ? ' erro' : '');
  el.textContent = texto;
}

const dataBr = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); };

/** Divide as linhas em partes de até MAX_LINHAS e ~MAX_TEXTO. */
function partes(linhas, inteira) {
  if (inteira) return [linhas];
  const res = [];
  let atual = [], tam = 0;
  linhas.forEach((l) => {
    const t = JSON.stringify(l).length;
    if (atual.length && (atual.length >= MAX_LINHAS || tam + t > MAX_TEXTO)) { res.push(atual); atual = []; tam = 0; }
    atual.push(l);
    tam += t;
  });
  if (atual.length) res.push(atual);
  return res;
}

function desenharPrevia() {
  const area = $('mg-previa');
  if (!arquivo) { area.innerHTML = ''; return; }
  const abas = arquivo.abas;
  const conhecidas = new Set(info.abas.map((a) => a.nome));
  const outras = Object.keys(abas).filter((n) => !conhecidas.has(n));
  const linhas = (n) => (abas[n] ? abas[n].linhas.length : 0);
  const total = info.abas.reduce((s, a) => s + linhas(a.nome), 0);
  area.innerHTML = `<p>Arquivo exportado em <b>${esc(dataBr(arquivo.geradoEm))}</b> (ano letivo ${esc(arquivo.ano)}): <b>${total}</b> linhas vão entrar.</p>
    <div class="table-wrap"><table class="tabela-prof"><thead><tr><th>Aba do app antigo</th><th>Linhas</th><th>Vira no app novo</th></tr></thead><tbody>
    ${info.abas.map((a) => `<tr${abas[a.nome] ? '' : ' class="pt"'}><td>${esc(a.nome)}</td><td>${abas[a.nome] ? linhas(a.nome) : '—'}</td><td>${esc(a.descricao)}</td></tr>`).join('')}
    ${outras.map((n) => `<tr class="pt"><td>${esc(n)}</td><td>${linhas(n)}</td><td>fica de fora${info.ignoradas[n] ? ': ' + esc(info.ignoradas[n]) : ''}</td></tr>`).join('')}
    </tbody></table></div>
    <p><b>Antes de importar, apagar no app novo os registros de teste de:</b> (respostas, jogadas, entregas, treinos… — o cadastro continua)</p>
    <p class="linha-turma"><select class="filtro" id="mg-aluno"><option value="">— escolher aluno —</option>${info.alunos.map((a) => `<option value="${esc(a.email)}">${esc(a.nome)} (${esc(a.turma)})</option>`).join('')}</select>
      <button class="btn alt" type="button" id="mg-add">＋ Adicionar</button></p>
    <p id="mg-limpar">${limpar.length ? limpar.map((e) => { const a = info.alunos.find((x) => x.email === e); return `<span class="mg-chip">${esc(a ? a.nome : e)} <button type="button" class="mg-x" data-mg-tirar="${esc(e)}" title="Tirar">✕</button></span>`; }).join(' ') : '<span class="pt">Ninguém escolhido.</span>'}</p>
    <p><button class="btn" type="button" id="mg-importar">🚚 Importar ${total} linhas</button></p>`;
}

export async function abrirMigracao() {
  try { info = await chamar('profMigracaoInfo'); desenharPrevia(); } catch (e) { aviso(e.message, true); }
}

async function lerArquivo(input) {
  const f = input.files && input.files[0];
  arquivo = null;
  desenharPrevia();
  if (!f) return;
  aviso('Lendo o arquivo…');
  try {
    const d = JSON.parse(await f.text());
    if (!d || d.formato !== 1 || !d.abas || typeof d.abas !== 'object') throw new Error('Este arquivo não é o exportado pelo app antigo ("🚚 Exportar para o app novo").');
    if (!info) info = await chamar('profMigracaoInfo');
    arquivo = d;
    desenharPrevia();
    aviso('');
  } catch (e) { aviso(e instanceof SyntaxError ? 'O arquivo não é um .json válido.' : e.message, true); input.value = ''; }
}

async function importar(b) {
  const nomes = limpar.map((e) => (info.alunos.find((x) => x.email === e) || { nome: e }).nome);
  if (!confirm(`Importar o app antigo para o app novo?\n\n• O que tiver o mesmo id é substituído pelo do app antigo; o resto continua.\n${nomes.length ? '• Antes, apaga os registros de teste de: ' + nomes.join(', ') + '.\n' : ''}• Pode levar alguns minutos. Não feche a página.`)) return;
  b.disabled = true;
  $('mg-arquivo').disabled = true;
  const avisos = [];
  let gravados = 0;
  try {
    if (limpar.length) {
      aviso('Apagando os registros de teste…');
      const r = await chamar('profMigracaoLimpar', limpar);
      avisos.push(`${r.apagados} registro(s) de teste apagado(s) (${r.alunos} aluno(s)).`);
    }
    const abas = info.abas.filter((a) => arquivo.abas[a.nome] && arquivo.abas[a.nome].linhas.length);
    for (const [k, a] of abas.entries()) {
      const { cabecalho, linhas } = arquivo.abas[a.nome];
      const ps = partes(linhas, a.inteira);
      for (const [i, p] of ps.entries()) {
        aviso(`⏳ ${k + 1}/${abas.length} · ${a.nome}${ps.length > 1 ? ` (parte ${i + 1} de ${ps.length})` : ''}… Não feche a página.`);
        const r = await chamar('profMigrarParte', a.nome, cabecalho, p);
        gravados += r.gravados;
        avisos.push(...r.avisos);
      }
    }
    aviso('Conferindo as notas das TDAs…');
    const fim = await chamar('profMigracaoFim', arquivo.virada || null);
    limpar = [];
    $('mg-resumo').innerHTML = `<p><b>✅ Importação concluída:</b> ${gravados} registros gravados; ${fim.notasTda} nota(s) de TDA conferidas (vale a maior entre TDA, reescrita e recuperação).</p>
      ${avisos.length ? `<ul class="pt">${avisos.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}`;
    aviso('');
    await abrirMigracao();
    depois();
  } catch (e) {
    aviso(e.message + ' Clique em Importar de novo: o que já entrou é substituído, sem duplicar.', true);
    b.disabled = false;
  } finally { $('mg-arquivo').disabled = false; }
}

export function montarMigracao(el, aoTerminar) {
  if (aoTerminar) depois = aoTerminar;
  el.innerHTML = `<div class="panel caixa"><h2>🚚 Importar do app antigo</h2>
    <p>Traz tudo do app antigo (planilha): alunos, questionários, TDAs, notas, entregas, reescritas, recuperações, casos, jogadas, ciclos, grupos, diárias e fichas.
      No app antigo, use <b>Configurações → 🚚 Exportar para o app novo</b> e escolha aqui o arquivo baixado.
      O que tiver o mesmo id é <b>substituído</b> pelo do app antigo; o resto do app novo continua. Pode importar de novo quantas vezes precisar, sem duplicar.</p>
    <p><input type="file" id="mg-arquivo" accept=".json,application/json"></p>
    <div id="mg-previa"></div>
    <p class="aviso-pagina" id="mg-aviso" aria-live="polite"></p>
    <div id="mg-resumo"></div></div>`;
  $('mg-arquivo').onchange = (ev) => lerArquivo(ev.target);
  el.addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.id === 'mg-importar') importar(b);
    else if (b.id === 'mg-add') {
      const e = $('mg-aluno').value;
      if (e && !limpar.includes(e)) limpar.push(e);
      desenharPrevia();
    } else if (b.dataset.mgTirar) { limpar = limpar.filter((x) => x !== b.dataset.mgTirar); desenharPrevia(); }
  });
}
