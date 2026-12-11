/**
 * Aba Turmas (a 1ª do painel, como no app antigo): link para os alunos + cadastro aberto/fechado, cartões por série
 * com o nº de alunos e os níveis, e a turma escolhida com entrada, troca de turma e saída de alunos;
 * criar, renomear (mesma série) e excluir turma vazia.
 */
import { $, esc } from './comum.js';
import { chamar } from './servidor.js';

const CORES_NIVEL = { Iniciante: '#ff8787', Básico: '#ffd43b', Intermediário: '#74c0fc', Avançado: '#69db7c' };
let dados = null;          // profTurmas
let escolhida = '';
let mudou = () => {};      // avisa a aba Alunos que precisa reler

function aviso(texto, ehErro, id) {
  const el = $(id || 'aviso-turmas');
  el.className = 'aviso-pagina' + (ehErro ? ' erro' : '');
  el.textContent = texto;
}

async function acao(b, fn, idAviso) {
  b.disabled = true;
  try { await fn(); } catch (e) { aviso(e.message, true, idAviso); } finally { b.disabled = false; }
}

function desenharCadastro(aberto) {
  $('situacao-cadastro').innerHTML = aberto ? '<b class="situacao aberto">Cadastro aberto</b>: alunos novos podem se cadastrar pelo link.'
    : '<b class="erro-texto">Cadastro fechado</b>: só entra quem já está na lista.';
  $('mudar-cadastro').hidden = false;
  $('mudar-cadastro').textContent = aberto ? 'Fechar cadastro' : 'Abrir cadastro';
  $('mudar-cadastro').dataset.para = aberto ? '' : '1';
}

function barra(t) {
  const total = t.total;
  if (!total) return '<div class="tm-barra vazia"></div>';
  return `<div class="tm-barra" title="${dados.niveis.map((n) => n + ': ' + t.niveis[n]).join(' · ')} · sem nível: ${t.semNivel}">${dados.niveis
    .filter((n) => t.niveis[n]).map((n) => `<span style="width:${(t.niveis[n] / total) * 100}%;background:${CORES_NIVEL[n]}"></span>`).join('')}</div>`;
}

function desenhar() {
  desenharCadastro(dados.cadastroAberto);
  $('total-alunos').textContent = `${dados.totalAlunos} alunos · ${dados.turmas.length} turmas`;
  if (escolhida && !dados.turmas.some((t) => t.turma === escolhida)) escolhida = '';
  const series = [...new Set(dados.turmas.map((t) => t.serie))];
  $('tm-series').innerHTML = series.length ? `<p class="rel-legenda">${dados.niveis.map((n) => `<span><i style="background:${CORES_NIVEL[n]}"></i>${n}</span>`).join('')}</p>` +
    series.map((s) => `<h3 class="sub">${esc(s)} ano</h3><div class="tm-grade">${dados.turmas.filter((t) => t.serie === s).map((t) => `
      <button type="button" class="tm-cartao${t.turma === escolhida ? ' ativa' : ''}" data-turma="${esc(t.turma)}">
        <span class="tm-nome">${esc(t.turma)}</span><span class="tm-num">${t.total} <small>aluno${t.total === 1 ? '' : 's'}</small></span>${barra(t)}</button>`).join('')}</div>`).join('')
    : '<p class="vazio">Nenhuma turma ainda. Crie acima ou importe a lista na aba Alunos.</p>';
  desenharTurma();
}

function desenharTurma() {
  const area = $('tm-turma');
  if (!escolhida) { area.hidden = true; return; }
  area.hidden = false;
  const t = dados.turmas.find((x) => x.turma === escolhida);
  const alunos = dados.alunos.filter((a) => a.turma === escolhida);
  const outras = dados.turmas.map((x) => x.turma);
  const serie = String(escolhida).match(/[6-9]/)?.[0] || '';
  const teste = (dados.testes || []).find((x) => x.serie === serie + 'º');
  const atividadesTeste = teste ? teste.atividades.map((a) => {
    const pagina = a.tipo === 'tda' ? 'tda-resultados.html' : 'quest-resultados.html';
    const situacao = a.situacao === 'corrigida' ? `Corrigida${a.nota != null ? ` · ${String(a.nota).replace('.', ',')}%` : ''}`
      : a.situacao === 'entregue' ? 'Entregue'
      : a.situacao === 'rascunho' ? 'Rascunho'
      : a.situacao === 'respondida' ? `Respondida${a.nota != null ? ` · ${String(a.nota).replace('.', ',')}%` : ''}` : '';
    return `<tr><td>${esc(a.titulo)}</td><td class="pt">${a.tipo === 'tda' ? 'TDA' : 'Questionário'}${a.mes ? ' · ' + esc(a.mes) : ''}</td><td>${esc(situacao)}</td>
      <td class="acoes"><a class="btn alt" href="./${pagina}?id=${encodeURIComponent(a.id)}&turma=${encodeURIComponent(teste.turma)}">Ver resultado</a></td></tr>`;
  }).join('') : '';
  area.innerHTML = `<div class="linha-turma"><h2 style="margin:0">Turma ${esc(escolhida)}</h2><span class="pt">${t.total} aluno${t.total === 1 ? '' : 's'}</span><span class="espaco"></span>
      <button class="btn alt" type="button" id="tm-renomear">Renomear</button>
      <button class="btn alt" type="button" id="tm-excluir" ${t.total ? 'disabled title="Só turma sem alunos"' : ''}>Excluir turma</button></div>
    <div id="tm-renomear-form" class="linha-turma so-prof" hidden><label>Novo nome <input class="filtro" id="tm-novo-nome" placeholder="${esc(escolhida.slice(0, 2))}D" style="width:90px"></label>
      <button class="btn" type="button" id="tm-renomear-ok">Renomear</button><span class="pt">Notas, entregas, diárias, ciclos e grupos acompanham. A série continua a mesma.</span></div>
    <p class="aviso-pagina" id="aviso-turma" aria-live="polite"></p>
    ${alunos.length ? `<div class="table-wrap"><table class="tabela-prof"><thead><tr><th>Nome</th><th>E-mail</th><th>Nível</th><th>Turma</th><th></th></tr></thead><tbody>
      ${alunos.map((a) => `<tr><td>${esc(a.nome)}</td><td class="pt">${esc(a.email)}</td>
        <td>${a.nivel ? `<span class="nivel n${dados.niveis.indexOf(a.nivel)}">${esc(a.nivel)}</span>` : ''}</td>
        <td><select class="filtro" data-trocar="${esc(a.email)}" title="Trocar de turma">${outras.map((x) => `<option${x === escolhida ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></td>
        <td class="acoes"><button class="btn alt" type="button" data-saida="${esc(a.email)}">Saída</button></td></tr>`).join('')}</tbody></table></div>`
    : '<p class="vazio">Nenhum aluno nesta turma.</p>'}
    <div class="so-prof"><h3 class="sub">+ Entrada de aluno</h3>
    <p class="linha-turma"><input class="filtro" id="tm-add-nome" placeholder="Nome completo" style="flex:1;min-width:200px">
      <input class="filtro" id="tm-add-email" placeholder="e-mail da escola" style="flex:1;min-width:220px">
      <button class="btn" type="button" id="tm-add">Adicionar à ${esc(escolhida)}</button></p></div>`;
  if (teste) {
    area.innerHTML += `<div class="panel caixa" style="margin-top:12px"><div class="linha-turma"><h3 style="margin:0">🧪 ${esc(teste.nome)}</h3><span class="chip-ia">não conta como aluno real</span><span class="espaco"></span>
      <a class="btn alt" href="./?como=${encodeURIComponent(serie)}" target="_blank" rel="noopener">Entrar como teste ↗</a></div>
      ${atividadesTeste ? `<div class="table-wrap"><table class="tabela-prof"><thead><tr><th>Atividade</th><th>Tipo</th><th>Situação</th><th></th></tr></thead><tbody>${atividadesTeste}</tbody></table></div>`
        : '<p class="vazio">Este Aluno Teste ainda não respondeu nem entregou atividades nesta série.</p>'}</div>`;
  }
}

/** Reutiliza os dados durante a sessão; uma nova carga acontece ao recarregar a página. */
export async function abrirTurmas() {
  if (dados) { desenhar(); return; }
  try {
    dados = await chamar('profTurmas');
    desenhar();
  } catch (e) { $('tm-series').innerHTML = `<p class="aviso-pagina erro">${esc(e.message)}</p>`; }
}

async function recarregar() { dados = await chamar('profTurmas'); desenhar(); mudou(); }

export function montarTurmas(el, aoMudar) {
  if (aoMudar) mudou = aoMudar;
  el.innerHTML = `<div class="panel caixa">
      <h2>Link para os alunos</h2>
      <p class="pt">Envie este link às turmas. No primeiro acesso, cada aluno informa nome e turma; o e-mail da escola é registrado automaticamente.</p>
      <div class="link-box"><code id="link-alunos"></code><button class="btn alt" type="button" id="copiar-link">Copiar</button></div>
      <p class="linha-turma"><span id="situacao-cadastro"></span><button class="btn alt" type="button" id="mudar-cadastro" hidden></button></p>
      <div class="aviso-pagina" id="aviso-link" aria-live="polite"></div>
    </div>
    <div class="panel caixa">
      <div class="linha-turma"><h2 style="margin:0">Turmas</h2><span class="espaco"></span><span class="pt" id="total-alunos"></span></div>
      <p class="linha-turma so-prof"><input class="filtro" id="tm-nova" placeholder="ex.: 6ºD" style="width:100px"><button class="btn alt" type="button" id="tm-criar">+ Nova turma</button></p>
      <p class="aviso-pagina" id="aviso-turmas" aria-live="polite"></p>
      <div id="tm-series"><div class="carregando">Carregando…</div></div>
    </div>
    <div class="panel caixa" id="tm-turma" hidden></div>`;

  $('link-alunos').textContent = location.origin + '/';
  $('copiar-link').onclick = async () => {
    try { await navigator.clipboard.writeText($('link-alunos').textContent); aviso('✅ Link copiado.', false, 'aviso-link'); } catch (e) { aviso('Não deu para copiar. Selecione o link e copie.', true, 'aviso-link'); }
  };
  $('mudar-cadastro').onclick = () => acao($('mudar-cadastro'), async () => {
    const r = await chamar('profCadastroAberto', !!$('mudar-cadastro').dataset.para);
    dados.cadastroAberto = r.cadastroAberto;
    desenharCadastro(r.cadastroAberto);
    aviso(r.cadastroAberto ? '✅ Cadastro aberto.' : 'Cadastro fechado.', false, 'aviso-link');
  }, 'aviso-link');
  $('tm-criar').onclick = () => acao($('tm-criar'), async () => {
    dados = await chamar('profCriarTurma', $('tm-nova').value);
    $('tm-nova').value = '';
    desenhar();
    mudou();
    aviso('✅ Turma criada. Ela já aparece no cadastro pelo link.');
  });

  $('tm-series').addEventListener('click', (ev) => {
    const c = ev.target.closest('[data-turma]');
    if (!c) return;
    escolhida = escolhida === c.dataset.turma ? '' : c.dataset.turma;
    desenhar();
    if (escolhida) $('tm-turma').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  const area = $('tm-turma');
  area.addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.id === 'tm-renomear') { $('tm-renomear-form').hidden = !$('tm-renomear-form').hidden; return; }
    if (b.id === 'tm-renomear-ok') {
      const nova = $('tm-novo-nome').value;
      if (!confirm(`Renomear a turma ${escolhida} para ${nova}? Tudo da turma acompanha (notas, entregas, diárias, ciclos e grupos).`)) return;
      acao(b, async () => {
        dados = await chamar('profRenomearTurma', escolhida, nova);
        escolhida = (dados.turmas.find((t) => t.turma.toLowerCase().replace(/\W/g, '') === String(nova).toLowerCase().replace(/\W/g, '')) || {}).turma || '';
        desenhar();
        mudou();
        aviso('✅ Turma renomeada.');
      }, 'aviso-turma');
      return;
    }
    if (b.id === 'tm-excluir') {
      if (!confirm(`Excluir a turma ${escolhida}? Ela está vazia.`)) return;
      acao(b, async () => { dados = await chamar('profExcluirTurma', escolhida); escolhida = ''; desenhar(); mudou(); aviso('Turma excluída.'); }, 'aviso-turma');
      return;
    }
    if (b.id === 'tm-add') {
      acao(b, async () => {
        await chamar('profSalvarAluno', { email: $('tm-add-email').value, nome: $('tm-add-nome').value, turma: escolhida });
        await recarregar();
        aviso('✅ Aluno adicionado.', false, 'aviso-turma');
      }, 'aviso-turma');
      return;
    }
    if (b.dataset.saida) {
      const a = dados.alunos.find((x) => x.email === b.dataset.saida);
      if (!confirm(`Dar saída de ${a ? a.nome : b.dataset.saida} (transferido/desistente)?\n\nEle sai da lista, das médias e dos relatórios e não entra mais no app. As notas e entregas ficam guardadas e voltam se ele for cadastrado de novo.`)) return;
      acao(b, async () => { await chamar('profExcluirAluno', b.dataset.saida); await recarregar(); aviso('Saída registrada.', false, 'aviso-turma'); }, 'aviso-turma');
    }
  });
  area.addEventListener('change', (ev) => {
    const s = ev.target.closest('[data-trocar]');
    if (!s) return;
    const a = dados.alunos.find((x) => x.email === s.dataset.trocar);
    const para = s.value;
    if (!confirm(`Trocar ${a ? a.nome : ''} da ${escolhida} para a ${para}? As notas e jogadas vão junto.`)) { s.value = escolhida; return; }
    s.disabled = true;
    chamar('profTrocarTurma', s.dataset.trocar, para).then((r) => { dados = r; desenhar(); mudou(); aviso(`✅ ${a ? a.nome : 'Aluno'} agora está na ${para}.`, false, 'aviso-turma'); })
      .catch((e) => { s.disabled = false; s.value = escolhida; aviso(e.message, true, 'aviso-turma'); });
  });
}
