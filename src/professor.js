/** Painel do professor (1ª parte): colar o JSON dos casos, abrir/fechar, jogar e excluir. */
import { $, esc, exigirLogin, mostrarConta } from './comum.js';
import { chamar } from './servidor.js';

let casos = [];

function aviso(texto, ehErro) {
  const el = $('aviso');
  el.className = 'aviso-pagina' + (ehErro ? ' erro' : '');
  el.textContent = texto;
}

function desenharLista() {
  $('lista').innerHTML = casos.length ? `<div class="table-wrap"><table class="tabela-prof">
    <thead><tr><th>Série</th><th>Caso</th><th>Situação</th><th>Alunos</th><th></th></tr></thead>
    <tbody>${casos.map((c) => `<tr>
      <td>${esc(c.serie)}</td>
      <td><b>${esc(c.titulo)}</b><div class="pt">${esc(c.id)} · ${esc(c.mes)} · ${c.travas} cadeados</div></td>
      <td><span class="situacao ${c.status === 'aberto' ? 'aberto' : ''}">${c.status === 'aberto' ? 'Aberto' : 'Rascunho'}</span></td>
      <td>${c.concluiram} / ${c.jogaram} concluíram</td>
      <td class="acoes">
        <a class="btn alt" href="./caso.html?caso=${encodeURIComponent(c.id)}">▶ Jogar</a>
        <button class="btn ${c.status === 'aberto' ? 'alt' : ''}" type="button" data-status="${esc(c.id)}" data-para="${c.status === 'aberto' ? 'rascunho' : 'aberto'}">${c.status === 'aberto' ? 'Fechar' : 'Abrir'}</button>
        <button class="btn alt" type="button" data-excluir="${esc(c.id)}">Excluir</button>
      </td></tr>`).join('')}</tbody></table></div>` : '<p class="vazio">Nenhum caso ainda. Cole o JSON acima e clique em Importar.</p>';
}

async function acao(botao, fn) {
  botao.disabled = true;
  try { await fn(); } catch (e) { aviso(e.message, true); } finally { botao.disabled = false; }
}

(async () => {
  const u = await exigirLogin();
  mostrarConta(u, ' · <a href="./">Missões</a>');
  $('conteudo').innerHTML = `
    <div class="panel caixa">
      <h2>IMPORTAR CASOS</h2>
      <p>Cole o JSON de um ou mais casos (o mesmo formato do app atual). Caso com o mesmo <b>id</b> é substituído e mantém a situação.</p>
      <textarea class="json" id="json" spellcheck="false" placeholder='{ "id": "...", "serie": "7º", "mes": "2027-02", "titulo": "...", "evidencias": [], "travas": [ ... ] }'></textarea>
      <p><button class="btn" type="button" id="importar">IMPORTAR</button></p>
      <p class="aviso-pagina" id="aviso" aria-live="polite"></p>
    </div>
    <div class="panel caixa"><h2>CASOS</h2><div id="lista"><div class="carregando">LOADING…</div></div></div>`;

  try { casos = await chamar('profListarCasos'); desenharLista(); } catch (e) {
    $('lista').innerHTML = `<p class="aviso-pagina erro">${esc(e.message)}</p>`;
    return;
  }

  $('importar').onclick = () => acao($('importar'), async () => {
    const texto = $('json').value.trim();
    if (!texto) { aviso('Cole o JSON primeiro.', true); return; }
    const r = await chamar('profImportarCasos', texto);
    casos = r.casos;
    desenharLista();
    $('json').value = '';
    aviso(r.importados === 1 ? '✅ 1 caso importado (fica como rascunho até você abrir).' : `✅ ${r.importados} casos importados (ficam como rascunho até você abrir).`);
  });

  $('lista').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.status) acao(b, async () => { casos = await chamar('profStatusCaso', b.dataset.status, b.dataset.para); desenharLista(); aviso(''); });
    if (b.dataset.excluir) {
      const c = casos.find((x) => x.id === b.dataset.excluir);
      if (!confirm(`Excluir o caso "${c ? c.titulo : b.dataset.excluir}"? As jogadas dos alunos continuam guardadas.`)) return;
      acao(b, async () => { casos = await chamar('profExcluirCaso', b.dataset.excluir); desenharLista(); aviso('Caso excluído.'); });
    }
  });
})();
