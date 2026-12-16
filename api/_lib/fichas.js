/**
 * Aba HABILIDADES do professor (5d-2a): fichas 📖 e exercícios de treino por habilidade, igual ao app atual.
 * - Fichas: as padrão (fichas-padrao.js) ou a editada pelo professor (fichas/{habId}, tem prioridade). "Restaurar" volta à padrão.
 * - Material do claude.ai: "📋 Copiar pedido" da habilidade → colar a resposta → importar a ficha (se vier) e os exercícios.
 *   Os exercícios ficam OCULTOS até "Liberar"; só os liberados entram nos treinos (recuperação e, depois, Meu reforço).
 * - Banco dos treinos = cadeados dos casos com etiqueta da habilidade (sem pistas) + exercícios liberados.
 *
 *   fichas/{habId}      { habId, ficha: { regra, atencao, exemplos, erro, check }, atualizadoEm }
 *   exercicios/{id}     { id, hab, serie, tipo ('completar'|'leitura'), frase, opcoes, certa, dica, figura, texto, pergunta, foco,
 *                         liberado, lote, criadoEm }
 */
import { FieldValue } from 'firebase-admin/firestore';
import { db, erro, umaVez } from './base.js';
import { HABILIDADES, habilidadeDe, nomeHabilidade, semAcento, carregarExtras, criarHabilidade } from './habilidades.js';
import { FICHAS_PADRAO, ALIAS_FICHAS } from './fichas-padrao.js';
import { extrairJson } from './correcao-ia.js';
import { SERIES } from './regras.js';

export const EXERCICIOS_MATERIAL = 10;
const SERIES_ABA = [...SERIES, 'base'];

function exigirProfessor(eu) { if (!eu.professor) throw erro('Só o professor pode fazer isso.', 403); }
const quando = (t) => (t && t.toDate ? t.toDate().toISOString() : '');
const nomeSerie = (s) => (s === 'base' ? 'Trilha Base' : s + ' ano');

/** Série da habilidade ('6º'…'9º' ou 'base'); '' se não existe. */
export function serieDaHabilidade(id) {
  return SERIES_ABA.find((s) => (HABILIDADES[s] || []).some((h) => h.id === id)) || '';
}
const habilidade = (id) => (HABILIDADES[serieDaHabilidade(id)] || []).find((h) => h.id === id) || null;

// ---------- Fichas ----------

export async function fichasEditadas() {
  const s = await db().collection('fichas').select('ficha', 'atualizadoEm').get();
  const m = {};
  s.docs.forEach((d) => { m[d.id] = { ficha: d.data().ficha, atualizado_em: quando(d.data().atualizadoEm) }; });
  return m;
}

/** Ficha em uso: a editada pelo professor ou a padrão (própria ou compartilhada). */
export function fichaDe(id, editadas) {
  if (editadas[id]) return editadas[id].ficha;
  return FICHAS_PADRAO[id] || FICHAS_PADRAO[ALIAS_FICHAS[id]] || null;
}

export function validarFicha(f) {
  f = f || {};
  const txt = (v, max) => String(v == null ? '' : v).trim().slice(0, max || 600);
  const ficha = {
    regra: txt(f.regra, 1200),
    atencao: (Array.isArray(f.atencao) ? f.atencao : []).map((a) => txt(a)).filter(Boolean).slice(0, 5),
    exemplos: (Array.isArray(f.exemplos) ? f.exemplos : []).map((e) => ({ en: txt(e && e.en, 300), pt: txt(e && e.pt, 300) })).filter((e) => e.en).slice(0, 6),
    erro: { errado: txt(f.erro && f.erro.errado, 300), certo: txt(f.erro && f.erro.certo, 300), porque: txt(f.erro && f.erro.porque, 400) },
    check: null,
  };
  if (!ficha.regra) throw erro('Escreva a regra (explicação) da ficha.');
  const c = f.check || {};
  const opcoes = (Array.isArray(c.opcoes) ? c.opcoes : []).map((o) => txt(o, 200)).filter(Boolean);
  if (txt(c.pergunta)) {
    if (opcoes.length < 2) throw erro('O Check precisa de pelo menos 2 alternativas.');
    const correta = Number(c.correta);
    if (!(correta >= 0 && correta < opcoes.length)) throw erro('Marque a alternativa correta do Check.');
    ficha.check = { pergunta: txt(c.pergunta, 400), opcoes: opcoes.slice(0, 4), correta, explicacao: txt(c.explicacao, 400) };
  }
  return ficha;
}

// ---------- Banco dos treinos ----------

/** Cadeados dos casos com etiqueta (sem pistas, fora treinos): [{ hab, origem: 'caso#i', trava }]. serie: só desta série (e 'todas'). */
export async function cadeadosDosCasos(serie) {
  const casos = db().collection('casos');
  const consulta = serie === 'base' ? casos.where('serie', '==', 'todas')
    : serie ? casos.where('serie', 'in', [serie, 'todas']) : casos;
  const s = await consulta.get();
  const lista = [];
  s.docs.forEach((d) => {
    const c = d.data();
    // Trilha Base: casos de "todas" com etiqueta BASE. Série: os da série e os de "todas".
    if (serie === 'base' ? c.serie !== 'todas' : c.serie !== serie && c.serie !== 'todas') return;
    let dados = {};
    try { dados = JSON.parse(c.dadosJson || '{}'); } catch (e) { return; }
    if (c.status === 'rec' || dados.reforco || dados.recuperacao || dados.missao === 'tutorial' || (dados.evidencias || []).length) return;
    (dados.travas || []).forEach((t, i) => {
      const e = (t.etiquetas || [])[0];
      const h = e ? habilidadeDe(serie === 'base' ? '6º' : serie, e.foco, e.codigo) : null;
      if (h && (serie !== 'base' || h.id.startsWith('b-'))) lista.push({ hab: h.id, origem: c.id + '#' + i, trava: t });
    });
  });
  return lista;
}

async function exerciciosDaSerie(serie) {
  return (await db().collection('exercicios').where('serie', '==', serie).get()).docs.map((d) => d.data());
}

// Exercícios liberados (banco do Meu reforço): cada aluno que abre o reforço relia todos eles.
let LIBERADOS = null;
const LIBERADOS_MS = 120000;
export const esquecerExerciciosLiberados = () => { LIBERADOS = null; };
export async function exerciciosLiberados() {
  const cache = String(process.env.GCLOUD_PROJECT || '') !== 'demo-english-app';
  if (cache && LIBERADOS && LIBERADOS.ate > Date.now()) return LIBERADOS.v;
  return umaVez('exercicios-liberados', async () => {
    const v = (await db().collection('exercicios').where('liberado', '==', true).get()).docs.map((d) => d.data());
    if (cache) LIBERADOS = { v, ate: Date.now() + LIBERADOS_MS };
    return v;
  });
}

/** Habilidades da série com a ficha e o tamanho do banco (cadeados dos casos + exercícios liberados/ocultos). */
async function listaDaSerie(serie) {
  const [editadas, casos, exs] = await Promise.all([fichasEditadas(), cadeadosDosCasos(serie), exerciciosDaSerie(serie)]);
  return (HABILIDADES[serie] || []).map((h) => {
    const meus = exs.filter((x) => x.hab === h.id);
    return {
      id: h.id, nome: h.nome.replace(/^Base: /, ''), codigo: h.codigo, extra: !!h.extra, chaves: h.extra ? h.chaves || [] : undefined,
      ficha: fichaDe(h.id, editadas), editada: !!editadas[h.id], temPadrao: !!(FICHAS_PADRAO[h.id] || ALIAS_FICHAS[h.id]), atualizado_em: editadas[h.id] ? editadas[h.id].atualizado_em : '',
      compartilhada: !editadas[h.id] && !FICHAS_PADRAO[h.id] && ALIAS_FICHAS[h.id] ? serieDaHabilidade(ALIAS_FICHAS[h.id]) + ' ano' : '',
      cadeadosCasos: casos.filter((x) => x.hab === h.id).length,
      liberados: meus.filter((x) => x.liberado).length, ocultos: meus.filter((x) => !x.liberado).length,
    };
  });
}

export async function profHabilidades(eu, serie) {
  exigirProfessor(eu);
  serie = String(serie || '');
  if (!SERIES_ABA.includes(serie)) throw erro('Escolha a série.');
  return { serie, habilidades: await listaDaSerie(serie) };
}

// ---------- Catálogo: habilidades criadas pelo professor (como no app antigo) ----------

/** Cria uma habilidade na série (nome, código BNCC e palavras-chave opcionais). Com o mesmo nome de uma existente, só a devolve. */
export async function profCriarHabilidade(eu, dados) {
  exigirProfessor(eu);
  dados = dados || {};
  const serie = String(dados.serie || '');
  if (!SERIES.includes(serie)) throw erro('Escolha a série da habilidade (6º ao 9º).');
  const nome = String(dados.nome || '').replace(/\s+/g, ' ').trim();
  if (nome.length < 3) throw erro('Dê um nome à habilidade (ex.: "Should / shouldn’t").');
  await carregarExtras(true);
  const antes = new Set((HABILIDADES[serie] || []).map((h) => h.id));
  const id = await criarHabilidade(serie, nome, dados.codigo, dados.chaves);
  return { id, nova: !antes.has(id), ...(await profHabilidades(eu, serie)) };
}

/** Exclui uma habilidade criada pelo professor (as do Mapa não). Não exclui se alguma TDA usa. Fichas, exercícios e notas ficam guardados. */
export async function profExcluirHabilidade(eu, id) {
  exigirProfessor(eu);
  id = String(id || '');
  const ref = db().collection('habilidadesExtras').doc(id);
  const s = await ref.get();
  if (!s.exists) throw erro('Só dá para excluir habilidades criadas por você.');
  const serie = s.get('serie');
  const tdas = (await db().collection('questionarios').where('tipo', '==', 'tda').get()).docs.map((d) => d.data())
    .filter((q) => { try { return (JSON.parse(q.tdaJson || 'null') || {}).habilidades.includes(id); } catch (e) { return false; } });
  if (tdas.length) throw erro(`Esta habilidade está marcada em ${tdas.length} TDA(s) (ex.: "${tdas[0].titulo}"). Desmarque no editor antes de excluir.`);
  await ref.delete();
  await carregarExtras(true);
  return profHabilidades(eu, serie);
}

export async function profSalvarFicha(eu, id, ficha) {
  exigirProfessor(eu);
  id = String(id || '');
  const serie = serieDaHabilidade(id);
  if (!serie) throw erro('Habilidade não encontrada.');
  await db().collection('fichas').doc(id).set({ habId: id, ficha: validarFicha(ficha), atualizadoEm: new Date() });
  return profHabilidades(eu, serie);
}

/** Volta a ficha para o texto padrão (habilidade sem padrão fica sem ficha). */
export async function profRestaurarFicha(eu, id) {
  exigirProfessor(eu);
  id = String(id || '');
  const serie = serieDaHabilidade(id);
  if (!serie) throw erro('Habilidade não encontrada.');
  await db().collection('fichas').doc(id).delete();
  return profHabilidades(eu, serie);
}

// ---------- Material do claude.ai (ficha + exercícios) ----------

export async function profPedidoMaterialHabilidade(eu, id) {
  exigirProfessor(eu);
  id = String(id || '');
  const serie = serieDaHabilidade(id);
  if (!serie) throw erro('Habilidade não encontrada.');
  const h = habilidade(id);
  const temFicha = !!fichaDe(id, await fichasEditadas());
  const ano = serie === 'base' ? 'Trilha Base (alunos de 6º a 9º ano que ainda não dominam o básico)' : serie + ' ano';
  const L = [];
  L.push('Você vai criar material de estudo para um aplicativo de inglês de uma escola pública de Joinville (SC).');
  L.push(`Os alunos do ${ano} têm POUCO conhecimento de inglês: frases curtas, vocabulário simples, apoio visual (emojis).`);
  L.push('');
  L.push(`HABILIDADE: "${h.id}" = ${h.nome.replace(/^Base: /, '')}${h.codigo && h.codigo !== 'BASE' ? ' (' + h.codigo + ')' : ''} · ${nomeSerie(serie)}`);
  if (h.extra && h.chaves.length) L.push('Palavras-chave: ' + h.chaves.join(', '));
  L.push('');
  L.push('TAREFA');
  L.push('1) "ficha"' + (temFicha ? ' (opcional: esta habilidade já tem ficha; mande só se quiser propor outra; senão, omita o campo)' : '') + ': a teoria antes do treino, em PORTUGUÊS simples, com exemplos em inglês:');
  L.push('   - "regra": 2 a 4 frases explicando a regra/uso; pode usar **negrito** e ==destaque==;');
  L.push('   - "atencao": 1 a 3 pontos de atenção curtos;');
  L.push('   - "exemplos": 3 a 5 itens { "en": frase em inglês, "pt": tradução };');
  L.push('   - "erro": o erro mais comum { "errado", "certo", "porque" };');
  L.push('   - "check": 1 pergunta de múltipla escolha sem nota { "pergunta", "opcoes" (3), "correta" (índice 0–2), "explicacao" }.');
  L.push(`2) "itens": exatamente ${EXERCICIOS_MATERIAL} EXERCÍCIOS CURTOS desta habilidade (6 "completar" e 4 "leitura"), todos com "habilidade": "${h.id}":`);
  L.push('   - "completar": uma frase com UMA lacuna ___, 2 ou 3 "opcoes", "certa" = TEXTO exato da opção correta, "dica" curta em português e "figura" (emoji, opcional);');
  L.push('   - "leitura": "texto" de 1 a 3 frases + "pergunta" com 3 "opcoes"; "certa" = índice (0, 1 ou 2) da correta;');
  L.push('   - "foco": 2 a 5 palavras dizendo o que o exercício treina.');
  L.push('');
  L.push('REGRAS');
  L.push('- Cada resposta certa é única e sem ambiguidade; distratores plausíveis, mas claramente errados. Varie a posição da certa.');
  L.push('- Nada de violência, marcas reais, pessoas reais ou temas sensíveis. Comandos e frases curtíssimos.');
  L.push('- Não repita a mesma frase em dois exercícios. Responda SOMENTE com o JSON, dentro de um bloco ```json, sem comentários.');
  L.push('');
  L.push('FORMATO (o conteúdo é só exemplo de outra habilidade):');
  L.push('```json');
  L.push(JSON.stringify({ tipo: 'material', serie, habilidade: h.id, tema: h.nome,
    ficha: { regra: 'Usamos **should** para dar ==conselhos==. Depois de should, o verbo fica na forma base.', atencao: ['Não use "to" depois de should.'],
      exemplos: [{ en: 'You should drink water.', pt: 'Você deveria beber água.' }],
      erro: { errado: 'You should to sleep.', certo: 'You should sleep.', porque: 'Depois de should não vem "to".' },
      check: { pergunta: 'Qual frase está certa?', opcoes: ['She should rests.', 'She should rest.', 'She should to rest.'], correta: 1, explicacao: 'Should + verbo base.' } },
    itens: [
      { tipo: 'completar', figura: '🤒', frase: 'You ___ stay in bed.', opcoes: ['should', 'shoulds'], certa: 'should', habilidade: h.id, foco: 'should + verbo', dica: 'should não muda' },
      { tipo: 'leitura', texto: 'Mia has a headache. Her mom says: "You should sleep."', pergunta: 'What should Mia do?', opcoes: ['sleep', 'run', 'eat candy'], certa: 0, habilidade: h.id, foco: 'conselho' },
    ] }, null, 1));
  L.push('```');
  return L.join('\n');
}

/** Confere um exercício (completar ou leitura) e devolve no formato guardado. */
export function validarExercicio(it, k, hab) {
  it = it || {};
  const onde = `Exercício ${k + 1}: `;
  const txt = (v, max) => String(v == null ? '' : v).trim().slice(0, max || 400);
  const tipo = semAcento(txt(it.tipo));
  const opcoes = (Array.isArray(it.opcoes) ? it.opcoes : []).map((o) => txt(o, 120)).filter(Boolean);
  const foco = txt(it.foco, 80);
  if (new Set(opcoes.map(semAcento)).size !== opcoes.length) throw erro(onde + 'as opções precisam ser diferentes.');
  if (tipo === 'completar') {
    const frase = txt(it.frase).replace(/_{3,}/g, '___');
    if ((frase.match(/___/g) || []).length !== 1) throw erro(onde + 'a frase precisa ter exatamente UMA lacuna ___.');
    if (opcoes.length < 2 || opcoes.length > 3) throw erro(onde + 'o "completar" precisa de 2 ou 3 opções.');
    const v = typeof it.certa === 'number' ? opcoes[it.certa] : txt(it.certa, 120);
    const certa = opcoes.findIndex((o) => semAcento(o) === semAcento(v));
    if (certa < 0) throw erro(onde + `"certa" ("${txt(it.certa)}") precisa ser igual a uma das opções.`);
    return { hab, tipo, frase, opcoes, certa, dica: txt(it.dica, 200) || 'Leia a frase inteira.', figura: txt(it.figura, 16), foco };
  }
  if (tipo === 'leitura') {
    const texto = txt(it.texto, 600), pergunta = txt(it.pergunta, 300);
    if (!texto || !pergunta) throw erro(onde + 'a leitura precisa de "texto" e "pergunta".');
    if (opcoes.length < 2 || opcoes.length > 4) throw erro(onde + 'a leitura precisa de 2 a 4 opções.');
    const certa = Number(it.certa);
    if (!Number.isInteger(certa) || certa < 0 || certa >= opcoes.length) throw erro(onde + '"certa" deve ser o número (0, 1, 2…) da opção correta.');
    return { hab, tipo, texto, pergunta, opcoes, certa, foco };
  }
  throw erro(onde + 'o "tipo" deve ser "completar" ou "leitura".');
}

/** Importa a resposta: grava a ficha (se vier) e os exercícios (ocultos até "Liberar"). */
export async function profImportarMaterialHabilidade(eu, texto) {
  exigirProfessor(eu);
  const d = extrairJson(texto);
  if (!d) throw erro('Não encontrei o JSON na resposta colada. Copie a resposta inteira do claude.ai.');
  if (String(d.tipo || '') !== 'material') throw erro('Esta resposta não é de material de habilidade ("tipo": "material").');
  const id = String(d.habilidade || '');
  const serie = serieDaHabilidade(id);
  if (!serie) throw erro(`A resposta não traz uma habilidade conhecida em "habilidade" (veio "${id}").`);
  const ficha = d.ficha ? validarFicha(d.ficha) : null;
  const itens = Array.isArray(d.itens) ? d.itens : [];
  if (itens.length > 24) throw erro('Mande no máximo 24 exercícios por vez.');
  // Todos os exercícios ficam com esta habilidade (mesmo que a IA tenha escrito outra).
  const exs = itens.map((it, k) => validarExercicio(it, k, id));
  if (!ficha && !exs.length) throw erro('A resposta não tem "ficha" nem "itens".');
  const lote = Date.now().toString(36);
  const b = db().batch();
  if (ficha) b.set(db().collection('fichas').doc(id), { habId: id, ficha, atualizadoEm: new Date() });
  exs.forEach((x, i) => {
    const ref = db().collection('exercicios').doc(`${id}-${lote}-${i + 1}`);
    b.set(ref, { id: ref.id, serie, ...x, liberado: false, lote, criadoEm: new Date() });
  });
  await b.commit();
  return { id, habilidade: nomeHabilidade(id), ficha: !!ficha, exercicios: exs.length, ...(await profHabilidades(eu, serie)) };
}

/** Os exercícios gerados de uma habilidade (para conferir antes de liberar). */
export async function profExerciciosHabilidade(eu, id) {
  exigirProfessor(eu);
  id = String(id || '');
  if (!serieDaHabilidade(id)) throw erro('Habilidade não encontrada.');
  const s = await db().collection('exercicios').where('hab', '==', id).get();
  return s.docs.map((d) => ({ ...d.data(), criadoEm: quando(d.data().criadoEm) })).sort((a, b) => a.id.localeCompare(b.id));
}

/** Libera (ou oculta) todos os exercícios gerados da habilidade: só os liberados entram nos treinos. */
export async function profLiberarMaterialHabilidade(eu, id, liberar) {
  exigirProfessor(eu);
  id = String(id || '');
  const serie = serieDaHabilidade(id);
  if (!serie) throw erro('Habilidade não encontrada.');
  const s = await db().collection('exercicios').where('hab', '==', id).get();
  const b = db().batch();
  s.docs.forEach((d) => b.update(d.ref, { liberado: liberar !== false }));
  await b.commit();
  esquecerExerciciosLiberados();
  return profHabilidades(eu, serie);
}

export async function profExcluirExercicio(eu, exId) {
  exigirProfessor(eu);
  const ref = db().collection('exercicios').doc(String(exId || ''));
  const s = await ref.get();
  if (!s.exists) throw erro('Exercício não encontrado. Recarregue a página.');
  await ref.delete();
  esquecerExerciciosLiberados();
  return profExerciciosHabilidade(eu, s.data().hab);
}

// ---------- Aluno: fichas lidas ----------

/** Ficha de uma habilidade para o aluno abrir pelo "O que estudar" da TDA corrigida ou pela correção da recuperação (não marca como lida). */
export async function alunoFichaHabilidade(eu, id) {
  id = String(id || '');
  if (!serieDaHabilidade(id)) throw erro('Habilidade não encontrada.');
  const f = fichaDe(id, await fichasEditadas());
  if (!f) throw erro('Esta habilidade ainda não tem ficha.');
  return { id, nome: nomeHabilidade(id), ficha: f };
}

/** Fichas que o aluno já leu até o fim (nas próximas vezes ficam opcionais, menos na 1ª tentativa da recuperação). */
export async function fichasLidasDe(email) {
  const s = await db().collection('fichasLidas').doc(String(email)).get();
  return s.exists ? s.data().ids || [] : [];
}

/** O aluno rolou a teoria até o fim. fichasLidas/{email} { ids, atualizadoEm } */
export async function alunoMarcarFichasLidas(eu, ids) {
  if (eu.professor) return true;
  const validos = [...new Set((Array.isArray(ids) ? ids : []).map(String).filter((id) => serieDaHabilidade(id)))];
  if (!validos.length) return true;
  await db().collection('fichasLidas').doc(eu.email).set({ ids: FieldValue.arrayUnion(...validos), atualizadoEm: new Date() }, { merge: true });
  return true;
}
