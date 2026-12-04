/**
 * Recuperação da TDA (2ª chance) do aluno: as 10 atividades.
 * Regras → uma questão por vez (uma resposta e acabou, sem dicas, sem voltar) → resultado com a correção de cada questão.
 * Saídas da tela registradas para o professor. Se a liberação acaba, o servidor fecha: o que faltou vale zero.
 */
import { $, esc, exigirLogin, mostrarConta } from './comum.js';
import { chamar } from './servidor.js';
import { iniciarMonitor, pararMonitor, saidasAtuais } from './saidas.js';
import { htmlCorrecaoRec } from './rec-correcao.js';
import { abrirFicha } from './ficha-janela.js';

document.addEventListener('click', (e) => {
  const f = e.target.closest('[data-ficha]');
  if (f) abrirFicha(f.dataset.ficha, f);
});

const id = new URLSearchParams(location.search).get('id') || '';
const LETRAS = ['A', 'B', 'C', 'D'];
const voltar = `./tda.html?id=${encodeURIComponent(id)}`;
let v = null;
let fim = 0;
let relogio = null;
let enviando = false;

function erroTela(msg) {
  clearInterval(relogio);
  $('conteudo').innerHTML = `<div class="panel caixa"><h2>OOPS!</h2><p>${esc(msg)}</p><p><a class="btn alt" href="${voltar}">← VOLTAR</a></p></div>`;
}

function iniciarRelogio() {
  clearInterval(relogio);
  if (v.restanteMs == null) return;
  fim = Date.now() + v.restanteMs;
  const tic = () => {
    const b = $('barra-quiz');
    if (!b) return;
    const falta = Math.max(0, fim - Date.now());
    const min = Math.floor(falta / 60000), seg = Math.floor((falta % 60000) / 1000);
    b.textContent = `⏱ ${min}:${String(seg).padStart(2, '0')} · Questão ${v.questao ? v.questao.numero : v.respondidas} de ${v.total}`;
    b.classList.toggle('pouco', falta < 120000);
    if (falta <= 0) { clearInterval(relogio); carregar(false); }
  };
  tic();
  relogio = setInterval(tic, 1000);
}

function regras() {
  $('conteudo').innerHTML = `<div class="panel caixa">
    <h2>🔁 RECUPERAÇÃO · ${esc(v.titulo)}</h2>
    <p><b>Leia antes de começar:</b></p>
    <ul>
      <li>São <b>${v.total} questões</b>, valendo <b>1 ponto cada</b> (nota de 0 a 10).</li>
      <li><b>Uma resposta por questão:</b> depois de responder, não dá para voltar nem mudar.</li>
      <li>Sem dicas. Leia o texto de cada questão com atenção.</li>
      <li>Fique nesta tela: sair para outras abas ou janelas fica registrado para o professor.</li>
      <li>A recuperação está liberada até <b>${esc(v.ate)}</b>. Se o tempo acabar ou o professor encerrar, <b>as questões que faltarem valem zero</b>.</li>
      <li>Fica valendo a <b>maior nota</b> entre a TDA, a reescrita e a recuperação.</li>
    </ul>
    <p><button class="btn" type="button" id="comecar">▶ COMEÇAR A QUESTÃO 1</button> <a class="btn alt" href="${voltar}">← Voltar</a></p>
  </div>`;
  $('comecar').addEventListener('click', async () => {
    $('comecar').disabled = true;
    pararMonitor(true); // começa do zero: esquece contagens antigas deste navegador
    try { v = await chamar('alunoRecAvaliacao', id, true); desenhar(); } catch (e) { erroTela(e.message); }
  });
}

function questao() {
  const q = v.questao;
  $('conteudo').innerHTML = `
    <div class="barra-quiz" id="barra-quiz"></div>
    <p class="aviso-pagina erro aviso-saida" id="aviso-saida" hidden></p>
    <form class="panel caixa questao" id="form-q">
      <span class="selo-missao">Questão ${q.numero} de ${v.total}</span>
      ${q.contexto ? `<div class="apoio">${esc(q.contexto)}</div>` : ''}
      <p class="enunciado">${esc(q.enunciado)}</p>
      ${q.opcoes.map((o, j) => `<label class="opcao"><input type="radio" name="op" value="${j}"><span><b>${LETRAS[j]})</b> ${esc(o)}</span></label>`).join('')}
      <p class="pt">⚠️ Depois de responder não dá para voltar.</p>
      <p><button class="btn" type="submit" id="responder">RESPONDER ›</button></p>
    </form>`;
  iniciarMonitor('r:' + id, () => $('aviso-saida'));
  iniciarRelogio();
  $('form-q').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (enviando) return;
    const marcada = document.querySelector('input[name="op"]:checked');
    if (!marcada) { alert('Escolha uma das opções.'); return; }
    enviando = true;
    $('responder').disabled = true;
    try {
      v = await chamar('alunoRecResponder', id, q.numero, Number(marcada.value), saidasAtuais());
      desenhar();
    } catch (x) {
      alert(x.message);
      $('responder').disabled = false;
    } finally { enviando = false; }
  });
}

function resultado() {
  clearInterval(relogio);
  pararMonitor(true);
  $('conteudo').innerHTML = `<div class="panel caixa">
      <h2>🔁 RECUPERAÇÃO · RESULTADO</h2>
      <div class="resumo"><div><b>${v.nota} / 10</b><span>${v.acertos} de ${v.total} acertos</span></div></div>
      ${v.motivo === 'tempo' ? '<p class="aviso-pagina">⏱ A liberação acabou antes de você terminar: as questões que faltaram valeram zero.</p>' : ''}
      <p>Fica valendo a maior nota entre a TDA, a reescrita e a recuperação. Veja abaixo a correção de cada questão.</p>
      <p><a class="btn alt" href="${voltar}">← VOLTAR PARA A TDA</a></p>
    </div>
    ${htmlCorrecaoRec(v.correcao, true)}
    <p><a class="btn alt" href="${voltar}">← VOLTAR PARA A TDA</a></p>`;
}

function desenhar() {
  if (v.regras) regras();
  else if (v.fim) resultado();
  else questao();
}

async function carregar(comecar) {
  try { v = await chamar('alunoRecAvaliacao', id, comecar); desenhar(); } catch (e) { erroTela(e.message); }
}

(async () => {
  const u = await exigirLogin();
  mostrarConta(u, ' · <a href="./">Início</a>');
  carregar(false);
})();
