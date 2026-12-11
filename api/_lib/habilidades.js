/**
 * Catálogo de habilidades por série (Mapa de Progressão / BNCC), copiado do app atual (Habilidades.gs).
 * Usado no "📚 O que estudar" da correção com IA e, depois, nos relatórios de dificuldades.
 * Ordem importa: o primeiro item cujas palavras aparecem no texto vence (itens específicos vêm antes dos gerais).
 * Habilidades novas (vindas do JSON do planejamento e que não estão aqui) ficam em habilidadesExtras/{id}
 * { id, serie, nome, codigo, chaves, criadoEm } e entram no fim do catálogo da série (carregarExtras).
 */
import { db } from './base.js';
export const HABILIDADES = {
  '6º': [
    { id: '6-genitivo', nome: "Genitive 's", codigo: 'EF06LI22', chaves: ["genitive", "'s", 'genitivo', 'caso possessivo'] },
    { id: '6-possessivos', nome: 'Possessive adjectives', codigo: 'EF06LI23', chaves: ['possessive', 'possessivo', 'his/her', 'his or her'] },
    { id: '6-pronomes', nome: 'Subject pronouns', codigo: 'EF06LI19', chaves: ['subject pronoun', 'pronomes pessoais', 'pronouns'] },
    { id: '6-presentcont', nome: 'Present continuous', codigo: 'EF06LI20', chaves: ['present continuous', 'continuous', '-ing'] },
    { id: '6-present3', nome: 'Simple present (he/she/it)', codigo: 'EF06LI19', chaves: ['3a pessoa', 'he/she', '+ -s', "doesn't", 'does'] },
    { id: '6-tobe', nome: 'Verb to be', codigo: 'EF06LI19', chaves: ['verb to be', 'to be', 'am/is/are', 'is/are'] },
    { id: '6-paises', nome: 'Countries and nationalities', codigo: 'EF06LI17', chaves: ['countr', 'nationalit', 'paises'] },
    { id: '6-familia', nome: 'Family', codigo: 'EF06LI17', chaves: ['family', 'familia'] },
    { id: '6-rotina', nome: 'Routine, days and time', codigo: 'EF06LI17', chaves: ['rotina', 'routine', 'horas', 'dias da semana', 'lugares da escola', 'i play', 'i + verbo', 'i/we'] },
    // Acrescentadas em 12/2026 (início do ano, referência BNCC; o Mapa 2027 ainda não saiu).
    { id: '6-imperativo', nome: 'Imperative (commands)', codigo: 'EF06LI21', chaves: ['imperative', 'imperativo', 'commands', 'comandos', 'instructions', 'instrucoes'] },
    { id: '6-classroom', nome: 'Classroom language and greetings', codigo: 'EF06LI01', chaves: ['classroom language', 'classroom', 'sala de aula', 'greetings', 'cumprimentos', 'saudacoes'] },
    { id: '6-oral', nome: 'Listening', codigo: 'EF06LI04', chaves: ['compreensao oral', 'oral', 'listening'] },
    { id: '6-inferencia', nome: 'Reading: inference and purpose', codigo: 'EF06LI07', chaves: ['implicita', 'inferencia', 'finalidade', 'assunto', 'genero'] },
    { id: '6-leitura', nome: 'Reading: specific information', codigo: 'EF06LI09', chaves: ['explicita', 'localizar', 'leitura', 'cruzar', 'informacao'] },
  ],
  '7º': [
    { id: '7-pasttobe', nome: 'Past of verb to be', codigo: 'EF07LI15', chaves: ['past of verb to be', 'was/were', 'was or were'] },
    { id: '7-past', nome: 'Simple past', codigo: 'EF07LI15', chaves: ['simple past', 'past', 'passado', 'regular', 'irregular'] },
    { id: '7-preposicoes', nome: 'Prepositions in / on / at', codigo: 'EF07LI15', chaves: ['prepositions of time', 'in/on/at', 'preposic'] },
    { id: '7-conectores', nome: 'Connectors', codigo: 'EF07LI15', chaves: ['connector', 'conector'] },
    { id: '7-can', nome: 'Can / could', codigo: 'EF07LI20', chaves: ['can/could', 'can', 'could', 'habilidades'] },
    { id: '7-pronomes', nome: 'Subject and object pronouns', codigo: 'EF07LI19', chaves: ['object pronoun', 'subject and object', 'pronomes'] },
    { id: '7-comida', nome: 'Food, countable and uncountable', codigo: 'EF07LI25-JO', chaves: ['food', 'countable', 'uncountable', 'quantifier', 'much', 'many', 'imperative', 'recipe', 'comida'] },
    { id: '7-presentcont', nome: 'Present continuous (review)', codigo: 'EF06LI20', chaves: ['present continuous', 'continuous', 'presente continuo', '-ing'] },
    { id: '7-present', nome: 'Simple present', codigo: 'EF07LI06', chaves: ['simple present'] },
    { id: '7-dicionario', nome: 'Bilingual dictionary', codigo: '', chaves: ['dictionary', 'dicionario', 'bilingual', 'bilingue'] },
    { id: '7-oral', nome: 'Listening', codigo: 'EF07LI04', chaves: ['compreensao oral', 'oral', 'listening'] },
    { id: '7-global', nome: 'Reading: global meaning', codigo: 'EF07LI06', chaves: ['genero', 'lingua franca', 'cognat', 'inferencia', 'global', 'cruzar'] },
    { id: '7-leitura', nome: 'Reading: specific information', codigo: 'EF07LI09', chaves: ['explicita', 'selecionar', 'localizar', 'leitura', 'informacao'] },
  ],
  '8º': [
    { id: '8-goingto', nome: 'Future: going to', codigo: 'EF08LI14', chaves: ['going to'] },
    { id: '8-will', nome: 'Future: will', codigo: 'EF08LI14', chaves: ['will'] },
    { id: '8-futuro', nome: 'Future time expressions', codigo: 'EF08LI12', chaves: ['future time', 'future', 'futuro'] },
    { id: '8-comparativos', nome: 'Comparatives and superlatives', codigo: 'EF08LI15', chaves: ['comparativ', 'superlativ'] },
    { id: '8-prefixos', nome: 'Prefixes and suffixes', codigo: 'EF08LI13', chaves: ['prefix', 'suffix', 'prefixo', 'sufixo', 'palavras novas'] },
    { id: '8-relativos', nome: 'Relative pronouns', codigo: 'EF08LI17', chaves: ['relative', 'relativo', 'who', 'which', 'whose'] },
    { id: '8-oral', nome: 'Listening', codigo: 'EF08LI03', chaves: ['compreensao oral', 'oral', 'listening'] },
    { id: '8-inferencia', nome: 'Reading: inference and literature', codigo: 'EF08LI05', chaves: ['inferencia', 'inference', 'narrativa', 'implicita', 'literatura', 'rima', 'cultural', 'cruzar'] },
    { id: '8-leitura', nome: 'Reading: specific information', codigo: 'EF08LI05', chaves: ['explicita', 'localizar', 'leitura', 'informacao'] },
  ],
  '9º': [
    { id: '9-presentperfect', nome: 'Present perfect', codigo: 'EF09LI21-JO', chaves: ['present perfect', 'has/have', 'particip'] },
    { id: '9-advtempo', nome: 'Since / for / already / yet / never', codigo: 'EF09LI020-JO', chaves: ['since', 'already', 'yet', 'never', 'ever'] },
    { id: '9-condicionais', nome: 'Conditionals (if)', codigo: 'EF09LI15', chaves: ['conditional', 'condicional', 'if-clause'] },
    { id: '9-modais', nome: 'Modals: should / must / have to', codigo: 'EF09LI16', chaves: ['modal', 'should', 'must', 'have to'] },
    { id: '9-conectores', nome: 'Connectors', codigo: 'EF09LI14', chaves: ['connector', 'conector'] },
    { id: '9-digital', nome: 'Digital language', codigo: 'EF09LI13', chaves: ['digital', 'abreviac', 'acronim'] },
    { id: '9-expansao', nome: 'English in the world', codigo: 'EF09LI17', chaves: ['expansao', 'expansion', 'colonizac', 'english in the world', 'emprestimo'] },
    { id: '9-fato', nome: 'Fact × opinion', codigo: 'EF09LI06', chaves: ['fato', 'opiniao', 'fact', 'opinion', 'fake news'] },
    { id: '9-argumentos', nome: 'Arguments and evidence', codigo: 'EF09LI07', chaves: ['argumento', 'evidencia'] },
    { id: '9-oral', nome: 'Listening', codigo: 'EF09LI07', chaves: ['compreensao oral', 'oral', 'listening'] },
    { id: '9-leitura', nome: 'Reading: specific information', codigo: 'EF09LI07', chaves: ['explicita', 'localizar', 'leitura', 'cruzar', 'informacao'] },
  ],
  // Habilidades da Trilha Base (iguais para todas as séries; etiquetas com código "BASE").
  base: [
    { id: 'b-possessivos', nome: 'Base: possessives', codigo: 'BASE', chaves: ['possessiv', 'his/her'] },
    { id: 'b-havehas', nome: 'Base: have / has', codigo: 'BASE', chaves: ['have/has'] },
    { id: 'b-presentcont', nome: 'Base: present continuous', codigo: 'BASE', chaves: ['present continuous', '-ing'] },
    { id: 'b-can', nome: "Base: can / can't", codigo: 'BASE', chaves: ['can', 'verbos de acao'] },
    { id: 'b-like', nome: "Base: like / don't like and food", codigo: 'BASE', chaves: ['like', 'comida', 'bebida'] },
    { id: 'b-lugares', nome: 'Base: places and there is / are', codigo: 'BASE', chaves: ['there is', 'lugares', 'preposicoes de lugar'] },
    { id: 'b-present3', nome: 'Base: he / she + -s', codigo: 'BASE', chaves: ['he/she', 'frequencia', 'dias da semana'] },
    { id: 'b-rotina', nome: 'Base: routine and time', codigo: 'BASE', chaves: ['rotina', 'horas', 'sequencia', 'i/we'] },
    { id: 'b-tobe', nome: 'Base: verb to be', codigo: 'BASE', chaves: ['to be', 'am/is/are', 'is/are'] },
    { id: 'b-familia', nome: 'Base: family and people', codigo: 'BASE', chaves: ['familia', 'descrever pessoas', 'idade'] },
    { id: 'b-oral', nome: 'Base: listening', codigo: 'BASE', chaves: ['compreensao oral', 'oral'] },
    { id: 'b-leitura', nome: 'Base: reading', codigo: 'BASE', chaves: ['localizar', 'cruzar', 'informacao'] },
  ],
};

export function semAcento(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/’/g, "'").replace(/[ºª]/g, 'a');
}

/** A palavra-chave aparece no texto? Chaves curtas (até 4 letras) precisam ser palavra inteira. */
function temChave(texto, chave) {
  const c = semAcento(chave);
  if (c.length > 4 || /[^a-z]/.test(c)) return texto.includes(c);
  return new RegExp('(^|[^a-z])' + c + '([^a-z]|$)').test(texto);
}

/** Itens da série + os da Trilha Base. */
export function catalogoDaSerie(serie) {
  return (HABILIDADES[serie] || []).concat(HABILIDADES.base);
}

/** Item do catálogo para um texto (tópico ou foco) e uma sigla opcional. "BASE…" procura só na Trilha Base. */
export function habilidadeDe(serie, texto, codigo) {
  const t = semAcento(texto);
  if (t === 'tutorial') return null;
  const base = /^BASE/.test(String(codigo || ''));
  const lista = base ? HABILIDADES.base : (HABILIDADES[serie] || []);
  const porChave = lista.filter((h) => h.chaves.some((k) => temChave(t, k)));
  if (porChave.length) return (codigo && porChave.find((h) => h.codigo === codigo)) || porChave[0];
  if (codigo && !base) return lista.find((h) => h.codigo === codigo) || null;
  return null;
}

/** Nome para mostrar (sem o prefixo "Base: "). */
export function nomeHabilidade(id) {
  for (const s of Object.keys(HABILIDADES)) {
    const h = HABILIDADES[s].find((x) => x.id === id);
    if (h) return h.nome.replace(/^Base: /, '');
  }
  return id;
}

// ---------- Habilidades novas (criadas ao importar a TDA) ----------

export const MAX_HABILIDADES_TDA = 3;
const FIXAS = Object.fromEntries(Object.entries(HABILIDADES).map(([k, v]) => [k, v.slice()]));
let extrasLidasEm = 0;

/** Junta as habilidades novas ao catálogo (no fim da série). Relê no máximo a cada 5 min (ou já, com forcar). */
export async function carregarExtras(forcar) {
  if (!forcar && Date.now() - extrasLidasEm < 300000) return;
  const s = await db().collection('habilidadesExtras').select('id', 'nome', 'codigo', 'chaves', 'serie').get();
  const porSerie = {};
  s.docs.forEach((d) => {
    const x = d.data();
    (porSerie[x.serie] = porSerie[x.serie] || []).push({ id: x.id, nome: x.nome, codigo: x.codigo || '', chaves: x.chaves && x.chaves.length ? x.chaves : [x.nome], extra: true });
  });
  Object.keys(FIXAS).forEach((serie) => { HABILIDADES[serie] = FIXAS[serie].concat(porSerie[serie] || []); });
  extrasLidasEm = Date.now();
}

/** Palavras-chave: texto separado por vírgula, ponto e vírgula ou linha (ou lista). Até 12; sem nenhuma, vale o nome. */
export function chavesDe(v) {
  return (Array.isArray(v) ? v : String(v || '').split(/[,;\n]+/)).map((c) => String(c).trim().slice(0, 40)).filter(Boolean).slice(0, 12);
}

export async function criarHabilidade(serie, nome, codigo, chaves) {
  nome = String(nome || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  const igual = (HABILIDADES[serie] || []).find((h) => semAcento(h.nome) === semAcento(nome));
  if (igual) return igual.id;
  const base = serie.charAt(0) + '-x-' + (semAcento(nome).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'hab');
  const existe = (id) => Object.values(HABILIDADES).some((l) => l.some((h) => h.id === id));
  let id = base;
  for (let n = 2; existe(id); n++) id = base + '-' + n;
  const ks = chavesDe(chaves);
  const h = { id, serie, nome, codigo: String(codigo || '').replace(/\s+/g, '').toUpperCase().slice(0, 20), chaves: ks.length ? ks : [nome], criadoEm: new Date() };
  await db().collection('habilidadesExtras').doc(id).set(h);
  HABILIDADES[serie] = (HABILIDADES[serie] || []).concat({ id, nome, codigo: h.codigo, chaves: h.chaves, extra: true });
  return id;
}

/**
 * Habilidades vindas do JSON da TDA (planejamento): id, nome ou código BNCC, ou { nome, codigo } (igual ao app atual).
 * Acha no catálogo da série; o que não existir e tiver nome é criado como habilidade nova. Devolve { ids (até 3), avisos }.
 */
export async function resolverHabilidadesJson(serie, lista) {
  await carregarExtras();
  const ids = [], avisos = [];
  for (const item of (Array.isArray(lista) ? lista : lista ? [lista] : [])) {
    const obj = item && typeof item === 'object' ? item : { texto: String(item || '') };
    const texto = String(obj.id || obj.nome || obj.texto || '').trim();
    const codigo = String(obj.codigo || (/^EF\d{2}LI\d{2}/i.test(texto) ? texto : '')).trim().toUpperCase();
    const cat = HABILIDADES[serie] || [];
    let h = cat.find((x) => x.id === texto) || cat.find((x) => texto && semAcento(x.nome) === semAcento(texto));
    // Com nome: acha pelas palavras-chave da habilidade (ex.: "Simple past tense" → Simple past). O código sozinho
    // não basta, porque vários conteúdos dividem o mesmo código BNCC ("Should" não é "Can / could").
    if (!h && obj.nome) {
      const k = habilidadeDe(serie, obj.nome);
      if (k && k.id.charAt(0) !== 'b') h = k;
    }
    if (!h && codigo && !obj.nome) {
      const doCodigo = cat.filter((x) => x.codigo.toUpperCase() === codigo);
      if (doCodigo.length === 1) h = doCodigo[0];
      else if (doCodigo.length > 1 && !obj.nome) { avisos.push(`O código ${codigo} tem ${doCodigo.length} habilidades no ${serie} ano: use o nome.`); continue; }
    }
    if (!h) {
      const nome = String(obj.nome || (codigo ? '' : texto)).trim();
      if (!nome) { if (codigo) avisos.push(`Habilidade ${codigo} não encontrada no ${serie} ano.`); continue; }
      const id = await criarHabilidade(serie, nome, codigo);
      avisos.push(`Habilidade nova criada no ${serie} ano: "${nome}"${codigo ? ' (' + codigo + ')' : ''}.`);
      h = { id };
    }
    if (!ids.includes(h.id)) ids.push(h.id);
  }
  if (ids.length > MAX_HABILIDADES_TDA) avisos.push(`A TDA veio com ${ids.length} habilidades: ficaram as ${MAX_HABILIDADES_TDA} primeiras.`);
  return { ids: ids.slice(0, MAX_HABILIDADES_TDA), avisos };
}
