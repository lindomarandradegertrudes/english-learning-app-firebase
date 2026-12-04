/**
 * Link de demonstração (modo Aluno teste), igual ao app antigo: e-mails autorizados escolhem a série e experimentam
 * tudo o que o aluno vê — casos do ano em qualquer degrau (inclusive rascunhos), Trilha Base inteira, Meu reforço,
 * questionários e TDAs abertos. Nada vale nota. As telas do caso, do questionário e da TDA são as do aluno:
 * servidor.js manda a série ("demo") em cada pedido desta aba.
 */
import { $, esc, exigirLogin, mostrarConta } from './comum.js';
import { chamar, modoTeste, marcarDemo, sairDosTestes } from './servidor.js';

const SERIES = ['6º', '7º', '8º', '9º'];
const ESTRELAS = ['', '★', '★★', '★★★'];
const caso = (id) => './caso.html?caso=' + encodeURIComponent(id);

function botaoVersao(v) {
  const rot = v.situacao === 'concluida' ? `✓ ${v.pontos}` : v.situacao === 'andamento' ? '▶ continuar' : 'jogar';
  return `<a class="btn ${v.situacao === 'nova' ? '' : 'alt'}" href="${caso(v.id)}" title="${v.travas} cadeados">${ESTRELAS[v.degrau] || ''} ${rot}</a>`;
}

function linhaMissao(m, extra) {
  const rasc = m.versoes.every((v) => v.rascunho) ? ' <span class="pt">· rascunho</span>' : '';
  return `<div class="linha-turma tst-missao"><span class="cresce"><b>${esc(m.titulo)}</b> <span class="pt">${esc(extra)}</span>${rasc}</span>${m.versoes.map(botaoVersao).join(' ')}</div>`;
}

function desenhar(d) {
  const serie = d.serie;
  $('conteudo').innerHTML = `
    <div class="panel caixa">
      <h2>🧪 Modo Aluno teste</h2>
      <p>Experimente tudo o que o aluno vê. <b>Nada vale nota</b> nem aparece em notas, níveis, relatórios ou listas de alunos.
        Questionários e TDAs são conferidos na hora, mas não são gravados. No cadeado, o 3º erro revela a resposta.</p>
      <p class="linha-turma">Série: ${SERIES.map((s) => `<button type="button" class="btn ${s === serie ? '' : 'alt'}" data-serie="${s.charAt(0)}">${s}</button>`).join(' ')}
        <span class="espaco"></span><button type="button" class="btn alt" id="recomecar">↺ Recomeçar</button>
        <a class="btn alt" href="./" id="sair-teste">Sair do teste</a></p>
      <div class="aviso-pagina" id="aviso" aria-live="polite"></div>
    </div>
    <div class="panel caixa"><h2>🔎 Casos do ${esc(serie)} ano</h2>
      ${d.casos.length ? d.casos.map((m) => linhaMissao(m, m.numero ? 'Case ' + m.numero + ' · ' + m.mes : m.mes)).join('') : '<p class="vazio">Nenhum caso desta série ainda.</p>'}</div>
    <div class="panel caixa"><h2>🎓 Trilha Base</h2>
      ${d.trilha.length ? d.trilha.map((m) => linhaMissao(m, 'Mission ' + m.ordem + (m.tema ? ' · ' + m.tema : ''))).join('') : '<p class="vazio">A Trilha Base ainda não foi carregada.</p>'}</div>
    <div class="panel caixa"><h2>💪 Meu reforço</h2>
      <p>Treino rápido de 4 cadeados sorteados do ${esc(serie)} ano. <span class="pt">${d.reforco.feitos ? d.reforco.feitos + (d.reforco.feitos === 1 ? ' treino feito' : ' treinos feitos') : ''}</span></p>
      <p>${d.reforco.atual ? `<a class="btn" href="${caso(d.reforco.atual)}">Continuar o treino ›</a>`
        : d.reforco.disponivel ? '<button class="btn" type="button" id="treinar">Treinar ›</button>' : '<span class="pt">Ainda não há exercícios curtos para esta série.</span>'}</p></div>
    <div class="panel caixa"><h2>📝 Questionários abertos</h2>
      ${d.questionarios.length ? d.questionarios.map((q) => `<p><a class="btn alt" href="./questionario.html?id=${encodeURIComponent(q.id)}">${esc(q.titulo)}</a> <span class="pt">${q.total} questões</span></p>`).join('') : '<p class="vazio">Nenhum questionário aberto para esta série agora.</p>'}</div>
    <div class="panel caixa"><h2>📄 TDAs abertas</h2>
      ${d.tdas.length ? d.tdas.map((q) => `<p><a class="btn alt" href="./tda.html?id=${encodeURIComponent(q.id)}">${esc(q.titulo)}</a>${q.modo === 'grupo' ? ' <span class="pt">· em grupo</span>' : ''}</p>`).join('') : '<p class="vazio">Nenhuma TDA aberta para esta série agora.</p>'}</div>`;

  document.querySelectorAll('[data-serie]').forEach((b) => { b.onclick = () => abrir(b.dataset.serie); });
  $('sair-teste').onclick = () => sairDosTestes();
  $('recomecar').onclick = async () => {
    if (!confirm('Recomeçar? Apaga as SUAS jogadas e treinos do modo teste (de todas as séries).')) return;
    $('recomecar').disabled = true;
    try { desenhar(await chamar('demoRecomecar')); } catch (e) { aviso(e.message); }
  };
  if ($('treinar')) {
    $('treinar').onclick = async () => {
      $('treinar').disabled = true;
      try { location.href = (await chamar('demoNovoReforco')).url; } catch (e) { $('treinar').disabled = false; aviso(e.message); }
    };
  }
}

function aviso(t) { $('aviso').className = 'aviso-pagina erro'; $('aviso').textContent = t; }

function escolher() {
  $('conteudo').innerHTML = `<div class="panel caixa"><h2>🧪 Modo Aluno teste</h2>
    <p>Escolha a série para experimentar o app como um aluno. Nada vale nota nem é gravado nas listas.</p>
    <p class="linha-turma">${SERIES.map((s) => `<button type="button" class="btn" data-serie="${s.charAt(0)}">${s} ano</button>`).join(' ')}</p></div>`;
  document.querySelectorAll('[data-serie]').forEach((b) => { b.onclick = () => abrir(b.dataset.serie); });
}

async function abrir(n) {
  marcarDemo(n);
  $('conteudo').innerHTML = '<div class="carregando">Carregando…</div>';
  try { desenhar(await chamar('demoEstado')); } catch (e) {
    marcarDemo('');
    $('conteudo').innerHTML = `<div class="panel caixa"><h2>Modo Aluno teste</h2><p class="aviso-pagina erro">${esc(e.message)}</p></div>`;
  }
}

(async () => {
  const u = await exigirLogin();
  mostrarConta(u);
  const { demo } = modoTeste();
  if (demo) abrir(demo); else escolher();
})();
