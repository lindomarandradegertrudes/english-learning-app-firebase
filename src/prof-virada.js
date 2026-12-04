/** Virada de ano (aba ALUNOS): 1) baixar o arquivo do ano, 2) montar a promoção (rascunho), 3) virar o ano. */
import { $, esc } from './comum.js';
import { chamar } from './servidor.js';
import { baixarAbasDoServidor } from './xlsx.js';

const SAI = 'SAI';
let info = null;      // profInfoVirada
let plano = null;     // profPlanoVirada (aberto só quando o professor clica em "Montar a promoção")
let mudou = false;    // há mudanças no plano que ainda não foram salvas
let depoisDeVirar = () => {};

function aviso(texto, ehErro) {
  const el = $('vr-aviso');
  el.className = 'aviso-pagina' + (ehErro ? ' erro' : '');
  el.textContent = texto;
}

function baixarBlob(blob, nome) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

const hojeNome = () => new Date().toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(/[\\/:*?"<>|]/g, '-').replace(/,/g, '');
const turmaValida = (t) => /^[6-9]º[A-Z]$/.test(t);

/** Contagem do plano na tela (inclui mudanças ainda não salvas). */
function contar() {
  const r = { total: plano.alunos.length, ficam: 0, saem: 0, sem: 0 };
  plano.alunos.forEach((a) => { if (a.nova === SAI) r.saem++; else if (turmaValida(a.nova)) r.ficam++; else r.sem++; });
  return r;
}

function opcoes(sel) {
  const turmas = [...plano.turmas];
  if (turmaValida(sel) && !turmas.includes(sel)) turmas.push(sel);
  const series = [...new Set(turmas.map((t) => t.slice(0, 2)))].sort();
  return `<option value="">— escolher —</option>` +
    series.map((s) => `<optgroup label="${s} ano">${turmas.filter((t) => t.startsWith(s)).sort().map((t) => `<option value="${esc(t)}"${t === sel ? ' selected' : ''}>${esc(t)}</option>`).join('')}</optgroup>`).join('') +
    `<option value="${SAI}"${sel === SAI ? ' selected' : ''}>🚪 Sai da escola</option><option value="+">✏️ Outra turma…</option>`;
}

function desenharPlano() {
  const area = $('vr-plano');
  if (!plano) { area.innerHTML = ''; return; }
  const c = contar();
  const porTurma = new Map();
  plano.alunos.forEach((a, i) => { if (!porTurma.has(a.turma)) porTurma.set(a.turma, []); porTurma.get(a.turma).push([a, i]); });
  area.innerHTML = `<p class="vr-resumo"><b>${c.ficam}</b> continuam · <b>${c.saem}</b> saem · ${c.sem ? `<b class="vr-falta">${c.sem} sem turma</b>` : '0 sem turma'}
      ${mudou ? ' · <b class="vr-falta">alterações não salvas</b>' : plano.temRascunho ? ' · rascunho salvo' : ''}</p>
    <p class="pt">Alunos com "Teste" no nome ficam de fora e não mudam. Nada muda nos alunos até o passo 3.</p>
    ${[...porTurma.entries()].map(([turma, lista]) => `<details class="vr-turma"${lista.some(([a]) => !a.nova) ? ' open' : ''}>
      <summary><b>${esc(turma)}</b> (${lista.length}) → ${[...new Set(lista.map(([a]) => a.nova === SAI ? '🚪 saem' : a.nova || '?'))].map(esc).join(', ')}</summary>
      <p class="linha-turma">Todos de ${esc(turma)} para <select class="filtro" data-vr-todos="${esc(turma)}">${opcoes('')}</select></p>
      <div class="table-wrap"><table class="tabela-prof"><thead><tr><th>Nome</th><th>Hoje</th><th>Em ${plano.ano + 1}</th></tr></thead>
      <tbody>${lista.map(([a, i]) => `<tr${a.nova ? '' : ' class="vr-sem"'}><td>${esc(a.nome)}<div class="pt">${esc(a.email)}</div></td><td>${esc(a.turma)}</td>
        <td><select class="filtro" data-vr-aluno="${i}">${opcoes(a.nova)}</select></td></tr>`).join('')}</tbody></table></div>
    </details>`).join('')}
    <p><button class="btn" type="button" id="vr-salvar">💾 Salvar rascunho</button> <button class="btn alt" type="button" id="vr-fechar-plano">Fechar</button></p>`;
}

function desenhar() {
  const i = info;
  const pl = i.plano;
  const planoOk = pl.salvo && pl.sem === 0 && !mudou;
  $('vr-titulo').textContent = `🔄 VIRADA DE ANO · ${i.ano} → ${i.ano + 1}`;
  $('vr-corpo').innerHTML = `
    ${i.virada ? `<p class="pt">Última virada: ${i.virada.ano} → ${i.virada.ano + 1}, em ${esc(i.virada.quando)}.</p>` : ''}
    <p>Faça no fim do ano letivo, em 3 passos. Ao virar, <b>apaga</b> respostas, jogadas, ciclos, grupos, diárias, reescritas, recuperações e treinos;
      questionários e TDAs voltam a <b>Rascunho</b>; as datas dos trimestres voltam ao padrão.
      <b>Ficam</b> os casos, as fichas, os exercícios e a Trilha Base.</p>
    <div class="vr-passo"><h3>${i.arquivoValido ? '✅' : '1️⃣'} Baixar o arquivo de ${i.ano}</h3>
      <p>Baixa 3 arquivos para o computador: um <b>.json</b> com todos os dados (cópia completa) e as planilhas de <b>avaliações</b> e de <b>jogos</b>.
        Guarde-os no Google Drive. ${i.arquivo ? `Último arquivo: ${esc(i.arquivo.quando)} (${i.arquivo.docs} registros)${i.arquivoValido ? '.' : ' — <b>vencido</b>: baixe de novo (vale 24 h).'}` : 'Vale por 24 h para virar o ano.'}</p>
      <p><button class="btn${i.arquivoValido ? ' alt' : ''}" type="button" id="vr-arquivo">📦 Baixar o arquivo de ${i.ano}</button></p></div>
    <div class="vr-passo"><h3>${planoOk ? '✅' : '2️⃣'} Montar a promoção</h3>
      <p>O app sugere a série seguinte com a mesma letra (7ºA → 8ºA) e o 9º ano sai. Ajuste aluno por aluno (repetentes, troca de turma, quem sai) e salve o rascunho.</p>
      <p>${pl.salvo ? `Rascunho salvo: <b>${pl.ficam}</b> continuam · <b>${pl.saem}</b> saem${pl.sem ? ` · <b class="vr-falta">${pl.sem} sem turma</b>` : ''} (de ${pl.total}).` : `Ainda sem rascunho (${pl.total} alunos).`}</p>
      <p><button class="btn${planoOk ? ' alt' : ''}" type="button" id="vr-montar"${plano ? ' hidden' : ''}>🎓 Montar a promoção</button></p>
      <div id="vr-plano"></div></div>
    <div class="vr-passo"><h3>3️⃣ Virar para ${i.ano + 1}</h3>
      <ul class="vr-check"><li>${i.arquivoValido ? '✅' : '⬜'} Arquivo baixado nas últimas 24 h</li>
        <li>${planoOk ? '✅' : '⬜'} Promoção salva, com todos os alunos com turma (ou saindo)</li></ul>
      <p><button class="btn perigo" type="button" id="vr-virar"${i.arquivoValido && planoOk ? '' : ' disabled'}>🔄 Virar para ${i.ano + 1}</button></p></div>`;
  desenharPlano();
}

export async function abrirVirada() {
  try { info = await chamar('profInfoVirada'); desenhar(); } catch (e) {
    $('vr-corpo').innerHTML = `<p class="aviso-pagina erro">${esc(e.message)}</p>`;
  }
}

async function baixarArquivo(b) {
  b.disabled = true;
  try {
    const colecoes = {};
    let total = 0;
    for (const c of info.colecoes) {
      colecoes[c] = [];
      let depois = '';
      do {
        aviso(`📦 Copiando ${c}… (${total} registros até agora)`);
        const r = await chamar('profArquivoParte', c, depois);
        colecoes[c].push(...r.docs);
        total += r.docs.length;
        depois = r.proximo;
      } while (depois);
    }
    const dados = { app: 'English Learning App', ano: info.ano, geradoEm: new Date().toISOString(), registros: total, colecoes };
    baixarBlob(new Blob([JSON.stringify(dados)], { type: 'application/json' }), `Arquivo ${info.ano} - English Learning App - ${hojeNome()}.json`);
    aviso('Montando as planilhas…');
    baixarAbasDoServidor(await chamar('profDadosPlanilha'), `Avaliações ${info.ano}`);
    baixarAbasDoServidor(await chamar('profDadosJogos'), `Jogos ${info.ano}`);
    await chamar('profArquivoFeito', total);
    await abrirVirada();
    aviso(`✅ 3 arquivos baixados (${total} registros). Se o navegador perguntar, permita baixar vários arquivos. Guarde-os no Google Drive.`);
  } catch (e) { aviso(e.message, true); b.disabled = false; }
}

async function abrirPlano(b) {
  b.disabled = true;
  try { plano = await chamar('profPlanoVirada'); mudou = false; b.hidden = true; desenharPlano(); aviso(''); } catch (e) { aviso(e.message, true); } finally { b.disabled = false; }
}

/** Valor escolhido num select; "+" pergunta a turma. Devolve null se cancelar. */
function escolha(sel) {
  if (sel.value !== '+') return sel.value;
  const t = (prompt('Qual turma? (ex.: 8ºE)') || '').trim().toUpperCase().replace(/^([6-9])\s*[ºO°]?\s*([A-Z])$/, '$1º$2');
  if (!t) return null;
  if (!turmaValida(t)) { aviso(`Turma "${t}" inválida. Use 6ºA, 7ºB…`, true); return null; }
  if (!plano.turmas.includes(t)) plano.turmas.push(t);
  return t;
}

async function salvarPlano(b) {
  b.disabled = true;
  try {
    plano = await chamar('profSalvarPlanoVirada', plano.alunos.map((a) => ({ email: a.email, nova: a.nova })));
    mudou = false;
    info = await chamar('profInfoVirada');
    desenhar();
    const c = contar();
    aviso(c.sem ? `💾 Rascunho salvo. Ainda falta escolher a turma de ${c.sem} aluno(s).` : '💾 Rascunho salvo. Nada mudou nos alunos ainda (só no passo 3).', !!c.sem);
  } catch (e) { aviso(e.message, true); b.disabled = false; }
}

async function virar(b) {
  const frase = `VIRAR ${info.ano + 1}`;
  const t = prompt(`Isto apaga os registros de ${info.ano} (respostas, jogadas, ciclos, grupos…), promove ${info.plano.ficam} aluno(s) e tira ${info.plano.saem}. Não dá para desfazer (só o arquivo baixado guarda os dados).\n\nPara confirmar, digite: ${frase}`);
  if (t === null) return;
  if (t.trim().toUpperCase() !== frase) { aviso('Confirmação incorreta. Nada foi feito.', true); return; }
  b.disabled = true;
  try {
    let r;
    do {
      r = await chamar('profVirarAno', t);
      if (!r.pronto) aviso(`⏳ ${r.etapa} Não feche a página.`);
    } while (!r.pronto);
    plano = null;
    await abrirVirada();
    aviso(`✅ Ano virado para ${r.novoAno}: ${r.promovidos} aluno(s) promovidos, ${r.sairam} saíram, ${r.questionarios} questionário(s)/TDA(s) voltaram a Rascunho.`);
    depoisDeVirar();
  } catch (e) { aviso(e.message + ' Clique em Virar de novo para continuar de onde parou.', true); b.disabled = false; }
}

export function montarVirada(el, aoVirar) {
  if (aoVirar) depoisDeVirar = aoVirar;
  el.innerHTML = `<div class="panel caixa"><h2 id="vr-titulo">🔄 Virada de ano</h2>
    <div id="vr-corpo"><div class="carregando">Carregando…</div></div>
    <p class="aviso-pagina" id="vr-aviso" aria-live="polite"></p></div>`;
  el.addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.id === 'vr-arquivo') baixarArquivo(b);
    else if (b.id === 'vr-montar') abrirPlano(b);
    else if (b.id === 'vr-salvar') salvarPlano(b);
    else if (b.id === 'vr-virar') virar(b);
    else if (b.id === 'vr-fechar-plano') {
      if (mudou && !confirm('Fechar sem salvar as alterações?')) return;
      plano = null; mudou = false; desenhar();
    }
  });
  el.addEventListener('change', (ev) => {
    const s = ev.target;
    if (!plano || s.tagName !== 'SELECT') return;
    const v = escolha(s);
    if (v === null) { desenharPlano(); return; }
    if (s.dataset.vrAluno !== undefined) plano.alunos[Number(s.dataset.vrAluno)].nova = v;
    else if (s.dataset.vrTodos !== undefined) plano.alunos.forEach((a) => { if (a.turma === s.dataset.vrTodos) a.nova = v; });
    else return;
    mudou = true;
    const abertos = [...document.querySelectorAll('details.vr-turma')].map((d) => d.open);
    desenharPlano();
    document.querySelectorAll('details.vr-turma').forEach((d, k) => { d.open = abertos[k] || d.open; });
    $('vr-virar').disabled = true;
  });
  window.addEventListener('beforeunload', (ev) => { if (mudou) { ev.preventDefault(); ev.returnValue = ''; } });
}
