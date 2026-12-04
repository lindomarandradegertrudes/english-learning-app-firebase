/** Lista dos anexos da TDA (aluno e professor), sem o Firebase Storage: só o HTML. */
import { esc } from './comum.js';

const ICONE = { foto: '🖼️', pdf: '📄', word: '📝', powerpoint: '📊' };

export function tamanhoTxt(n) {
  if (n >= 1024 * 1024) return (n / 1024 / 1024).toFixed(1).replace('.', ',') + ' MB';
  return Math.max(1, Math.round(n / 1024)) + ' KB';
}

/** Lista dos anexos (com "✕ Remover" quando dá para mudar). */
export function listaAnexosHtml(anexos, podeRemover) {
  if (!anexos || !anexos.length) return '';
  return `<ul class="lista-anexos">${anexos.map((a) => `<li>
    ${a.tipo === 'foto' ? `<a href="${esc(a.url)}" target="_blank" rel="noopener"><img class="anexo-mini" src="${esc(a.url)}" alt="" loading="lazy"></a>` : `<span class="anexo-icone">${ICONE[a.tipo] || '📎'}</span>`}
    <a href="${esc(a.url)}" target="_blank" rel="noopener">${esc(a.nome)}</a> <span class="pt">${tamanhoTxt(a.tamanho)}</span>
    ${podeRemover ? `<button type="button" class="btn alt mini" data-remover-anexo="${esc(a.id)}">✕ Remover</button>` : ''}</li>`).join('')}</ul>`;
}
