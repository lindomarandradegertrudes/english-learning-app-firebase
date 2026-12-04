/**
 * Feedback detalhado da TDA (correção com IA revisada pelo professor), como o aluno vê.
 * Usado na tela do aluno e na prévia do professor, para os dois ficarem iguais.
 */
import { esc } from './comum.js';

export const ROTULO_NIVEL = { 4: 'Excelente', 3: 'Satisfatório', 2: 'Em desenvolvimento', 1: 'Insuficiente' };

/** Texto puro de um HTML (para comparar com a versão corrigida). */
export function textoPuroHtml(html) {
  const tmp = document.createElement('div');
  tmp.innerHTML = String(html || '').replace(/<\/(p|div|h[1-6]|li)>|<br\s*\/?>/gi, '$&\n');
  return tmp.textContent.replace(/\n{3,}/g, '\n\n').trim();
}

/** Destaca, na versão corrigida, as palavras que mudaram em relação ao texto do aluno (diferença por palavras). */
export function destacarMudancas(original, corrigida) {
  const a = String(original || '').split(/(\s+)/), b = String(corrigida || '').split(/(\s+)/);
  const pa = a.filter((_, i) => i % 2 === 0), pb = b.filter((_, i) => i % 2 === 0);
  const limpa = (w) => w.toLowerCase().replace(/[^a-z0-9'à-ÿ]/g, '');
  const n = pa.length, m = pb.length;
  if (n * m > 400000) return esc(corrigida);
  const lcs = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) {
    lcs[i][j] = limpa(pa[i]) === limpa(pb[j]) ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
  }
  const igual = new Array(m).fill(false);
  for (let i = 0, j = 0; i < n && j < m;) {
    if (limpa(pa[i]) === limpa(pb[j])) { igual[j] = true; i++; j++; } else if (lcs[i + 1][j] >= lcs[i][j + 1]) i++; else j++;
  }
  return b.map((x, k) => (k % 2 ? esc(x) : (igual[k / 2] || !x ? esc(x) : `<mark>${esc(x)}</mark>`))).join('');
}

/**
 * rubrica: [{criterio}], niveis: [n], fb: { porques, pontos_fortes, melhorar, estudar:[{habilidade, nome, motivo}], versao_corrigida },
 * original: texto puro que o aluno escreveu (para destacar o que mudou na versão corrigida).
 */
export function htmlFeedback(rubrica, niveis, fb, original, opcoes) {
  const botoes = opcoes && opcoes.botoes; // tela do aluno: 📖 Abrir a ficha e 💪 Ir para o Meu reforço
  const porques = rubrica.map((r, i) => ({ r, nivel: niveis[i], porque: (fb.porques || [])[i] })).filter((x) => x.porque);
  const melhorar = (fb.melhorar || []).filter((m) => m.trecho || m.correcao);
  return `
    ${porques.length ? `<div class="fb-sec"><h3 class="sub">📝 Por que você ficou em cada nível</h3><ul>${porques.map((x) =>
      `<li><b>${esc(x.r.criterio)}: ${x.nivel} – ${ROTULO_NIVEL[x.nivel] || ''}.</b> ${esc(x.porque)}</li>`).join('')}</ul></div>` : ''}
    ${(fb.pontos_fortes || []).length ? `<div class="fb-sec"><h3 class="sub">💪 Pontos fortes</h3><ul>${fb.pontos_fortes.map((p) => `<li>${esc(p)}</li>`).join('')}</ul></div>` : ''}
    ${melhorar.length ? `<div class="fb-sec"><h3 class="sub">🎯 Abaixo seguem algumas correções:</h3><ul>${melhorar.map((m) =>
      `<li><s>${esc(m.trecho)}</s> → <b>${esc(m.correcao)}</b>${m.explicacao ? `<br><span class="pt">${esc(m.explicacao)}</span>` : ''}</li>`).join('')}</ul></div>` : ''}
    ${(fb.estudar || []).length ? `<div class="fb-sec"><h3 class="sub">📚 O que estudar</h3><ul class="fb-estudar">${fb.estudar.map((s) =>
      `<li><b>${esc(s.nome || s.habilidade)}</b>${s.motivo ? ` <span class="pt">· ${esc(s.motivo)}</span>` : ''}${botoes ? ` <button class="btn alt mini" type="button" data-ficha="${esc(s.habilidade)}">📖 Abrir a ficha</button>` : ''}</li>`).join('')}</ul>
      ${botoes && opcoes.reforco ? '<p><button class="btn" type="button" data-ir-reforco>💪 Ir para o Meu reforço</button></p>' : ''}</div>` : ''}
    ${fb.versao_corrigida ? `<div class="fb-sec"><h3 class="sub">✍️ Seu texto ficaria melhor assim:</h3>
      <p class="pt">Em verde, o que mudou em relação ao que você escreveu.</p>
      <div class="texto-entrega fb-corrigida">${destacarMudancas(original, fb.versao_corrigida)}</div></div>` : ''}`;
}
