/** Painel do professor: abas Casos, Questionários, TDAs, Diárias, Grupos e Alunos (lista por turma, média e nível). */
import { $, esc, exigirLogin, mostrarConta } from './comum.js';
import { chamar } from './servidor.js';
import { montarQuestionarios, abrirQuestionarios, montarTdas, abrirTdas } from './prof-questionarios.js';
import { montarDiarias, abrirDiarias } from './prof-diarias.js';
import { montarGrupos, abrirGrupos } from './prof-grupos.js';
import { montarHabilidades, abrirHabilidades } from './prof-habilidades.js';
import { montarRelatorios, abrirRelatorios } from './prof-relatorios.js';

let casos = [];
let alunos = [];
let faixas = null;
let turmaVista = '';

function aviso(texto, ehErro, id) {
  const el = $(id || 'aviso');
  el.className = 'aviso-pagina' + (ehErro ? ' erro' : '');
  el.textContent = texto;
}

function desenharLista() {
  $('lista').innerHTML = casos.length ? `<div class="table-wrap"><table class="tabela-prof">
    <thead><tr><th>Série</th><th>Caso</th><th>Situação</th><th>Alunos</th><th></th></tr></thead>
    <tbody>${casos.map((c) => `<tr>
      <td>${esc(c.serie)}</td>
      <td><b>${esc(c.titulo)}</b><div class="pt">${esc(c.id)} · ${esc(c.mes)} · ${c.travas} cadeados</div></td>
      <td><span class="situacao ${c.status === 'aberto' ? 'aberto' : ''}">${c.status === 'aberto' ? 'Aberto' : 'Rascunho'}</span></td>
      <td>${c.concluiram} / ${c.jogaram} concluíram</td>
      <td class="acoes">
        <a class="btn" href="./resultados.html?caso=${encodeURIComponent(c.id)}">Resultados</a>
        <a class="btn alt" href="./caso.html?caso=${encodeURIComponent(c.id)}">▶ Jogar</a>
        <button class="btn ${c.status === 'aberto' ? 'alt' : ''}" type="button" data-status="${esc(c.id)}" data-para="${c.status === 'aberto' ? 'rascunho' : 'aberto'}">${c.status === 'aberto' ? 'Fechar' : 'Abrir'}</button>
        <button class="btn alt" type="button" data-excluir="${esc(c.id)}">Excluir</button>
      </td></tr>`).join('')}</tbody></table></div>` : '<p class="vazio">Nenhum caso ainda. Cole o JSON acima e clique em Importar.</p>';
}

async function acao(botao, fn, idAviso) {
  botao.disabled = true;
  try { await fn(); } catch (e) { aviso(e.message, true, idAviso); } finally { botao.disabled = false; }
}

// ---------- Aba Alunos ----------
function desenharAlunos() {
  const turmas = [...new Set(alunos.map((a) => a.turma))].sort();
  if (turmaVista && !turmas.includes(turmaVista)) turmaVista = '';
  const vistos = alunos.filter((a) => !turmaVista || a.turma === turmaVista);
  $('filtro-turma').innerHTML = `<option value="">Todas as turmas (${alunos.length})</option>` +
    turmas.map((t) => `<option value="${esc(t)}"${t === turmaVista ? ' selected' : ''}>${esc(t)} (${alunos.filter((a) => a.turma === t).length})</option>`).join('');
  $('lista-alunos').innerHTML = vistos.length ? `<div class="table-wrap"><table class="tabela-prof">
    <thead><tr><th>Turma</th><th>Nome</th><th>E-mail</th><th>Média</th><th>Nível</th><th></th></tr></thead>
    <tbody>${vistos.map((a) => `<tr><td>${esc(a.turma)}</td><td>${esc(a.nome)}</td><td class="pt">${esc(a.email)}</td>
      <td>${a.media === null ? '—' : String(a.media).replace('.', ',') + '%'}<div class="pt">${a.avaliacoes ? a.avaliacoes + (a.avaliacoes === 1 ? ' avaliação' : ' avaliações') : ''}</div></td>
      <td>${a.nivel ? `<span class="nivel n${['Iniciante', 'Básico', 'Intermediário', 'Avançado'].indexOf(a.nivel)}">${esc(a.nivel)}</span>` : ''}</td>
      <td class="acoes"><button class="btn alt" type="button" data-excluir-aluno="${esc(a.email)}">Excluir</button></td></tr>`).join('')}</tbody></table></div>`
    : '<p class="vazio">Nenhum aluno ainda. Cole a lista acima e clique em Importar lista.</p>';
  if (faixas) {
    $('faixa-b').value = faixas.faixaBasico;
    $('faixa-i').value = faixas.faixaIntermediario;
    $('faixa-a').value = faixas.faixaAvancado;
  }
}

function receberAlunos(r) { alunos = r.alunos; faixas = r.faixas; desenharAlunos(); }

async function abrirAlunos() {
  if (abrirAlunos.feito) return;
  abrirAlunos.feito = true;
  try { receberAlunos(await chamar('profListarAlunos')); } catch (e) {
    abrirAlunos.feito = false;
    $('lista-alunos').innerHTML = `<p class="aviso-pagina erro">${esc(e.message)}</p>`;
  }
}

function mostrarAba(qual) {
  document.querySelectorAll('[data-aba]').forEach((b) => b.classList.toggle('alt', b.dataset.aba !== qual));
  ['casos', 'questionarios', 'tdas', 'diarias', 'grupos', 'habilidades', 'relatorios', 'alunos'].forEach((k) => { $('aba-' + k).hidden = qual !== k; });
  history.replaceState(null, '', qual === 'casos' ? location.pathname : '#' + qual);
  if (qual === 'alunos') abrirAlunos();
  if (qual === 'questionarios') abrirQuestionarios();
  if (qual === 'tdas') abrirTdas();
  if (qual === 'diarias') abrirDiarias();
  if (qual === 'grupos') abrirGrupos();
  if (qual === 'habilidades') abrirHabilidades();
  if (qual === 'relatorios') abrirRelatorios();
}

(async () => {
  const u = await exigirLogin();
  mostrarConta(u, ' · <a href="./">Missões</a>');
  $('conteudo').innerHTML = `
    <nav class="abas-prof"><button class="btn" type="button" data-aba="casos">CASOS</button><button class="btn alt" type="button" data-aba="questionarios">QUESTIONÁRIOS</button><button class="btn alt" type="button" data-aba="tdas">TDAs</button><button class="btn alt" type="button" data-aba="diarias">DIÁRIAS</button><button class="btn alt" type="button" data-aba="grupos">GRUPOS</button><button class="btn alt" type="button" data-aba="habilidades">HABILIDADES</button><button class="btn alt" type="button" data-aba="relatorios">RELATÓRIOS</button><button class="btn alt" type="button" data-aba="alunos">ALUNOS</button></nav>
    <div id="aba-questionarios" hidden></div>
    <div id="aba-tdas" hidden></div>
    <div id="aba-diarias" hidden></div>
    <div id="aba-grupos" hidden></div>
    <div id="aba-habilidades" hidden></div>
    <div id="aba-relatorios" hidden></div>
    <div id="aba-alunos" hidden>
    <div class="panel caixa">
      <h2>IMPORTAR ALUNOS</h2>
      <p>Cole a lista com <b>nome, e-mail e turma</b>, um aluno por linha. Pode copiar as colunas da planilha do app atual. As colunas podem vir em qualquer ordem, e a turma pode ser escrita como 6ºA, 6A ou 6º A.</p>
      <p>Quem já está na lista tem o nome e a turma atualizados. Ninguém é apagado. <b>Só quem está na lista consegue entrar no app.</b></p>
      <textarea class="json" id="lista-colada" spellcheck="false" placeholder="Ana Maria da Silva&#9;ana.silva@edu.joinville.sc.gov.br&#9;7ºA"></textarea>
      <p><button class="btn" type="button" id="importar-alunos">IMPORTAR LISTA</button></p>
      <div class="aviso-pagina" id="aviso-alunos" aria-live="polite"></div>
    </div>
    <div class="panel caixa"><h2>ALUNOS</h2>
      <p><select id="filtro-turma" class="filtro"></select></p>
      <div id="lista-alunos"><div class="carregando">LOADING…</div></div></div>
    <div class="panel caixa"><h2>NÍVEIS</h2>
      <p>O nível vem da média de todos os questionários respondidos (diagnóstico e mensais). Média mínima (%) para cada nível; abaixo do Básico é Iniciante.</p>
      <p class="linha-turma"><label>Básico <input class="filtro num" type="number" id="faixa-b" min="1" max="100"></label>
        <label>Intermediário <input class="filtro num" type="number" id="faixa-i" min="1" max="100"></label>
        <label>Avançado <input class="filtro num" type="number" id="faixa-a" min="1" max="100"></label>
        <button class="btn alt" type="button" id="salvar-faixas">Salvar faixas</button></p>
      <div class="aviso-pagina" id="aviso-faixas" aria-live="polite"></div></div>
    </div>
    <div id="aba-casos">
    <div class="panel caixa">
      <h2>IMPORTAR CASOS</h2>
      <p>Cole o JSON de um ou mais casos (o mesmo formato do app atual). Caso com o mesmo <b>id</b> é substituído e mantém a situação.</p>
      <textarea class="json" id="json" spellcheck="false" placeholder='{ "id": "...", "serie": "7º", "mes": "2027-02", "titulo": "...", "evidencias": [], "travas": [ ... ] }'></textarea>
      <p><button class="btn" type="button" id="importar">IMPORTAR</button></p>
      <p class="aviso-pagina" id="aviso" aria-live="polite"></p>
    </div>
    <div class="panel caixa"><h2>CASOS</h2><div id="lista"><div class="carregando">LOADING…</div></div></div>
    </div>`;

  montarQuestionarios($('aba-questionarios'));
  montarTdas($('aba-tdas'));
  montarDiarias($('aba-diarias'));
  montarGrupos($('aba-grupos'));
  montarHabilidades($('aba-habilidades'));
  montarRelatorios($('aba-relatorios'));
  document.querySelectorAll('[data-aba]').forEach((b) => { b.onclick = () => mostrarAba(b.dataset.aba); });
  if (['#alunos', '#questionarios', '#tdas', '#diarias', '#grupos', '#habilidades', '#relatorios'].includes(location.hash)) mostrarAba(location.hash.slice(1));

  $('salvar-faixas').onclick = () => acao($('salvar-faixas'), async () => {
    await chamar('profSalvarFaixas', { faixaBasico: $('faixa-b').value, faixaIntermediario: $('faixa-i').value, faixaAvancado: $('faixa-a').value });
    receberAlunos(await chamar('profListarAlunos'));
    aviso('✅ Faixas salvas e níveis recalculados.', false, 'aviso-faixas');
  }, 'aviso-faixas');

  $('filtro-turma').onchange = () => { turmaVista = $('filtro-turma').value; desenharAlunos(); };

  $('importar-alunos').onclick = () => acao($('importar-alunos'), async () => {
    const texto = $('lista-colada').value.trim();
    if (!texto) { aviso('Cole a lista primeiro.', true, 'aviso-alunos'); return; }
    const r = await chamar('profImportarAlunos', texto);
    receberAlunos(r);
    const partes = [];
    if (r.novos) partes.push(r.novos === 1 ? '1 aluno novo' : `${r.novos} alunos novos`);
    if (r.atualizados) partes.push(r.atualizados === 1 ? '1 atualizado' : `${r.atualizados} atualizados`);
    const ok = partes.length ? '✅ ' + partes.join(', ') + '.' : '';
    if (!r.totalProblemas) { $('lista-colada').value = ''; aviso(ok, false, 'aviso-alunos'); return; }
    // Deixa na caixa só as linhas com problema, para corrigir e importar de novo.
    $('lista-colada').value = r.problemas.map((p) => p.texto).join('\n');
    $('aviso-alunos').className = 'aviso-pagina erro';
    $('aviso-alunos').innerHTML = (ok ? esc(ok) + '<br>' : '') +
      `⚠️ ${r.totalProblemas === 1 ? '1 linha não entrou' : r.totalProblemas + ' linhas não entraram'} (ficaram na caixa para corrigir):<ul>` +
      r.problemas.map((p) => `<li>Linha ${p.linha}: ${esc(p.motivo)}</li>`).join('') + (r.totalProblemas > r.problemas.length ? '<li>…</li>' : '') + '</ul>';
  }, 'aviso-alunos');

  $('lista-alunos').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-excluir-aluno]');
    if (!b) return;
    const a = alunos.find((x) => x.email === b.dataset.excluirAluno);
    if (!confirm(`Tirar ${a ? a.nome : b.dataset.excluirAluno} da lista? Ele não vai mais conseguir entrar. As jogadas continuam guardadas.`)) return;
    acao(b, async () => { receberAlunos(await chamar('profExcluirAluno', b.dataset.excluirAluno)); aviso('Aluno tirado da lista.', false, 'aviso-alunos'); }, 'aviso-alunos');
  });

  try { casos = await chamar('profListarCasos'); desenharLista(); } catch (e) {
    $('lista').innerHTML = `<p class="aviso-pagina erro">${esc(e.message)}</p>`;
    return;
  }

  $('importar').onclick = () => acao($('importar'), async () => {
    const texto = $('json').value.trim();
    if (!texto) { aviso('Cole o JSON primeiro.', true); return; }
    const r = await chamar('profImportarCasos', texto);
    casos = r.casos;
    desenharLista();
    $('json').value = '';
    aviso(r.importados === 1 ? '✅ 1 caso importado (fica como rascunho até você abrir).' : `✅ ${r.importados} casos importados (ficam como rascunho até você abrir).`);
  });

  $('lista').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.status) acao(b, async () => { casos = await chamar('profStatusCaso', b.dataset.status, b.dataset.para); desenharLista(); aviso(''); });
    if (b.dataset.excluir) {
      const c = casos.find((x) => x.id === b.dataset.excluir);
      if (!confirm(`Excluir o caso "${c ? c.titulo : b.dataset.excluir}"? As jogadas dos alunos continuam guardadas.`)) return;
      acao(b, async () => { casos = await chamar('profExcluirCaso', b.dataset.excluir); desenharLista(); aviso('Caso excluído.'); });
    }
  });
})();
