/**
 * Aba RELATÓRIOS do professor (5e-1), igual ao app atual: comparativo das turmas, tópicos com mais erros,
 * evolução por aluno e recuperações das TDAs; imprimir / PDF e baixar a planilha em Excel
 * (abas Turmas, Alunos, Tópicos, Grupos e Recuperações). Alunos com "Teste" no nome ficam de fora.
 * As vistas 🎮 dos jogos (5e-2) ficam em prof-rel-jogos.js.
 */
import { $, esc } from './comum.js';
import { chamar } from './servidor.js';
import { baixarXlsx } from './xlsx.js';
import { VISTAS_JOGOS, htmlJogos, subtituloJogos, mudouJogos, cliqueJogos, exportarJogos, limparJogos } from './prof-rel-jogos.js';

const CORES_NIVEL = { Iniciante: '#ff8787', Básico: '#ffd43b', Intermediário: '#74c0fc', Avançado: '#69db7c' };
const VISTAS = [['turmas', 'Comparativo das turmas'], ['topicos', 'Tópicos com mais erros'], ['aluno', 'Evolução por aluno'], ['rec', '🔁 Recuperações'], ...VISTAS_JOGOS];
const ehJogos = (v) => VISTAS_JOGOS.some((x) => x[0] === v);
const tituloVista = (v) => VISTAS.find((x) => x[0] === v)[1].replace(/^[^\p{L}]+\s/u, '');
const rel = { dados: null, vista: 'turmas', rec: null };
const num = (x) => String(x).replace('.', ',');
const pctTxt = (x) => (x == null ? '—' : num(x) + '%');
/** Critério de TDA: quantas avaliações; questão: acertos/respostas. */
const extraTopico = (t) => (t.topico.startsWith('TDA – ') ? `${t.respostas} ${t.respostas === 1 ? 'avaliação' : 'avaliações'}` : num(t.acertos) + '/' + t.respostas + ' acertos');

function aviso(texto, ehErro) {
  const el = $('aviso-rel');
  el.className = 'aviso-pagina' + (ehErro ? ' erro' : '');
  el.textContent = texto;
}

// ---------- Comparativo ----------

function barraNiveis(niveis, total) {
  if (!total) return '<span class="pt">sem avaliações</span>';
  return `<div class="rel-dist" title="${rel.dados.niveis.map((n) => n + ': ' + niveis[n]).join(' · ')}">${rel.dados.niveis
    .filter((n) => niveis[n]).map((n) => `<span style="width:${(niveis[n] / total) * 100}%;background:${CORES_NIVEL[n]}"></span>`).join('')}</div>`;
}

const legenda = () => `<p class="rel-legenda">${rel.dados.niveis.map((n) => `<span><i style="background:${CORES_NIVEL[n]}"></i>${n}</span>`).join('')}</p>`;

function comparativo() {
  const d = rel.dados;
  if (!d.turmas.length) return '<p class="vazio">Nenhum aluno cadastrado ainda.</p>';
  const series = [...new Set(d.turmas.map((t) => t.serie))];
  const tabelas = series.map((s) => {
    const turmas = d.turmas.filter((t) => t.serie === s);
    const soma = { alunos: 0, avaliados: 0, niveis: Object.fromEntries(d.niveis.map((n) => [n, 0])) };
    let somaMedias = 0;
    turmas.forEach((t) => {
      soma.alunos += t.alunos; soma.avaliados += t.avaliados;
      d.niveis.forEach((n) => { soma.niveis[n] += t.niveis[n]; });
      if (t.media != null) somaMedias += t.media * t.avaliados;
    });
    const mediaSerie = soma.avaliados ? Math.round((somaMedias / soma.avaliados) * 10) / 10 : null;
    const linha = (nome, t, media, forte) => `<tr${forte ? ' class="rel-total"' : ''}><td>${esc(nome)}</td><td>${t.avaliados}/${t.alunos}</td>
      <td>${pctTxt(media)}</td><td class="rel-col-dist">${barraNiveis(t.niveis, t.avaliados)}</td><td class="pt">${d.niveis.map((n) => t.niveis[n]).join(' / ')}</td></tr>`;
    return `<h3 class="sub">${esc(s)} ano</h3><div class="table-wrap"><table class="tabela-prof">
      <thead><tr><th>Turma</th><th>Avaliados</th><th>Média</th><th>Níveis</th><th>Ini / Bás / Int / Av</th></tr></thead>
      <tbody>${turmas.map((t) => linha(t.turma, t, t.media)).join('')}${linha('Total da série', soma, mediaSerie, true)}</tbody></table></div>`;
  }).join('');
  const meses = [...new Set(d.turmas.flatMap((t) => t.evolucao.map((e) => e.mes)))].sort();
  const porMes = meses.length ? `<div class="table-wrap"><table class="tabela-prof"><thead><tr><th>Turma</th>${meses.map((m) => `<th>${esc(m)}</th>`).join('')}</tr></thead>
    <tbody>${d.turmas.map((t) => `<tr><td>${esc(t.turma)}</td>${meses.map((m) => {
      const e = t.evolucao.find((x) => x.mes === m);
      return `<td>${e ? pctTxt(e.media) : '<span class="pt">—</span>'}</td>`;
    }).join('')}</tr>`).join('')}</tbody></table></div>` : '<p class="vazio">Nenhuma avaliação registrada ainda.</p>';
  return legenda() + tabelas + `<h3 class="sub">Média por mês <span class="pt">(média das avaliações feitas em cada mês)</span></h3>${porMes}`;
}

// ---------- Tópicos ----------

function linhaTopico(t, extra) {
  const cls = t.percentual < 50 ? 'baixo' : t.percentual < 70 ? 'medio' : '';
  return `<div class="rel-topico"><span>${esc(t.topico)}</span><div class="rel-barra"><i class="${cls}" style="width:${t.percentual}%"></i></div>
    <b>${num(t.percentual)}%</b><span class="pt">${extra}</span></div>`;
}

function topicos() {
  const serie = $('rel-top-serie') ? $('rel-top-serie').value : '';
  const series = [...new Set(rel.dados.topicos.map((t) => t.serie))].sort();
  const s = series.includes(serie) ? serie : series[0];
  const lista = rel.dados.topicos.filter((t) => t.serie === s).sort((a, b) => a.percentual - b.percentual);
  return `<p class="linha-turma"><label>Série <select class="filtro" id="rel-top-serie">${series.map((x) => `<option${x === s ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></label>
      <span class="pt">Do menor para o maior acerto. Considera respostas online e provas impressas lançadas com letras.</span></p>
    ${lista.length ? `<h3 class="sub">${esc(s)} ano</h3>` + lista.map((t) => linhaTopico(t, extraTopico(t))).join('') +
      '<p class="pt">Vermelho: abaixo de 50% · Amarelo: 50–69% · Azul: 70% ou mais. Critérios de TDA: nível 4 = 100%, 3 = 75%, 2 = 50%, 1 = 25%.</p>'
    : '<p class="vazio">Ainda não há respostas com detalhe por questão.</p>'}`;
}

// ---------- Evolução do aluno ----------

function grafico(av, faixas) {
  const L = 640, A = 240, m = { e: 36, d: 16, t: 14, b: 36 };
  const w = L - m.e - m.d, h = A - m.t - m.b;
  const x = (i) => m.e + (av.length === 1 ? w / 2 : (i * w) / (av.length - 1));
  const y = (v) => m.t + h - (v / 100) * h;
  const fx = [[0, faixas.basico, 'Iniciante'], [faixas.basico, faixas.intermediario, 'Básico'], [faixas.intermediario, faixas.avancado, 'Intermediário'], [faixas.avancado, 100, 'Avançado']]
    .map(([de, ate, n]) => `<rect x="${m.e}" y="${y(ate)}" width="${w}" height="${y(de) - y(ate)}" fill="${CORES_NIVEL[n]}" opacity=".18"/>`).join('');
  const eixo = [0, 25, 50, 75, 100].map((v) => `<text x="${m.e - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="#667085">${v}%</text>`).join('');
  const linha = (c) => av.map((a, i) => `${i ? 'L' : 'M'}${x(i)},${y(a[c])}`).join(' ');
  const pontos = av.map((a, i) => `<circle cx="${x(i)}" cy="${y(a.percentual)}" r="4.5" fill="#3b5bdb"><title>${esc(a.titulo)}: ${num(a.percentual)}%</title></circle>`).join('');
  const ancora = (i) => (av.length === 1 ? 'middle' : i === 0 ? 'start' : i === av.length - 1 ? 'end' : 'middle');
  const rot = av.map((a, i) => `<text x="${x(i)}" y="${A - 14}" text-anchor="${ancora(i)}" font-size="11" fill="#667085">${esc(a.mes)}</text>`).join('');
  return `<svg class="rel-grafico" viewBox="0 0 ${L} ${A}" role="img" aria-label="Evolução das notas">${fx}${eixo}
      <path d="${linha('mediaAcumulada')}" fill="none" stroke="#1f2430" stroke-width="2" stroke-dasharray="5 4"/>
      <path d="${linha('percentual')}" fill="none" stroke="#3b5bdb" stroke-width="2.5"/>${pontos}${rot}</svg>
    <p class="rel-legenda"><span><i style="background:#3b5bdb"></i>Nota de cada avaliação</span><span><i style="background:#1f2430"></i>Média acumulada (define o nível)</span>
      ${rel.dados.niveis.map((n) => `<span><i style="background:${CORES_NIVEL[n]};opacity:.6"></i>${n}</span>`).join('')}</p>`;
}

const ORIGEM = { online: 'online', tda: 'TDA', impresso: 'impresso' };

function alunoHtml(a) {
  if (!a.avaliacoes.length) return `<p class="vazio">${esc(a.nome)} ainda não fez nenhuma avaliação.</p>`;
  const primeira = a.avaliacoes[0].percentual, ultima = a.avaliacoes[a.avaliacoes.length - 1].percentual;
  const v = Math.round((ultima - primeira) * 10) / 10;
  return `<div class="rel-kpis">
      <div class="rel-kpi"><span class="pt">Aluno</span><b>${esc(a.nome)}</b><span class="pt">${esc(a.turma)}</span></div>
      <div class="rel-kpi"><span class="pt">Nível atual</span><b>${esc(a.nivel)}</b></div>
      <div class="rel-kpi"><span class="pt">Média</span><b>${pctTxt(a.media)}</b></div>
      <div class="rel-kpi"><span class="pt">Da 1ª à última avaliação</span><b class="${v >= 0 ? 'rel-sobe' : 'rel-desce'}">${v > 0 ? '+' : ''}${num(v)} pts</b></div></div>
    <h3 class="sub">Evolução</h3>${grafico(a.avaliacoes, rel.dados.faixas)}
    <h3 class="sub">Avaliações</h3><div class="table-wrap"><table class="tabela-prof">
      <thead><tr><th>Mês</th><th>Avaliação</th><th>Acertos</th><th>Nota</th><th>Média acumulada</th><th>Nível</th></tr></thead>
      <tbody>${a.avaliacoes.map((x) => `<tr><td>${esc(x.mes)}</td><td>${esc(x.titulo)} <span class="pt">(${ORIGEM[x.origem] || esc(x.origem || '')})</span>${x.notaTda != null
        ? `<br><span class="pt">vale a maior: TDA ${num(x.notaTda)}%${x.recuperacao != null ? ` · 🔁 recuperação ${num(x.recuperacao)}%` : ' · reescrita'} → ${num(x.percentual)}%</span>` : ''}</td>
        <td>${num(x.pontuacao)}/${x.total}</td><td>${pctTxt(x.percentual)}</td><td>${pctTxt(x.mediaAcumulada)}</td><td>${esc(x.nivel)}</td></tr>`).join('')}</tbody></table></div>
    <h3 class="sub">Desempenho por tópico</h3>${a.topicos.length ? a.topicos.map((t) => linhaTopico(t, extraTopico(t))).join('')
      : '<p class="vazio">Sem detalhe por questão (avaliações lançadas só com o número de acertos).</p>'}`;
}

function evolucao() {
  const turmas = [...new Set(rel.dados.alunos.map((a) => a.turma))];
  const t = rel.turmaAluno && turmas.includes(rel.turmaAluno) ? rel.turmaAluno : turmas[0] || '';
  const alunos = rel.dados.alunos.filter((a) => a.turma === t);
  return `<p class="linha-turma"><label>Turma <select class="filtro" id="rel-al-turma">${turmas.map((x) => `<option${x === t ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></label>
      <label>Aluno <select class="filtro" id="rel-al-aluno"><option value="">Selecione o aluno…</option>${alunos.map((a) =>
        `<option value="${esc(a.email)}"${a.email === rel.emailAluno ? ' selected' : ''}>${esc(a.nome)}${a.nivel ? ' – ' + esc(a.nivel) : ''}</option>`).join('')}</select></label></p>
    <div id="rel-al-conteudo">${rel.aluno && rel.aluno.email === rel.emailAluno ? alunoHtml(rel.aluno) : ''}</div>`;
}

async function carregarAluno(email) {
  rel.emailAluno = email;
  rel.aluno = null;
  if (!email) { $('rel-al-conteudo').innerHTML = ''; return; }
  $('rel-al-conteudo').innerHTML = '<div class="carregando">LOADING…</div>';
  try {
    rel.aluno = await chamar('profEvolucaoAluno', email);
    if (rel.emailAluno === email) $('rel-al-conteudo').innerHTML = alunoHtml(rel.aluno);
  } catch (e) { $('rel-al-conteudo').innerHTML = `<p class="aviso-pagina erro">${esc(e.message)}</p>`; }
}

// ---------- Recuperações ----------

function recuperacoes() {
  if (!rel.rec) return '<div class="carregando">LOADING…</div>';
  const turmas = [...new Set(rel.rec.map((l) => l.turma))].sort();
  const turma = turmas.includes(rel.turmaRec) ? rel.turmaRec : '';
  const linhas = rel.rec.filter((l) => !turma || l.turma === turma);
  const filtro = `<p class="linha-turma"><label>Turma <select class="filtro" id="rel-rec-turma"><option value="">Todas as turmas</option>${turmas.map((x) =>
    `<option${x === turma ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></label><span class="pt">Notas de 0 a 10. Vale a maior entre a TDA, a reescrita e a recuperação.</span></p>`;
  if (!linhas.length) return filtro + '<p class="vazio">Nenhuma recuperação ainda.</p>';
  const dez = (p) => (p == null ? '—' : num(Math.round(p) / 10));
  const media = (v) => (v.length ? num(Math.round(v.reduce((s, x) => s + x, 0) / v.length) / 10) : '—');
  const concl = linhas.filter((l) => l.notaRec != null);
  const subiram = concl.filter((l) => l.notaRec * 10 > l.notaTda);
  const alerta = linhas.filter((l) => l.treinos.some((h) => h.encerrado && !h.atingiu));
  const treinos = (l) => l.treinos.map((h) => `${esc(h.nome)}: ${h.atingiu ? '✅ ' + h.melhor : h.encerrado ? '<b class="rel-desce">⚠️ ' + h.melhor + '</b>' : h.melhor != null ? h.melhor + ' (1ª)' : '—'}`).join('<br>');
  const ativ = (a) => (!a ? '<span class="pt">—</span>' : (a.concluida ? `<b>${a.acertos}/${a.total}</b>` : `${a.respondidas}/${a.total} <span class="pt">(fazendo)</span>`)
    + (a.motivo === 'tempo' ? '<br><span class="pt">tempo acabou</span>' : ''));
  const saidas = (a) => (a && a.saidas && a.saidas.vezes ? `🚪 ${a.saidas.vezes}× (${a.saidas.segundos} s)` : '<span class="pt">—</span>');
  return filtro + `<div class="rel-kpis">
      <div class="rel-kpi"><span class="pt">Indicados</span><b>${linhas.length}</b></div>
      <div class="rel-kpi"><span class="pt">Concluíram</span><b>${concl.length}</b></div>
      <div class="rel-kpi"><span class="pt">Melhoraram a nota</span><b>${subiram.length}</b></div>
      <div class="rel-kpi"><span class="pt">Média (concluídas): TDA → final</span><b>${media(concl.map((l) => l.notaTda))} → ${media(concl.map((l) => l.final))}</b></div>
      <div class="rel-kpi"><span class="pt">⚠️ Não atingiram 70 em algum treino</span><b>${alerta.length}</b></div></div>
    <div class="table-wrap"><table class="tabela-prof">
      <thead><tr><th>Turma</th><th>Aluno</th><th>TDA</th><th>Nota da TDA</th><th>Treinos</th><th>Atividades</th><th>Recuperação</th><th>Final</th><th>Situação</th><th>Saídas</th></tr></thead>
      <tbody>${linhas.map((l) => `<tr><td>${esc(l.turma)}</td><td>${esc(l.nome)}</td><td>${esc(l.tda)} <span class="pt">${esc(l.mes)}</span></td>
        <td>${dez(l.notaTda)}</td><td>${treinos(l) || '<span class="pt">—</span>'}</td><td>${ativ(l.avaliacao)}</td>
        <td>${l.notaRec == null ? '<span class="pt">—</span>' : l.notaRec}</td>
        <td>${l.notaRec != null && l.notaRec * 10 > l.notaTda ? '<b class="rel-sobe">' + dez(l.final) + '</b>' : dez(l.final)}</td>
        <td>${esc(l.situacaoTexto)}</td><td>${saidas(l.avaliacao)}</td></tr>`).join('')}</tbody></table></div>`;
}

async function carregarRec() {
  try { rel.rec = (await chamar('profRelatorioRecuperacoes')).linhas; } catch (e) { aviso(e.message, true); rel.rec = []; }
  if (rel.vista === 'rec') desenhar();
}

// ---------- Tela ----------

function desenhar() {
  document.querySelectorAll('[data-rel-vista]').forEach((b) => b.classList.toggle('alt', b.dataset.relVista !== rel.vista));
  if (ehJogos(rel.vista)) {
    $('rel-vista').innerHTML = `<h2>${esc(tituloVista(rel.vista).toUpperCase())}</h2>${htmlJogos(rel.vista, desenhar)}`;
    return;
  }
  if (!rel.dados) return;
  const corpo = { turmas: comparativo, topicos, aluno: evolucao, rec: recuperacoes }[rel.vista]();
  $('rel-vista').innerHTML = `<h2>${esc(tituloVista(rel.vista).toUpperCase())}</h2>${corpo}`;
}

function imprimir() {
  const copia = $('rel-vista').cloneNode(true);
  copia.removeAttribute('id');
  copia.querySelectorAll('select, button, .linha-turma').forEach((el) => el.remove());
  let sub = '';
  if (rel.vista === 'topicos' && $('rel-top-serie')) sub = $('rel-top-serie').value + ' ano';
  if (rel.vista === 'rec') sub = rel.turmaRec || 'todas as turmas';
  if (rel.vista === 'aluno' && rel.aluno) sub = rel.aluno.nome;
  if (ehJogos(rel.vista)) sub = subtituloJogos(rel.vista);
  let caixa = $('impressao-rel');
  if (!caixa) { caixa = document.createElement('div'); caixa.id = 'impressao-rel'; document.body.appendChild(caixa); }
  caixa.innerHTML = `<p class="rel-cab-impressao">Língua Inglesa · ${esc(tituloVista(rel.vista))}${sub ? ' – ' + esc(sub) : ''} · gerado em ${new Date().toLocaleString('pt-BR')}</p>`;
  caixa.appendChild(copia);
  document.body.classList.add('imprimindo-rel');
  setTimeout(() => { window.print(); document.body.classList.remove('imprimindo-rel'); }, 50);
}

async function exportar(b) {
  b.disabled = true;
  aviso('Montando a planilha…');
  try {
    const p = await chamar('profDadosPlanilha');
    const abas = p.abas.map((a) => {
      const todas = [a.cabecalho, ...a.linhas];
      return {
        nome: a.nome, congelar: [0, 1],
        larguras: a.cabecalho.map((_, j) => Math.min(50, Math.max(8, ...todas.map((l) => String(l[j] == null ? '' : l[j]).length + 2)))),
        linhas: [a.cabecalho.map((v) => ({ v, cor: 'cabecalho', negrito: true })), ...a.linhas],
      };
    });
    const nome = `Relatório - English Learning App - ${p.gerado.replace(/[\\/:*?"<>|]/g, '-').replace(/,/g, '')}.xlsx`;
    baixarXlsx(nome, abas, { cabecalho: 'dbe4ff' });
    aviso(`📥 ${nome} baixado. Abra no Excel ou envie ao Google Drive (ele converte para Planilhas).`);
  } catch (e) { aviso(e.message, true); } finally { b.disabled = false; }
}

export function montarRelatorios(el) {
  el.innerHTML = `<div class="panel caixa">
      <div class="linha-turma"><nav class="rel-vistas">${VISTAS.map(([k, t]) => `<button class="btn${k === rel.vista ? '' : ' alt'}" type="button" data-rel-vista="${k}">${t}</button>`).join('')}</nav>
        <span class="espaco"></span>
        <button class="btn alt" type="button" id="rel-imprimir">🖨 Imprimir / PDF</button>
        <button class="btn" type="button" id="rel-exportar">📥 Baixar Excel</button>
        <button class="btn" type="button" id="rel-exportar-jogos">🎮 Excel dos jogos</button></div>
      <div class="aviso-pagina" id="aviso-rel" aria-live="polite"></div>
    </div>
    <div class="panel caixa" id="rel-vista"><div class="carregando">LOADING…</div></div>`;
  $('rel-imprimir').onclick = imprimir;
  $('rel-exportar').onclick = () => exportar($('rel-exportar'));
  $('rel-exportar-jogos').onclick = () => exportarJogos($('rel-exportar-jogos'), aviso);
  el.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-rel-vista]');
    if (!b) { if (ehJogos(rel.vista)) cliqueJogos(ev, aviso); return; }
    aviso('');
    rel.vista = b.dataset.relVista;
    if (rel.vista === 'rec' && !rel.rec) carregarRec();
    desenhar();
  });
  el.addEventListener('change', (ev) => {
    if (ehJogos(rel.vista) && mudouJogos(ev)) return;
    const id = ev.target.id;
    if (id === 'rel-top-serie') desenhar();
    if (id === 'rel-al-turma') { rel.turmaAluno = ev.target.value; rel.emailAluno = ''; rel.aluno = null; desenhar(); }
    if (id === 'rel-al-aluno') carregarAluno(ev.target.value);
    if (id === 'rel-rec-turma') { rel.turmaRec = ev.target.value; desenhar(); }
  });
}

/** Ao abrir a aba: recarrega sempre (os números mudam com as correções). */
export async function abrirRelatorios() {
  limparJogos();
  if (ehJogos(rel.vista)) desenhar();
  try {
    rel.dados = await chamar('profRelatorioGeral');
    rel.rec = null;
    if (rel.vista === 'rec') carregarRec();
    desenhar();
  } catch (e) { $('rel-vista').innerHTML = `<p class="aviso-pagina erro">${esc(e.message)}</p>`; }
}
