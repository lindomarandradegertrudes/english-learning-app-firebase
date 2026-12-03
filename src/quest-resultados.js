/** Resultados de um questionário: por turma, acerto de cada questão, lançar prova impressa e apagar resposta. */
import { $, esc, exigirLogin, mostrarConta } from './comum.js';
import { chamar } from './servidor.js';

const params = new URLSearchParams(location.search);
const id = params.get('id') || '';
const LETRAS = ['A', 'B', 'C', 'D', 'E'];
let dados = null;
let turma = params.get('turma') || '';

const num = (v) => String(v).replace('.', ',');
const data = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');

function aviso(texto, ehErro) {
  $('aviso').className = 'aviso-pagina' + (ehErro ? ' erro' : '');
  $('aviso').textContent = texto;
}

function desenhar() {
  const q = dados.questionario;
  if (turma && !dados.turmas.includes(turma)) turma = '';
  const alunos = dados.alunos.filter((a) => !turma || a.turma === turma);
  const resp = alunos.filter((a) => a.resposta);
  const media = resp.length ? Math.round((resp.reduce((s, a) => s + a.resposta.percentual, 0) / resp.length) * 10) / 10 : null;
  const comDetalhe = resp.filter((a) => a.resposta.acertos);
  document.title = 'Resultados · ' + q.titulo;
  $('conteudo').innerHTML = `
    <p><a class="btn alt" href="./professor.html#questionarios">← QUESTIONÁRIOS</a></p>
    <div class="panel caixa">
      <h2>${esc(q.titulo)}</h2>
      <p>${q.tipo === 'diagnostico' ? 'Diagnóstico' : 'Mensal'} · ${esc(q.serie)} ano · ${esc(q.mes)} · ${q.total} questões · <b class="situacao ${q.status === 'aberto' ? 'aberto' : ''}">${q.status === 'aberto' ? 'Aberto' : q.status === 'encerrado' ? 'Encerrado' : 'Rascunho'}</b></p>
      <p class="linha-turma"><label>Turma <select id="turma" class="filtro"><option value="">Todas (${dados.alunos.length})</option>${dados.turmas.map((t) => `<option${t === turma ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
        <button class="btn alt" type="button" id="atualizar">↻ Atualizar</button></p>
      <div class="resumo">
        <div><b>${resp.length} / ${alunos.length}</b><span>responderam</span></div>
        <div><b>${media === null ? '—' : num(media) + '%'}</b><span>média de acerto</span></div>
        <div><b>${resp.filter((a) => a.resposta.origem === 'impresso').length}</b><span>provas impressas</span></div>
      </div>
      <div class="aviso-pagina" id="aviso" aria-live="polite"></div>
    </div>

    <div class="panel caixa"><h2>QUESTÕES</h2>
      <p>Acerto de cada questão entre quem respondeu online ou teve as letras lançadas${turma ? ' nesta turma' : ''}.</p>
      <div class="table-wrap"><table class="tabela-prof">
        <thead><tr><th>#</th><th>Questão</th><th>Gabarito</th><th>Acerto</th></tr></thead>
        <tbody>${q.questoes.map((x, i) => {
          const ac = comDetalhe.filter((a) => a.resposta.acertos[i]).length;
          const p = comDetalhe.length ? Math.round((ac / comDetalhe.length) * 100) : null;
          return `<tr class="${p !== null && p < 50 ? 'retomar' : ''}"><td>${i + 1}</td>
            <td>${esc(x.enunciado)}<div class="pt">${esc(x.topico)} · ${esc({ facil: 'fácil', media: 'média', dificil: 'difícil' }[x.dificuldade] || x.dificuldade)}</div></td>
            <td><b>${LETRAS[x.correta]}</b> <span class="pt">${esc(x.alternativas[x.correta])}</span></td>
            <td><b>${p === null ? '—' : p + '%'}</b> <span class="pt">${comDetalhe.length ? ac + '/' + comDetalhe.length : ''}</span></td></tr>`;
        }).join('')}</tbody></table></div></div>

    <div class="panel caixa"><h2>ALUNOS</h2>
      <p><b>Prova impressa:</b> digite as letras marcadas na ordem (ex.: <code>ABCDA…</code>, use <code>-</code> para questão em branco) ou só o número de acertos, e clique em <b>Salvar lançamentos</b>. Lançar de novo substitui a resposta.</p>
      ${alunos.length ? `<div class="table-wrap"><table class="tabela-prof">
        <thead><tr><th>Aluno</th><th>Turma</th><th>Nota</th><th>Marcadas</th><th>Saídas</th><th>Quando</th><th>Lançar impressa</th><th></th></tr></thead>
        <tbody>${alunos.map((a) => {
          const r = a.resposta;
          return `<tr><td><b>${esc(a.nome)}</b></td><td>${esc(a.turma)}</td>
            <td>${r ? `<b>${r.pontuacao}/${r.total}</b> <span class="pt">${num(r.percentual)}%</span>` : '<span class="pt">não respondeu</span>'}</td>
            <td class="pt mono">${r ? esc(r.marcadas || '(só acertos)') : ''}</td>
            <td>${r && r.saidas ? (r.saidas.vezes ? `<span class="${r.saidas.vezes >= 3 ? 'erro-texto' : ''}">${r.saidas.vezes}× · ${Math.round(r.saidas.segundos / 60) ? Math.round(r.saidas.segundos / 60) + ' min' : r.saidas.segundos + ' s'}</span>` : '0') : ''}</td>
            <td class="pt">${r ? esc((r.origem === 'impresso' ? 'impressa · ' : '') + data(r.respondido_em)) : ''}</td>
            <td><input class="filtro lancar" data-email="${esc(a.email)}" size="${Math.max(6, q.total + 2)}" placeholder="${'A'.repeat(Math.min(q.total, 4))}… ou nº"></td>
            <td class="acoes">${r ? `<button class="btn alt" type="button" data-apagar="${esc(a.email)}">Apagar</button>` : ''}</td></tr>`;
        }).join('')}</tbody></table></div>
        <p><button class="btn" type="button" id="lancar">SALVAR LANÇAMENTOS</button></p>` : '<p class="vazio">Nenhum aluno desta série na lista.</p>'}
    </div>`;
}

async function carregar() {
  dados = await chamar('profResultadosQuestionario', id);
  desenhar();
}

(async () => {
  const u = await exigirLogin();
  mostrarConta(u, ' · <a href="./professor.html#questionarios">Painel</a>');
  try { await carregar(); } catch (e) {
    $('conteudo').innerHTML = `<div class="panel caixa"><h2>OOPS!</h2><p>${esc(e.message)}</p><p><a class="btn alt" href="./professor.html#questionarios">← QUESTIONÁRIOS</a></p></div>`;
    return;
  }
  $('conteudo').addEventListener('change', (e) => {
    if (e.target.id !== 'turma') return;
    turma = e.target.value;
    history.replaceState(null, '', `?id=${encodeURIComponent(id)}${turma ? '&turma=' + encodeURIComponent(turma) : ''}`);
    desenhar();
  });
  $('conteudo').addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const rodar = async (fn, ok) => {
      b.disabled = true;
      try { await fn(); desenhar(); if (ok) aviso(ok); } catch (err) { aviso(err.message, true); } finally { b.disabled = false; }
    };
    if (b.id === 'atualizar') rodar(carregar);
    if (b.id === 'lancar') {
      const lanc = [...document.querySelectorAll('input.lancar')].filter((x) => x.value.trim()).map((x) => ({ email: x.dataset.email, valor: x.value }));
      if (!lanc.length) { aviso('Digite as letras ou os acertos de pelo menos um aluno.', true); return; }
      rodar(async () => { dados = await chamar('profLancarRespostas', id, lanc); }, `✅ ${lanc.length === 1 ? '1 prova lançada' : lanc.length + ' provas lançadas'}.`);
    }
    if (b.dataset.apagar) {
      const a = dados.alunos.find((x) => x.email === b.dataset.apagar);
      if (!confirm(`Apagar a resposta de ${a ? a.nome : ''}? Ela sai da média, e o aluno pode responder de novo enquanto estiver aberto. Não dá para desfazer.`)) return;
      rodar(async () => { dados = await chamar('profExcluirResposta', id, b.dataset.apagar); }, 'Resposta apagada.');
    }
  });
})();
