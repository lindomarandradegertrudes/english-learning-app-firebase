/** Resultados de um caso numa turma: resumo, cadeados mais difíceis, alunos, frases finais, zerar e exportar. */
import { $, esc, exigirLogin, mostrarConta } from './comum.js';
import { chamar } from './servidor.js';

const params = new URLSearchParams(location.search);
const casoId = params.get('caso') || '';
let dados = null;

const SITUACAO = { concluido: 'Concluiu', andamento: 'Jogando', nao: 'Não começou' };
const num = (v, sufixo) => (v === null || v === undefined ? '—' : String(v).replace('.', ',') + (sufixo || ''));
const estrelas = (n) => (n ? '★'.repeat(n) + '☆'.repeat(3 - n) : '');
const data = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');

function aviso(texto, ehErro) {
  $('aviso').className = 'aviso-pagina' + (ehErro ? ' erro' : '');
  $('aviso').textContent = texto;
}

/** Um quadradinho por cadeado: pontos/valor, revelado ou ainda fechado. */
function chips(l) {
  if (!l.travas.length) return '';
  return '<span class="chips">' + l.travas.map((t, i) => {
    if (t.revelada) return `<span class="chip revelado" title="Cadeado ${i + 1}: resposta revelada (3 erros)">${i + 1}: 👁 0</span>`;
    if (t.aberta) return `<span class="chip ${t.pontos === t.valor ? 'cheio' : 'parcial'}" title="Cadeado ${i + 1}: ${t.pontos} de ${t.valor} pontos · ${t.erros} erros · ${t.dicas} dicas">${i + 1}: ${t.pontos}/${t.valor}</span>`;
    return `<span class="chip fechado" title="Cadeado ${i + 1}: ainda fechado">${i + 1}: —</span>`;
  }).join('') + '</span>';
}

function desenhar() {
  const d = dados;
  const r = d.resumo;
  document.title = `Resultados · ${d.caso.titulo}`;
  const semTurma = !d.turmas.length;
  $('conteudo').innerHTML = `
    <p><a class="btn alt" href="./professor.html#jogos">← Jogos</a></p>
    <div class="panel caixa">
      <h2>${esc(d.caso.titulo)}</h2>
      <p>${esc(d.caso.serie === 'todas' ? 'Todas as séries' : d.caso.serie + ' ano')} · ${esc(d.caso.mes)} · ${d.caso.status === 'aberto' ? '<b class="situacao aberto">Aberto</b>' : '<b class="situacao">Rascunho</b>'}</p>
      ${semTurma ? '<p class="aviso-pagina erro">Nenhuma turma desta série na lista de alunos. Cadastre os alunos na aba Alunos do painel.</p>' : `
      <p class="linha-turma"><label>Turma <select id="turma" class="filtro">${d.turmas.map((t) => `<option${t === d.turma ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
        <button class="btn alt" type="button" id="atualizar">↻ Atualizar</button>
        <button class="btn alt" type="button" id="exportar">⬇ Baixar planilha (CSV)</button></p>
      <div class="resumo">
        <div><b>${r.jogaram} / ${r.alunos}</b><span>jogaram</span></div>
        <div><b>${r.concluiram}</b><span>concluíram</span></div>
        <div><b>${num(r.media)}</b><span>média (de 100)</span></div>
        <div><b>${num(r.erros)}</b><span>erros por aluno</span></div>
        <div><b>${num(r.dicas)}</b><span>dicas por aluno</span></div>
      </div>`}
      <div class="aviso-pagina" id="aviso" aria-live="polite"></div>
    </div>
    ${semTurma ? '' : `
    <div class="panel caixa"><h2>Cadeados</h2>
      <p>Acerto médio de quem abriu cada cadeado (pontos ganhos ÷ valor). Os 2 piores abaixo de 70% aparecem como <b>retomar em aula</b>.${d.versoes.length > 1 ? ' Cada degrau tem os seus cadeados.' : ''}</p>
      ${d.versoes.map((v) => `${d.versoes.length > 1 ? `<h3 class="degrau-titulo"><span class="estrelas">${estrelas(v.degrau)}</span> Degrau ${v.degrau} · ${v.jogaram} ${v.jogaram === 1 ? 'aluno jogou' : 'alunos jogaram'}${v.status === 'aberto' ? '' : ' · <i>rascunho</i>'}</h3>` : ''}
      <div class="table-wrap"><table class="tabela-prof">
        <thead><tr><th>#</th><th>Cadeado</th><th>Chegaram</th><th>Abriram</th><th>Acerto</th><th>Erros</th><th>Dicas</th><th>Revelados</th></tr></thead>
        <tbody>${v.cadeados.map((c) => `<tr class="${c.retomar ? 'retomar' : ''}">
          <td>${c.n}</td>
          <td><b>${esc(c.titulo)}</b>${c.retomar ? ' <span class="selo-missao andando">Retomar em aula</span>' : ''}<div class="pt">${esc([c.tipo].concat(c.etiquetas).filter(Boolean).join(' · '))}</div></td>
          <td>${c.chegaram}</td><td>${c.abertas}</td><td><b>${num(c.acerto, '%')}</b></td><td>${c.erros}</td><td>${c.dicas}</td><td>${c.revelados}</td></tr>`).join('')}</tbody>
      </table></div>`).join('')}</div>

    <div class="panel caixa"><h2>Alunos · <span class="serie-num">${esc(d.turma)}</span></h2>
      <p>Vale a 1ª jogada de cada aluno; as outras contam como treino. <b>Zerar</b> apaga as jogadas do aluno neste caso${d.versoes.length > 1 ? ' (em todos os degraus)' : ''} e ele recomeça valendo.${d.temDegrau ? ' <b>Degrau atual</b>: começa pelo nível (Iniciante ou sem nível = ★, Básico/Intermediário = ★★, Avançado = ★★★), sobe com 80+ em 2 casos seguidos e desce com menos de 40.' : ''}${d.trilhaTotal ? ' <b>Trilha</b> = missões da Trilha Base que o aluno já concluiu.' : ''}</p>
      ${d.linhas.length ? `<div class="table-wrap"><table class="tabela-prof">
        <thead><tr><th>Aluno</th>${d.temDegrau ? '<th>Degrau atual</th><th>Jogou</th>' : ''}${d.trilhaTotal ? '<th>Trilha</th>' : ''}<th>Situação</th><th>Pontos</th><th>Cadeados</th><th>Erros</th><th>Dicas</th><th>Treinos</th><th>Concluiu em</th><th></th></tr></thead>
        <tbody>${d.linhas.map((l) => `<tr>
          <td><b>${esc(l.nome)}</b></td>
          ${d.temDegrau ? `<td><span class="estrelas">${estrelas(l.degrauAtual)}</span></td><td>${l.degrau ? `<span class="estrelas">${estrelas(l.degrau)}</span>` : ''}</td>` : ''}
          ${d.trilhaTotal ? `<td>${l.trilha} / ${d.trilhaTotal}</td>` : ''}
          <td><span class="situacao ${l.situacao === 'concluido' ? 'aberto' : ''}">${SITUACAO[l.situacao]}</span></td>
          <td><b>${l.pontos === null ? '—' : l.pontos}</b></td>
          <td>${chips(l)}</td>
          <td>${l.situacao === 'nao' ? '' : l.erros}</td><td>${l.situacao === 'nao' ? '' : l.dicas}</td><td>${l.treinos || ''}</td>
          <td class="pt">${esc(data(l.concluido_em))}</td>
          <td class="acoes">${l.situacao === 'nao' && !l.treinos ? '' : `<button class="btn alt" type="button" data-zerar="${esc(l.email)}">Zerar</button>`}</td></tr>`).join('')}</tbody>
      </table></div>` : '<p class="vazio">Nenhum aluno nesta turma.</p>'}
    </div>

    <div class="panel caixa"><h2>Frases finais</h2>
      ${d.linhas.some((l) => l.final_texto) ? `<ul class="frases">${d.linhas.filter((l) => l.final_texto).map((l) => `<li><b>${esc(l.nome)}:</b> ${esc(l.final_texto)}</li>`).join('')}</ul>`
        : '<p class="vazio">Nenhuma frase final ainda.</p>'}
    </div>`}`;
}

async function carregar(turma) {
  dados = await chamar('profResultadosCaso', casoId, turma || '');
  history.replaceState(null, '', `?caso=${encodeURIComponent(casoId)}&turma=${encodeURIComponent(dados.turma)}`);
  desenhar();
}

/** Planilha da turma (CSV com ";" e acentos certos, abre direto no Excel e no Google Planilhas). */
function exportar() {
  const d = dados;
  const nCad = Math.max(0, ...d.versoes.map((v) => v.travas));
  const cadeados = Array.from({ length: nCad }, (_, i) => i);
  const cab = ['Aluno', 'E-mail', 'Turma'].concat(d.temDegrau ? ['Degrau atual', 'Degrau jogado'] : [], d.trilhaTotal ? ['Trilha (missões feitas)'] : [], ['Situação', 'Pontos', 'Erros', 'Dicas', 'Revelados', 'Treinos', 'Concluiu em'])
    .concat(cadeados.map((i) => `Cadeado ${i + 1}`), ['Frase final']);
  const linhas = d.linhas.map((l) => [l.nome, l.email, d.turma].concat(d.temDegrau ? [l.degrauAtual, l.degrau || ''] : [], d.trilhaTotal ? [`${l.trilha} de ${d.trilhaTotal}`] : [], [SITUACAO[l.situacao], l.pontos === null ? '' : l.pontos,
    l.situacao === 'nao' ? '' : l.erros, l.situacao === 'nao' ? '' : l.dicas, l.situacao === 'nao' ? '' : l.revelados, l.treinos, data(l.concluido_em)])
    .concat(cadeados.map((i) => { const t = l.travas[i]; return !t ? '' : t.aberta ? t.pontos : 'fechado'; }), [l.final_texto]));
  const cel = (v) => { const s = String(v == null ? '' : v); return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const csv = '﻿' + [cab].concat(linhas).map((l) => l.map(cel).join(';')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `${d.caso.titulo} - ${d.turma}.csv`.replace(/[\\/:*?"<>|]/g, '');
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

(async () => {
  const u = await exigirLogin();
  mostrarConta(u, ' · <a href="./professor.html">Painel</a>');
  if (!casoId) { $('conteudo').innerHTML = '<div class="panel caixa"><h2>Ops!</h2><p>Caso não informado.</p></div>'; return; }
  try { await carregar(params.get('turma')); } catch (e) {
    $('conteudo').innerHTML = `<div class="panel caixa"><h2>Ops!</h2><p>${esc(e.message)}</p><p><a class="btn alt" href="./professor.html#jogos">← Jogos</a></p></div>`;
    return;
  }

  $('conteudo').addEventListener('change', (e) => {
    if (e.target.id !== 'turma') return;
    e.target.disabled = true;
    carregar(e.target.value).catch((err) => { e.target.disabled = false; aviso(err.message, true); });
  });
  $('conteudo').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'exportar') { exportar(); return; }
    if (b.id === 'atualizar') {
      b.disabled = true;
      carregar(dados.turma).catch((err) => { b.disabled = false; aviso(err.message, true); });
      return;
    }
    if (b.dataset.zerar) {
      const l = dados.linhas.find((x) => x.email === b.dataset.zerar);
      if (!confirm(`Zerar ${l ? l.nome : b.dataset.zerar} neste caso? As jogadas dele aqui são apagadas (não dá para desfazer) e ele recomeça valendo.`)) return;
      b.disabled = true;
      chamar('profZerarJogadas', casoId, b.dataset.zerar, dados.turma)
        .then((r) => { dados = r; desenhar(); aviso(`Jogadas de ${l ? l.nome : 'aluno'} neste caso apagadas: recomeça valendo.`); })
        .catch((err) => { b.disabled = false; aviso(err.message, true); });
    }
  });
})();
