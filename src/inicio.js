/** Página inicial do aluno: login e lista dos casos abertos, por série. */
import { $, esc, destinoVolta, exigirLogin, mostrarConta } from './comum.js';
import { chamar } from './servidor.js';

const SAGAS = { '6º': 'LOST & FOUND AGENCY', '7º': 'TIME DETECTIVES', '8º': 'FUTURE LAB 2050', '9º': 'FACT CHECKERS HQ', todas: 'DETECTIVE ACADEMY' };

function selo(c) {
  if (c.situacao === 'concluido') return `<span class="selo-missao feito">✓ ${c.pontos} / 100</span>`;
  if (c.situacao === 'andamento') return '<span class="selo-missao andando">▶ Em andamento</span>';
  return '<span class="selo-missao">NEW</span>';
}

const TIPO_Q = { diagnostico: 'Diagnóstico', mensal: 'Questionário mensal' };

const SELO_TDA = {
  pendente: (t) => (t.aberta ? '<span class="selo-missao andando">TDA · aberta</span>' : '<span class="selo-missao">TDA · abre na aula</span>'),
  enviada: () => '<span class="selo-missao">TDA · enviada ✓</span>',
  corrigida: (t) => (t.recuperacao && t.recuperacao.liberada ? '<span class="selo-missao andando">🔁 Recuperação</span>'
    : t.reescrita && t.reescrita.aberta ? '<span class="selo-missao andando">✍️ Reescrita</span>'
    : `<span class="selo-missao feito">TDA · ${String(t.nota).replace('.', ',')}%</span>`),
};

/** TDAs: abertas (para fazer), aguardando a aula, enviadas e corrigidas. */
function blocoTdas(ts) {
  if (!ts || !ts.length) return '';
  return `<h2 class="serie-titulo">✍️ TDAs</h2><div class="lista-ativ">${ts.map((t) => `
    <a class="panel ativ tda${t.cor ? ' cor-' + esc(t.cor) : ''}" href="./tda.html?id=${encodeURIComponent(t.id)}">
      ${SELO_TDA[t.situacao](t)}<b>${esc(t.titulo)}</b>
      <span class="info">${t.recuperacao && t.recuperacao.liberada ? '🔁 Recuperação liberada até ' + esc(t.recuperacao.ate)
        : t.reescrita && t.reescrita.aberta ? '✍️ Reescrita aberta' + (t.reescrita.ate ? ' até ' + esc(t.reescrita.ate) : '') + (t.reescrita.enviada ? ' · pode atualizar' : '')
        : t.reescrita && t.reescrita.enviada && !t.reescrita.corrigida ? '✍️ Reescrita enviada · aguardando correção'
        : t.situacao === 'corrigida' ? 'Veja a correção' : t.aberta ? (t.ate ? 'aberta até ' + esc(t.ate) : 'aberta') + (t.situacao === 'enviada' ? ' · pode atualizar' : '') : t.situacao === 'enviada' ? 'aguardando correção' : 'o professor abre na aula'}</span></a>`).join('')}</div>`;
}

const EMOJI_COR = { verde: '🟢', amarelo: '🟡', laranja: '🟠', vermelho: '🔴' };
const SIMB_DIARIA = { E: '✅', N: '❌', D: '➖', '': '⏳' };
const num = (x) => String(x).replace('.', ',');

/** Cartão das entregas diárias: cor/bônus do período, barra com as faixas e quanto falta para a próxima cor. */
function cartaoDiarias(d) {
  if (!d || !d.aulas.length) return '';
  const r = d.resumo;
  const p = d.periodo;
  const datas = `${p.inicio.split('-').reverse().join('/')} a ${p.fim.split('-').reverse().join('/')}`;
  const faixa = d.faixas.find((f) => f.cor === r.cor);
  const marcas = d.faixas.filter((f) => f.minimo > 0 && f.minimo < 100).map((f) => `<i style="left:${f.minimo}%" title="${esc(f.rotulo)} ${f.minimo}%"></i>`).join('');
  let dica = '';
  if (r.percentual === null) dica = 'Ainda não há tarefas corrigidas neste período.';
  else if (p.fechado) dica = '🔒 Período fechado. Este é o seu bônus final.';
  else if (r.cor === 'verde') dica = '🌟 Perfeito! Continue entregando todas para manter o Verde.';
  else if (r.proxima) dica = `Entregue as próximas <b>${r.proxima.faltam}</b> ${r.proxima.faltam === 1 ? 'tarefa' : 'tarefas'} seguidas para chegar ao ${EMOJI_COR[r.proxima.cor]} <b>${esc(r.proxima.rotulo)}</b> (+${num(r.proxima.bonus.toFixed(1))}).`;
  return `<div class="panel caixa cartao-diarias">
    <h2>📅 TAREFAS DIÁRIAS · <span class="serie-num">${esc(p.nome)}</span></h2>
    <p class="pt">${datas}${p.fechado ? ' · 🔒 fechado' : ''}</p>
    ${r.percentual === null ? '' : `<p class="bonus-grande"><span class="cor-bonus ${r.cor}">${EMOJI_COR[r.cor]} ${esc(faixa ? faixa.rotulo : r.cor)} · bônus +${num(r.bonus.toFixed(1))}</span></p>
    <div class="barra-bonus"><b class="${r.cor}" style="width:${r.percentual}%"></b>${marcas}</div>
    <p>Você entregou <b>${r.entregues}</b> de <b>${r.total}</b> (${num(r.percentual)}%).</p>`}
    <p class="chips">${d.faixas.map((f) => `<span class="cor-bonus ${f.cor}${f.cor === r.cor ? ' atual' : ''}">${EMOJI_COR[f.cor]} ${f.minimo ? '≥ ' + f.minimo + '%' : 'abaixo'} = +${num(f.bonus.toFixed(1))}</span>`).join('')}</p>
    ${dica ? `<p>${dica}</p>` : ''}
    <details><summary>Ver cada aula</summary><ul class="lista-diarias">${d.aulas.map((a) => `<li>${SIMB_DIARIA[a.status]} <b>${a.data.split('-').reverse().join('/').slice(0, 5)}</b>${a.descricao ? ' · ' + esc(a.descricao) : ''}${a.status === 'D' ? ' <span class="pt">(dispensado)</span>' : a.status === '' ? ' <span class="pt">(ainda não marcado)</span>' : ''}</li>`).join('')}</ul></details>
  </div>`;
}

/** "Meu grupo": só o número e os nomes dos colegas. */
function cartaoGrupo(g) {
  if (!g) return '';
  return `<div class="panel caixa cartao-grupo"><h2>👥 MEU GRUPO · <span class="serie-num">Grupo ${esc(g.numero)}</span></h2>
    <ul class="lista-grupo">${g.colegas.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></div>`;
}

/** Questionários que o aluno ainda precisa responder (aparecem antes das missões). */
function atividades(qs, ts) {
  if (!qs || !qs.length) return blocoTdas(ts);
  return `<h2 class="serie-titulo">📝 TO DO · <span class="serie-num">responda agora</span></h2><div class="lista-ativ">${qs.map((q) => `
    <a class="panel ativ${q.cor ? ' cor-' + esc(q.cor) : ''}" href="./questionario.html?id=${encodeURIComponent(q.id)}">
      <span class="selo-missao andando">${esc(TIPO_Q[q.tipo] || 'Questionário')}</span><b>${esc(q.titulo)}</b>
      <span class="info">${q.total} questões${q.ate ? ' · aberto até ' + esc(q.ate) : ''}</span></a>`).join('')}</div>` + blocoTdas(ts);
}

const estrelasDe = (n) => (n ? `<span class="estrelas" title="Degrau ${n}">${'★'.repeat(n) + '☆'.repeat(3 - n)}</span> · ` : '');
const dataCurta = (iso) => { const [, m, d] = String(iso || '').split('-'); return d ? `${d}/${m}` : ''; };

/** Cartão de um caso (missão) na versão do aluno. */
function cartaoCaso(c, r, extra) {
  return `<a class="panel missao" href="./caso.html?caso=${encodeURIComponent(c.id)}">
        ${selo(c)}<b>${esc(c.titulo)}</b>
        <span class="info">${estrelasDe(c.degrau)}${c.numero ? 'Case ' + esc(c.numero) + ' · ' : ''}${c.travas} locks${r.professor && c.status !== 'aberto' ? ' · <i>rascunho</i>' : ''}${extra || ''}</span>
      </a>`;
}

/** Ciclos abertos da turma: os casos que valem nota, com o prazo e a média parcial. */
function blocoCiclos(cs, r) {
  if (!cs || !cs.length) return '';
  return cs.map((ci) => {
    const completo = ci.missoes.length && ci.missoes.every((c) => c.noPrazo);
    return `<h2 class="serie-titulo">📅 ${esc(ci.titulo)}</h2>
    <div class="ciclo-topo"><span class="${ci.vencido ? 'vencido' : ''}">${ci.vencido ? 'prazo encerrado em ' : 'até '}${dataCurta(ci.prazo)}</span><span>· vale nota</span></div>
    <div class="missoes">${ci.missoes.map((c) => cartaoCaso(c, r, (c.reforco ? ' · 💪 reforço para você' : '') + (c.situacao === 'concluido' && !c.noPrazo ? ' · ⏰ depois do prazo' : ''))).join('')}</div>
    <p class="panel caixa ciclo-media">Média do ciclo: <b>${ci.nota != null ? String(ci.nota).replace('.', ',') + ' pontos' : '—'}</b>
      <span class="pt">· ${completo ? 'ciclo concluído! 🎉' : 'parcial: conclua todos os casos até o prazo (os que faltarem valem 0)'}</span></p>`;
  }).join('');
}

/** Trilha Base (Detective Academy): missões em sequência; cada uma libera a seguinte. Treino, sem nota. */
function blocoTrilha(t) {
  if (!t) return '';
  const pct = Math.round((100 * t.feitas) / Math.max(t.total, 1));
  const rotulo = (m) => (m.missao === 'tutorial' ? 'MISSION 0' : 'MISSION ' + m.ordem);
  return `<h2 class="serie-titulo"><span class="serie-num">🎓 Detective Academy</span> · Trilha Base <span class="pt">· treino, não vale nota</span></h2>
    <div class="trilha-topo"><span>${t.feitas} de ${t.total} missões</span><span class="pt">seu degrau: ${estrelasDe(t.degrau).replace(' · ', '')}</span></div>
    <div class="trilha-barra"><i style="width:${pct}%"></i></div>
    <div class="missoes">${t.missoes.map((m) => (m.bloqueada
    ? `<div class="panel missao bloqueada" aria-disabled="true"><span class="selo-missao">🔒 LOCKED</span><b>${esc(m.titulo)}</b>
        <span class="info">${rotulo(m)} · ${esc(m.tema)} · termine a anterior</span></div>`
    : `<a class="panel missao" href="./caso.html?caso=${encodeURIComponent(m.id)}">${selo(m)}<b>${esc(m.titulo)}</b>
        <span class="info">${estrelasDe(m.degrau)}${rotulo(m)} · ${esc(m.tema)}</span></a>`)).join('')}</div>`;
}

/** "Meu reforço": treino de 4 cadeados das habilidades mais fracas, sem nota. */
function cartaoReforco(m) {
  if (!m || (!m.disponivel && !m.atual)) return '';
  const alvos = m.alvos.map((a) => `<b>${esc(a.nome)}</b>${a.dificuldade ? ' ⚠️' : ''}`).join(' + ');
  return `<div class="panel caixa cartao-reforco"><h2>💪 MEU REFORÇO</h2>
    <p>Treino rápido de 4 cadeados${alvos ? ': ' + alvos : ''}. <span class="pt">Não vale nota.${m.feitos ? ' · ' + m.feitos + (m.feitos === 1 ? ' treino feito' : ' treinos feitos') : ''}</span></p>
    <p>${m.atual ? `<a class="btn" href="${esc(m.atual)}">CONTINUE ›</a>` : '<button class="btn" type="button" id="btn-reforco">TRAIN ›</button>'}</p>
    <p class="aviso-pagina" id="aviso-reforco" aria-live="polite"></p></div>`;
}

function desenhar(r, qs, ts, dia, grupo, reforco) {
  if (r.professor) mostrarConta({ email: r.email }, ' · <a href="./professor.html">Painel do professor</a>');
  else if (r.nome) mostrarConta({ email: r.nome + (r.turma ? ' · ' + r.turma : '') }, ' · <a href="./manual.html">❓ Como funciona</a>');
  const ciclos = blocoCiclos(r.ciclos, r) + cartaoReforco(reforco) + blocoTrilha(r.trilha);
  if (!r.casos.length && !ciclos) {
    $('conteudo').innerHTML = atividades(qs, ts) + cartaoDiarias(dia) + cartaoGrupo(grupo) + `<div class="panel caixa vazio"><h2>NO MISSIONS YET</h2><p>Nenhum caso aberto agora. Aguarde o professor liberar.</p></div>`;
    return;
  }
  const series = [...new Set(r.casos.map((c) => c.serie))];
  $('conteudo').innerHTML = atividades(qs, ts) + cartaoDiarias(dia) + cartaoGrupo(grupo) + ciclos + series.map((s) => `<h2 class="serie-titulo"><span class="serie-num">${esc(s === 'todas' ? 'Todas as séries' : s + ' ano')}</span> · ${esc(SAGAS[s] || '')}${r.ciclos && r.ciclos.length ? ' <span class="pt">· treino livre, sem nota</span>' : ''}</h2>
    <div class="missoes">${r.casos.filter((c) => c.serie === s).map((c) => cartaoCaso(c, r)).join('')}</div>`).join('');
}

/** TRAIN ›: monta o treino e abre. Se o servidor demorar, o navegador pode bloquear a abertura: o botão vira o link START ›. */
document.addEventListener('click', (e) => {
  const b = e.target.closest('#btn-reforco');
  if (!b) return;
  b.disabled = true;
  b.textContent = 'Loading…';
  chamar('alunoNovoReforco').then((r) => {
    const a = document.createElement('a');
    a.className = 'btn';
    a.href = r.url;
    a.textContent = 'START ›';
    b.replaceWith(a);
    location.href = r.url;
  }).catch((err) => {
    b.disabled = false;
    b.textContent = 'TRAIN ›';
    $('aviso-reforco').className = 'aviso-pagina erro';
    $('aviso-reforco').textContent = err.message;
  });
});

/** 1º acesso pelo link (como no app antigo): o aluno informa o nome completo e a turma; o e-mail da escola vem da conta. */
async function cadastro() {
  let info;
  try { info = await chamar('alunoCadastroInfo'); } catch (e) {
    $('conteudo').innerHTML = `<div class="panel caixa"><h2>OOPS!</h2><p>${esc(e.message)}</p><p><button class="btn alt" type="button" onclick="location.reload()">TENTAR DE NOVO</button></p></div>`;
    return;
  }
  if (info.cadastrado) { location.reload(); return; }
  if (!info.aberto || !info.turmas.length) {
    $('conteudo').innerHTML = `<div class="panel caixa"><h2>Hello! 👋</h2><p>O cadastro de novos alunos está fechado no momento. Fale com o seu professor.</p></div>`;
    return;
  }
  $('conteudo').innerHTML = `<form class="panel caixa cadastro" id="form-cadastro"><h2>Welcome! 👋</h2>
    <p class="pt">Este é o seu primeiro acesso. Informe seu nome completo e sua turma.</p>
    <p><label for="cad-nome"><b>Nome completo</b></label><br><input class="filtro largo" id="cad-nome" autocomplete="name" required value="${esc(info.nome)}"></p>
    <p><label for="cad-turma"><b>Turma</b></label><br><select class="filtro" id="cad-turma" required><option value="">— escolha —</option>${info.turmas.map((t) => `<option>${esc(t)}</option>`).join('')}</select></p>
    <p><button class="btn" type="submit" id="cad-ok">Continuar</button></p>
    <p class="aviso-pagina erro" id="cad-aviso" aria-live="polite"></p></form>`;
  $('form-cadastro').onsubmit = async (ev) => {
    ev.preventDefault();
    const nome = $('cad-nome').value.trim().replace(/\s+/g, ' ');
    const turma = $('cad-turma').value;
    if (!turma) { $('cad-aviso').textContent = 'Escolha a sua turma.'; return; }
    if (!confirm(`Confirme os seus dados:

Nome: ${nome}
Turma: ${turma}

Está certo?`)) return;
    $('cad-ok').disabled = true;
    try { await chamar('alunoCadastrar', nome, turma); location.reload(); } catch (e) {
      $('cad-ok').disabled = false;
      $('cad-aviso').textContent = e.message;
    }
  };
}

(async () => {
  const u = await exigirLogin();
  const volta = destinoVolta();
  if (volta) { location.replace(volta); return; }
  mostrarConta(u);
  $('conteudo').innerHTML = '<div class="carregando">Loading…</div>';
  try {
    const [r, qs, ts, dia, grupo, reforco] = await Promise.all([chamar('alunoListarCasos'), chamar('alunoListarQuestionarios').catch(() => []), chamar('alunoListarTdas').catch(() => []), chamar('alunoDiarias').catch(() => null), chamar('alunoMeuGrupo').catch(() => null), chamar('alunoMeuReforco').catch(() => null)]);
    // Professor e equipe diretiva vão direto ao painel (no Aluno teste o app trata o professor como aluno, e a página abre normal).
    if (r.equipe || r.professor) { location.replace('./professor.html'); return; }
    desenhar(r, qs, ts, dia, grupo, reforco);
  } catch (e) {
    if (e.codigo === 'semCadastro') { cadastro(); return; }
    if (e.codigo === 'visitante') { location.replace('./teste.html'); return; } // e-mail só do link de demonstração
    $('conteudo').innerHTML = `<div class="panel caixa"><h2>OOPS!</h2><p>${esc(e.message)}</p><p><button class="btn alt" type="button" onclick="location.reload()">TENTAR DE NOVO</button></p></div>`;
  }
})();
