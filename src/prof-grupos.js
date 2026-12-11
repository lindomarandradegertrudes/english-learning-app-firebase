/**
 * Aba GRUPOS do professor (igual ao app atual): grupos do mês por turma, sugestão (serpentina + equilíbrio das médias),
 * mover alunos, manter os do mês anterior, aplicar e imprimir (só nomes).
 * O tamanho do grupo é escolhido na hora; passar dele só gera aviso.
 */
import { $, esc } from './comum.js';
import { chamar } from './servidor.js';

const NIVEIS = ['Iniciante', 'Básico', 'Intermediário', 'Avançado'];
const ABREV = { Iniciante: 'Ini', Básico: 'Bás', Intermediário: 'Int', Avançado: 'Av' };

const gr = { turma: null, rascunho: [], alterado: false, tamanho: 5 };
const resumoEmCache = new Map();
const turmaEmCache = new Map();

const mesHoje = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit' }).format(new Date()).slice(0, 7);
const mesBr = (m) => (m ? m.split('-').reverse().join('/') : '');
const num = (x) => String(x).replace('.', ',');

function aviso(texto, ehErro) {
  const el = $('aviso-grupos');
  el.className = 'aviso-pagina' + (ehErro ? ' erro' : '');
  el.textContent = texto;
}

async function acao(botao, fn) {
  if (botao) botao.disabled = true;
  try { await fn(); } catch (e) { aviso(e.message, true); } finally { if (botao) botao.disabled = false; }
}

const seloNivel = (nivel) => (nivel
  ? `<span class="nivel n${NIVEIS.indexOf(nivel)}">${ABREV[nivel] || esc(nivel)}</span>`
  : '<span class="nivel sem">sem teste</span>');

// ---------- Visão geral ----------

async function carregarResumo() {
  const mes = $('gr-mes').value || mesHoje();
  const resumoCache = resumoEmCache.get(mes);
  if (resumoCache) {
    desenharResumo(resumoCache);
    return;
  }
  $('gr-tabela').innerHTML = '<div class="carregando">Carregando…</div>';
  let resumo;
  try { resumo = await chamar('profGruposResumo', mes); } catch (e) {
    $('gr-tabela').innerHTML = `<p class="aviso-pagina erro">${esc(e.message)}</p>`;
    return;
  }
  resumoEmCache.set(mes, resumo);
  desenharResumo(resumo);
}

function desenharResumo(resumo) {
  $('gr-tabela').innerHTML = resumo.length ? `<div class="table-wrap"><table class="tabela-prof">
    <thead><tr><th>Turma</th><th>Alunos</th><th>Avaliados</th><th>Situação no mês</th><th></th></tr></thead>
    <tbody>${resumo.map((t) => `<tr><td><b>${esc(t.turma)}</b></td><td>${t.alunos}</td>
      <td>${t.avaliados}${t.alunos > t.avaliados ? ` <span class="pt">(${t.alunos - t.avaliados} sem avaliação)</span>` : ''}</td>
      <td>${t.definido ? `<span class="situacao aberto">Definido</span> <span class="pt">${esc(t.aplicado_em)}</span>`
        : t.ultimoMes ? `<span class="situacao">Pendente</span> <span class="pt">em vigor: grupos de ${mesBr(t.ultimoMes)}</span>`
          : '<span class="pt">Sem grupos</span>'}</td>
      <td class="acoes"><button class="btn" type="button" data-abrir-turma="${esc(t.turma)}">Abrir</button></td></tr>`).join('')}</tbody></table></div>`
    : '<p class="vazio">Nenhum aluno ainda. Importe a lista na aba Alunos.</p>';
}

// ---------- Turma ----------

async function abrirTurma(turma) {
  const mes = $('gr-mes').value || mesHoje();
  const chave = mes + '|' + turma;
  gr.turma = turmaEmCache.get(chave) || await chamar('profGruposTurma', turma, mes);
  if (!turmaEmCache.has(chave)) turmaEmCache.set(chave, gr.turma);
  gr.tamanho = gr.turma.tamanho;
  carregarRascunho();
  $('gr-geral').hidden = true;
  $('gr-turma').hidden = false;
  aviso('');
  window.scrollTo(0, 0);
}

function carregarRascunho() {
  gr.rascunho = gr.turma.grupos.map((g) => g.membros.slice());
  gr.alterado = false;
  desenharTurma();
}

const alunoPorEmail = (email) => gr.turma.alunos.find((a) => a.email === email);

function mediaGrupo(emails) {
  const ms = emails.map(alunoPorEmail).filter((a) => a && a.media != null).map((a) => a.media);
  return ms.length ? Math.round((ms.reduce((s, m) => s + m, 0) / ms.length) * 10) / 10 : null;
}

function desenharTurma() {
  const t = gr.turma;
  gr.rascunho = gr.rascunho.filter((g) => g.length);
  $('gr-titulo').textContent = `GRUPOS · ${t.turma} · ${mesBr(t.mes)}`;
  $('gr-info').innerHTML = t.definidoNoMes
    ? `Grupos <b>definidos para ${mesBr(t.mes)}</b>${t.aplicado_em ? ' (' + esc(t.aplicado_em) + ')' : ''}. Você pode gerar outra sugestão ou ajustar e aplicar de novo.`
    : t.mesVigente
      ? `Ainda não há decisão para ${mesBr(t.mes)}. Em vigor: <b>grupos de ${mesBr(t.mesVigente)}</b>. Escolha <i>Manter grupos atuais</i> ou gere e aplique novos grupos.`
      : 'Esta turma ainda não tem grupos. Escolha o tamanho e clique em <b>✨ Gerar sugestão</b>.';
  $('gr-manter').hidden = !t.mesVigente || t.definidoNoMes;
  $('gr-tamanho').value = gr.tamanho;
  $('gr-estado').textContent = gr.alterado ? '✏️ Rascunho não aplicado' : '';
  const max = gr.tamanho;
  const opcoes = (atual) => `<select class="filtro mini" data-mover><option value="">Mover para…</option>${gr.rascunho.map((_, i) =>
    (i === atual ? '' : `<option value="${i}">Grupo ${i + 1}</option>`)).join('')}<option value="novo">Novo grupo</option>${atual === -1 ? '' : '<option value="fora">Fora dos grupos</option>'}</select>`;
  const linhaAluno = (email, grupo) => {
    const a = alunoPorEmail(email);
    if (!a) return '';
    return `<div class="membro" data-email="${esc(email)}"><span class="nome" title="${esc(a.nome)}">${esc(a.nome)}</span>
      ${seloNivel(a.nivel)}<span class="pt">${a.media != null ? num(a.media) + '%' : ''}</span>${opcoes(grupo)}</div>`;
  };
  $('gr-grupos').innerHTML = gr.rascunho.length ? gr.rascunho.map((g, i) => {
    const comp = {};
    g.forEach((e) => { const a = alunoPorEmail(e); const n = a && a.nivel ? a.nivel : 'sem teste'; comp[n] = (comp[n] || 0) + 1; });
    const media = mediaGrupo(g);
    return `<div class="panel grupo-card${g.length > max ? ' excedido' : ''}">
      <h3>Grupo ${i + 1} <span class="pt">${g.length}/${max}</span><span class="espaco"></span><span class="pt">${media != null ? 'média ' + num(media) + '%' : ''}</span></h3>
      ${g.length > max ? `<p class="alerta-grupo">⚠️ Passou do tamanho escolhido (${max}).</p>` : ''}
      <div class="composicao">${Object.keys(comp).map((n) => `<span class="nivel ${NIVEIS.includes(n) ? 'n' + NIVEIS.indexOf(n) : 'sem'}">${comp[n]} ${ABREV[n] || esc(n)}</span>`).join('')}</div>
      ${g.map((e) => linhaAluno(e, i)).join('')}</div>`;
  }).join('') : '<p class="vazio">Nenhum grupo ainda.</p>';
  const dentro = new Set(gr.rascunho.flat());
  const fora = t.alunos.filter((a) => !dentro.has(a.email))
    .sort((a, b) => (a.media == null) - (b.media == null) || a.nome.localeCompare(b.nome, 'pt-BR'));
  $('gr-fora-box').hidden = !fora.length;
  $('gr-fora').innerHTML = fora.map((a) => linhaAluno(a.email, -1)).join('');
}

function moverAluno(ev) {
  if (!ev.target.matches('select[data-mover]') || !ev.target.value) return;
  const email = ev.target.closest('[data-email]').dataset.email;
  const destino = ev.target.value;
  gr.rascunho = gr.rascunho.map((g) => g.filter((e) => e !== email));
  if (destino === 'novo') gr.rascunho.push([email]);
  else if (destino !== 'fora') gr.rascunho[Number(destino)].push(email);
  gr.alterado = true;
  desenharTurma();
}

/**
 * Sugestão (igual ao app atual):
 * 1. ordena os avaliados pela média (com pequena variação aleatória, para gerar sugestões diferentes);
 * 2. distribui em serpentina (1→N, N→1, …), assim cada grupo recebe alunos de todas as faixas;
 * 3. troca alunos do MESMO nível entre grupos enquanto isso aproximar as médias dos grupos.
 */
export function sugerirGrupos(alunos, max) {
  const avaliados = alunos.filter((a) => a.media != null)
    .map((a) => ({ ...a, chave: a.media + (Math.random() - 0.5) * 6 }))
    .sort((a, b) => b.chave - a.chave);
  if (!avaliados.length) return [];
  const n = Math.ceil(avaliados.length / max);
  const ordemGrupos = [...Array(n).keys()].sort(() => Math.random() - 0.5);
  const grupos = Array.from({ length: n }, () => []);
  avaliados.forEach((a, i) => {
    const volta = Math.floor(i / n);
    const pos = i % n;
    grupos[ordemGrupos[volta % 2 === 0 ? pos : n - 1 - pos]].push(a);
  });
  const media = (g) => g.reduce((s, a) => s + a.media, 0) / g.length;
  const dispersao = () => {
    const ms = grupos.map(media);
    const m = ms.reduce((s, x) => s + x, 0) / ms.length;
    return ms.reduce((s, x) => s + (x - m) ** 2, 0);
  };
  for (let iter = 0; iter < 300; iter++) {
    let melhor = null;
    let atual = dispersao();
    for (let g1 = 0; g1 < n; g1++) for (let g2 = g1 + 1; g2 < n; g2++) {
      for (let i = 0; i < grupos[g1].length; i++) for (let j = 0; j < grupos[g2].length; j++) {
        const a = grupos[g1][i];
        const b = grupos[g2][j];
        if (a.nivel !== b.nivel || a.media === b.media) continue;
        grupos[g1][i] = b; grupos[g2][j] = a;
        const d = dispersao();
        grupos[g1][i] = a; grupos[g2][j] = b;
        if (d < atual - 1e-9) { atual = d; melhor = [g1, i, g2, j]; }
      }
    }
    if (!melhor) break;
    const [g1, i, g2, j] = melhor;
    [grupos[g1][i], grupos[g2][j]] = [grupos[g2][j], grupos[g1][i]];
  }
  return grupos.map((g) => g.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map((a) => a.email));
}

function lerTamanho() {
  const t = Math.round(Number($('gr-tamanho').value));
  if (!(t >= 2 && t <= 15)) throw new Error('Escolha um tamanho de grupo entre 2 e 15.');
  return t;
}

function atualizarCacheAplicado(r) {
  const chave = r.mes + '|' + r.turma;
  turmaEmCache.set(chave, r);
  resumoEmCache.delete(r.mes);
}

// ---------- Impressão (só nomes, sem níveis) ----------

function imprimir() {
  const grupos = gr.rascunho.filter((g) => g.length);
  if (!grupos.length) { aviso('Não há grupos para imprimir.', true); return; }
  const w = window.open('', '_blank');
  if (!w) { aviso('O navegador bloqueou a janela de impressão. Permita pop-ups para este site.', true); return; }
  const titulo = `Grupos – ${gr.turma.turma} – ${mesBr(gr.turma.mes)}`;
  w.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(titulo)}</title>
    <style>body{font-family:Arial,sans-serif;margin:24px}h1{font-size:20px}.cols{columns:2;column-gap:32px}.g{break-inside:avoid;margin:0 0 14px}ol{margin:4px 0 0 20px}</style></head>
    <body><h1>${esc(titulo)}</h1><div class="cols">${grupos.map((g, i) => `<div class="g"><b>Grupo ${i + 1}</b><ol>${g.map((e) => {
      const a = alunoPorEmail(e);
      return `<li>${esc(a ? a.nome : e)}</li>`;
    }).join('')}</ol></div>`).join('')}</div></body></html>`);
  w.document.close();
  w.focus();
  w.print();
}

// ---------- Montagem ----------

export function montarGrupos(el) {
  el.innerHTML = `
    <div class="panel caixa" id="gr-geral"><h2>Grupos do mês</h2>
      <p class="linha-turma"><label>Mês <input class="filtro" type="month" id="gr-mes"></label>
        <span class="pt">Os alunos veem sempre os grupos mais recentes da turma (só os nomes dos colegas).</span></p>
      <div id="gr-tabela"><div class="carregando">Carregando…</div></div>
    </div>
    <div id="gr-turma" hidden>
      <div class="panel caixa">
        <p class="linha-turma"><button class="btn alt" type="button" id="gr-voltar">← Voltar</button>
          <b id="gr-titulo" class="gr-titulo"></b><span class="espaco"></span>
          <button class="btn alt" type="button" id="gr-imprimir">🖨 Imprimir grupos</button></p>
        <p class="pt" id="gr-info"></p>
        <p class="linha-turma"><label>Alunos por grupo <input class="filtro num" type="number" id="gr-tamanho" min="2" max="15"></label>
          <button class="btn" type="button" id="gr-sugerir">✨ Gerar sugestão</button>
          <button class="btn alt" type="button" id="gr-manter">Manter grupos atuais neste mês</button>
          <span class="espaco"></span><span class="pt" id="gr-estado"></span>
          <button class="btn" type="button" id="gr-aplicar">Aplicar grupos</button></p>
        <div class="aviso-pagina" id="aviso-grupos" aria-live="polite"></div>
      </div>
      <div id="gr-grupos" class="grupos-grade"></div>
      <div class="panel caixa" id="gr-fora-box"><h2>Fora dos grupos</h2>
        <p class="pt">Alunos sem nenhuma avaliação aguardam o teste (a sugestão não os inclui). Quem já foi avaliado e ainda não está num grupo também aparece aqui: use "Mover para…" para encaixar.</p>
        <div id="gr-fora"></div></div>
    </div>`;

  $('gr-mes').value = mesHoje();
  $('gr-mes').onchange = carregarResumo;
  $('gr-tabela').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-abrir-turma]');
    if (b) acao(b, () => abrirTurma(b.dataset.abrirTurma));
  });
  $('gr-voltar').onclick = () => {
    if (gr.alterado && !confirm('Sair sem aplicar? As mudanças deste rascunho serão perdidas.')) return;
    gr.alterado = false;
    $('gr-turma').hidden = true;
    $('gr-geral').hidden = false;
    carregarResumo();
  };
  $('gr-tamanho').onchange = () => {
    const t = Math.round(Number($('gr-tamanho').value));
    if (t >= 2 && t <= 15) { gr.tamanho = t; desenharTurma(); }
  };
  $('gr-sugerir').onclick = () => {
    try { gr.tamanho = lerTamanho(); } catch (e) { aviso(e.message, true); return; }
    if (gr.alterado && !confirm('Descartar o rascunho atual e gerar outra sugestão?')) return;
    const s = sugerirGrupos(gr.turma.alunos, gr.tamanho);
    if (!s.length) { aviso('Nenhum aluno desta turma foi avaliado ainda.', true); return; }
    gr.rascunho = s;
    gr.alterado = true;
    aviso('');
    desenharTurma();
  };
  $('gr-manter').onclick = () => {
    if (!confirm(`Manter os grupos de ${mesBr(gr.turma.mesVigente)} também em ${mesBr(gr.turma.mes)}?`)) return;
    acao($('gr-manter'), async () => {
      gr.turma = await chamar('profSalvarGrupos', gr.turma.turma, gr.turma.mes, gr.turma.grupos.map((g) => g.membros), gr.turma.tamanho);
      atualizarCacheAplicado(gr.turma);
      carregarRascunho();
      aviso('✅ Grupos mantidos para este mês.');
    });
  };
  $('gr-aplicar').onclick = () => {
    const grupos = gr.rascunho.filter((g) => g.length);
    if (!grupos.length) { aviso('Não há grupos para aplicar. Clique em "✨ Gerar sugestão".', true); return; }
    let tamanho;
    try { tamanho = lerTamanho(); } catch (e) { aviso(e.message, true); return; }
    const grandes = grupos.map((g, i) => (g.length > tamanho ? i + 1 : 0)).filter(Boolean);
    if (grandes.length && !confirm(`${grandes.length === 1 ? 'O grupo ' + grandes[0] + ' passou' : 'Os grupos ' + grandes.join(', ') + ' passaram'} do tamanho escolhido (${tamanho}). Aplicar assim mesmo?`)) return;
    acao($('gr-aplicar'), async () => {
      gr.turma = await chamar('profSalvarGrupos', gr.turma.turma, gr.turma.mes, grupos, tamanho);
      atualizarCacheAplicado(gr.turma);
      carregarRascunho();
      aviso('✅ Grupos aplicados. Os alunos já veem o novo grupo.');
    });
  };
  $('gr-imprimir').onclick = imprimir;
  $('gr-grupos').addEventListener('change', moverAluno);
  $('gr-fora').addEventListener('change', moverAluno);
}

export function abrirGrupos() {
  if ($('gr-geral').hidden) return;
  carregarResumo();
}
