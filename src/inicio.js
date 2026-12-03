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

/** Questionários que o aluno ainda precisa responder (aparecem antes das missões). */
function atividades(qs) {
  if (!qs || !qs.length) return '';
  return `<h2 class="serie-titulo">📝 TO DO · <span class="serie-num">responda agora</span></h2><div class="lista-ativ">${qs.map((q) => `
    <a class="panel ativ" href="./questionario.html?id=${encodeURIComponent(q.id)}">
      <span class="selo-missao andando">${esc(TIPO_Q[q.tipo] || 'Questionário')}</span><b>${esc(q.titulo)}</b>
      <span class="info">${q.total} questões${q.ate ? ' · aberto até ' + esc(q.ate) : ''}</span></a>`).join('')}</div>`;
}

function desenhar(r, qs) {
  if (r.professor) mostrarConta({ email: r.email }, ' · <a href="./professor.html">Painel do professor</a>');
  else if (r.nome) mostrarConta({ email: r.nome + (r.turma ? ' · ' + r.turma : '') });
  if (!r.casos.length) {
    $('conteudo').innerHTML = atividades(qs) + `<div class="panel caixa vazio"><h2>NO MISSIONS YET</h2><p>Nenhum caso aberto agora. Aguarde o professor liberar.</p></div>`;
    return;
  }
  const series = [...new Set(r.casos.map((c) => c.serie))];
  $('conteudo').innerHTML = atividades(qs) + series.map((s) => `<h2 class="serie-titulo"><span class="serie-num">${esc(s === 'todas' ? 'Todas as séries' : s + ' ano')}</span> · ${esc(SAGAS[s] || '')}</h2>
    <div class="missoes">${r.casos.filter((c) => c.serie === s).map((c) => `
      <a class="panel missao" href="./caso.html?caso=${encodeURIComponent(c.id)}">
        ${selo(c)}<b>${esc(c.titulo)}</b>
        <span class="info">${c.numero ? 'Case ' + esc(c.numero) + ' · ' : ''}${c.travas} locks${r.professor && c.status !== 'aberto' ? ' · <i>rascunho</i>' : ''}</span>
      </a>`).join('')}</div>`).join('');
}

(async () => {
  const u = await exigirLogin();
  const volta = destinoVolta();
  if (volta) { location.replace(volta); return; }
  mostrarConta(u);
  $('conteudo').innerHTML = '<div class="carregando">LOADING…</div>';
  try {
    const [r, qs] = await Promise.all([chamar('alunoListarCasos'), chamar('alunoListarQuestionarios').catch(() => [])]);
    desenhar(r, qs);
  } catch (e) {
    $('conteudo').innerHTML = `<div class="panel caixa"><h2>OOPS!</h2><p>${esc(e.message)}</p><p><button class="btn alt" type="button" onclick="location.reload()">TENTAR DE NOVO</button></p></div>`;
  }
})();
