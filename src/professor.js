/**
 * Painel do professor, na ordem do app antigo: Turmas, Alunos, Questionários (com as TDAs), Grupos, Entregas diárias,
 * Jogos (casos), Habilidades, Relatórios e Relatórios de jogos.
 */
import { $, esc, exigirLogin, mostrarConta } from './comum.js';
import { chamar, sairDosTestes } from './servidor.js';
import { montarQuestionarios, abrirQuestionarios } from './prof-questionarios.js';
import { montarDiarias, abrirDiarias } from './prof-diarias.js';
import { montarGrupos, abrirGrupos } from './prof-grupos.js';
import { montarHabilidades, abrirHabilidades } from './prof-habilidades.js';
import { montarRelatorios, abrirRelatorios } from './prof-relatorios.js';
import { montarRelJogos, abrirRelJogos } from './prof-rel-jogos.js';
import { montarCiclos } from './prof-ciclos.js';
import { montarVirada, abrirVirada } from './prof-virada.js';
import { montarMigracao, abrirMigracao } from './prof-migracao.js';
import { montarTurmas, abrirTurmas } from './prof-turmas.js';
import { montarConfig, abrirConfig } from './prof-config.js';
import { montarAlunoTeste, abrirAlunoTeste } from './prof-aluno-teste.js';
import { montarGerador } from './prof-gerador.js';

let casos = [];
let alunos = [];
let faixas = null;
let turmaVista = '';
let turmasTodas = [];
let busca = '';
let editando = null; // e-mail do aluno em edição ('' = novo)
let alunosEmCache = false;

function aviso(texto, ehErro, id) {
  const el = $(id || 'aviso');
  el.className = 'aviso-pagina' + (ehErro ? ' erro' : '');
  el.textContent = texto;
}

const estrelas = (n) => (n ? '★'.repeat(n) + '☆'.repeat(3 - n) : '');

/** Uma linha por missão: as versões ★/★★/★★★ do mesmo caso ficam juntas, com uma situação só. */
function missoes(trilha) {
  const m = new Map();
  casos.filter((c) => (c.serie === 'todas') === !!trilha).forEach((c) => {
    if (!m.has(c.missao)) m.set(c.missao, { missao: c.missao, serie: c.serie, mes: c.mes, titulo: c.titulo, ordem: c.ordem, tema: c.tema, versoes: [] });
    m.get(c.missao).versoes.push(c);
  });
  return [...m.values()].map((x) => {
    x.versoes.sort((a, b) => a.degrau - b.degrau);
    x.status = x.versoes.every((v) => v.status === 'aberto') ? 'aberto' : x.versoes.some((v) => v.status === 'aberto') ? 'misto' : 'rascunho';
    x.jogaram = x.versoes.reduce((s, v) => s + v.jogaram, 0);
    x.concluiram = x.versoes.reduce((s, v) => s + v.concluiram, 0);
    return x;
  });
}

function desenharLista() {
  const ms = missoes();
  const SIT = { aberto: 'Aberto', rascunho: 'Rascunho', misto: 'Misto' };
  $('lista').innerHTML = ms.length ? `<p class="pt">Cada caso pode ter 3 degraus (★ ★★ ★★★): o aluno joga só a versão do degrau dele, e todas valem 100 pontos. Use os botões ▶ para testar cada degrau.</p>
    <div class="table-wrap"><table class="tabela-prof">
    <thead><tr><th>Série</th><th>Caso</th><th>Situação</th><th>Alunos</th><th></th></tr></thead>
    <tbody>${ms.map((m) => `<tr>
      <td>${esc(m.serie)}</td>
      <td><b>${esc(m.titulo)}</b><div class="pt">${esc(m.versoes.length > 1 ? m.missao : m.versoes[0].id)} · ${esc(m.mes)} · ${m.versoes.map((v) => (v.degrau ? `<span class="estrelas">${estrelas(v.degrau)}</span> ` : '') + v.travas + ' cadeados').join(' · ')}</div></td>
      <td><span class="situacao ${m.status === 'aberto' ? 'aberto' : ''}">${SIT[m.status]}</span></td>
      <td>${m.concluiram} / ${m.jogaram} concluíram</td>
      <td class="acoes">
        <a class="btn" href="./resultados.html?caso=${encodeURIComponent(m.versoes[0].id)}">Resultados</a>
        ${m.versoes.map((v) => `<a class="btn alt" href="./caso.html?caso=${encodeURIComponent(v.id)}" title="Testar${v.degrau ? ' o degrau ' + v.degrau : ''}">▶ ${v.degrau ? '★'.repeat(v.degrau) : 'Jogar'}</a>`).join('')}
        <button class="btn ${m.status === 'aberto' ? 'alt' : ''}" type="button" data-status="${esc(m.missao)}" data-para="${m.status === 'aberto' ? 'rascunho' : 'aberto'}">${m.status === 'aberto' ? 'Fechar' : 'Abrir'}</button>
        <button class="btn alt" type="button" data-excluir="${esc(m.missao)}">Excluir</button>
      </td></tr>`).join('')}</tbody></table></div>` : '<p class="vazio">Nenhum caso ainda. Cole o JSON acima e clique em Importar.</p>';
}

/** Trilha Base · Detective Academy: uma linha por missão, em ordem (a 1ª é o tutorial). */
function desenharTrilha() {
  const ms = missoes(true).sort((a, b) => a.ordem - b.ordem);
  const SIT = { aberto: 'Aberto', rascunho: 'Rascunho', misto: 'Misto' };
  $('trilha').innerHTML = ms.length ? `<div class="table-wrap"><table class="tabela-prof">
    <thead><tr><th>#</th><th>Missão</th><th>Tema</th><th>Situação</th><th>Alunos</th><th></th></tr></thead>
    <tbody>${ms.map((m) => `<tr>
      <td><b>${m.ordem}</b></td>
      <td><b>${esc(m.titulo)}</b><div class="pt">${m.versoes.map((v) => (v.degrau ? `<span class="estrelas">${estrelas(v.degrau)}</span> ` : 'tutorial · ') + v.travas + ' cadeados').join(' · ')}</div></td>
      <td class="pt">${esc(m.tema)}</td>
      <td><span class="situacao ${m.status === 'aberto' ? 'aberto' : ''}">${SIT[m.status]}</span></td>
      <td>${m.concluiram} / ${m.jogaram} concluíram</td>
      <td class="acoes">
        <a class="btn" href="./resultados.html?caso=${encodeURIComponent(m.versoes[0].id)}">Resultados</a>
        ${m.versoes.map((v) => `<a class="btn alt" href="./caso.html?caso=${encodeURIComponent(v.id)}" title="Testar${v.degrau ? ' o degrau ' + v.degrau : ' o tutorial'}">▶ ${v.degrau ? '★'.repeat(v.degrau) : 'Tutorial'}</a>`).join('')}
        <button class="btn ${m.status === 'aberto' ? 'alt' : ''}" type="button" data-status="${esc(m.missao)}" data-para="${m.status === 'aberto' ? 'rascunho' : 'aberto'}">${m.status === 'aberto' ? 'Fechar' : 'Abrir'}</button>
      </td></tr>`).join('')}</tbody></table></div>` : '<p class="vazio">A trilha ainda não foi carregada. Clique em "Carregar Trilha Base".</p>';
  const aberta = ms.length && ms.every((m) => m.status === 'aberto');
  $('trilha-abrir').hidden = !ms.length;
  $('trilha-abrir').dataset.para = aberta ? 'rascunho' : 'aberto';
  $('trilha-abrir').textContent = aberta ? 'Fechar a trilha inteira' : 'Abrir a trilha inteira';
  $('trilha-abrir').className = 'btn' + (aberta ? ' alt' : '');
}

async function acao(botao, fn, idAviso) {
  botao.disabled = true;
  try { await fn(); } catch (e) { aviso(e.message, true, idAviso); } finally { botao.disabled = false; }
}

// ---------- Aba Alunos ----------
const semAcento = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function desenharAlunos() {
  const turmas = [...new Set(alunos.map((a) => a.turma).concat(turmasTodas))].sort();
  if (turmaVista && !turmas.includes(turmaVista)) turmaVista = '';
  const b = semAcento(busca.trim());
  const vistos = alunos.filter((a) => (!turmaVista || a.turma === turmaVista) && (!b || semAcento(a.nome + ' ' + a.email).includes(b)));
  $('filtro-turma').innerHTML = `<option value="">Todas as turmas (${alunos.length})</option>` +
    turmas.map((t) => `<option value="${esc(t)}"${t === turmaVista ? ' selected' : ''}>${esc(t)} (${alunos.filter((a) => a.turma === t).length})</option>`).join('');
  $('lista-alunos').innerHTML = vistos.length ? `<div class="table-wrap"><table class="tabela-prof">
    <thead><tr><th>Turma</th><th>Nome</th><th>E-mail</th><th>Média</th><th>Nível</th><th></th></tr></thead>
    <tbody>${vistos.map((a) => `<tr><td>${esc(a.turma)}</td><td>${esc(a.nome)}</td><td class="pt">${esc(a.email)}</td>
      <td>${a.media === null ? '—' : String(a.media).replace('.', ',') + '%'}<div class="pt">${a.avaliacoes ? a.avaliacoes + (a.avaliacoes === 1 ? ' avaliação' : ' avaliações') : ''}</div></td>
      <td>${a.nivel ? `<span class="nivel n${['Iniciante', 'Básico', 'Intermediário', 'Avançado'].indexOf(a.nivel)}">${esc(a.nivel)}</span>` : ''}</td>
      <td class="acoes"><button class="btn alt" type="button" data-editar-aluno="${esc(a.email)}">Editar</button><button class="btn alt" type="button" data-excluir-aluno="${esc(a.email)}">Saída</button></td></tr>`).join('')}</tbody></table></div>`
    : `<p class="vazio">${alunos.length ? 'Nenhum aluno encontrado.' : 'Nenhum aluno ainda. Cole a lista abaixo ou clique em "+ Adicionar aluno".'}</p>`;
  desenharFormAluno();
  if (faixas) {
    $('faixa-b').value = faixas.faixaBasico;
    $('faixa-i').value = faixas.faixaIntermediario;
    $('faixa-a').value = faixas.faixaAvancado;
  }
}

/** Formulário de adicionar (editando = '') ou editar um aluno: nome, e-mail e turma. */
function desenharFormAluno() {
  const f = $('form-aluno');
  if (editando === null) { f.hidden = true; return; }
  const a = alunos.find((x) => x.email === editando) || { nome: '', email: '', turma: turmaVista || '' };
  f.hidden = false;
  f.innerHTML = `<h3 class="sub">${editando ? 'Editar aluno' : '+ Adicionar aluno'}</h3>
    <p class="linha-turma"><input class="filtro" id="fa-nome" placeholder="Nome completo" value="${esc(a.nome)}" style="flex:1;min-width:200px">
      <input class="filtro" id="fa-email" placeholder="e-mail da escola" value="${esc(a.email)}" style="flex:1;min-width:220px">
      <select class="filtro" id="fa-turma"><option value="">Turma…</option>${[...new Set(turmasTodas.concat(alunos.map((x) => x.turma)))].sort().map((t) => `<option${t === a.turma ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>
      <button class="btn" type="button" id="fa-salvar">Salvar</button><button class="btn alt" type="button" id="fa-cancelar">Cancelar</button></p>
    ${editando ? '<p class="pt">Se mudar o e-mail, todo o histórico (notas, entregas, jogadas, grupos) vai para o e-mail novo. Trocar a turma leva as notas junto.</p>' : ''}`;
}

function receberAlunos(r) {
  alunos = r.alunos;
  faixas = r.faixas;
  if (r.turmas) turmasTodas = r.turmas;
  alunosEmCache = true;
  desenharAlunos();
}

async function abrirAlunos() {
  if (alunosEmCache || abrirAlunos.carregando) {
    if (alunosEmCache) desenharAlunos();
    return;
  }
  abrirAlunos.carregando = true;
  if (!equipe) { abrirVirada(); abrirMigracao(); }
  try { receberAlunos(await chamar('profListarAlunos')); } catch (e) {
    $('lista-alunos').innerHTML = `<p class="aviso-pagina erro">${esc(e.message)}</p>`;
  } finally {
    abrirAlunos.carregando = false;
  }
}

const ABAS = [['turmas', 'Turmas'], ['alunos', 'Alunos'], ['questionarios', 'Questionários'], ['grupos', 'Grupos'], ['diarias', 'Entregas diárias'],
  ['jogos', 'Jogos'], ['habilidades', 'Habilidades'], ['relatorios', 'Relatórios'], ['reljogos', 'Relatórios de jogos'], ['alunoteste', 'Aluno teste'], ['config', 'Configurações']];
/** Abas que a equipe diretiva vê (igual ao app antigo). */
const ABAS_EQUIPE = ['turmas', 'alunos', 'questionarios', 'diarias', 'relatorios'];
let equipe = false;

/** "so" = filtro da aba Questionários ('tdas' quando o endereço é #tdas). */
function mostrarAba(qual, so) {
  if (equipe && !ABAS_EQUIPE.includes(qual)) qual = 'turmas';
  document.querySelectorAll('[data-aba]').forEach((b) => b.classList.toggle('ativa', b.dataset.aba === qual));
  ABAS.forEach(([k]) => { $('aba-' + k).hidden = qual !== k; });
  history.replaceState(null, '', qual === 'turmas' ? location.pathname : '#' + qual);
  if (qual === 'turmas') abrirTurmas();
  if (qual === 'alunos') abrirAlunos();
  if (qual === 'questionarios') abrirQuestionarios(so);
  if (qual === 'diarias') abrirDiarias();
  if (qual === 'grupos') abrirGrupos();
  if (qual === 'jogos') abrirJogos();
  if (qual === 'habilidades') abrirHabilidades();
  if (qual === 'relatorios') abrirRelatorios();
  if (qual === 'reljogos') abrirRelJogos();
  if (qual === 'config') abrirConfig();
  if (qual === 'alunoteste') abrirAlunoTeste();
}

async function abrirJogos() {
  if (abrirJogos.carregando || abrirJogos.feito) return;
  abrirJogos.carregando = true;
  try {
    casos = await chamar('profListarCasos');
    desenharLista();
    desenharTrilha();
    montarCiclos($('ciclos-area'), () => casos);
    if (!equipe) montarGerador($('gerador-area'), (lista) => { casos = lista; desenharLista(); desenharTrilha(); });

    $('importar').onclick = () => acao($('importar'), async () => {
      const texto = $('json').value.trim();
      if (!texto) { aviso('Cole o JSON primeiro.', true); return; }
      const r = await chamar('profImportarCasos', texto);
      casos = r.casos;
      desenharLista();
      desenharTrilha();
      $('json').value = '';
      aviso(r.importados === 1 ? '✅ 1 caso importado (fica como rascunho até você abrir).' : `✅ ${r.importados} casos importados (ficam como rascunho até você abrir).`);
    });

    $('carregar-ano').onclick = () => acao($('carregar-ano'), async () => {
      aviso('Carregando os casos do ano… pode levar alguns segundos.', false, 'aviso-ano');
      const r = await chamar('profCarregarCasosAno');
      casos = r.casos;
      desenharLista();
      aviso(`✅ ${r.missoes} casos do ano carregados (${r.importados} versões) e ${r.exercicios} exercícios curtos no banco das habilidades. Os novos ficam em Rascunho: teste com ▶ e clique em Abrir.`, false, 'aviso-ano');
    }, 'aviso-ano');
    $('trilha-carregar').onclick = () => acao($('trilha-carregar'), async () => {
      const r = await chamar('profCarregarTrilhaBase');
      casos = r.casos;
      desenharTrilha();
      aviso('✅ Trilha Base carregada (9 missões). As novas ficam em Rascunho: clique em "Abrir a trilha inteira" para liberar aos alunos.', false, 'aviso-trilha');
    }, 'aviso-trilha');
    $('trilha-abrir').onclick = () => acao($('trilha-abrir'), async () => {
      const para = $('trilha-abrir').dataset.para;
      casos = await chamar('profStatusTrilha', para);
      desenharTrilha();
      aviso(para === 'aberto' ? '✅ Trilha Base aberta para todas as turmas.' : 'Trilha Base fechada (os alunos não a veem mais).', false, 'aviso-trilha');
    }, 'aviso-trilha');
    $('trilha').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-status]');
      if (b) acao(b, async () => { casos = await chamar('profStatusMissao', b.dataset.status, b.dataset.para); desenharTrilha(); aviso('', false, 'aviso-trilha'); }, 'aviso-trilha');
    });

    $('lista').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.status) acao(b, async () => { casos = await chamar('profStatusMissao', b.dataset.status, b.dataset.para); desenharLista(); aviso(''); });
      if (b.dataset.excluir) {
        const m = missoes().find((x) => x.missao === b.dataset.excluir);
        const n = m ? m.versoes.length : 1;
        if (!confirm(`Excluir o caso "${m ? m.titulo : b.dataset.excluir}"${n > 1 ? ` (as ${n} versões)` : ''}? As jogadas dos alunos continuam guardadas.`)) return;
        acao(b, async () => { casos = await chamar('profExcluirMissao', b.dataset.excluir); desenharLista(); aviso('Caso excluído.'); });
      }
    });
    abrirJogos.feito = true;
  } catch (e) {
    $('lista').innerHTML = `<p class="aviso-pagina erro">${esc(e.message)}</p>`;
    $('trilha').innerHTML = '';
    $('trilha-carregar').hidden = true;
  } finally {
    abrirJogos.carregando = false;
  }
}

(async () => {
  sairDosTestes(); // o painel nunca fica como Aluno Teste
  const u = await exigirLogin();
  let acesso;
  try { acesso = await chamar('profAcesso'); } catch (e) {
    mostrarConta(u, ' · <a href="./">Missões</a>');
    $('conteudo').innerHTML = `<div class="panel caixa"><h2>Acesso não autorizado</h2><p>${esc(e.message)}</p></div>`;
    return;
  }
  equipe = acesso.equipe;
  mostrarConta(u, '');
  $('conteudo').innerHTML = `
    <nav class="abas-prof">${ABAS.map(([k, t]) => `<button type="button" data-aba="${k}"${k === 'turmas' ? ' class="ativa"' : ''}>${t}</button>`).join('')}</nav>
    <div id="aba-turmas"></div>
    <div id="aba-questionarios" hidden></div>
    <div id="aba-diarias" hidden></div>
    <div id="aba-grupos" hidden></div>
    <div id="aba-habilidades" hidden></div>
    <div id="aba-relatorios" hidden></div>
    <div id="aba-reljogos" hidden></div>
    <div id="aba-alunoteste" hidden></div>
    <div id="aba-config" hidden></div>
    <div id="aba-alunos" hidden>
    <div class="panel caixa"><div class="linha-turma"><h2 style="margin:0">Alunos</h2><span class="espaco"></span><button class="btn" type="button" id="novo-aluno">+ Adicionar aluno</button></div>
      <p class="linha-turma"><select id="filtro-turma" class="filtro"></select><input class="filtro" type="search" id="busca-aluno" placeholder="Buscar por nome ou e-mail" style="flex:1;min-width:200px"></p>
      <div id="form-aluno" class="form-aluno" hidden></div>
      <div class="aviso-pagina" id="aviso-lista-alunos" aria-live="polite"></div>
      <div id="lista-alunos"><div class="carregando">Carregando…</div></div></div>
    <div class="panel caixa so-prof">
      <h2>Importar alunos</h2>
      <p>Cole a lista com <b>nome, e-mail e turma</b>, um aluno por linha. Pode copiar as colunas da planilha do app atual. As colunas podem vir em qualquer ordem, e a turma pode ser escrita como 6ºA, 6A ou 6º A.</p>
      <p>Quem já está na lista tem o nome e a turma atualizados. Ninguém é apagado. Quem não estiver na lista também pode se cadastrar sozinho pelo link da aba Turmas (enquanto o cadastro estiver aberto).</p>
      <textarea class="json" id="lista-colada" spellcheck="false" placeholder="Ana Maria da Silva&#9;ana.silva@edu.joinville.sc.gov.br&#9;7ºA"></textarea>
      <p><button class="btn" type="button" id="importar-alunos">Importar lista</button></p>
      <div class="aviso-pagina" id="aviso-alunos" aria-live="polite"></div>
    </div>
    <div class="panel caixa so-prof"><h2>Níveis</h2>
      <p>O nível vem da média de todos os questionários respondidos (diagnóstico e mensais). Média mínima (%) para cada nível; abaixo do Básico é Iniciante.</p>
      <p class="linha-turma"><label>Básico <input class="filtro num" type="number" id="faixa-b" min="1" max="100"></label>
        <label>Intermediário <input class="filtro num" type="number" id="faixa-i" min="1" max="100"></label>
        <label>Avançado <input class="filtro num" type="number" id="faixa-a" min="1" max="100"></label>
        <button class="btn alt" type="button" id="salvar-faixas">Salvar faixas</button></p>
      <div class="aviso-pagina" id="aviso-faixas" aria-live="polite"></div></div>
    <div id="migracao-area"></div>
    <div id="virada-area"></div>
    </div>
    <div id="aba-jogos" hidden>
    <div class="panel caixa so-prof"><h2>📦 Casos prontos do ano</h2>
      <p class="linha-turma"><button class="btn" type="button" id="carregar-ano">Carregar casos do ano</button>
        <span class="pt" style="flex:1;min-width:240px">Os casos prontos do app antigo (6º ao 9º, março a novembro, ★/★★/★★★) e os exercícios curtos do Meu reforço. Os novos entram em Rascunho; os que já existem mantêm a situação. A lista fica no quadro "Jogos (casos)", mais abaixo.</span></p>
      <p class="aviso-pagina" id="aviso-ano" aria-live="polite"></p></div>
    <div id="ciclos-area"></div>
    <div id="gerador-area"></div>
    <div class="panel caixa">
      <h2>Importar jogos (casos)</h2>
      <p>Cole o JSON de um ou mais casos (o mesmo formato do app atual). Caso com o mesmo <b>id</b> é substituído e mantém a situação.</p>
      <textarea class="json" id="json" spellcheck="false" placeholder='{ "id": "...", "serie": "7º", "mes": "2027-02", "titulo": "...", "evidencias": [], "travas": [ ... ] }'></textarea>
      <p><button class="btn" type="button" id="importar">Importar</button></p>
      <p class="aviso-pagina" id="aviso" aria-live="polite"></p>
    </div>
    <div class="panel caixa"><h2>Jogos (casos)</h2>
      <div id="lista"><div class="carregando">Carregando…</div></div></div>
    <div class="panel caixa"><h2>🎓 Trilha Base · Detective Academy</h2>
      <p>Reposição de aprendizagem, igual para o 6º ao 9º ano. <b>Não vale nota.</b> As missões abrem em sequência (a 1ª é o tutorial):
        cada uma libera a seguinte. O degrau de cada aluno é o mesmo dos casos do ano: começa pelo nível (Iniciante ou sem nível = ★, Básico/Intermediário = ★★, Avançado = ★★★),
        <b>sobe</b> com 80+ pontos em 2 missões seguidas e <b>desce</b> abaixo de 40.</p>
      <p><button class="btn" type="button" id="trilha-carregar">Carregar Trilha Base</button> <button class="btn" type="button" id="trilha-abrir" hidden>Abrir a trilha inteira</button></p>
      <p class="aviso-pagina" id="aviso-trilha" aria-live="polite"></p>
      <div id="trilha"><div class="carregando">Carregando…</div></div></div>
    </div>`;

  montarTurmas($('aba-turmas'), () => { alunosEmCache = false; });
  montarQuestionarios($('aba-questionarios'));
  montarDiarias($('aba-diarias'));
  montarGrupos($('aba-grupos'));
  montarHabilidades($('aba-habilidades'));
  montarRelatorios($('aba-relatorios'));
  montarRelJogos($('aba-reljogos'));
  montarConfig($('aba-config'));
  montarAlunoTeste($('aba-alunoteste'));
  montarVirada($('virada-area'), () => { alunosEmCache = false; abrirAlunos(); });
  montarMigracao($('migracao-area'), () => { alunosEmCache = false; abrirAlunos(); });
  document.querySelectorAll('[data-aba]').forEach((b) => { b.onclick = () => mostrarAba(b.dataset.aba); });
  const h = location.hash.slice(1);
  if (h === 'tdas') mostrarAba('questionarios', 'tdas');
  else if (h === 'casos') mostrarAba('jogos');
  else mostrarAba(ABAS.some(([k]) => k === h) ? h : 'turmas');

  $('salvar-faixas').onclick = () => acao($('salvar-faixas'), async () => {
    await chamar('profSalvarFaixas', { faixaBasico: $('faixa-b').value, faixaIntermediario: $('faixa-i').value, faixaAvancado: $('faixa-a').value });
    receberAlunos(await chamar('profListarAlunos'));
    aviso('✅ Faixas salvas e níveis recalculados.', false, 'aviso-faixas');
  }, 'aviso-faixas');

  $('filtro-turma').onchange = () => { turmaVista = $('filtro-turma').value; desenharAlunos(); };
  $('busca-aluno').oninput = () => { busca = $('busca-aluno').value; desenharAlunos(); };
  $('novo-aluno').onclick = () => { editando = ''; desenharFormAluno(); $('fa-nome').focus(); };
  $('form-aluno').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'fa-cancelar') { editando = null; desenharFormAluno(); aviso('', false, 'aviso-lista-alunos'); return; }
    if (b.id !== 'fa-salvar') return;
    const antes = editando;
    const novoEmail = $('fa-email').value.trim().toLowerCase();
    if (antes && novoEmail !== antes && !confirm(`Mudar o e-mail de ${antes} para ${novoEmail}? Todo o histórico do aluno vai para o e-mail novo.`)) return;
    acao(b, async () => {
      receberAlunos(await chamar('profSalvarAluno', { emailOriginal: antes, email: $('fa-email').value, nome: $('fa-nome').value, turma: $('fa-turma').value }));
      editando = null;
      desenharFormAluno();
      aviso(antes ? '✅ Aluno atualizado.' : '✅ Aluno adicionado.', false, 'aviso-lista-alunos');
    }, 'aviso-lista-alunos');
  });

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
    const ed = e.target.closest('button[data-editar-aluno]');
    if (ed) { editando = ed.dataset.editarAluno; desenharFormAluno(); $('form-aluno').scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    const b = e.target.closest('button[data-excluir-aluno]');
    if (!b) return;
    const a = alunos.find((x) => x.email === b.dataset.excluirAluno);
    if (!confirm(`Dar saída de ${a ? a.nome : b.dataset.excluirAluno} (transferido/desistente)?\n\nEle sai da lista, das médias e dos relatórios e não entra mais no app. As notas e entregas ficam guardadas e voltam se ele for cadastrado de novo.`)) return;
    acao(b, async () => { receberAlunos(await chamar('profExcluirAluno', b.dataset.excluirAluno)); aviso('Saída registrada.', false, 'aviso-lista-alunos'); }, 'aviso-lista-alunos');
  });

})();
