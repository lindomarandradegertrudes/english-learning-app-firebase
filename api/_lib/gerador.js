/**
 * Gerador de casos com IA (como no app antigo, Gerador.gs), sem custo:
 * o app monta um "pedido" (texto) com as regras e o formato; o professor cola no claude.ai, copia a resposta e importa aqui.
 * A resposta vem num formato simplificado (mais fácil para a IA acertar) e é convertida para o formato dos jogos
 * com as mesmas funções dos casos do app antigo (CasosBase.gs / CasosAno.gs) e validada.
 *
 * - Caso completo: 3 degraus (★/★★/★★★) com a saga e os personagens da série; entra em Rascunho (lista de casos).
 * - Pacote de exercícios (4 a 18, metade "leitura", metade "completar"): vai para o MESMO banco da aba Habilidades
 *   (coleção exercicios, cada um na habilidade certa), oculto até "Liberar para o reforço".
 *     exercicios/{hab}-{pacote}-{n}  { ...exercício (fichas.js), liberado, lote: pacote, pacote, tema, criadoEm }
 * O conteúdo sai de um período do Mapa 2026 + as habilidades marcadas pelo professor, um tema livre e observações.
 */
import { db, erro } from './base.js';
import { HABILIDADES, carregarExtras, habilidadeDe, semAcento } from './habilidades.js';
import { normalizar_, validarCaso_, SERIES } from './regras.js';
import { extrairJson } from './correcao-ia.js';
import { validarExercicio, esquecerExerciciosLiberados } from './fichas.js';
import { profImportarCasos } from './casos.js';

const PERSONAGENS = {
  ana: 'menina', bia: 'menina', mia: 'menina', lucy: 'menina', nina: 'mulher', rosa: 'mulher', lu: 'cientista (mulher)', nadia: 'editora (mulher)',
  leo: 'menino', ben: 'menino', sam: 'menino', pedro: 'menino', tom: 'homem de bigode', paulo: 'homem careca de bigode', marcos: 'homem',
  ravi: 'cientista (homem)', kai: 'chefe com boné', clock: 'capitão de bigode', max: 'treinador com boné',
};

const SAGAS = {
  '6º': 'Joinville Lost & Found Agency (Chief Kai): a agência encontra objetos perdidos e donos na cidade.',
  '7º': 'Time Detectives (Captain Clock): a máquina do tempo quebrou; os detetives investigam diários, linhas do tempo e biografias.',
  '8º': 'Future Lab 2050 (Dr. Lu e Dr. Ravi): mensagens e objetos chegam do futuro e precisam ser investigados.',
  '9º': 'Fact Checkers HQ (Editor Nadia): a redação checa posts virais e desmente fake news.',
};

const CHEFES = {
  '6º': { personagem: 'kai', nome: 'CHIEF KAI' },
  '7º': { personagem: 'clock', nome: 'CAPTAIN CLOCK' },
  '8º': { personagem: 'lu', nome: 'DR. LU' },
  '9º': { personagem: 'nadia', nome: 'EDITOR NADIA' },
};

/** Períodos do Mapa 2026 por série: mês do caso, nome, foco e habilidades (ids de habilidades.js). */
export const PERIODOS_MAPA = {
  '6º': [
    ['03', 'Março', 'verb to be, subject pronouns e possessive adjectives (apresentações)', ['6-tobe', '6-pronomes', '6-possessivos']],
    ['04', 'Abril–Maio', 'countries and nationalities; verb to be em todas as formas', ['6-paises', '6-tobe']],
    ['05', 'Maio–Junho', "family e genitive 's", ['6-familia', '6-genitivo']],
    ['08', 'Julho–Setembro', 'present continuous', ['6-presentcont']],
    ['10', 'Setembro–Outubro', 'daily routine, dias e horas (simple present com I/you/we/they)', ['6-rotina']],
    ['11', 'Novembro–Dezembro', 'simple present na 3ª pessoa (he/she/it + -s)', ['6-present3']],
  ],
  '7º': [
    ['03', 'Março', 'inglês no mundo (língua franca, cognatos) e simple present', ['7-global', '7-present']],
    ['04', 'Abril–Maio', 'food, countable/uncountable, much/many e imperatives', ['7-comida']],
    ['06', 'Maio–Julho', 'past of verb to be (was/were), in/on/at e subject/object pronouns', ['7-pasttobe', '7-preposicoes', '7-pronomes']],
    ['08', 'Agosto–Setembro', 'simple past (verbos regulares)', ['7-past']],
    ['10', 'Setembro–Outubro', 'simple past regular e irregular; connectors (and, but, so, because, then)', ['7-past', '7-conectores']],
    ['11', 'Novembro–Dezembro', 'can / could (habilidades no presente e no passado)', ['7-can']],
  ],
  '8º': [
    ['03', 'Março', 'leitura inferencial e textos literários (narrativas, poemas, rimas)', ['8-inferencia']],
    ['04', 'Abril–Maio', 'comparatives and superlatives', ['8-comparativos']],
    ['06', 'Junho–Julho', "future with will / won't (previsões e promessas) e expressões de futuro", ['8-will', '8-futuro']],
    ['08', 'Agosto–Setembro', 'future with going to (planos) e will × going to', ['8-goingto', '8-futuro']],
    ['10', 'Setembro–Outubro', 'prefixes and suffixes (un-, re-, im-, -er, -ful, -less)', ['8-prefixos']],
    ['11', 'Novembro–Dezembro', 'relative pronouns (who, which, whose)', ['8-relativos']],
  ],
  '9º': [
    ['03', 'Março', 'expansão do inglês no mundo e linguagem digital (acrônimos, abreviações)', ['9-expansao', '9-digital']],
    ['04', 'Abril–Maio', 'fake news e modals (should, must, have to)', ['9-fato', '9-modais']],
    ['06', 'Maio–Julho', 'fato × opinião, argumentos, connectors e first conditional', ['9-fato', '9-argumentos', '9-conectores', '9-condicionais']],
    ['08', 'Agosto–Setembro', 'conditionals (first e second)', ['9-condicionais']],
    ['10', 'Outubro–Dezembro', 'present perfect com since/for, ever/never, already/yet', ['9-presentperfect', '9-advtempo']],
  ],
};
/** Habilidades que entram em todo período (oral e leitura). */
export const HABILIDADES_SEMPRE = { '6º': ['6-oral', '6-leitura', '6-inferencia'], '7º': ['7-oral', '7-leitura'], '8º': ['8-oral', '8-leitura', '8-inferencia'], '9º': ['9-oral', '9-leitura'] };
const MESES_EN = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const TIPOS_CADEADO = ['figuras', 'ouvir', 'completar', 'perguntas', 'classificar', 'separar', 'associar', 'ordenar', 'quem', 'ouvir_pista', 'vf'];
const TIPOS_PISTA = ['texto', 'lista', 'post', 'chat', 'mensagem', 'audio', 'fichas'];
export const MIN_EXERCICIOS = 4;
export const MAX_EXERCICIOS = 18;

function exigirProfessor(eu) { if (!eu.professor) throw erro('Só o professor pode fazer isso.', 403); }

const texto_ = (v) => String(v == null ? '' : v).trim();
const anoAtual = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }).slice(0, 4);
const mesAtual = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }).slice(0, 7);
const carimbo = () => Date.now().toString(36).slice(-6);
const slug = (s) => semAcento(s).replace(/[^a-z0-9]+/g, '').slice(0, 10) || 'caso';

/** Itens da série no catálogo (fixos + criados nas TDAs), sem os da Trilha Base. */
const habilidadesDaSerie = (serie) => HABILIDADES[serie] || [];
const habilidadePorId = (serie, id) => habilidadesDaSerie(serie).find((h) => h.id === id) || null;

/** "6", "6º ano", "6o" → "6º". */
function serieDe(v) {
  const m = texto_(v).match(/[6-9]/);
  return m ? m[0] + 'º' : texto_(v);
}

// ============================================================
// Funções de montagem (as mesmas do app antigo: CasosBase.gs / CasosAno.gs)
// ============================================================

/** Permutação fixa (a mesma semente dá sempre a mesma ordem). */
export function misturar(n, semente) {
  let h = 2166136261;
  String(semente).split('').forEach((ch) => { h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; });
  const p = [];
  for (let i = 0; i < n; i++) p.push(i);
  for (let i = n - 1; i > 0; i--) {
    h = (Math.imul(h, 1103515245) + 12345) >>> 0;
    const j = h % (i + 1);
    [p[i], p[j]] = [p[j], p[i]];
  }
  return p;
}

/** Embaralha as opções de uma parte "escolha" (a certa não fica sempre em primeiro), ajustando resposta e feedback. */
function escolhaMisturada(p) {
  const perm = misturar(p.opcoes.length, (p.pergunta || '') + JSON.stringify(p.opcoes));
  const novo = { ...p, opcoes: perm.map((j) => p.opcoes[j]), resposta: perm.indexOf(p.resposta) };
  if (p.feedback) {
    novo.feedback = {};
    Object.keys(p.feedback).forEach((k) => { novo.feedback[perm.indexOf(Number(k))] = p.feedback[k]; });
  }
  return novo;
}

function negritoNaLacuna(frase, palavras) {
  let i = 0;
  return frase.replace(/___/g, () => '**' + palavras[i++] + '**');
}

/** Figura grande + palavras. itens: [figura, [opções], índice certo] */
function bFiguras(itens, dicas, foco) {
  return {
    titulo: 'Picture words', tipo: 'Pictures', onomatopeia: 'YES!',
    passos: [['👆', 'Click the right word.', 'Para cada figura, clique na palavra certa.']],
    dicas,
    partes: itens.map((it) => ({ tipo: 'escolha', figura: it[0], estilo: 'pilulas', opcoes: it[1], resposta: it[2] })),
    solucao: itens.map((it) => it[0] + ' ' + it[1][it[2]]).join(' · '),
    etiquetas: [{ codigo: 'BASE', foco }],
  };
}

/** Ouvir e clicar. itens: [fala, [opções], índice certo, estilo ('figuras' para emoji, 'pilulas' para texto)] */
function bOuvir(itens, dicas, foco) {
  const partes = [];
  itens.forEach((it) => {
    partes.push({ tipo: 'audio', fala: it[0], velocidade: 0.8 });
    partes.push({ tipo: 'escolha', estilo: it[3] || 'figuras', opcoes: it[1].map((o) => (it[3] === 'pilulas' ? o : { emoji: o })), resposta: it[2] });
  });
  return {
    titulo: 'Listen and click', tipo: 'Listening', onomatopeia: 'BOOM!',
    passos: [['🎧', 'Listen.', 'Ouça o áudio. Pode repetir quantas vezes quiser.'], ['👆', 'Click the answer.', 'Clique na resposta que combina com o que você ouviu.']],
    dicas, partes,
    solucao: itens.map((it) => '"' + it[0] + '" ' + it[1][it[2]]).join(' · '),
    etiquetas: [{ codigo: 'BASE', foco }],
  };
}

/** Blocos (gramática). itens: [figura ou '', frase com ___, blocos, [palavras certas], feedback] */
function bBlocos(titulo, comando, ajuda, itens, dicas, foco) {
  return {
    titulo, tipo: 'Blocks', onomatopeia: 'POW!',
    passos: [['🧩', comando, ajuda]],
    dicas,
    partes: itens.map((it) => {
      const ordem = misturar(it[2].length, it[1] + it[2].join('|'));
      const p = { tipo: 'montar', frase: it[1], blocos: ordem.map((j) => it[2][j]), resposta: [it[3]] };
      if (it[0]) p.figura = it[0];
      if (it[4]) p.feedback = it[4];
      return p;
    }),
    solucao: itens.map((it) => negritoNaLacuna(it[1], it[3])).join(' '),
    etiquetas: [{ codigo: 'BASE', foco }],
  };
}

/** Cruzar as pistas e escolher a pessoa (ou a coisa). */
function bQuem(titulo, comando, ajuda, opcoes, resposta, feedback, dicas, solucao, estilo) {
  return {
    titulo, tipo: 'Evidence', onomatopeia: 'GOTCHA!',
    passos: [['🔎', 'Compare the clues.', 'Compare as pistas A e B.'], ['👆', comando, ajuda]],
    dicas,
    partes: [escolhaMisturada({ tipo: 'escolha', estilo: estilo || 'pessoas', pergunta: '', opcoes, resposta, feedback })],
    solucao,
    etiquetas: [{ codigo: 'BASE', foco: 'cruzar informações' }],
  };
}

/** Verdadeiro ou falso. itens: [frase, true/false] */
function bVF(itens, dicas, foco) {
  return {
    titulo: 'True or false?', tipo: 'Escape lock', onomatopeia: 'BOOM!',
    passos: [['👀', 'Read the sentences.', 'Leia as frases.'], ['👆', 'Click TRUE or FALSE.', 'Clique em TRUE (verdadeiro) ou FALSE (falso). Confira nas pistas.']],
    dicas,
    partes: [{ tipo: 'classificar', categorias: ['TRUE', 'FALSE'], itens: itens.map((it) => ({ texto: it[0], resposta: it[1] ? 0 : 1 })) }],
    solucao: 'FALSE: ' + itens.filter((it) => !it[1]).map((it) => '"' + it[0] + '"').join(' · '),
    etiquetas: [{ codigo: 'BASE', foco }],
  };
}

function bCaderno(id, aba, meta, textos) {
  return { id, aba, moldura: 'caderno', blocos: [{ tipo: 'meta', texto: meta }].concat(textos.map((t) => ({ tipo: 'texto', texto: t }))) };
}

/** Um caso do ano (mesmo esquema de id/missão dos casos do app antigo). */
function aCaso(serie, missao, mes, numero, titulo, degrau, abertura, evidencias, travas, final) {
  const chefe = CHEFES[serie];
  const base = 'a' + serie.charAt(0);
  return {
    id: 'c' + serie.charAt(0) + '-' + mes + '-' + missao + '-d' + degrau,
    serie, missao: base + '-' + mes + '-' + missao, degrau, ordem: 10, mes, numero, titulo,
    abertura: { personagem: chefe.personagem, nome: chefe.nome, texto: abertura },
    evidencias, travas,
    final: { titulo: 'Your turn!', personagem: chefe.personagem, inicio: final[0], tarefa: final[1], foco: final[3] || titulo,
      passos: [['✍️', 'Write a sentence.', 'Escreva uma frase em inglês. Não vale pontos, só recebe comentário.'], ['💡', 'Start: ' + final[0].trim() + '…', 'Exemplo: ' + final[2]]] },
  };
}

// ============================================================
// Opções e pedido
// ============================================================

/** Para a tela: períodos do Mapa por série e as habilidades de cada série (para marcar/desmarcar). */
export async function profGeradorOpcoes(eu) {
  exigirProfessor(eu);
  await carregarExtras();
  const periodos = {}, habilidades = {};
  SERIES.forEach((s) => {
    periodos[s] = PERIODOS_MAPA[s].map((p, i) => ({ indice: i, nome: p[1], foco: p[2], habilidades: p[3].concat(HABILIDADES_SEMPRE[s].filter((k) => !p[3].includes(k))) }));
    habilidades[s] = habilidadesDaSerie(s).map((h) => ({ id: h.id, nome: h.nome, codigo: h.codigo }));
  });
  return { periodos, habilidades, min: MIN_EXERCICIOS, max: MAX_EXERCICIOS };
}

/** Período escolhido + habilidades marcadas (se não vier a lista, as do período). */
function escolhas(dados) {
  const serie = serieDe(dados.serie);
  if (!PERIODOS_MAPA[serie]) throw erro('Escolha a série.');
  const periodo = PERIODOS_MAPA[serie][Number(dados.periodo)];
  if (!periodo) throw erro('Escolha o período do Mapa.');
  const ids = Array.isArray(dados.habilidades)
    ? dados.habilidades.map(String)
    : periodo[3].concat(HABILIDADES_SEMPRE[serie].filter((k) => !periodo[3].includes(k)));
  const habilidades = [...new Set(ids)].map((k) => habilidadePorId(serie, k)).filter(Boolean);
  if (!habilidades.length) throw erro('Marque pelo menos uma habilidade.');
  return { serie, periodo, habilidades };
}

/** Monta o texto do pedido. dados: { tipo: 'caso' | 'exercicios', serie, periodo, habilidades: [ids], tema, observacoes, quantidade } */
export async function profMontarPedido(eu, dados) {
  exigirProfessor(eu);
  await carregarExtras();
  dados = dados || {};
  const { serie, periodo, habilidades } = escolhas(dados);
  const tema = texto_(dados.tema).slice(0, 200);
  const obs = texto_(dados.observacoes).slice(0, 1000);
  const mesPeriodo = anoAtual() + '-' + periodo[0];
  const L = [];
  L.push('Você vai criar material para um aplicativo de jogos de inglês de uma escola pública de Joinville (SC), em estilo história em quadrinhos investigativa.');
  L.push(`Os alunos do ${serie} ano têm POUCO conhecimento de inglês: use frases curtas, vocabulário simples e muito apoio visual (emojis).`);
  L.push('');
  L.push(`SÉRIE: ${serie} ano`);
  L.push(`PERÍODO DO MAPA DE PROGRESSÃO: ${periodo[1]} · foco: ${periodo[2]}`);
  if (tema) L.push('TEMA ESCOLHIDO PELO PROFESSOR: ' + tema);
  if (obs) L.push('OBSERVAÇÕES DO PROFESSOR: ' + obs);
  L.push('');
  L.push('HABILIDADES (use o id no campo "habilidade" de cada cadeado ou exercício; priorize as primeiras, que são o foco do período):');
  L.push(habilidades.map((h) => `- "${h.id}" = ${h.nome} (${h.codigo})`).join('\n'));
  L.push('');
  L.push('REGRAS GERAIS');
  L.push('- Todo o conteúdo do jogo é em INGLÊS, exceto os campos "ajuda", "dicas" e "tarefa", que podem ter português.');
  L.push('- Comandos curtíssimos em inglês (até 6 palavras, começando pelo verbo): "Click the right word.", "Complete the sentence.".');
  L.push('- Cada resposta certa precisa ser única e sem ambiguidade. Os distratores devem ser plausíveis, mas claramente errados.');
  L.push('- Varie a posição da resposta certa (não deixe sempre a primeira).');
  L.push('- Nada de violência, marcas reais, pessoas reais ou temas sensíveis. Personagens e lugares fictícios (pode citar Joinville).');
  L.push('- Em "dicas" e "abertura", ==palavra== destaca uma palavra e [[word|tradução]] cria um glossário clicável.');
  L.push('- Responda SOMENTE com o JSON, dentro de um bloco ```json, sem comentários dentro do JSON.');
  L.push('');
  if (dados.tipo === 'exercicios') {
    const n = Math.min(Math.max(Number(dados.quantidade) || 10, MIN_EXERCICIOS), MAX_EXERCICIOS);
    L.push(`TAREFA: crie ${n} EXERCÍCIOS CURTOS de reforço (metade "leitura", metade "completar"), cobrindo as habilidades acima.`);
    L.push('- "leitura": um texto de 1 a 3 frases + 1 pergunta com 3 opções; "certa" é o índice (0, 1 ou 2) da opção correta.');
    L.push('- "completar": uma frase com UMA lacuna ___ e 2 ou 3 opções; "certa" é o TEXTO exato da opção correta; "dica" em português, curta.');
    L.push('- "foco": 2 a 5 palavras dizendo o que o exercício treina. Não repita a mesma frase em dois exercícios.');
    L.push('');
    L.push('FORMATO (siga exatamente; o conteúdo abaixo é só exemplo):');
    L.push('```json');
    L.push(JSON.stringify(exemploExercicios(serie, habilidades), null, 1));
    L.push('```');
    return L.join('\n');
  }
  L.push(`TAREFA: crie UM CASO investigativo completo, em 3 DEGRAUS de dificuldade sobre a mesma história (todos valem 100 pontos). Use "mes": "${mesPeriodo}".`);
  L.push('Saga da série: ' + SAGAS[serie]);
  L.push('Personagens disponíveis (use só estes ids em "personagem"): ' + Object.keys(PERSONAGENS).map((k) => `${k} (${PERSONAGENS[k]})`).join(', ') + '.');
  L.push('');
  L.push('DEGRAU 1 (★, o mais simples): SEM pistas ("pistas": []). 3 cadeados, nesta ordem: "figuras" (emoji + 2 palavras), "ouvir" (frase falada + 2 opções), "completar" (2 frases, 2 opções cada).');
  L.push('DEGRAU 2 (★★): 3 pistas curtas (A: "texto", "lista", "post" ou "chat"; B: "mensagem"; C: "audio"). 3 cadeados: "perguntas" (2 perguntas sobre as pistas), um de "classificar"/"separar"/"associar"/"ordenar", e "completar" (2 ou 3 frases).');
  L.push('DEGRAU 3 (★★★): 3 pistas que precisam ser CRUZADAS (A: texto/lista/post; B: "fichas" ou "lista"; C: "audio"). 4 cadeados, nesta ordem: "quem" (descobrir quem/qual cruzando as pistas; só 1 opção combina com TODAS as pistas), "ouvir_pista" (2 perguntas sobre o áudio C), "completar" (3 frases), "vf" (4 frases verdadeiro/falso conferidas nas pistas).');
  L.push('- Cada cadeado tem: "tipo", "habilidade" (id da lista), "foco" (curto, em português ou inglês) e "dicas" (exatamente 2 dicas; a 2ª quase entrega a resposta).');
  L.push('- "abertura": 1 frase do chefe da saga apresentando o mistério. "final": frase para o aluno completar (sem nota): "inicio" (começo da frase em inglês), "tarefa" (em português), "exemplo" (frase completa) e "foco".');
  L.push('- Na pista "audio", a "fala" tem no máximo 2 frases curtas. Textos das pistas: no máximo 3 frases curtas.');
  L.push('');
  L.push('TIPOS DE CADEADO (campos):');
  L.push('- figuras: "itens": [{ "figura": "🐱", "opcoes": ["cat", "dog"], "certa": 0 }] (2 a 4 itens)');
  L.push('- ouvir: "itens": [{ "fala": "The cat is black.", "opcoes": ["🐈‍⬛", "🐶"], "certa": 0 }] (2 itens; opções podem ser emojis ou palavras)');
  L.push('- completar: "titulo", "ajuda" (português), "itens": [{ "figura": "🐱" (opcional), "frase": "The cat ___ black.", "opcoes": ["is", "are"], "certa": "is", "erros": { "are": "The cat = it → IS." } }]');
  L.push('- perguntas: "itens": [{ "pergunta": "Where is the cat?", "opcoes": ["in the park", "at school", "at home"], "certa": 0 }]');
  L.push('- classificar: "titulo", "comando", "ajuda", "categorias": ["TRUE", "FALSE"] (2 categorias), "itens": [{ "texto": "...", "categoria": 0 }] (4 itens)');
  L.push('- separar: "titulo", "comando", "ajuda", "categorias": [2 caixas], "itens": [{ "texto": "...", "categoria": 1 }] (6 itens)');
  L.push('- associar: "titulo", "comando", "ajuda", "pares": [{ "palavra": "unhappy", "significado": "not happy" }] (3 pares)');
  L.push('- ordenar: "titulo", "comando", "ajuda", "itens": ["1º passo", "2º passo", "3º passo", "4º passo"] (na ORDEM CERTA; o app embaralha)');
  L.push('- quem: "titulo", "comando", "ajuda", "opcoes": [{ "personagem": "sam", "texto": "SAM" }] ou [{ "emoji": "🤖", "texto": "R-2" }] ou ["texto"] (3 opções), "certa": índice, "porque_nao": { "1": "explicação curta" }, "solucao": "It was **Sam**!"');
  L.push('- ouvir_pista: "titulo", "itens": [{ "pergunta": "...", "opcoes": [3 opções], "certa": índice }] (2 perguntas sobre o áudio)');
  L.push('- vf: "itens": [{ "frase": "...", "verdadeiro": true }] (4 itens, 2 verdadeiros e 2 falsos)');
  L.push('');
  L.push('TIPOS DE PISTA (campos):');
  L.push('- texto: "aba", "titulo", "linhas": ["frase", "frase"]');
  L.push('- lista: "aba", "itens": [{ "emoji": "🤖", "texto": "R-1: 20 km/h" }]');
  L.push('- post: "aba", "perfil": "@NomeDoPerfil", "texto": "...", "selo": "5K SHARES" (opcional)');
  L.push('- chat: "aba", "mensagens": [{ "nome": "Mia", "texto": "..." }]');
  L.push('- mensagem: "personagem", "nome", "texto"');
  L.push('- audio: "personagem", "nome", "fala"');
  L.push('- fichas: "fichas": [{ "personagem": "sam", "nome": "SAM", "linhas": ["likes soccer", "was at home"] }] (3 fichas)');
  L.push('');
  L.push('FORMATO (siga exatamente a estrutura; o conteúdo abaixo é só um exemplo de outro tema):');
  L.push('```json');
  L.push(JSON.stringify(exemploCaso(serie, habilidades, mesPeriodo), null, 1));
  L.push('```');
  return L.join('\n');
}

function exemploExercicios(serie, habs) {
  const h1 = habs[0].id;
  const hl = (habs.find((h) => /leitura/.test(h.id)) || habs[0]).id;
  return { tipo: 'exercicios', serie, tema: 'School trip', itens: [
    { tipo: 'leitura', texto: 'Ben is at the zoo with his class. He likes the monkeys.', pergunta: 'Where is Ben?', opcoes: ['at the zoo', 'at home', 'at the beach'], certa: 0, habilidade: hl, foco: 'localizar informação' },
    { tipo: 'completar', figura: '🚌', frase: "The bus ___ at 8 o'clock.", opcoes: ['leaves', 'leave'], certa: 'leaves', habilidade: h1, foco: 'exemplo', dica: 'the bus = it → verbo com -s' },
  ] };
}

/** Exemplo "The Lost Dog" (o mesmo do app antigo). */
export function exemploCaso(serie, habs, mes) {
  const h1 = habs[0].id;
  const oral = (habs.find((h) => /oral/.test(h.id)) || habs[0]).id;
  const leit = (habs.find((h) => /leitura/.test(h.id)) || habs[0]).id;
  return {
    tipo: 'caso', serie, mes: mes || '2026-03', titulo: 'The Lost Dog', tema: 'pets',
    degraus: [
      { degrau: 1, abertura: "Hi, detective! A [[dog|cachorro]] is lost. Let's help!", pistas: [], cadeados: [
        { tipo: 'figuras', habilidade: h1, foco: 'vocabulário', dicas: ['Look at the picture.', '🐶 = ==dog=='], itens: [{ figura: '🐶', opcoes: ['cat', 'dog'], certa: 1 }, { figura: '🦴', opcoes: ['bone', 'ball'], certa: 0 }] },
        { tipo: 'ouvir', habilidade: oral, foco: 'compreensão oral', dicas: ['Listen again.', '==park== = parque 🌳'], itens: [{ fala: 'The dog is in the park.', opcoes: ['🌳', '🏠'], certa: 0 }, { fala: 'The dog is brown.', opcoes: ['⚪', '🟤'], certa: 1 }] },
        { tipo: 'completar', titulo: 'Is or are?', habilidade: h1, foco: 'exemplo', ajuda: 'Escolha a palavra certa.', dicas: ['One dog → is.', 'Two dogs → are.'], itens: [
          { figura: '🐶', frase: 'The dog ___ happy.', opcoes: ['is', 'are'], certa: 'is', erros: { are: 'One dog → IS.' } },
          { frase: 'The dogs ___ in the park.', opcoes: ['are', 'is'], certa: 'are' }] },
      ], final: { inicio: 'My pet is ', tarefa: 'descrever um animal de estimação.', exemplo: 'My pet is a small brown dog.', foco: 'descrever' } },
      { degrau: 2, abertura: 'Hi, detective! Read the clues about the lost dog.', pistas: [
        { tipo: 'post', aba: 'Lost dog', perfil: '@JoinvillePets', texto: 'LOST: a brown dog. His name is Rex.', selo: '200 SHARES' },
        { tipo: 'mensagem', personagem: 'mia', nome: 'Mia', texto: 'I saw a brown dog near the school!' },
        { tipo: 'audio', personagem: 'ben', nome: 'Ben', fala: 'Rex likes the park. He plays there every day.' },
      ], cadeados: [
        { tipo: 'perguntas', habilidade: leit, foco: 'localizar informação', dicas: ['Read the post.', 'The post says: ==Rex=='], itens: [{ pergunta: "What is the dog's name?", opcoes: ['Max', 'Rex', 'Bob'], certa: 1 }, { pergunta: 'Where did Mia see the dog?', opcoes: ['near the school', 'at home', 'at the beach'], certa: 0 }] },
        { tipo: 'classificar', titulo: 'True or false?', comando: 'Click TRUE or FALSE.', ajuda: 'Confira nas pistas.', habilidade: leit, foco: 'cruzar informações', dicas: ['Read all the clues.', 'Rex is ==brown==.'], categorias: ['TRUE', 'FALSE'], itens: [
          { texto: 'Rex is brown.', categoria: 0 }, { texto: 'Rex is a cat.', categoria: 1 }, { texto: 'Rex likes the park.', categoria: 0 }, { texto: 'Mia lost her dog.', categoria: 1 }] },
        { tipo: 'completar', titulo: 'Complete', habilidade: h1, foco: 'exemplo', ajuda: 'Escolha a palavra certa.', dicas: ['Rex = he.', 'He → is.'], itens: [
          { frase: 'Rex ___ a brown dog.', opcoes: ['is', 'are', 'am'], certa: 'is' }, { frase: 'Mia and Ben ___ friends.', opcoes: ['are', 'is', 'am'], certa: 'are' }] },
      ], final: { inicio: 'The dog is ', tarefa: 'descrever onde o cachorro está.', exemplo: 'The dog is in the park.', foco: 'descrever' } },
      { degrau: 3, abertura: 'Hi, detective! Three dogs are at the shelter. Which one is Rex?', pistas: [
        { tipo: 'texto', aba: 'Poster', titulo: 'LOST DOG', linhas: ['Rex is brown and small.', 'He has a red collar.'] },
        { tipo: 'lista', aba: 'Shelter', itens: [{ emoji: '🐕', texto: 'Dog 1: brown, big, blue collar' }, { emoji: '🐕', texto: 'Dog 2: brown, small, red collar' }, { emoji: '🐩', texto: 'Dog 3: white, small, red collar' }] },
        { tipo: 'audio', personagem: 'ben', nome: 'Ben', fala: 'Rex is not big. His collar is red.' },
      ], cadeados: [
        { tipo: 'quem', titulo: 'Which dog is Rex?', comando: 'Click the dog.', ajuda: 'Clique no cachorro que combina com todas as pistas.', habilidade: leit, foco: 'cruzar informações', dicas: ['Brown + small + red collar.', 'Check clue B.'],
          opcoes: [{ emoji: '🐕', texto: 'DOG 1' }, { emoji: '🐕', texto: 'DOG 2' }, { emoji: '🐩', texto: 'DOG 3' }], certa: 1, porque_nao: { 0: 'Dog 1 is big.', 2: 'Dog 3 is white.' }, solucao: 'Rex is **Dog 2**!' },
        { tipo: 'ouvir_pista', titulo: "Ben's message", habilidade: oral, foco: 'compreensão oral', dicas: ['Listen to audio C.', 'Ben: "His collar is ==red=="'], itens: [{ pergunta: 'Is Rex big?', opcoes: ["No, he isn't.", 'Yes, he is.', 'Yes, very big.'], certa: 0 }, { pergunta: 'What color is the collar?', opcoes: ['red', 'blue', 'green'], certa: 0 }] },
        { tipo: 'completar', titulo: 'Describe Rex', habilidade: h1, foco: 'exemplo', ajuda: 'Escolha a palavra certa.', dicas: ['Rex = he.', 'Dogs = they.'], itens: [
          { frase: 'Rex ___ small.', opcoes: ['is', 'are', 'am'], certa: 'is' }, { frase: 'The dogs ___ at the shelter.', opcoes: ['are', 'is', 'am'], certa: 'are' }, { frase: 'Rex ___ big.', opcoes: ["isn't", "aren't", "don't"], certa: "isn't" }] },
        { tipo: 'vf', habilidade: leit, foco: 'cruzar informações', dicas: ['Check all the clues.', 'Dog 3 is ==white==.'], itens: [{ frase: 'Rex has a red collar.', verdadeiro: true }, { frase: 'Rex is big.', verdadeiro: false }, { frase: 'Dog 3 is white.', verdadeiro: true }, { frase: 'Dog 1 is Rex.', verdadeiro: false }] },
      ], final: { inicio: 'My favourite animal is ', tarefa: 'descrever seu animal favorito.', exemplo: 'My favourite animal is a small white cat.', foco: 'descrever' } },
    ],
  };
}

// ============================================================
// Conversão do formato simplificado → formato dos jogos
// ============================================================

const exigir = (cond, onde, msg) => { if (!cond) throw erro(onde + ': ' + msg); };

/** "Ouvir pista", "ouvir-pista", "Completar" → "ouvir_pista", "completar"; aceita alguns apelidos. */
function tipoDe(v) {
  const t = semAcento(v).trim().replace(/[\s-]+/g, '_');
  const apelidos = { verdadeiro_falso: 'vf', true_false: 'vf', v_f: 'vf', ouvirpista: 'ouvir_pista', ouvir_audio: 'ouvir_pista', pergunta: 'perguntas', figura: 'figuras', lacuna: 'completar' };
  return apelidos[t] || t;
}

/** true/false também como texto ("true", "verdadeiro", "falso"…). null se não der para saber. */
function boolDe(v) {
  if (typeof v === 'boolean') return v;
  const t = semAcento(v).trim();
  if (['true', 'verdadeiro', 'v', 't', 'sim', 'yes'].includes(t)) return true;
  if (['false', 'falso', 'f', 'nao', 'no'].includes(t)) return false;
  return null;
}

/** Resposta em "completar": o texto da opção (ou o índice, se a IA mandar número). */
function certaTexto(certa, opcoes) {
  const t = texto_(certa);
  const igual = opcoes.find((x) => normalizar_(x) === normalizar_(t));
  if (igual) return igual;
  if (/^\d+$/.test(t) && Number(t) < opcoes.length) return opcoes[Number(t)];
  return null;
}

/** Habilidade pelo id (ou sigla, ou nome) que a IA escreveu. */
function habilidadeGerada(serie, habId, onde) {
  const v = texto_(habId);
  const lista = habilidadesDaSerie(serie);
  const h = habilidadePorId(serie, v) || lista.find((x) => x.codigo.toLowerCase() === v.toLowerCase()) || lista.find((x) => semAcento(x.nome) === semAcento(v));
  exigir(h, onde, `"habilidade" deve ser um dos ids do pedido (ex.: ${lista.slice(0, 2).map((x) => x.id).join(', ')}). Veio "${v}".`);
  return h;
}

/** Etiqueta da habilidade: sigla do Mapa + foco que o catálogo reconhece como aquela habilidade. */
function etiquetaGerada(serie, habId, foco, onde) {
  const h = habilidadeGerada(serie, habId, onde);
  let f = texto_(foco) || h.nome;
  const achada = habilidadeDe(serie, f, h.codigo);
  if ((!achada || achada.id !== h.id) && (h.chaves || []).length) f = f + ' · ' + h.chaves[0];
  return { codigo: h.codigo, foco: f };
}

function opcoesValidas(o, min, max, onde) {
  exigir(Array.isArray(o) && o.length >= min && o.length <= max && o.every((x) => texto_(typeof x === 'object' ? x.texto : x)),
    onde, `"opcoes" precisa ter de ${min} a ${max} itens.`);
  const vistos = new Set();
  o.forEach((x) => {
    const k = normalizar_(typeof x === 'object' ? x.texto + (x.emoji || '') : x);
    exigir(!vistos.has(k), onde, `há opções repetidas ("${typeof x === 'object' ? x.texto : x}").`);
    vistos.add(k);
  });
}

function indiceValido(v, n, onde, opcoes, campo) {
  if (opcoes && texto_(v) !== '' && isNaN(Number(v))) {
    const k = opcoes.map((x) => normalizar_(typeof x === 'object' ? x.texto : x)).indexOf(normalizar_(v));
    if (k !== -1) return k;
  }
  exigir(texto_(v) !== '' && Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) < n, onde,
    `"${campo || 'certa'}" deve ser o número da opção correta (0 a ${n - 1}).`);
  return Number(v);
}

function dicasGeradas(d) {
  const lista = (Array.isArray(d) ? d : (texto_(d) ? [d] : [])).map(texto_).filter(Boolean).slice(0, 3);
  while (lista.length < 2) lista.push(lista.length ? 'Read the clue again, slowly.' : 'Read the sentence again.');
  return lista;
}

/** Embaralha as opções de forma fixa (a resposta certa não fica sempre na mesma posição). */
function misturarOpcoes(opcoes, certa, semente) {
  const perm = misturar(opcoes.length, semente);
  return { opcoes: perm.map((j) => opcoes[j]), certa: perm.indexOf(certa) };
}

function pistaGerada(e, id, onde) {
  e = e || {};
  const tipo = tipoDe(e.tipo);
  exigir(TIPOS_PISTA.includes(tipo), onde, `tipo de pista desconhecido "${tipo}" (use ${TIPOS_PISTA.join(', ')}).`);
  const aba = (padrao) => id + ' · ' + (texto_(e.aba) || padrao);
  const pers = (p) => { const k = texto_(p).toLowerCase(); return PERSONAGENS[k] ? k : 'max'; };
  if (tipo === 'texto') {
    exigir(Array.isArray(e.linhas) && e.linhas.length, onde, '(texto) precisa de "linhas".');
    return bCaderno(id, aba('Note'), texto_(e.titulo) || 'Note', e.linhas.map(texto_));
  }
  if (tipo === 'lista') {
    exigir(Array.isArray(e.itens) && e.itens.length >= 2, onde, '(lista) precisa de pelo menos 2 "itens".');
    return { id, aba: aba('List'), blocos: [{ tipo: 'itens', itens: e.itens.map((it) => [texto_(it && it.emoji) || '•', texto_(it && typeof it === 'object' ? it.texto : it)]) }] };
  }
  if (tipo === 'post') {
    exigir(texto_(e.texto), onde, '(post) precisa de "texto".');
    const perfil = texto_(e.perfil) || '@post';
    const bloco = { tipo: 'post', texto: texto_(e.texto) };
    if (texto_(e.selo)) bloco.selo = texto_(e.selo);
    return { id, aba: aba('Post'), moldura: 'celular', blocos: [{ tipo: 'perfil', avatar: { letra: perfil.replace(/[^A-Za-z]/g, '').charAt(0).toUpperCase() || 'P', cor: 'pop' }, nome: perfil, meta: 'post' }, bloco] };
  }
  if (tipo === 'chat') {
    exigir(Array.isArray(e.mensagens) && e.mensagens.length, onde, '(chat) precisa de "mensagens".');
    return { id, aba: aba('Chat'), moldura: 'celular', blocos: e.mensagens.map((m) => ({ tipo: 'post', meta: texto_(m && m.nome), texto: texto_(m && m.texto) })) };
  }
  if (tipo === 'mensagem') {
    exigir(texto_(e.texto), onde, '(mensagem) precisa de "texto".');
    return { id, aba: aba('Message'), moldura: 'celular', blocos: [{ tipo: 'perfil', personagem: pers(e.personagem), nome: texto_(e.nome) || 'Message', meta: 'message' }, { tipo: 'post', texto: texto_(e.texto) }] };
  }
  if (tipo === 'audio') {
    exigir(texto_(e.fala), onde, '(audio) precisa de "fala".');
    return { id, aba: aba('Audio'), moldura: 'celular', blocos: [{ tipo: 'audio', personagem: pers(e.personagem), nome: texto_(e.nome) || 'Audio', meta: 'voice message', velocidade: 0.85, fala: texto_(e.fala) }] };
  }
  exigir(Array.isArray(e.fichas) && e.fichas.length >= 2, onde, '(fichas) precisa de pelo menos 2 "fichas".');
  return { id, aba: aba('People'), blocos: [{ tipo: 'fichas', fichas: e.fichas.map((f) => ({ personagem: pers(f.personagem), nome: texto_(f.nome), linhas: (f.linhas || []).map(texto_) })) }] };
}

/** Converte um cadeado do formato simplificado. audioId = id da pista de áudio (para "ouvir_pista"). */
function cadeadoGerado(serie, t, onde, audioId) {
  t = t || {};
  const tipo = tipoDe(t.tipo);
  exigir(TIPOS_CADEADO.includes(tipo), onde, `tipo de cadeado desconhecido "${tipo}" (use ${TIPOS_CADEADO.join(', ')}).`);
  const etiqueta = etiquetaGerada(serie, t.habilidade, t.foco, onde);
  const dicas = dicasGeradas(t.dicas);
  const foco = etiqueta.foco;
  const itens = Array.isArray(t.itens) ? t.itens : [];
  const semente = JSON.stringify(t).slice(0, 200);
  let trava;

  if (tipo === 'figuras' || tipo === 'ouvir') {
    exigir(itens.length >= 2 && itens.length <= 4, onde, '"itens" precisa ter de 2 a 4 itens.');
    const lista = itens.map((it, k) => {
      const ok = onde + ', item ' + (k + 1);
      const o = ((it && it.opcoes) || []).map(texto_);
      opcoesValidas(o, 2, 3, ok);
      const m = misturarOpcoes(o, indiceValido(it.certa, o.length, ok, o), semente + k);
      if (tipo === 'figuras') { exigir(texto_(it.figura), onde, 'cada item precisa de "figura" (emoji).'); return [texto_(it.figura), m.opcoes, m.certa]; }
      exigir(texto_(it.fala), onde, 'cada item precisa de "fala".');
      const soEmoji = m.opcoes.every((x) => !/[A-Za-z0-9]/.test(x));
      return [texto_(it.fala), m.opcoes, m.certa, soEmoji ? 'figuras' : 'pilulas'];
    });
    trava = tipo === 'figuras' ? bFiguras(lista, dicas, foco) : bOuvir(lista, dicas, foco);
  } else if (tipo === 'completar') {
    exigir(itens.length >= 1 && itens.length <= 4, onde, '"itens" precisa ter de 1 a 4 frases.');
    const lista = itens.map((it, k) => {
      const ok = onde + ', frase ' + (k + 1);
      const frase = texto_(it && it.frase).replace(/_{3,}/g, '___');
      exigir((frase.match(/___/g) || []).length === 1, ok, 'a frase precisa ter exatamente UMA lacuna ___.');
      const o = (it.opcoes || []).map(texto_);
      opcoesValidas(o, 2, 3, ok);
      const certa = certaTexto(it.certa, o);
      exigir(certa, ok, `"certa" ("${texto_(it.certa)}") precisa ser igual a uma das opções.`);
      const fb = {};
      Object.keys(it.erros || {}).forEach((k2) => { if (o.includes(k2) && k2 !== certa) fb[k2] = texto_(it.erros[k2]); });
      return [texto_(it.figura), frase, o, [certa], Object.keys(fb).length ? fb : null];
    });
    trava = bBlocos(texto_(t.titulo) || 'Complete', texto_(t.comando) || (lista.length > 1 ? 'Complete the sentences.' : 'Complete the sentence.'),
      texto_(t.ajuda) || 'Toque no bloco certo para completar a frase.', lista, dicas, foco);
  } else if (tipo === 'perguntas' || tipo === 'ouvir_pista') {
    exigir(itens.length >= 1 && itens.length <= 3, onde, '"itens" precisa ter de 1 a 3 perguntas.');
    if (tipo === 'ouvir_pista') exigir(audioId, onde, '"ouvir_pista" precisa de uma pista do tipo "audio" no mesmo degrau.');
    const partes = itens.map((q, k) => {
      const ok = onde + ', pergunta ' + (k + 1);
      const o = ((q && q.opcoes) || []).map(texto_);
      opcoesValidas(o, 2, 4, ok);
      exigir(texto_(q.pergunta), onde, 'cada item precisa de "pergunta".');
      return escolhaMisturada({ tipo: 'escolha', pergunta: texto_(q.pergunta), opcoes: o, resposta: indiceValido(q.certa, o.length, ok, o) });
    });
    const solucao = partes.map((q) => q.pergunta + ' **' + q.opcoes[q.resposta] + '**').join(' · ');
    trava = tipo === 'perguntas'
      ? { titulo: texto_(t.titulo) || 'Read and listen', tipo: 'Evidence', onomatopeia: 'YES!',
          passos: [['👀', 'Read the clues.', 'Leia as pistas.']].concat(audioId ? [['🎧', 'Listen to the audio.', 'Ouça o áudio.']] : []).concat([['👆', 'Choose the answers.', 'Escolha as respostas.']]),
          dicas, partes, solucao }
      : { titulo: texto_(t.titulo) || 'Listen to the audio', tipo: 'Listening', onomatopeia: 'YES!',
          passos: [['🎧', 'Listen to audio ' + audioId + '.', 'Ouça o áudio (pista ' + audioId + '). Pode repetir ou abrir o texto.'], ['👆', 'Answer the questions.', 'Responda às perguntas.']],
          dicas, partes: [{ tipo: 'audio', evidencia: audioId }].concat(partes), solucao };
  } else if (tipo === 'classificar' || tipo === 'separar') {
    const cats = (t.categorias || []).map(texto_);
    exigir(cats.length === 2 && cats[0] && cats[1], onde, '"categorias" precisa ter 2 nomes.');
    exigir(itens.length >= 4 && itens.length <= 8, onde, '"itens" precisa ter de 4 a 8 itens.');
    const its = itens.map((it, k) => { exigir(texto_(it && it.texto), onde, 'cada item precisa de "texto".'); return { texto: texto_(it.texto), resposta: indiceValido(it.categoria, 2, onde + ', item ' + (k + 1), cats, 'categoria') }; });
    exigir(its.some((x) => x.resposta === 0) && its.some((x) => x.resposta === 1), onde, 'use as duas categorias.');
    const parte = tipo === 'classificar' ? { tipo: 'classificar', categorias: cats, itens: its } : { tipo: 'separar', caixas: cats, itens: its };
    trava = { titulo: texto_(t.titulo) || (tipo === 'classificar' ? 'Sort the clues' : 'Sort'), tipo: tipo === 'classificar' ? 'Evidence' : 'Sort', onomatopeia: tipo === 'classificar' ? 'CLICK!' : 'POW!',
      passos: [[tipo === 'classificar' ? '👆' : '✋', texto_(t.comando) || (tipo === 'classificar' ? 'Click the right box.' : 'Drag the words to the boxes.'), texto_(t.ajuda) || 'Coloque cada item na categoria certa.']],
      dicas, partes: [parte],
      solucao: cats.map((c, i) => '**' + c + '**: ' + its.filter((x) => x.resposta === i).map((x) => x.texto).join(', ')).join(' · ') };
  } else if (tipo === 'associar') {
    const pares = Array.isArray(t.pares) ? t.pares : [];
    exigir(pares.length >= 2 && pares.length <= 4 && pares.every((p) => p && texto_(p.palavra) && texto_(p.significado)), onde, '"pares" precisa de 2 a 4 itens com "palavra" e "significado".');
    const perm = misturar(pares.length, semente);
    trava = { titulo: texto_(t.titulo) || 'Match', tipo: 'Discover the rule', onomatopeia: 'ZAP!',
      passos: [['🧩', texto_(t.comando) || 'Match the words.', texto_(t.ajuda) || 'Coloque cada significado embaixo da palavra certa.']],
      dicas, partes: [{ tipo: 'associar', alvos: pares.map((p, i) => ({ texto: texto_(p.palavra), resposta: perm.indexOf(i) })), blocos: perm.map((j) => texto_(pares[j].significado)) }],
      solucao: pares.map((p) => '**' + texto_(p.palavra) + '** = ' + texto_(p.significado)).join(' · ') };
  } else if (tipo === 'ordenar') {
    exigir(itens.length >= 3 && itens.length <= 6, onde, '"itens" precisa ter de 3 a 6 frases, na ordem certa.');
    let perm = misturar(itens.length, semente);
    if (perm.every((v, i) => v === i)) perm = perm.slice(1).concat(perm[0]);
    trava = { titulo: texto_(t.titulo) || 'Put in order', tipo: 'Order', onomatopeia: 'POW!',
      passos: [['✋', texto_(t.comando) || 'Put the sentences in order.', texto_(t.ajuda) || 'Coloque as frases em ordem.']],
      dicas, partes: [{ tipo: 'ordenar', itens: itens.map(texto_), embaralhar: perm }], solucao: itens.map(texto_).join(' → ') };
  } else if (tipo === 'quem') {
    const o = Array.isArray(t.opcoes) ? t.opcoes : [];
    exigir(o.length >= 2 && o.length <= 4, onde, '"opcoes" precisa ter de 2 a 4 opções.');
    let estilo = 'lista';
    const opcoes = o.map((x) => {
      if (!x || typeof x !== 'object') return texto_(x);
      const k = texto_(x.personagem).toLowerCase();
      if (k && PERSONAGENS[k]) { estilo = 'pessoas'; return { personagem: k, texto: texto_(x.texto) || k.toUpperCase() }; }
      if (texto_(x.emoji)) { estilo = 'figuras'; return { emoji: texto_(x.emoji), texto: texto_(x.texto) }; }
      return texto_(x.texto);
    });
    if (estilo !== 'lista') opcoes.forEach((x, i) => { if (typeof x !== 'object') opcoes[i] = { emoji: '❓', texto: x }; });
    opcoesValidas(opcoes, 2, 4, onde);
    const certa = indiceValido(t.certa, opcoes.length, onde, opcoes);
    const fb = {};
    Object.keys(t.porque_nao || {}).forEach((k) => { if (Number(k) !== certa && Number(k) < opcoes.length) fb[k] = texto_(t.porque_nao[k]); });
    const nome = typeof opcoes[certa] === 'object' ? opcoes[certa].texto : opcoes[certa];
    trava = bQuem(texto_(t.titulo) || 'Who is it?', texto_(t.comando) || 'Click the answer.', texto_(t.ajuda) || 'Clique na opção que combina com todas as pistas.',
      opcoes, certa, Object.keys(fb).length ? fb : undefined, dicas, texto_(t.solucao) || '**' + nome + '**', estilo);
    if (!trava.partes[0].feedback) delete trava.partes[0].feedback;
  } else {
    exigir(itens.length >= 3 && itens.length <= 6, onde, '"itens" precisa ter de 3 a 6 frases.');
    const vf = itens.map((it) => { const b = boolDe(it && it.verdadeiro); exigir(texto_(it && it.frase) && b !== null, onde, 'cada item precisa de "frase" e "verdadeiro" (true ou false).'); return [texto_(it.frase), b]; });
    exigir(vf.some((x) => x[1]) && vf.some((x) => !x[1]), onde, 'use frases verdadeiras e falsas.');
    trava = bVF(vf, dicas, foco);
  }
  trava.etiquetas = [etiqueta];
  return trava;
}

/** Converte um caso completo (3 degraus). Devolve as 3 versões no formato dos jogos. */
export function casoGerado(d, marca) {
  const serie = serieDe(d.serie);
  exigir(PERIODOS_MAPA[serie], 'Caso', '"serie" deve ser 6º, 7º, 8º ou 9º.');
  const titulo = texto_(d.titulo).slice(0, 120);
  exigir(titulo, 'Caso', 'falta o "titulo".');
  const mes = texto_(d.mes) || mesAtual();
  exigir(/^\d{4}-(0[1-9]|1[0-2])$/.test(mes), 'Caso', '"mes" deve estar no formato AAAA-MM.');
  const degraus = Array.isArray(d.degraus) ? d.degraus : [];
  exigir(degraus.length === 3 && [1, 2, 3].every((n) => degraus.filter((g) => g && Number(g.degrau) === n).length === 1),
    'Caso', 'precisa ter os 3 degraus (1, 2 e 3), um de cada.');
  const missao = 'ia' + slug(titulo) + marca;
  const numero = 'IA·' + MESES_EN[Number(mes.slice(5, 7)) - 1];
  return [1, 2, 3].map((n) => {
    const g = degraus.find((x) => Number(x.degrau) === n);
    const onde = 'Degrau ' + '★'.repeat(n);
    exigir(texto_(g.abertura), onde, 'falta a "abertura".');
    const pistas = Array.isArray(g.pistas) ? g.pistas : [];
    if (n === 1) exigir(!pistas.length, onde, 'o degrau ★ não tem pistas ("pistas": []).');
    else exigir(pistas.length >= 2 && pistas.length <= 4, onde, 'precisa de 2 a 4 pistas.');
    const ids = 'ABCD';
    const ev = pistas.map((e, i) => pistaGerada(e, ids[i], onde + ', pista ' + ids[i]));
    const iAudio = pistas.findIndex((e) => tipoDe(e && e.tipo) === 'audio');
    const cads = Array.isArray(g.cadeados) ? g.cadeados : [];
    exigir(cads.length >= 2 && cads.length <= 6, onde, 'precisa de 2 a 6 cadeados.');
    const travas = cads.map((t, i) => cadeadoGerado(serie, t, `${onde}, cadeado ${i + 1} (${texto_(t && t.tipo)})`, iAudio === -1 ? '' : ids[iAudio]));
    const f = g.final || {};
    exigir(texto_(f.inicio) && texto_(f.tarefa) && texto_(f.exemplo), onde, '"final" precisa de "inicio", "tarefa" e "exemplo".');
    const caso = aCaso(serie, missao, mes, numero, titulo, n, texto_(g.abertura), ev, travas,
      [texto_(f.inicio).replace(/\s*$/, ' '), texto_(f.tarefa), texto_(f.exemplo), texto_(f.foco) || titulo]);
    caso.gerado = true;
    caso.tema = texto_(d.tema).slice(0, 80);
    try { return validarCaso_(caso, n); } catch (e) { throw erro(e.message); }
  });
}

/** Converte um pacote de exercícios: cada um vai para a habilidade que a IA indicou (da série). */
export function exerciciosGerados(d) {
  const serie = serieDe(d.serie);
  exigir(PERIODOS_MAPA[serie], 'Exercícios', '"serie" deve ser 6º, 7º, 8º ou 9º.');
  const itens = Array.isArray(d.itens) ? d.itens : [];
  exigir(itens.length >= 2 && itens.length <= 24, 'Exercícios', '"itens" precisa ter de 2 a 24 exercícios.');
  const exs = itens.map((it, k) => {
    const h = habilidadeGerada(serie, it && it.habilidade, `Exercício ${k + 1}`);
    const tipo = tipoDe(it && it.tipo);
    let certa = it.certa;
    // Leitura com a resposta escrita por extenso (em vez do número): vira o número da opção.
    if (tipo === 'leitura' && texto_(certa) !== '' && isNaN(Number(certa)) && Array.isArray(it.opcoes)) {
      const k2 = it.opcoes.map((o) => normalizar_(o)).indexOf(normalizar_(certa));
      if (k2 !== -1) certa = k2;
    }
    return validarExercicio({ ...it, tipo, certa }, k, h.id);
  });
  return { serie, tema: texto_(d.tema).slice(0, 80) || 'practice', exs };
}

// ============================================================
// Importação e pacotes
// ============================================================

/** Importa a resposta do claude.ai: caso completo (3 rascunhos na lista de casos) ou pacote de exercícios (oculto). */
export async function profImportarGerado(eu, texto) {
  exigirProfessor(eu);
  await carregarExtras();
  const d = extrairJson(texto);
  const tipo = texto_(d.tipo) || (Array.isArray(d.degraus) ? 'caso' : Array.isArray(d.itens) ? 'exercicios' : '');
  if (tipo === 'caso') {
    const versoes = casoGerado(d, carimbo());
    const r = await profImportarCasos(eu, versoes);
    return {
      tipo, titulo: versoes[0].titulo, serie: versoes[0].serie, missao: versoes[0].missao,
      versoes: versoes.map((c) => ({ id: c.id, degrau: c.degrau, travas: c.travas.length })), casos: r.casos,
    };
  }
  if (tipo !== 'exercicios') throw erro('O JSON precisa ter "tipo": "caso" ou "exercicios". Copie a resposta inteira do claude.ai.');
  const { serie, tema, exs } = exerciciosGerados(d);
  const pacote = 'p' + Date.now().toString(36);
  const b = db().batch();
  const agora = new Date();
  exs.forEach((x, i) => {
    const ref = db().collection('exercicios').doc(`${x.hab}-${pacote}-${i + 1}`);
    b.set(ref, { id: ref.id, serie, ...x, liberado: false, lote: pacote, pacote, tema, criadoEm: agora });
  });
  await b.commit();
  return { tipo, serie, tema, pacote, exercicios: exs.length, pacotes: await listarPacotes() };
}

const quando = (t) => (t && t.toDate ? t.toDate().toISOString() : t instanceof Date ? t.toISOString() : '');

async function listarPacotes() {
  const s = await db().collection('exercicios').where('pacote', '>', '').get();
  const pac = new Map();
  s.docs.forEach((doc) => {
    const x = doc.data();
    if (!pac.has(x.pacote)) pac.set(x.pacote, { pacote: x.pacote, serie: x.serie, tema: x.tema || '', criadoEm: quando(x.criadoEm), liberados: 0, total: 0, habilidades: {}, itens: [] });
    const p = pac.get(x.pacote);
    p.total++;
    if (x.liberado) p.liberados++;
    p.habilidades[x.hab] = (p.habilidades[x.hab] || 0) + 1;
    p.itens.push({ id: x.id, hab: x.hab, tipo: x.tipo, frase: x.frase || '', texto: x.texto || '', pergunta: x.pergunta || '', opcoes: x.opcoes, certa: x.certa, liberado: !!x.liberado });
  });
  return [...pac.values()].map((p) => ({
    ...p,
    liberado: p.liberados === p.total,
    habilidades: Object.entries(p.habilidades).map(([id, n]) => ({ id, nome: (habilidadePorId(p.serie, id) || { nome: id }).nome, n })),
    itens: p.itens.sort((a, b) => Number(a.id.split('-').pop()) - Number(b.id.split('-').pop())),
  })).sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
}

/** Pacotes de exercícios gerados, com a situação (liberado para o reforço ou oculto). */
export async function profListarPacotes(eu) {
  exigirProfessor(eu);
  await carregarExtras();
  return listarPacotes();
}

async function docsDoPacote(pacote) {
  const s = await db().collection('exercicios').where('pacote', '==', String(pacote || '')).get();
  if (!s.size) throw erro('Pacote não encontrado. Recarregue a página.');
  return s.docs;
}

/** Libera (ou recolhe) um pacote para o reforço. */
export async function profLiberarPacote(eu, pacote, liberar) {
  exigirProfessor(eu);
  const docs = await docsDoPacote(pacote);
  const b = db().batch();
  docs.forEach((d) => b.update(d.ref, { liberado: liberar !== false }));
  await b.commit();
  esquecerExerciciosLiberados();
  return listarPacotes();
}

/** Exclui o pacote inteiro (os exercícios saem do banco da habilidade). */
export async function profExcluirPacote(eu, pacote) {
  exigirProfessor(eu);
  const docs = await docsDoPacote(pacote);
  const b = db().batch();
  docs.forEach((d) => b.delete(d.ref));
  await b.commit();
  esquecerExerciciosLiberados();
  return listarPacotes();
}
