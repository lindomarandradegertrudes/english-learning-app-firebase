/**
 * Correção de TDA com apoio da IA (igual ao app atual, sem API paga):
 * o professor marca os alunos (pode ser a turma toda), o app divide em pedidos de até 10 alunos (rubrica + textos,
 * cada aluno só com um código e o primeiro nome), o professor cola cada pedido no claude.ai e cola a resposta de volta.
 * A resposta vira RASCUNHO: nada chega ao aluno antes de o professor revisar e publicar (profCorrigirTda com o feedback).
 *
 *   rascunhosIa/{tda~email} { tdaId, email, rascunho: { criterios, pontos_fortes, melhorar, estudar, versao_corrigida }, criadoEm }
 */
import { createHash } from 'node:crypto';
import { db, erro } from './base.js';
import { idResposta } from './questionarios.js';
import { lerTda, profResultadosTda } from './tdas.js';
import { textoPuro } from './html.js';
import { HABILIDADES, catalogoDaSerie } from './habilidades.js';

export const LOTE_CORRECAO_IA = 10;
export const MIN_PALAVRAS_IA = 5;
export const MAX_CARACTERES_TEXTO_IA = 4000;

function exigirProfessor(eu) { if (!eu.professor) throw erro('Só o professor pode fazer isso.', 403); }

/** Código estável do aluno no pedido (não expõe o e-mail): "S" + 6 caracteres. */
export function codigoAlunoIa(email) {
  return 'S' + createHash('md5').update('tda-ia:' + String(email).toLowerCase()).digest('hex').slice(0, 6).toUpperCase();
}

/** Texto puro de uma entrega e o número de palavras (o mesmo critério do app atual). */
export function textoDaEntrega(e) {
  const texto = e.formato === 'html' ? textoPuro(e.texto) : String(e.texto || '').trim();
  return { titulo: e.titulo || '', texto, palavras: (texto.match(/[A-Za-zÀ-ÿ']+/g) || []).length };
}

/** Habilidades válidas para o "estudar": as da série e as da Trilha Base. */
export function habilidadesValidas(serie) {
  return new Set(catalogoDaSerie(serie).map((h) => h.id));
}

/** Tira do texto colado o objeto JSON (aceita bloco ```json, texto em volta e vírgula sobrando no fim). */
export function extrairJson(texto) {
  const s = String(texto || '');
  const candidatos = (s.match(/```[a-zA-Z]*\s*[\s\S]*?```/g) || []).map((b) => b.replace(/^```[a-zA-Z]*\s*/, '').replace(/```$/, ''));
  candidatos.push(s);
  const limpar = (x) => x.replace(/,(\s*[}\]])/g, '$1');
  for (const t of candidatos) {
    const i = t.indexOf('{');
    if (i === -1) continue;
    // Do último "}" para trás: ignora comentários com chaves depois do JSON.
    let f = t.lastIndexOf('}');
    for (let tent = 0; f > i && tent < 60; tent++) {
      try {
        const obj = JSON.parse(limpar(t.slice(i, f + 1)));
        if (obj && typeof obj === 'object') return obj;
      } catch (e) { /* tenta o "}" anterior */ }
      f = t.lastIndexOf('}', f - 1);
    }
  }
  throw erro('Não encontrei o JSON na resposta. Copie a resposta inteira do claude.ai (com o bloco ```json).');
}

async function dadosDaTda(q) {
  const [alunosSnap, ents, notas] = await Promise.all([
    db().collection('alunos').where('serie', '==', q.serie).get(),
    db().collection('entregas').where('tdaId', '==', q.id).get(),
    db().collection('respostas').where('questionarioId', '==', q.id).select('email').get(),
  ]);
  const alunos = {};
  alunosSnap.docs.forEach((d) => { alunos[d.data().email] = d.data(); });
  const textos = {};
  ents.docs.forEach((d) => { textos[d.data().email] = textoDaEntrega(d.data()); });
  return { alunos, textos, corrigidos: new Set(notas.docs.map((d) => d.data().email)) };
}

/** Texto de um pedido (até 10 alunos) para colar no claude.ai. */
export async function profPedidoCorrecaoIa(eu, id, emails) {
  exigirProfessor(eu);
  const { q } = await lerTda(id);
  const alvos = [...new Set((Array.isArray(emails) ? emails : []).map((e) => String(e).toLowerCase()).filter(Boolean))];
  if (!alvos.length) throw erro('Marque pelo menos um aluno.');
  if (alvos.length > LOTE_CORRECAO_IA) throw erro(`Cada pedido tem no máximo ${LOTE_CORRECAO_IA} alunos.`);
  const { alunos, textos, corrigidos } = await dadosDaTda(q);
  alvos.forEach((e) => {
    const nome = alunos[e] ? alunos[e].nome : e;
    if (!alunos[e]) throw erro(`${e} não é do ${q.serie} ano. Recarregue a página.`);
    if (corrigidos.has(e)) throw erro(`${nome} já foi corrigido. Recarregue a página.`);
    if (!textos[e] || textos[e].palavras < MIN_PALAVRAS_IA) throw erro(`${nome} não tem texto suficiente: corrija à mão.`);
  });

  const t = q.tda;
  const daIa = t.rubrica.filter((r) => !r.soProfessor);
  const doProf = t.rubrica.filter((r) => r.soProfessor);
  if (!daIa.length) throw erro('Todos os critérios da rubrica estão marcados como "só o professor avalia": não há o que pedir à IA.');
  const daTda = new Set(t.habilidades || []);
  const linha = (h) => `- "${h.id}" = ${h.nome.replace(/^Base: /, '')}${h.codigo && !/^BASE/.test(h.codigo) ? ` (${h.codigo})` : ''}`;
  const serie = HABILIDADES[q.serie] || [];

  const L = [];
  L.push(`Você vai me ajudar a corrigir uma TDA (Tarefa de Desempenho Autêntico) de inglês de alunos do ${q.serie} ano de uma escola pública de Joinville (SC).`);
  L.push('Os alunos têm pouco conhecimento de inglês. Sou o professor: vou revisar a sua correção antes de publicar.');
  L.push('');
  L.push(`TDA: "${q.titulo}"`);
  L.push('Situação-problema: ' + t.situacao);
  L.push('Produto final: ' + t.produto);
  if (t.tarefas.length) L.push('Tarefas de apoio: ' + t.tarefas.join(' | '));
  if (t.criterios.length) L.push('Critérios de avaliação: ' + t.criterios.join(' | '));
  L.push('');
  L.push(`RUBRICA (dê exatamente um nível de 1 a 4 para cada critério abaixo, na ordem: são ${daIa.length} critérios):`);
  daIa.forEach((r, i) => {
    L.push(`${i + 1}. ${r.criterio}`);
    L.push('   4 (Excelente): ' + r.n4);
    L.push('   3 (Satisfatório): ' + r.n3);
    L.push('   2 (Em desenvolvimento): ' + r.n2);
    L.push('   1 (Insuficiente): ' + r.n1);
  });
  if (doProf.length) L.push(`Outros critérios (${doProf.map((r) => `"${r.criterio}"`).join(', ')}) são avaliados pelo professor em sala: NÃO os avalie e não os mencione.`);
  L.push('');
  if (t.obsIa) { L.push('ORIENTAÇÕES DO PROFESSOR (siga com prioridade): ' + t.obsIa); L.push(''); }
  L.push('HABILIDADES PARA "estudar" (use só estes ids; prefira as da TDA):');
  const habTda = serie.filter((h) => daTda.has(h.id));
  if (habTda.length) { L.push('Da TDA:'); habTda.forEach((h) => L.push(linha(h))); }
  L.push('Outras do ano:');
  serie.filter((h) => !daTda.has(h.id)).concat(HABILIDADES.base).forEach((h) => L.push(linha(h)));
  L.push('');
  L.push('REGRAS');
  L.push('- Avalie SÓ o que está no texto. Não invente o que o aluno não escreveu. Partes feitas no Canva ou em anexo não aparecem aqui: avalie o texto.');
  L.push('- Siga os descritores da rubrica com rigor e justiça. Texto em português, copiado da tarefa ou sem relação com ela fica nos níveis baixos (diga isso no "porque").');
  L.push('- "porque": 1 ou 2 frases em PORTUGUÊS simples, citando entre aspas um trecho do próprio texto do aluno (em inglês) como exemplo.');
  L.push('- "pontos_fortes": de 1 a 3 frases curtas em português.');
  L.push('- "melhorar": de 1 a 4 erros reais do texto: "trecho" (como o aluno escreveu), "correcao" (forma certa em inglês) e "explicacao" (em português, curta).');
  L.push('- "estudar": de 1 a 3 habilidades (ids da lista) ligadas aos erros, com "motivo" curto em português.');
  L.push('- "versao_corrigida": o MESMO texto do aluno com os erros corrigidos, mantendo as ideias, a ordem e o nível simples. Não acrescente conteúdo nem reescreva do zero.');
  L.push('- Fale com o aluno pelo primeiro nome, em tom encorajador e direto (ex.: "Ana, você…").');
  L.push('- Use exatamente o "codigo" de cada aluno. Responda SOMENTE com o JSON, dentro de um bloco ```json, sem comentários.');
  L.push('');
  L.push('FORMATO (o conteúdo é só exemplo):');
  L.push('```json');
  L.push(JSON.stringify({ tipo: 'correcao', alunos: [{
    codigo: codigoAlunoIa(alvos[0]),
    criterios: daIa.map(() => ({ nivel: 3, porque: 'Exemplo: você usou bem o passado em "I visited my grandma", mas trocou o verbo em "I go to the beach".' })),
    pontos_fortes: ['Exemplo: seu texto responde à situação e tem começo, meio e fim.'],
    melhorar: [{ trecho: 'I go to the beach yesterday', correcao: 'I went to the beach yesterday', explicacao: 'Com "yesterday", use o passado: go → went.' }],
    estudar: [{ habilidade: (habTda[0] || serie[0] || HABILIDADES.base[0]).id, motivo: 'Verbos irregulares no passado.' }],
    versao_corrigida: 'Last weekend I went to the beach with my family...',
  }] }, null, 1));
  L.push('```');
  L.push('');
  L.push(`TEXTOS DOS ALUNOS (${alvos.length}):`);
  const corta = (s) => (s.length > MAX_CARACTERES_TEXTO_IA ? s.slice(0, MAX_CARACTERES_TEXTO_IA) + ' […]' : s);
  alvos.forEach((e) => {
    const x = textos[e];
    L.push('');
    L.push(`=== codigo: ${codigoAlunoIa(e)} · primeiro nome: ${String(alunos[e].nome || '').split(' ')[0]} ===`);
    if (x.titulo) L.push('Título: ' + x.titulo);
    L.push('<<<');
    L.push(corta(x.texto));
    L.push('>>>');
  });
  return L.join('\n');
}

/** Confere a resposta do claude.ai e guarda os rascunhos. Devolve { importados, avisos, ...profResultadosTda }. */
export async function profImportarCorrecaoIa(eu, id, texto) {
  exigirProfessor(eu);
  const { q } = await lerTda(id);
  const d = extrairJson(texto);
  if (d.tipo === 'reescrita') throw erro('Esta resposta é da correção da reescrita, que ainda não está neste app.');
  const lista = Array.isArray(d.alunos) ? d.alunos : [];
  if (!lista.length) throw erro('A resposta não tem a lista "alunos". Peça ao Claude para enviar o JSON completo no formato do pedido.');
  // A IA avalia só os critérios que não são "só o professor"; esses voltam sem nível, para o professor marcar.
  const indicesIa = [];
  q.tda.rubrica.forEach((r, i) => { if (!r.soProfessor) indicesIa.push(i); });
  const n = indicesIa.length;
  const { alunos, textos, corrigidos } = await dadosDaTda(q);
  const porCodigo = {};
  Object.keys(alunos).forEach((e) => { porCodigo[codigoAlunoIa(e)] = e; });
  const validas = habilidadesValidas(q.serie);
  const txt = (v, max) => String(v == null ? '' : v).trim().slice(0, max || 600);
  const avisos = [];
  const novos = {};

  lista.forEach((a, k) => {
    a = a || {};
    const cod = txt(a.codigo, 20).toUpperCase();
    const email = porCodigo[cod];
    const onde = `Aluno ${k + 1}${cod ? ` (${cod})` : ''}`;
    if (!email) { avisos.push(onde + ': código desconhecido, ignorado.'); return; }
    const nome = alunos[email].nome || email;
    if (corrigidos.has(email)) { avisos.push(nome + ': já tem correção publicada, ignorado.'); return; }
    if (!textos[email]) { avisos.push(nome + ': não tem entrega nesta TDA, ignorado.'); return; }
    const crit = Array.isArray(a.criterios) ? a.criterios : [];
    if (crit.length !== n) { avisos.push(`${nome}: veio com ${crit.length} critérios (a rubrica tem ${n}), ignorado.`); return; }
    const niveis = crit.map((c) => Number(c && c.nivel));
    if (niveis.some((v) => ![1, 2, 3, 4].includes(v))) { avisos.push(nome + ': há nível fora de 1 a 4, ignorado.'); return; }
    const estudar = (Array.isArray(a.estudar) ? a.estudar : []).map((x) => ({ habilidade: txt(x && x.habilidade, 40), motivo: txt(x && x.motivo, 300) }));
    const fora = estudar.filter((x) => !validas.has(x.habilidade));
    if (fora.length) avisos.push(`${nome}: habilidade desconhecida em "estudar" (${fora.map((x) => x.habilidade).join(', ')}) foi retirada.`);
    novos[email] = {
      criterios: q.tda.rubrica.map((r, i) => {
        const j = indicesIa.indexOf(i);
        return j === -1 ? { nivel: null, porque: '', soProfessor: true } : { nivel: niveis[j], porque: txt(crit[j].porque, 600) };
      }),
      pontos_fortes: (Array.isArray(a.pontos_fortes) ? a.pontos_fortes : []).map((x) => txt(x, 400)).filter(Boolean).slice(0, 3),
      melhorar: (Array.isArray(a.melhorar) ? a.melhorar : [])
        .map((x) => ({ trecho: txt(x && x.trecho, 300), correcao: txt(x && x.correcao, 300), explicacao: txt(x && x.explicacao, 400) }))
        .filter((x) => x.trecho || x.correcao).slice(0, 4),
      estudar: estudar.filter((x) => validas.has(x.habilidade)).slice(0, 3),
      versao_corrigida: txt(a.versao_corrigida, MAX_CARACTERES_TEXTO_IA + 1000),
    };
  });
  const emails = Object.keys(novos);
  if (!emails.length) throw erro('Nenhum rascunho importado. ' + avisos.join(' '));
  const lote = db().batch();
  const agora = new Date();
  emails.forEach((e) => lote.set(db().collection('rascunhosIa').doc(idResposta(q.id, e)), { tdaId: q.id, email: e, rascunho: novos[e], criadoEm: agora }));
  await lote.commit();
  return { importados: emails.length, avisos, ...(await profResultadosTda(eu, id)) };
}

export async function profDescartarRascunhoIa(eu, id, email) {
  exigirProfessor(eu);
  const { q } = await lerTda(id);
  await db().collection('rascunhosIa').doc(idResposta(q.id, String(email || '').toLowerCase())).delete();
  return profResultadosTda(eu, id);
}

/** Confere o feedback revisado pelo professor. Devolve null se estiver tudo vazio. */
export function validarFeedback(f, q) {
  if (!f || typeof f !== 'object') return null;
  const txt = (v, max) => String(v == null ? '' : v).trim().slice(0, max || 600);
  const validas = habilidadesValidas(q.serie);
  const fb = {
    porques: q.tda.rubrica.map((_, i) => txt((f.porques || [])[i], 600)),
    pontos_fortes: (Array.isArray(f.pontos_fortes) ? f.pontos_fortes : []).map((x) => txt(x, 400)).filter(Boolean).slice(0, 3),
    melhorar: (Array.isArray(f.melhorar) ? f.melhorar : [])
      .map((x) => ({ trecho: txt(x && x.trecho, 300), correcao: txt(x && x.correcao, 300), explicacao: txt(x && x.explicacao, 400) }))
      .filter((x) => x.trecho || x.correcao).slice(0, 6),
    estudar: (Array.isArray(f.estudar) ? f.estudar : []).map((x) => ({ habilidade: txt(x && x.habilidade, 40), motivo: txt(x && x.motivo, 300) }))
      .filter((x) => validas.has(x.habilidade)).slice(0, 3),
    versao_corrigida: txt(f.versao_corrigida, MAX_CARACTERES_TEXTO_IA + 1000),
  };
  const vazio = !fb.porques.some(Boolean) && !fb.pontos_fortes.length && !fb.melhorar.length && !fb.estudar.length && !fb.versao_corrigida;
  return vazio ? null : fb;
}
