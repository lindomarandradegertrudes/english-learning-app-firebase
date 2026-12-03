/**
 * Regras dos casos e cadeados — copiadas do app atual (Apps Script, Casos.gs) sem mudanças de comportamento.
 * Pontos, dicas, erros e correção de cada parte funcionam exatamente como lá.
 * Para atualizar: rodar de novo o script de cópia (portar.py) em vez de editar à mão.
 */

export const CUSTO_DICA = 5;
export const CUSTO_ERRO = 4;
export const MAX_ERROS = 3;
export const STATUS_CASO = ['rascunho', 'aberto'];
export const TIPOS_PARTE = ['classificar', 'escolha', 'montar', 'associar', 'separar', 'ordenar', 'exemplos', 'audio', 'pista'];
/** Partes só de leitura/escuta, sem resposta. */
export const PARTES_SEM_RESPOSTA = ['exemplos', 'audio', 'pista'];
/** Casos da Trilha Base valem para todas as séries. */
export const SERIE_TODAS = 'todas';
export const SERIES = ['6º', '7º', '8º', '9º'];

/** Divide 100 pontos entre os cadeados (3 → 34/33/33; 5 → 20 cada). */
export function valoresTravas_(n) {
  const base = Math.floor(100 / n);
  return Array.apply(null, Array(n)).map(function (_, i) { return i === 0 ? 100 - base * (n - 1) : base; });
}

export function estadoInicial_(caso) {
  const valores = valoresTravas_(caso.dados.travas.length);
  return {
    atual: 0,
    travas: valores.map(function (v) { return { valor: v, pontos: v, erros: 0, dicas: 0, aberta: false, revelada: false, tentativas: [] }; }),
  };
}

export function somaPontos_(estado) {
  return estado.travas.reduce(function (s, t) { return s + (t.aberta ? t.pontos : 0); }, 0);
}

export function normalizar_(s) {
  return String(s == null ? '' : s).toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim();
}

/** Devolve { completo, certo, msg }. "resp" é o que o aluno marcou nessa parte. */
export function corrigirParte_(p, resp) {
  const vazio = function (v) { return v === null || v === undefined || v === ''; };
  const lista = Array.isArray(resp) ? resp : [];
  const contaErros = function (certos) { return certos.filter(function (ok) { return !ok; }).length; };
  const plural = function (n, um, varios) { return n === 1 ? um : n + ' ' + varios; };

  switch (p.tipo) {
    case 'exemplos':
    case 'audio':
    case 'pista':
      return { completo: true, certo: true };

    case 'classificar': {
      if (lista.length < p.itens.length || p.itens.some(function (_, i) { return vazio(lista[i]); })) return { completo: false, msg: p.incompleto || 'Answer all the sentences first.' };
      const n = contaErros(p.itens.map(function (it, i) { return Number(lista[i]) === it.resposta; }));
      return { completo: true, certo: n === 0, msg: plural(n, 'One sentence is wrong.', 'sentences are wrong.') };
    }
    case 'escolha': {
      if (vazio(resp)) return { completo: false, msg: p.incompleto || 'Choose an answer.' };
      const r = Number(resp);
      if (r === p.resposta) return { completo: true, certo: true };
      return { completo: true, certo: false, msg: (p.feedback && p.feedback[r]) || (p.pergunta ? 'Check: "' + p.pergunta + '"' : 'Check your answer.') };
    }
    case 'montar': {
      const lacunas = (String(p.frase).match(/___/g) || []).length;
      if (lista.length < lacunas || lista.slice(0, lacunas).some(vazio)) return { completo: false, msg: p.incompleto || 'Put a block in every space.' };
      const frase = normalizar_(lista.slice(0, lacunas).map(function (k) { return p.blocos[Number(k)]; }).join(' '));
      const aceitas = p.resposta.map(function (seq) { return normalizar_(seq.join(' ')); });
      if (aceitas.indexOf(frase) !== -1) return { completo: true, certo: true };
      return { completo: true, certo: false, msg: (p.feedback && p.feedback[frase]) || 'The sentence is not right yet.' };
    }
    case 'associar': {
      if (lista.length < p.alvos.length || p.alvos.some(function (_, i) { return vazio(lista[i]); })) return { completo: false, msg: p.incompleto || 'Fill in every space.' };
      const n = contaErros(p.alvos.map(function (a, i) { return Number(lista[i]) === a.resposta; }));
      return { completo: true, certo: n === 0, msg: plural(n, 'One answer is wrong.', 'answers are wrong.') };
    }
    case 'separar': {
      if (lista.length < p.itens.length || p.itens.some(function (_, i) { return vazio(lista[i]); })) return { completo: false, msg: p.incompleto || 'Put every word in a box.' };
      const n = contaErros(p.itens.map(function (it, i) { return Number(lista[i]) === it.resposta; }));
      return { completo: true, certo: n === 0, msg: plural(n, 'One word is in the wrong box.', 'words are in the wrong box.') };
    }
    case 'ordenar': {
      const ok = lista.length === p.itens.length && lista.every(function (v, i) { return Number(v) === i; });
      return { completo: true, certo: ok, msg: p.feedback_erro || 'The order is not right yet.' };
    }
  }
  return { completo: true, certo: false, msg: 'Check your answer.' };
}

/** Corrige o cadeado inteiro: todas as partes precisam estar certas. */
export function corrigirTrava_(trava, respostas) {
  const partes = trava.partes;
  const res = partes.map(function (p, i) { return corrigirParte_(p, respostas ? respostas[i] : null); });
  const faltando = res.filter(function (r) { return !r.completo; });
  if (faltando.length) return { completo: false, msg: faltando[0].msg };
  const errados = [];
  res.forEach(function (r, i) { if (!r.certo) errados.push(i); });
  if (!errados.length) return { completo: true, certo: true };
  const avaliavel = function (p) { return PARTES_SEM_RESPOSTA.indexOf(p.tipo) === -1; };
  const avaliadas = partes.filter(avaliavel).length;
  const numero = function (i) {
    let n = 0;
    for (let k = 0; k <= i; k++) if (avaliavel(partes[k])) n++;
    return n;
  };
  const msg = errados.map(function (i) { return (avaliadas > 1 ? 'Part ' + numero(i) + ': ' : '') + res[i].msg; }).join(' ');
  const certas = avaliadas - errados.length;
  return { completo: true, certo: false, msg: (certas > 0 && avaliadas > 1 ? 'Good start! ' : '') + msg };
}

export function casoParaAluno_(caso) {
  const d = JSON.parse(JSON.stringify(caso.dados));
  d.travas = (d.travas || []).map(function (t) {
    return {
      titulo: t.titulo, tipo: t.tipo, passos: t.passos || [], totalDicas: (t.dicas || []).length, onomatopeia: t.onomatopeia || '',
      partes: t.partes.map(function (p) {
        const c = JSON.parse(JSON.stringify(p));
        delete c.resposta; delete c.feedback; delete c.feedback_erro;
        if (c.itens) c.itens = c.itens.map(function (it) { if (it && typeof it === 'object') { const x = Object.assign({}, it); delete x.resposta; return x; } return it; });
        if (c.alvos) c.alvos = c.alvos.map(function (a) { const x = Object.assign({}, a); delete x.resposta; return x; });
        if (p.tipo === 'ordenar') {
          const ordem = p.embaralhar || p.itens.map(function (_, i) { return i; }).reverse();
          c.itens = ordem.map(function (i) { return { indice: i, texto: p.itens[i] }; });
          delete c.embaralhar;
        }
        return c;
      }),
    };
  });
  return { id: caso.id, serie: caso.serie, mes: caso.mes, titulo: caso.titulo, dados: d };
}

/** Situação da jogada para a tela: inclui as dicas já compradas e as soluções dos cadeados abertos. */
export function visaoJogada_(caso, j) {
  const travas = caso.dados.travas;
  return {
    id: j.id, numero: j.numero, status: j.status, pontos: somaPontos_(j.estado), atual: j.estado.atual,
    travas: j.estado.travas.map(function (t, i) {
      return {
        valor: t.valor, pontos: t.pontos, erros: t.erros, aberta: t.aberta, revelada: t.revelada,
        dicas: (travas[i].dicas || []).slice(0, t.dicas),
        solucao: t.aberta ? travas[i].solucao || '' : '',
      };
    }),
    final_texto: j.final_texto, final_feedback: j.final_feedback,
  };
}

export function patente_(serie, concluidos) {
  const nomes = {
    '6º': ['Trainee', 'Agent', 'Senior Agent'], '7º': ['Cadet', 'Detective', 'Chief Detective'],
    '8º': ['Intern', 'Scientist', 'Lead Scientist'], '9º': ['Junior Checker', 'Checker', 'Senior Checker'],
  }[serie] || ['Trainee', 'Agent', 'Senior Agent'];
  const limites = [0, 2, 5];
  let i = 0;
  while (i < 2 && concluidos >= limites[i + 1]) i++;
  return { nome: nomes[i], proxima: i < 2 ? nomes[i + 1] : '', faltam: i < 2 ? limites[i + 1] - concluidos : 0, concluidos: concluidos };
}

export function avancar_(j) {
  const proxima = j.estado.travas.findIndex(function (t) { return !t.aberta; });
  j.estado.atual = proxima === -1 ? j.estado.travas.length : proxima;
  j.pontos = somaPontos_(j.estado);
  if (proxima === -1) { j.status = 'concluido'; j.concluido_em = new Date(); }
}

export function validarCaso_(c, n) {
  const erro = function (msg) { throw new Error('Caso ' + n + (c && c.titulo ? ' ("' + c.titulo + '")' : '') + ': ' + msg); };
  if (!c || typeof c !== 'object') erro('formato inválido.');
  if (!c.id || !/^[\w-]+$/.test(String(c.id))) erro('"id" ausente ou com caracteres inválidos (use letras, números e hífen).');
  if (SERIES.indexOf(c.serie) === -1 && c.serie !== SERIE_TODAS) erro('"serie" deve ser 6º, 7º, 8º, 9º ou "todas" (Trilha Base).');
  if (!/^\d{4}-\d{2}$/.test(String(c.mes || ''))) erro('"mes" deve estar no formato AAAA-MM.');
  if (!c.titulo) erro('falta o "titulo".');
  if (!Array.isArray(c.evidencias)) erro('falta a lista "evidencias" (pode ser vazia no degrau 1).');
  if (!Array.isArray(c.travas) || c.travas.length < 2 || c.travas.length > 6) erro('o caso precisa ter de 2 a 6 cadeados ("travas").');
  c.travas.forEach(function (t, i) {
    const nt = 'cadeado ' + (i + 1) + ': ';
    if (!t.titulo) erro(nt + 'falta o "titulo".');
    if (!Array.isArray(t.partes) || !t.partes.length) erro(nt + 'falta a lista "partes".');
    if (!Array.isArray(t.etiquetas) || !t.etiquetas.length) erro(nt + 'falta "etiquetas" (sigla do Mapa + foco).');
    t.etiquetas.forEach(function (e) { if (!e.codigo || !e.foco) erro(nt + 'cada etiqueta precisa de "codigo" e "foco".'); });
    t.partes.forEach(function (p, k) {
      const np = nt + 'parte ' + (k + 1) + ' ';
      if (TIPOS_PARTE.indexOf(p.tipo) === -1) erro(np + 'tem tipo desconhecido "' + p.tipo + '".');
      const indice = function (v, max) { return Number.isInteger(v) && v >= 0 && v < max; };
      if (p.tipo === 'classificar' && !(p.categorias && p.itens && p.itens.every(function (it) { return indice(it.resposta, p.categorias.length); }))) erro(np + '(classificar) precisa de categorias e itens com resposta válida.');
      if (p.tipo === 'escolha' && !(p.opcoes && indice(p.resposta, p.opcoes.length))) erro(np + '(escolha) precisa de opcoes e resposta válida.');
      if (p.tipo === 'montar') {
        if (!p.frase || !/___/.test(p.frase) || !Array.isArray(p.blocos) || !Array.isArray(p.resposta)) erro(np + '(montar) precisa de frase com ___, blocos e resposta.');
        const lac = (p.frase.match(/___/g) || []).length;
        p.resposta.forEach(function (seq) {
          if (!Array.isArray(seq) || seq.length !== lac) erro(np + '(montar) cada resposta precisa ter ' + lac + ' palavra(s).');
          seq.forEach(function (w) { if (p.blocos.map(normalizar_).indexOf(normalizar_(w)) === -1) erro(np + '(montar) a palavra "' + w + '" não está nos blocos.'); });
        });
      }
      if (p.tipo === 'associar' && !(p.alvos && p.blocos && p.alvos.every(function (a) { return indice(a.resposta, p.blocos.length); }))) erro(np + '(associar) precisa de alvos com resposta válida e blocos.');
      if (p.tipo === 'separar' && !(p.caixas && p.itens && p.itens.every(function (it) { return indice(it.resposta, p.caixas.length); }))) erro(np + '(separar) precisa de caixas e itens com resposta válida.');
      if (p.tipo === 'ordenar' && !(Array.isArray(p.itens) && p.itens.length >= 2)) erro(np + '(ordenar) precisa de pelo menos 2 itens (na ordem certa).');
    });
  });
  return c;
}
