/**
 * Aba Configurações (como no app antigo): professores com acesso ao painel, equipe diretiva (só ver) e Canva nas TDAs.
 * Cadastro aberto/fechado fica na aba Turmas, faixas de nível na aba Alunos e faixas do bônus em Entregas diárias.
 */
import { $, esc } from './comum.js';
import { chamar } from './servidor.js';

let dadosEmCache = null;

function aviso(texto, ehErro) {
  $('aviso-config').className = 'aviso-pagina' + (ehErro ? ' erro' : '');
  $('aviso-config').textContent = texto;
}

function preencher(c) {
  $('cfg-fixos').innerHTML = c.fixos.length ? 'Sempre têm acesso (definidos na Vercel): ' + c.fixos.map((e) => `<b>${esc(e)}</b>`).join(', ') : '';
  $('cfg-professores').value = c.professores.join('\n');
  $('cfg-equipe').value = c.equipe.join('\n');
  $('cfg-canva').value = c.canvaLiberado ? 'sim' : 'nao';
}

export async function abrirConfig() {
  if (dadosEmCache) { preencher(dadosEmCache); return; }
  try {
    dadosEmCache = await chamar('profConfig');
    preencher(dadosEmCache);
  } catch (e) { aviso(e.message, true); }
}

export function montarConfig(el) {
  el.innerHTML = `<div class="panel caixa">
      <h2>Configurações</h2>
      <h3 class="sub">Professores com acesso ao painel</h3>
      <p class="pt" id="cfg-fixos"></p>
      <textarea class="json curto" id="cfg-professores" spellcheck="false" placeholder="um e-mail por linha (ou separados por vírgula)"></textarea>
      <h3 class="sub">Equipe diretiva (só ver)</h3>
      <p class="pt">Esses e-mails veem turmas, alunos, questionários, TDAs, entregas diárias e relatórios, sem poder alterar nada.
        Envie a eles o link do app (o mesmo dos alunos); quem não estiver em nenhuma lista nunca vê o painel.</p>
      <textarea class="json curto" id="cfg-equipe" spellcheck="false" placeholder="direcao@escola, coordenacao@escola"></textarea>
      <div class="link-box"><code id="link-equipe"></code><button class="btn alt" type="button" id="copiar-link-equipe">Copiar</button></div>
      <h3 class="sub">Canva e link nas TDAs</h3>
      <p class="linha-turma"><select class="filtro" id="cfg-canva"><option value="sim">Liberado (cada TDA pode bloquear)</option><option value="nao">Bloqueado em todas as TDAs</option></select></p>
      <p class="pt">Bloqueado, o aluno não vê o botão do Canva nem o campo de link (só o editor de texto).</p>
      <p><button class="btn" type="button" id="cfg-salvar">Salvar</button></p>
      <div class="aviso-pagina" id="aviso-config" aria-live="polite"></div>
    </div>`;
  $('link-equipe').textContent = location.origin + '/';
  $('copiar-link-equipe').onclick = async () => {
    try { await navigator.clipboard.writeText($('link-equipe').textContent); aviso('✅ Link copiado.'); } catch (e) { aviso('Não deu para copiar. Selecione o link e copie.', true); }
  };
  $('cfg-salvar').onclick = async () => {
    const b = $('cfg-salvar');
    b.disabled = true;
    try {
      dadosEmCache = await chamar('profSalvarConfig', { professores: $('cfg-professores').value, equipe: $('cfg-equipe').value, canvaLiberado: $('cfg-canva').value === 'sim' });
      preencher(dadosEmCache);
      aviso('✅ Configurações salvas. Valem em até 1 minuto.');
    } catch (e) { aviso(e.message, true); } finally { b.disabled = false; }
  };
}
