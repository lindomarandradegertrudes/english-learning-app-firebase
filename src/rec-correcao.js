/** Correção das 10 atividades da recuperação (o aluno vê ao terminar; o professor em "👁 Ver respostas"). */
import { esc } from './comum.js';

const LETRAS = ['A', 'B', 'C', 'D'];

/** Correção de cada questão: a resposta do aluno, a certa, o porquê e a habilidade. */
export function htmlCorrecaoRec(lista) {
  return lista.map((x) => `
    <div class="panel caixa questao ${x.ok ? 'certa' : 'errada'}">
      <span class="selo-missao ${x.ok ? 'feito' : ''}">${x.ok ? '✅' : x.marcada == null ? '⏱' : '❌'} Questão ${x.numero}</span>
      <span class="pt"> · ${esc(x.habNome)}</span>
      ${x.contexto ? `<div class="apoio">${esc(x.contexto)}</div>` : ''}
      <p class="enunciado">${esc(x.enunciado)}</p>
      <ul class="opcoes-correcao">${x.opcoes.map((o, j) => `<li class="${j === x.certa ? 'ok' : j === x.marcada ? 'nao' : ''}">
        <b>${LETRAS[j]})</b> ${esc(o)}${j === x.certa ? ' ✅ <i>certa</i>' : ''}${j === x.marcada && j !== x.certa ? ' ❌ <i>sua resposta</i>' : ''}</li>`).join('')}</ul>
      ${x.marcada == null ? '<p class="pt">Não respondida (o tempo acabou).</p>' : ''}
      ${x.porque ? `<p class="pt">💡 ${esc(x.porque)}</p>` : ''}
    </div>`).join('');
}

