/** Aba HABILIDADES › Mapa da turma (aluno × habilidade), ficha do aluno e grupos de reforço sugeridos. Igual ao app atual. */
import { $, esc } from './comum.js';
import { chamar } from './servidor.js';

const FONTES = { questionario: 'Questionários', tda: 'TDAs', jogos: 'Casos', trilha: 'Trilha Base', reforco: 'Treinos' };
let dados = null;
let turma = '';

function cor(c, minimo) {
  if (c.n < minimo) return 'pouco';
  return c.pct >= 80 ? 'verde' : c.pct >= 60 ? 'amarelo' : 'vermelho';
}

function desenhar() {
  const d = dados;
  $('mapa-info').textContent = `${d.linhas.length} alunos · ${d.habilidades.length} habilidades com dados`;
  $('mapa-ficha').innerHTML = '';
  if (!d.habilidades.length) {
    $('mapa-tabela').innerHTML = '<p class="vazio">Ainda não há dados desta turma. Eles aparecem quando os alunos respondem questionários online (ou lançados com letras), têm TDAs corrigidas e jogam.</p>';
    $('mapa-grupos').innerHTML = '';
    return;
  }
  $('mapa-tabela').innerHTML = `<div class="table-wrap"><table class="hab-mapa">
    <thead><tr><th class="nome">Aluno</th>${d.habilidades.map((h) => `<th class="hab${h.base ? ' base' : ''}" title="${esc(h.nome)}">${esc(h.nome)}<span class="cod">${esc(h.codigo)}</span></th>`).join('')}</tr></thead>
    <tbody>
      <tr class="hab-media"><td class="nome">Média da turma</td>${d.habilidades.map((h) => `<td>${h.media == null ? '' : Math.round(h.media) + '%'}</td>`).join('')}</tr>
      ${d.linhas.map((l) => `<tr><td class="nome"><button class="hab-aluno" type="button" data-mapa-aluno="${esc(l.email)}">${esc(l.nome)}</button></td>${d.habilidades.map((h) => {
        const c = l.celulas[h.id];
        return `<td>${c ? `<span class="hab-cel ${cor(c, d.minimo)}" title="${c.n} item(ns)">${Math.round(c.pct)}%</span>` : ''}</td>`;
      }).join('')}</tr>`).join('')}
    </tbody></table></div>`;
  $('mapa-grupos').innerHTML = d.grupos.length ? d.grupos.map((g) => `
    <div class="hab-grupo">
      <h3>${esc(g.habilidade)} <span class="pt">${esc(g.codigo)} · ${g.total} alunos</span></h3>
      ${g.grupos.map((grupo, i) => `<div class="g"><b>Grupo ${i + 1}:</b> ${grupo.map((a) => `${esc(a.nome)} <span class="pt">(${Math.round(a.pct)}%)</span>`).join(', ')}</div>`).join('')}
    </div>`).join('')
    : '<p class="vazio">Nenhuma dificuldade em comum (2 ou mais alunos) nesta turma.</p>';
}

async function abrirFicha(email) {
  const f = await chamar('profFichaHabilidades', email);
  const minimo = dados ? dados.minimo : 3;
  const fracas = f.perfil.filter((p) => p.dificuldade).slice(0, 3);
  const CORES = { verde: '#2f9e44', amarelo: '#f08c00', vermelho: '#e03131', pouco: '#ced4da' };
  $('mapa-ficha').innerHTML = `<div class="ci-res">
    <h3>📋 ${esc(f.nome)} · ${esc(f.turma)} <button class="btn alt" type="button" id="mapa-ficha-fechar">✕ Fechar</button></h3>
    ${fracas.length ? `<p><b>Maiores dificuldades:</b> ${fracas.map((p) => `${esc(p.nome)} (${Math.round(p.pct)}%)`).join(' · ')}</p>`
      : '<p class="pt">Nenhuma dificuldade com dados suficientes (abaixo de 60% com pelo menos 3 itens).</p>'}
    ${f.perfil.length ? `<div class="table-wrap"><table class="tabela-prof"><thead><tr><th>Habilidade</th><th>Acerto</th><th>Itens</th><th>De onde vieram</th></tr></thead><tbody>${f.perfil.map((p) => `<tr>
      <td>${esc(p.nome)} <span class="pt">${esc(p.codigo)}</span></td>
      <td style="min-width:120px"><b>${Math.round(p.pct)}%</b><div class="hab-barra"><i style="width:${Math.max(p.pct, 3)}%;background:${CORES[cor(p, minimo)]}"></i></div></td>
      <td>${p.n}</td><td class="pt">${Object.keys(p.fontes).map((k) => `${FONTES[k] || k}: ${p.fontes[k]}`).join(' · ')}</td></tr>`).join('')}</tbody></table></div>`
      : '<p class="vazio">Sem dados ainda.</p>'}</div>`;
  $('mapa-ficha').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function carregar() {
  if (!turma) return;
  $('mapa-tabela').innerHTML = '<div class="carregando">Carregando…</div>';
  dados = await chamar('profMapaTurma', turma);
  desenhar();
}

function aviso(texto) {
  $('mapa-aviso').className = 'aviso-pagina' + (texto ? ' erro' : '');
  $('mapa-aviso').textContent = texto;
}

/** Monta o cartão; os dados só são lidos quando a aba é aberta (abrirMapa). */
export function montarMapa(el) {
  el.innerHTML = `<div class="panel caixa">
    <h2>Mapa da turma</h2>
    <p class="linha-turma"><label>Turma <select class="filtro" id="mapa-turma"></select></label> <span class="pt" id="mapa-info"></span></p>
    <p class="pt">Cada célula = acerto do aluno naquela habilidade, juntando questões do diagnóstico e dos mensais, rubricas das TDAs, cadeados dos casos e dos treinos
      (o que é mais recente pesa mais). <b>Vermelho</b> = dificuldade (abaixo de 60% com pelo menos 3 itens) · amarelo = 60–79% · verde = 80%+ · cinza = menos de 3 itens.
      Colunas em laranja são da Trilha Base. Clique no nome do aluno para ver a ficha.</p>
    <div class="aviso-pagina" id="mapa-aviso" aria-live="polite"></div>
    <div id="mapa-tabela"></div>
    <div id="mapa-ficha"></div>
    <h3>Grupos de reforço sugeridos</h3>
    <p class="pt">Alunos com a mesma dificuldade, em grupos de até 5 (do menor acerto para o maior). Útil para uma atividade de reforço em sala.</p>
    <div id="mapa-grupos"></div></div>`;
  el.addEventListener('change', (e) => {
    if (e.target.id !== 'mapa-turma') return;
    turma = e.target.value;
    aviso('');
    carregar().catch((err) => aviso(err.message));
  });
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'mapa-ficha-fechar') { $('mapa-ficha').innerHTML = ''; return; }
    if (b.dataset.mapaAluno) { b.disabled = true; abrirFicha(b.dataset.mapaAluno).catch((err) => aviso(err.message)).finally(() => { b.disabled = false; }); }
  });
}

export async function abrirMapa() {
  if (abrirMapa.feito) return;
  abrirMapa.feito = true;
  try {
    const turmas = await chamar('profTurmasMapa');
    $('mapa-turma').innerHTML = turmas.map((t) => `<option value="${esc(t.turma)}">${esc(t.turma)}</option>`).join('');
    turma = turmas.length ? turmas[0].turma : '';
    if (!turma) { $('mapa-tabela').innerHTML = '<p class="vazio">Nenhum aluno cadastrado ainda.</p>'; return; }
    await carregar();
  } catch (e) { abrirMapa.feito = false; aviso(e.message); }
}
