/**
 * Saídas da tela durante uma atividade (questionário ou TDA).
 * Um site não consegue bloquear outras abas: aqui só percebemos a saída, avisamos o aluno e registramos para o professor.
 * A contagem fica guardada no navegador para não zerar se o aluno recarregar. Saídas curtas (até 5 s) não contam;
 * recarregar ou fechar a página no meio sempre conta. Depois de "Abrir o Canva", a saída seguinte (até 3 min) não conta.
 */
const TOLERANCIA_SAIDA_MS = 5000;
const TEMPO_BUSCAR_LINK_MS = 3 * 60 * 1000;
const PRAZO_PARA_SAIR_MS = 60 * 1000;

const m = { chave: '', dados: null, ausente: false, inicio: 0, liberarLink: 0, saidaLink: false, aviso: null, voltouDoLink: null };
let temporizador;

function gravar() {
  if (!m.chave) return;
  try { localStorage.setItem(m.chave, JSON.stringify(m.dados)); } catch (e) { /* sem armazenamento: só na memória */ }
}

function registrarVolta(desde, contaSempre) {
  const duracao = Date.now() - desde;
  m.dados.desde = 0;
  const peloLink = m.saidaLink && !contaSempre;
  m.saidaLink = false;
  const arquivo = m.arquivo;
  m.arquivo = false;
  if (peloLink && duracao <= TEMPO_BUSCAR_LINK_MS) {
    if (m.voltouDoLink && !arquivo) m.voltouDoLink();
    gravar();
    return;
  }
  if (contaSempre || duracao >= TOLERANCIA_SAIDA_MS) {
    m.dados.vezes += 1;
    m.dados.ms += duracao;
    const a = m.aviso && m.aviso();
    if (a) {
      a.textContent = `⚠️ Você saiu da tela da atividade (${m.dados.vezes} ${m.dados.vezes === 1 ? 'vez' : 'vezes'}). Isso fica registrado para o professor.`;
      a.hidden = false;
      clearTimeout(temporizador);
      temporizador = setTimeout(() => { a.hidden = true; }, 7000);
    }
  }
  gravar();
}

function saiu() {
  if (!m.chave || m.ausente) return;
  m.ausente = true;
  m.saidaLink = !!m.liberarLink && Date.now() - m.liberarLink <= PRAZO_PARA_SAIR_MS;
  m.liberarLink = 0;
  m.inicio = Date.now();
  m.dados.desde = m.inicio;
  gravar();
}
function voltou() {
  if (!m.chave || !m.ausente) return;
  m.ausente = false;
  registrarVolta(m.inicio, false);
}
document.addEventListener('visibilitychange', () => (document.hidden ? saiu() : voltou()));
window.addEventListener('blur', saiu);
window.addEventListener('focus', voltou);

/** Começa a contar. aviso: função que devolve o elemento do aviso; voltouDoLink: chamado ao voltar do Canva. */
export function iniciarMonitor(chave, aviso, voltouDoLink) {
  m.chave = 'saidas:' + chave;
  m.aviso = aviso;
  m.voltouDoLink = voltouDoLink || null;
  try { m.dados = JSON.parse(localStorage.getItem(m.chave)) || null; } catch (e) { m.dados = null; }
  m.dados = m.dados || { vezes: 0, ms: 0, desde: 0 };
  m.ausente = false;
  if (m.dados.desde) registrarVolta(m.dados.desde, true);
}

/** Para de contar; apagar = esquecer a contagem (a atividade foi enviada). */
export function pararMonitor(apagar) {
  if (apagar && m.chave) { try { localStorage.removeItem(m.chave); } catch (e) { /* ignora */ } }
  m.chave = '';
}

export const saidasAtuais = () => (m.chave && m.dados ? { vezes: m.dados.vezes, segundos: Math.round(m.dados.ms / 1000) } : { vezes: 0, segundos: 0 });

/** Zera depois de um envio (na TDA o aluno pode reenviar: só conta o que vier depois). */
export function zerarSaidas() {
  if (!m.dados) return;
  m.dados.vezes = 0;
  m.dados.ms = 0;
  gravar();
}

/** O aluno vai sair para buscar o link (Canva): a próxima saída, se voltar em até 3 min, não conta. */
export function liberarSaidaParaLink() { m.liberarLink = Date.now(); }
/** Janela de escolher arquivo (anexo): não conta como saída se voltar logo (sem o aviso do link). */
export function liberarSaidaParaArquivo() { m.liberarLink = Date.now(); m.arquivo = true; }
