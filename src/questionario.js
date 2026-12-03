/**
 * Questionário do aluno: questões sem o gabarito, contagem regressiva com envio automático e registro de saídas da tela.
 * O professor abre qualquer questionário em modo teste (vê a nota, nada é gravado).
 */
import { $, esc, exigirLogin, mostrarConta } from './comum.js';
import { chamar } from './servidor.js';

const id = new URLSearchParams(location.search).get('id') || '';
const LETRAS = ['A', 'B', 'C', 'D', 'E'];
let quiz = null;
let enviando = false;

// ---------- Saídas da tela ----------
// Um site não consegue bloquear outras abas: aqui só percebemos a saída, avisamos o aluno e registramos para o professor.
// A contagem fica guardada no navegador para não zerar se o aluno recarregar. Saídas curtas (até 5 s) não contam;
// recarregar ou fechar a página no meio sempre conta.
const TOLERANCIA_SAIDA_MS = 5000;
const monitor = { chave: '', dados: null, ausente: false, inicio: 0 };
let temporizadorAviso;

function gravarMonitor() {
  if (!monitor.chave) return;
  try { localStorage.setItem(monitor.chave, JSON.stringify(monitor.dados)); } catch (e) { /* sem armazenamento: só na memória */ }
}
function iniciarMonitor(chave) {
  monitor.chave = 'saidas:' + chave;
  try { monitor.dados = JSON.parse(localStorage.getItem(monitor.chave)) || null; } catch (e) { monitor.dados = null; }
  monitor.dados = monitor.dados || { vezes: 0, ms: 0, desde: 0 };
  if (monitor.dados.desde) registrarVolta(monitor.dados.desde, true);
}
function pararMonitor() {
  try { localStorage.removeItem(monitor.chave); } catch (e) { /* ignora */ }
  monitor.chave = '';
}
const saidasAtuais = () => (monitor.chave && monitor.dados ? { vezes: monitor.dados.vezes, segundos: Math.round(monitor.dados.ms / 1000) } : { vezes: 0, segundos: 0 });
function saiu() {
  if (!monitor.chave || monitor.ausente) return;
  monitor.ausente = true;
  monitor.inicio = Date.now();
  monitor.dados.desde = monitor.inicio;
  gravarMonitor();
}
function voltou() {
  if (!monitor.chave || !monitor.ausente) return;
  monitor.ausente = false;
  registrarVolta(monitor.inicio, false);
}
function registrarVolta(desde, contaSempre) {
  const duracao = Date.now() - desde;
  monitor.dados.desde = 0;
  if (contaSempre || duracao >= TOLERANCIA_SAIDA_MS) {
    monitor.dados.vezes += 1;
    monitor.dados.ms += duracao;
    const a = $('aviso-saida');
    if (a) {
      a.textContent = `⚠️ Você saiu da tela do questionário (${monitor.dados.vezes} ${monitor.dados.vezes === 1 ? 'vez' : 'vezes'}). Isso fica registrado para o professor.`;
      a.hidden = false;
      clearTimeout(temporizadorAviso);
      temporizadorAviso = setTimeout(() => { a.hidden = true; }, 7000);
    }
  }
  gravarMonitor();
}
document.addEventListener('visibilitychange', () => (document.hidden ? saiu() : voltou()));
window.addEventListener('blur', saiu);
window.addEventListener('focus', voltou);

// ---------- Tela ----------
function marcadas() {
  return quiz.questoes.map((_, i) => {
    const el = document.querySelector(`input[name="q${i}"]:checked`);
    return el ? Number(el.value) : null;
  });
}

let fim = 0;
let relogio = null;
function atualizarBarra() {
  const feitas = marcadas().filter((m) => m !== null).length;
  let t = `${feitas}/${quiz.questoes.length} respondidas`;
  if (fim) {
    const falta = Math.max(0, fim - Date.now());
    const min = Math.floor(falta / 60000), seg = Math.floor((falta % 60000) / 1000);
    t = `⏱ ${min}:${String(seg).padStart(2, '0')} · ` + t;
    $('barra-quiz').classList.toggle('pouco', falta < 60000);
  }
  $('barra-quiz').textContent = t;
}

function desenhar() {
  $('conteudo').innerHTML = `
    <div class="panel caixa">
      <h2>${esc(quiz.titulo)}</h2>
      ${quiz.teste ? '<p class="aviso-pagina">Modo teste do professor: você vê a nota no final e nada é gravado.</p>' : ''}
      ${quiz.ate ? `<p>Aberto até <b>${esc(quiz.ate)}</b>. Quando o tempo acabar, o que você marcou é enviado sozinho.</p>` : ''}
      ${quiz.monitorar && !quiz.teste ? '<p class="pt">⚠️ Fique nesta tela até terminar: sair para outras abas ou janelas fica registrado para o professor.</p>' : ''}
    </div>
    <div class="barra-quiz" id="barra-quiz"></div>
    <p class="aviso-pagina erro aviso-saida" id="aviso-saida" hidden></p>
    <form id="form-quiz">
      ${quiz.questoes.map((q, i) => `
        <div class="panel caixa questao" id="questao-${i}">
          <span class="selo-missao">Questão ${i + 1}</span>
          ${q.texto_apoio ? `<div class="apoio">${esc(q.texto_apoio)}</div>` : ''}
          <p class="enunciado">${esc(q.enunciado)}</p>
          ${q.alternativas.map((a, j) => `<label class="opcao"><input type="radio" name="q${i}" value="${j}"><span><b>${LETRAS[j]})</b> ${esc(a)}</span></label>`).join('')}
        </div>`).join('')}
      <p class="linha-turma"><button class="btn" type="submit" id="enviar">ENVIAR RESPOSTAS</button>
        <a class="btn alt" href="./" id="sair-quiz">Sair sem enviar</a></p>
    </form>`;
  $('form-quiz').addEventListener('change', atualizarBarra);
  $('form-quiz').addEventListener('submit', (e) => {
    e.preventDefault();
    const faltando = marcadas().map((m, i) => (m === null ? i + 1 : 0)).filter(Boolean);
    if (faltando.length) {
      alert('Responda todas as questões. Faltam: ' + faltando.join(', '));
      $('questao-' + (faltando[0] - 1)).scrollIntoView({ behavior: 'smooth' });
      return;
    }
    if (!confirm('Enviar as respostas? Depois de enviar não dá para mudar.')) return;
    enviar(false);
  });
  $('sair-quiz').addEventListener('click', (e) => { if (!confirm('Sair sem enviar? O que você marcou será perdido.')) e.preventDefault(); });
  if (quiz.restanteMs != null) {
    fim = Date.now() + quiz.restanteMs;
    relogio = setInterval(() => {
      if (Date.now() >= fim) { clearInterval(relogio); enviar(true); return; }
      atualizarBarra();
    }, 1000);
  }
  atualizarBarra();
}

async function enviar(automatico) {
  if (enviando) return;
  enviando = true;
  $('enviar').disabled = true;
  try {
    const r = await chamar('alunoResponder', quiz.id, marcadas(), saidasAtuais(), automatico);
    clearInterval(relogio);
    pararMonitor();
    $('conteudo').innerHTML = `<div class="panel caixa"><h2>${r.teste ? 'RESULTADO DO TESTE' : 'ENVIADO!'}</h2>
      ${r.teste ? `<p>Acertos: <b>${r.pontuacao} de ${r.total}</b> (${String(r.percentual).replace('.', ',')}%).</p>
        <p class="pt">${r.acertos.map((a, i) => 'Q' + (i + 1) + (a ? ' ✔' : ' ✘')).join(' · ')}</p><p class="pt">Modo teste: nada foi gravado.</p>`
        : `<p>${automatico ? '⏱ O tempo acabou: o que você marcou foi enviado (as questões em branco contam como erro).' : 'Suas respostas foram enviadas. 😊'}</p>`}
      <p><a class="btn" href="${r.teste ? './professor.html#questionarios' : './'}">VOLTAR</a></p></div>`;
  } catch (e) {
    enviando = false;
    $('enviar').disabled = false;
    alert(e.message);
    if (automatico) location.href = './';
  }
}

(async () => {
  const u = await exigirLogin();
  mostrarConta(u, ' · <a href="./">Início</a>');
  try {
    quiz = await chamar('alunoAbrirQuestionario', id);
  } catch (e) {
    $('conteudo').innerHTML = `<div class="panel caixa"><h2>OOPS!</h2><p>${esc(e.message)}</p><p><a class="btn alt" href="./">VOLTAR</a></p></div>`;
    return;
  }
  desenhar();
  if (quiz.monitorar && !quiz.teste) iniciarMonitor('q:' + quiz.id);
})();
