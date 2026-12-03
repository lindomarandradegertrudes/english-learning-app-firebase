/**
 * Texto formatado das TDAs (editor do aluno). Igual ao app atual (Tda.gs: limparHtmlTda_ / textoPuroTda_).
 * Deixa passar só a formatação do editor: negrito, itálico, sublinhado, títulos, listas, alinhamento e cor.
 * Qualquer outra marcação (scripts, links, imagens, eventos) é removida; "<" solto vira texto.
 */
const TAGS = { p: 1, br: 1, b: 1, strong: 1, i: 1, em: 1, u: 1, h2: 1, h3: 1, ul: 1, ol: 1, li: 1, div: 1, span: 1, font: 1 };
export const MAX_HTML = 60000;

export function limparHtml(html) {
  const s = String(html || '').replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|iframe|object|embed|svg|math|template|textarea|select)\b[\s\S]*?<\/\1\s*>/gi, '');
  return s.split(/(<[^<>]*>)/).map((parte) => {
    const m = parte.match(/^<(\/?)([a-zA-Z][a-zA-Z0-9]*)(\s[^>]*|\/)?>$/);
    if (!m) return parte.replace(/</g, '&lt;').replace(/>/g, '&gt;');
    let nome = m[2].toLowerCase();
    if (!TAGS[nome]) return '';
    if (nome === 'font') nome = 'span';
    if (m[1]) return '</' + nome + '>';
    if (nome === 'br') return '<br>';
    const attrs = m[3] || '';
    const estilo = [];
    const st = attrs.match(/style\s*=\s*("([^"]*)"|'([^']*)')/i);
    const css = st ? (st[2] || st[3] || '') : '';
    let cor = (css.match(/(?:^|;)\s*color\s*:\s*([^;]+)/i) || [])[1] || (attrs.match(/\bcolor\s*=\s*["']?([#\w(),\s]+?)["'\s>]/i) || [])[1] || '';
    cor = cor.trim();
    if (/^#[0-9a-f]{3,8}$/i.test(cor) || /^rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)$/i.test(cor)) estilo.push('color:' + cor);
    const al = ((css.match(/text-align\s*:\s*([a-z]+)/i) || [])[1] || (attrs.match(/\balign\s*=\s*["']?([a-z]+)/i) || [])[1] || '').toLowerCase();
    if (['left', 'center', 'right', 'justify'].includes(al)) estilo.push('text-align:' + al);
    if (/font-weight\s*:\s*(bold|[6-9]00)/i.test(css)) estilo.push('font-weight:bold');
    if (/font-style\s*:\s*italic/i.test(css)) estilo.push('font-style:italic');
    if (/text-decoration(-line)?\s*:[^;]*underline/i.test(css)) estilo.push('text-decoration:underline');
    return '<' + nome + (estilo.length ? ' style="' + estilo.join(';') + '"' : '') + '>';
  }).join('');
}

/** Só o texto (sem marcação): para conferir se o aluno escreveu algo e para o resumo do professor. */
export function textoPuro(html) {
  return String(html || '').replace(/<(br|\/p|\/div|\/h2|\/h3|\/li)\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/[ \t]+\n/g, '\n').trim();
}
