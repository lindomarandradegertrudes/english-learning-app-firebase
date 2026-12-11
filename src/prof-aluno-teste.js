/**
 * Aba "Aluno teste" (igual ao app antigo): entrar como Aluno Teste (grava de verdade, fora das listas) e o link de
 * demonstração (só e-mails autorizados, Ligar/Desligar, Quem usou, Apagar todos os dados de teste).
 */
import { $, esc } from './comum.js';
import { chamar } from './servidor.js';

let dados = null;
let carregando = false;

function aviso(texto, ehErro) {
  $('aviso-at').className = 'aviso-pagina' + (ehErro ? ' erro' : '');
  $('aviso-at').textContent = texto;
}
const quando = (ms) => (ms ? new Date(ms).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—');

function desenhar() {
  const d = dados;
  $('at-status').innerHTML = d.ligado ? '<b class="situacao aberto">Ligado</b>' : '<b class="erro-texto">Desligado</b>';
  $('at-alternar').textContent = d.ligado ? 'Desligar' : 'Ligar';
  $('at-autorizados').innerHTML = `Sempre podem usar: <b>professores</b> (${d.professores.map(esc).join(', ') || '—'})${d.equipe.length ? ` e a <b>equipe diretiva</b> (${d.equipe.map(esc).join(', ')})` : ''}.`;
  $('at-extras').value = d.extras.join('\n');
  $('at-visitantes').innerHTML = d.visitantes.length
    ? `<div class="table-wrap"><table class="tabela-prof"><thead><tr><th>Conta</th><th>Jogadas</th><th>Concluídas</th><th>Último uso</th></tr></thead><tbody>
      ${d.visitantes.map((v) => `<tr><td>${esc(v.email)}</td><td>${v.jogadas}</td><td>${v.concluidas}</td><td>${quando(v.ultimo)}</td></tr>`).join('')}</tbody></table></div>`
    : '<p class="vazio">Ninguém usou o modo teste ainda.</p>';
}

export async function abrirAlunoTeste() {
  if (dados || carregando) {
    if (dados) desenhar();
    return;
  }
  carregando = true;
  try { dados = await chamar('profAlunoTeste'); desenhar(); } catch (e) { aviso(e.message, true); }
  finally { carregando = false; }
}

async function acao(b, fn) {
  b.disabled = true;
  try { await fn(); } catch (e) { aviso(e.message, true); } finally { b.disabled = false; }
}

export function montarAlunoTeste(el) {
  el.innerHTML = `<div class="panel caixa">
      <h2>🧪 Entrar como Aluno Teste <span class="pt">(só você · grava resultados)</span></h2>
      <p>Abre o app do aluno, numa aba nova, como o <b>Aluno Teste</b> da série. Tudo é gravado de verdade: entregas de TDA (que você corrige),
        recuperação (com "🔄 Zerar"), reescrita, questionários, casos e ciclos, Meu reforço. O Aluno Teste fica na turma "TESTE" da série,
        <b>fora</b> das listas, médias, níveis, grupos e relatórios; aparece só dentro da TDA ou do questionário, para você corrigir.</p>
      <p>Ele <b>segue qualquer turma da série</b>: o que estiver aberto para alguma turma (questionário, TDA, reescrita, ciclo) está aberto para ele.
        Na TDA em grupo ele faz sozinho. Na TDA, o botão "🗑 Apagar o envio (teste)" volta a TDA a pendente.</p>
      <p class="linha-turma">${['6', '7', '8', '9'].map((n) => `<a class="btn" href="./?como=${n}" target="_blank" rel="noopener">🧪 Aluno Teste ${n}º ↗</a>`).join(' ')}</p>
    </div>
    <div class="panel caixa">
      <div class="linha-turma"><h2 style="margin:0">🧪 Link de demonstração</h2><span id="at-status"></span><span class="espaco"></span>
        <button class="btn alt" type="button" id="at-alternar">…</button></div>
      <p>Para professores de outras áreas, direção e coordenação experimentarem o que o aluno vê, <b>sem cadastro e sem gravar nada</b>:
        escolhem a série (6º ao 9º) e jogam os casos do ano em qualquer degrau (inclusive rascunhos), a Trilha Base inteira, o Meu reforço,
        os questionários e as TDAs abertos. Nada vale nota nem aparece em notas, níveis, relatórios ou listas de alunos.</p>
      <p class="pt" id="at-autorizados"></p>
      <label class="campo">Outros e-mails autorizados (um por linha). Aluno cadastrado nunca pode usar: no teste, o 3º erro revela a resposta.
        <textarea class="json curto" id="at-extras" spellcheck="false" placeholder="colega.de.matematica@escola"></textarea></label>
      <p><button class="btn" type="button" id="at-salvar">Salvar e-mails</button></p>
      <div class="link-box"><code id="at-link"></code><button class="btn alt" type="button" id="at-copiar">Copiar</button><a class="btn alt" id="at-abrir" target="_blank" rel="noopener">Abrir ↗</a></div>
      <div class="aviso-pagina" id="aviso-at" aria-live="polite"></div>
    </div>
    <div class="panel caixa">
      <div class="linha-turma"><h2 style="margin:0">Quem usou</h2><span class="espaco"></span>
        <button class="btn alt" type="button" id="at-limpar">🗑 Apagar todos os dados de teste</button></div>
      <div id="at-visitantes"><div class="carregando">Carregando…</div></div>
    </div>`;
  const link = location.origin + '/teste.html';
  $('at-link').textContent = link;
  $('at-abrir').href = link;
  $('at-copiar').onclick = async () => {
    try { await navigator.clipboard.writeText(link); aviso('✅ Link copiado.'); } catch (e) { aviso('Não deu para copiar. Selecione o link e copie.', true); }
  };
  $('at-alternar').onclick = () => acao($('at-alternar'), async () => {
    dados = await chamar('profSalvarAlunoTeste', { ligado: !dados.ligado, extras: dados.extras.join('\n') });
    desenhar();
    aviso(dados.ligado ? '✅ Link de demonstração ligado.' : 'Link de demonstração desligado.');
  });
  $('at-salvar').onclick = () => acao($('at-salvar'), async () => {
    dados = await chamar('profSalvarAlunoTeste', { ligado: dados.ligado, extras: $('at-extras').value });
    desenhar();
    aviso('✅ E-mails salvos. Valem em até 1 minuto.');
  });
  $('at-limpar').onclick = () => {
    if (!confirm('Apagar TODOS os dados de teste? Some tudo dos Alunos Teste (6º ao 9º: entregas, notas, reescritas, recuperações, jogadas, treinos) e todas as jogadas do link de demonstração. Não tem volta.')) return;
    acao($('at-limpar'), async () => { dados = await chamar('profLimparTeste'); desenhar(); aviso('Dados de teste apagados.'); });
  };
}
