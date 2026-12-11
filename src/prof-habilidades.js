/**
 * Aba HABILIDADES do professor, por série: a ficha de cada habilidade (padrão do app atual, editável),
 * o banco dos treinos de recuperação (cadeados dos casos com etiqueta + exercícios gerados no claude.ai)
 * e o material novo: copiar o pedido, colar a resposta, conferir e liberar.
 */
import { montarMapa, abrirMapa } from './prof-mapa.js';
import { $, esc } from './comum.js';
import { chamar } from './servidor.js';

const SERIES = [['6º', '6º ano'], ['7º', '7º ano'], ['8º', '8º ano'], ['9º', '9º ano'], ['base', 'Trilha Base']];
const LETRAS = ['A', 'B', 'C', 'D'];

const hb = { serie: '7º', lista: [], aberta: '', pedido: '', exs: null, editando: false };
const cacheSeries = new Map();
const cacheDetalhes = new Map();

function aviso(texto, ehErro) {
  const el = $('aviso-hab');
  el.className = 'aviso-pagina' + (ehErro ? ' erro' : '');
  el.textContent = texto;
}

async function acao(botao, fn) {
  if (botao) botao.disabled = true;
  try { await fn(); } catch (e) { aviso(e.message, true); } finally { if (botao) botao.disabled = false; }
}

function copiar(texto) {
  const campo = $('hab-pedido');
  campo.hidden = false;
  campo.value = texto;
  campo.focus();
  campo.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
  if (!ok && navigator.clipboard) navigator.clipboard.writeText(texto).then(() => {}, () => {});
  return ok;
}

const atual = () => hb.lista.find((h) => h.id === hb.aberta);

// ---------- Lista ----------

function seloFicha(h) {
  if (!h.ficha) return '<span class="nivel sem">sem ficha</span>';
  if (h.editada) return h.temPadrao ? '✏️ editada' : '✔ própria';
  if (h.compartilhada) return `✔ <span class="pt">(a mesma do ${esc(h.compartilhada)})</span>`;
  return '✔ padrão';
}

function desenharLista() {
  const linhas = hb.lista.map((h) => `<tr${h.id === hb.aberta ? ' class="sel"' : ''}>
      <td><b>${esc(h.nome)}</b><br><span class="pt">${esc(h.codigo || '')}${h.extra ? ' · nova' : ''}${h.extra && (h.chaves || []).length ? ' · 🔑 ' + h.chaves.map(esc).join(', ') : ''}</span></td>
      <td>${seloFicha(h)}</td>
      <td>${h.cadeadosCasos}</td>
      <td>${h.liberados}${h.ocultos ? ` <span class="pt">(+${h.ocultos} oculto${h.ocultos > 1 ? 's' : ''})</span>` : ''}</td>
      <td class="acoes"><button class="btn ${h.id === hb.aberta ? '' : 'alt'} mini" type="button" data-hab-abrir="${esc(h.id)}">${h.id === hb.aberta ? 'Aberta' : 'Abrir'}</button>${h.extra ? ` <button class="btn alt mini" type="button" data-hab-excluir-hab="${esc(h.id)}" title="Excluir esta habilidade criada por você">🗑</button>` : ''}</td>
    </tr>`).join('');
  $('hab-lista').innerHTML = hb.lista.length ? `<div class="table-wrap"><table class="tabela-prof">
      <thead><tr><th>Habilidade</th><th>Ficha</th><th>Cadeados dos casos</th><th>Exercícios liberados</th><th></th></tr></thead>
      <tbody>${linhas}</tbody></table></div>` : '<p>Nenhuma habilidade nesta série.</p>';
  $('hab-nova-area').hidden = hb.serie === 'base';
}

// ---------- Detalhe da habilidade ----------

function fichaVer(f) {
  let h = `<p>${esc(f.regra)}</p>`;
  if ((f.atencao || []).length) h += `<p><b>⚠️ Atenção</b></p><ul>${f.atencao.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>`;
  if ((f.exemplos || []).length) h += `<p><b>💬 Exemplos</b></p><ul>${f.exemplos.map((e) => `<li>${esc(e.en)} <span class="pt">— ${esc(e.pt)}</span></li>`).join('')}</ul>`;
  if (f.erro && f.erro.errado) h += `<p><b>🚫 Erro comum:</b> <s>${esc(f.erro.errado)}</s> → <b>${esc(f.erro.certo)}</b>${f.erro.porque ? ` <span class="pt">(${esc(f.erro.porque)})</span>` : ''}</p>`;
  if (f.check && f.check.pergunta) {
    h += `<p><b>✅ Check:</b> ${esc(f.check.pergunta)}</p><ul>${f.check.opcoes.map((o, k) => `<li>${k === f.check.correta ? '✔ ' : ''}${esc(o)}</li>`).join('')}</ul>`;
    if (f.check.explicacao) h += `<p class="pt">${esc(f.check.explicacao)}</p>`;
  }
  return `<div class="ficha-prof">${h}</div>`;
}

function fichaForm(f) {
  f = f || { regra: '', atencao: [], exemplos: [], erro: {}, check: null };
  const c = f.check || { pergunta: '', opcoes: [], correta: 0, explicacao: '' };
  const e = f.erro || {};
  return `<div class="ficha-prof">
    <label class="campo">Regra (explicação) — use **negrito** se quiser<textarea id="hf-regra" rows="4">${esc(f.regra)}</textarea></label>
    <label class="campo">⚠️ Atenção (um item por linha, até 5)<textarea id="hf-atencao" rows="3">${esc((f.atencao || []).join('\n'))}</textarea></label>
    <label class="campo">💬 Exemplos (um por linha: inglês | português, até 6)<textarea id="hf-exemplos" rows="4">${esc((f.exemplos || []).map((x) => `${x.en} | ${x.pt}`).join('\n'))}</textarea></label>
    <p class="linha-turma"><label>🚫 Errado <input class="filtro" id="hf-errado" value="${esc(e.errado || '')}"></label>
      <label>Certo <input class="filtro" id="hf-certo" value="${esc(e.certo || '')}"></label>
      <label>Por quê <input class="filtro" id="hf-porque" value="${esc(e.porque || '')}"></label></p>
    <label class="campo">✅ Check: pergunta (deixe vazio para não ter)<input class="filtro" id="hf-pergunta" value="${esc(c.pergunta || '')}"></label>
    <label class="campo">Alternativas do Check (uma por linha, de 2 a 4)<textarea id="hf-opcoes" rows="3">${esc((c.opcoes || []).join('\n'))}</textarea></label>
    <p class="linha-turma"><label>Correta <select class="filtro" id="hf-correta">${LETRAS.map((l, k) => `<option value="${k}"${k === c.correta ? ' selected' : ''}>${l} (${k + 1}ª linha)</option>`).join('')}</select></label>
      <label>Explicação <input class="filtro" id="hf-explicacao" value="${esc(c.explicacao || '')}"></label></p>
    <p class="linha-turma"><button class="btn" type="button" data-hab="salvar-ficha">💾 Salvar ficha</button>
      <button class="btn alt" type="button" data-hab="cancelar-ficha">Cancelar</button></p>
  </div>`;
}

function lerFichaForm() {
  const linhas = (id) => $(id).value.split('\n').map((s) => s.trim()).filter(Boolean);
  return {
    regra: $('hf-regra').value,
    atencao: linhas('hf-atencao'),
    exemplos: linhas('hf-exemplos').map((l) => { const [en, ...pt] = l.split('|'); return { en: en.trim(), pt: pt.join('|').trim() }; }),
    erro: { errado: $('hf-errado').value, certo: $('hf-certo').value, porque: $('hf-porque').value },
    check: { pergunta: $('hf-pergunta').value, opcoes: linhas('hf-opcoes'), correta: Number($('hf-correta').value), explicacao: $('hf-explicacao').value },
  };
}

function exercicioHtml(x, i) {
  const opcoes = x.opcoes.map((o, k) => `<li>${k === x.certa ? '✔ <b>' + esc(o) + '</b>' : esc(o)}</li>`).join('');
  const corpo = x.tipo === 'leitura'
    ? `<div class="apoio">${esc(x.texto)}</div><p>${esc(x.pergunta)}</p>`
    : `<p>${x.figura ? esc(x.figura) + ' ' : ''}${esc(x.frase)}</p>${x.dica ? `<p class="pt">💡 ${esc(x.dica)}</p>` : ''}`;
  return `<div class="ex-prof"><p class="linha-turma"><b>${i + 1}. ${x.tipo === 'leitura' ? '📖 Leitura' : '✏️ Completar'}</b>
      <span class="pt">${x.liberado ? '✅ liberado' : '🙈 oculto'} · foco: ${esc(x.foco || '—')}</span>
      <button class="btn alt mini" type="button" data-hab-excluir="${esc(x.id)}">🗑 Apagar</button></p>
    ${corpo}<ul>${opcoes}</ul></div>`;
}

function desenharDetalhe() {
  const h = atual();
  if (!h) { $('hab-detalhe').innerHTML = ''; return; }
  const exs = hb.exs;
  let fichaHtml;
  if (hb.editando) fichaHtml = fichaForm(h.ficha);
  else fichaHtml = (h.ficha ? fichaVer(h.ficha) : '<p class="aviso-pagina">Esta habilidade ainda não tem ficha. Gere pelo pedido abaixo (o claude.ai manda a ficha junto) ou escreva uma.</p>') +
    `<p class="linha-turma"><button class="btn alt" type="button" data-hab="editar-ficha">✏️ ${h.ficha ? 'Editar' : 'Escrever'} ficha</button>
      ${h.editada ? `<button class="btn alt" type="button" data-hab="restaurar-ficha">${h.temPadrao ? '↩ Voltar à ficha padrão' : '🗑 Apagar ficha'}</button>` : ''}</p>`;
  $('hab-detalhe').innerHTML = `<div class="panel caixa">
    <div class="linha-turma"><h2 style="margin:0">🎯 ${esc(h.nome)}</h2><span class="pt">${esc(h.codigo || '')}</span>
      <button class="btn alt mini" type="button" data-hab="fechar">✖ Fechar</button></div>
    <h3>📖 Ficha${h.editada && h.temPadrao ? ' (editada)' : h.compartilhada ? ` (a mesma do ${esc(h.compartilhada)})` : ''}</h3>
    ${h.compartilhada && !hb.editando ? '<p class="pt">Esta ficha é compartilhada com outra habilidade. Editar aqui cria uma ficha só desta habilidade.</p>' : ''}
    ${fichaHtml}
    <h3>🏋️ Banco dos treinos</h3>
    <p><b>${h.cadeadosCasos}</b> cadeado(s) dos casos com esta etiqueta · <b>${h.liberados}</b> exercício(s) liberado(s)${h.ocultos ? ` · <b>${h.ocultos}</b> oculto(s), esperando você conferir` : ''}.</p>
    <p class="linha-turma"><button class="btn${hb.pedido ? '' : ' alt'}" type="button" data-hab="copiar"${hb.pedido ? '' : ' disabled'}>📋 Copiar pedido de material</button>
      ${h.ocultos ? '<button class="btn" type="button" data-hab="liberar">✅ Liberar os ocultos</button>' : ''}
      ${h.liberados ? '<button class="btn alt" type="button" data-hab="ocultar">🙈 Ocultar todos</button>' : ''}</p>
    <p class="pt">O pedido gera ${h.ficha ? '' : 'a ficha e '}10 exercícios novos desta habilidade. Cole a resposta do claude.ai na caixa “Importar material” acima; os exercícios chegam <b>ocultos</b> até você liberar.</p>
    <textarea class="json" id="hab-pedido" hidden readonly></textarea>
    <h3>Exercícios gerados</h3>
    ${exs == null ? '<div class="carregando">Carregando…</div>' : exs.length ? exs.map(exercicioHtml).join('') : '<p>Nenhum exercício gerado ainda.</p>'}
  </div>`;
}

async function abrirHabilidade(id) {
  hb.aberta = id; hb.pedido = ''; hb.exs = null; hb.editando = false;
  desenharLista(); desenharDetalhe();
  const detalheCache = cacheDetalhes.get(id);
  if (detalheCache) {
    hb.pedido = detalheCache.pedido;
    hb.exs = detalheCache.exs;
    desenharDetalhe();
    return;
  }
  // Busca já o pedido: o navegador só deixa copiar logo depois do clique.
  const [pedido, exs] = await Promise.all([chamar('profPedidoMaterialHabilidade', id), chamar('profExerciciosHabilidade', id)]);
  if (hb.aberta !== id) return;
  hb.pedido = pedido; hb.exs = exs;
  cacheDetalhes.set(id, { pedido, exs });
  desenharDetalhe();
}

function receber(r) {
  hb.lista = r.habilidades;
  cacheSeries.set(r.serie, r.habilidades);
  desenharLista();
  desenharDetalhe();
}

function invalidarDetalhe(id) {
  cacheDetalhes.delete(id);
}

async function carregarSerie() {
  hb.aberta = '';
  $('hab-detalhe').innerHTML = '';
  const listaCache = cacheSeries.get(hb.serie);
  if (listaCache) {
    hb.lista = listaCache;
    desenharLista();
    desenharDetalhe();
    return;
  }
  $('hab-lista').innerHTML = '<div class="carregando">Carregando…</div>';
  try { receber(await chamar('profHabilidades', hb.serie)); } catch (e) {
    $('hab-lista').innerHTML = `<p class="aviso-pagina erro">${esc(e.message)}</p>`;
  }
}

// ---------- Montagem ----------

export function montarHabilidades(el) {
  el.innerHTML = `
    <div id="mapa-turma-area"></div>
    <div class="panel caixa">
      <h2>Habilidades</h2>
      <p>As habilidades de cada série com a <b>ficha</b> que o aluno lê antes do treino e o <b>banco dos treinos</b> da recuperação: os cadeados dos casos com a etiqueta da habilidade e os exercícios gerados no claude.ai.</p>
      <p class="linha-turma"><label>Série <select class="filtro" id="hab-serie">${SERIES.map(([v, t]) => `<option value="${v}"${v === hb.serie ? ' selected' : ''}>${t}</option>`).join('')}</select></label></p>
      <div class="aviso-pagina" id="aviso-hab" aria-live="polite"></div>
      <div id="hab-lista"></div>
      <div id="hab-nova-area" class="hab-nova">
        <h3>➕ Nova habilidade nesta série</h3>
        <p class="pt">O catálogo já traz as habilidades do Mapa. Crie as que faltarem: elas aparecem no editor da TDA, na recuperação, no Meu reforço, nas fichas, na correção com IA e no gerador de casos.
          As <b>palavras-chave</b> (opcional, separadas por vírgula) ligam questões e exercícios à habilidade (ex.: <code>should, shouldn't, advice</code>); sem elas, vale o nome.
          Só dá para excluir (🗑) as criadas por você que nenhuma TDA usa.</p>
        <p class="linha-turma"><input class="filtro" id="hab-nova-nome" placeholder="Nome (ex.: Should / shouldn't)" maxlength="80" style="flex:2;min-width:200px">
          <input class="filtro" id="hab-nova-codigo" placeholder="Código BNCC (opcional)" maxlength="20" style="width:170px"></p>
        <p class="linha-turma"><input class="filtro" id="hab-nova-chaves" placeholder="Palavras-chave (opcional): should, shouldn't, advice" style="flex:1;min-width:240px">
          <button class="btn" type="button" id="hab-criar">Criar habilidade</button></p>
      </div>
    </div>
    <div class="panel caixa">
      <h2>Importar material</h2>
      <p>Abra uma habilidade, copie o pedido, cole no claude.ai e cole aqui a resposta inteira (pode vir com o bloco <code>\`\`\`json</code>).</p>
      <textarea class="json" id="hab-json" spellcheck="false" placeholder='{ "tipo": "material", "habilidade": "7-past", "ficha": { ... }, "itens": [ ... ] }'></textarea>
      <p><button class="btn" type="button" id="hab-importar">Importar material</button></p>
    </div>
    <div id="hab-detalhe"></div>`;

  montarMapa($('mapa-turma-area'));
  $('hab-serie').onchange = () => { hb.serie = $('hab-serie').value; aviso(''); carregarSerie(); };

  $('hab-criar').onclick = () => acao($('hab-criar'), async () => {
    const nome = $('hab-nova-nome').value.trim();
    const r = await chamar('profCriarHabilidade', { serie: hb.serie, nome, codigo: $('hab-nova-codigo').value, chaves: $('hab-nova-chaves').value });
    ['hab-nova-nome', 'hab-nova-codigo', 'hab-nova-chaves'].forEach((k) => { $(k).value = ''; });
    receber(r);
    aviso(r.nova ? `✅ Habilidade "${nome}" criada no ${hb.serie} ano.` : `Já existe uma habilidade com esse nome no ${hb.serie} ano.`);
  });

  $('hab-importar').onclick = () => acao($('hab-importar'), async () => {
    const r = await chamar('profImportarMaterialHabilidade', $('hab-json').value);
    $('hab-json').value = '';
    invalidarDetalhe(r.id);
    aviso(`✔ ${r.habilidade}: ${r.exercicios} exercício(s) importado(s), ocultos até você liberar${r.ficha ? ' · ficha salva' : ''}.`);
    if (r.serie !== hb.serie) { hb.serie = r.serie; $('hab-serie').value = r.serie; }
    receber(r);
    await abrirHabilidade(r.id);
  });

  el.addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.dataset.habAbrir) { acao(null, () => abrirHabilidade(b.dataset.habAbrir)); return; }
    if (b.dataset.habExcluirHab) {
      const h = hb.lista.find((x) => x.id === b.dataset.habExcluirHab);
      if (!confirm(`Excluir a habilidade "${h ? h.nome : ''}"? Ela sai das listas (fichas, exercícios e notas já registradas ficam guardados).`)) return;
      acao(b, async () => {
        if (hb.aberta === b.dataset.habExcluirHab) { hb.aberta = ''; $('hab-detalhe').innerHTML = ''; }
        invalidarDetalhe(b.dataset.habExcluirHab);
        receber(await chamar('profExcluirHabilidade', b.dataset.habExcluirHab));
        aviso('🗑 Habilidade excluída.');
      });
      return;
    }
    if (b.dataset.habExcluir) {
      if (!confirm('Apagar este exercício?')) return;
      acao(b, async () => {
        hb.exs = await chamar('profExcluirExercicio', b.dataset.habExcluir);
        if (hb.aberta) invalidarDetalhe(hb.aberta);
        receber(await chamar('profHabilidades', hb.serie));
        aviso('🗑 Exercício apagado.');
      });
      return;
    }
    const h = atual();
    switch (b.dataset.hab) {
      case 'fechar': hb.aberta = ''; desenharLista(); desenharDetalhe(); break;
      case 'copiar': aviso(copiar(hb.pedido) ? '📋 Pedido copiado. Cole no claude.ai.' : 'Selecione o texto abaixo e copie (Ctrl+C).'); break;
      case 'editar-ficha': hb.editando = true; desenharDetalhe(); break;
      case 'cancelar-ficha': hb.editando = false; desenharDetalhe(); break;
      case 'salvar-ficha': acao(b, async () => {
        const r = await chamar('profSalvarFicha', h.id, lerFichaForm());
        invalidarDetalhe(h.id);
        hb.editando = false; receber(r); aviso('💾 Ficha salva.');
      }); break;
      case 'restaurar-ficha':
        if (!confirm(h.temPadrao ? 'Voltar à ficha padrão? A sua edição será perdida.' : 'Apagar a ficha desta habilidade?')) return;
        acao(b, async () => { invalidarDetalhe(h.id); receber(await chamar('profRestaurarFicha', h.id)); aviso(h.temPadrao ? '↩ Ficha padrão restaurada.' : '🗑 Ficha apagada.'); }); break;
      case 'liberar': case 'ocultar': acao(b, async () => {
        invalidarDetalhe(h.id);
        receber(await chamar('profLiberarMaterialHabilidade', h.id, b.dataset.hab === 'liberar'));
        hb.exs = await chamar('profExerciciosHabilidade', h.id);
        cacheDetalhes.set(h.id, { pedido: hb.pedido, exs: hb.exs });
        desenharDetalhe();
        aviso(b.dataset.hab === 'liberar' ? '✅ Exercícios liberados para os treinos.' : '🙈 Exercícios ocultos.');
      }); break;
      default:
    }
  });
}

export function abrirHabilidades() {
  if (abrirHabilidades.feito) return;
  abrirHabilidades.feito = true;
  abrirMapa();
  carregarSerie();
}
