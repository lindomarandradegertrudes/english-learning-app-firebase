/**
 * Correção de TDA com apoio da IA (igual ao app atual, sem API paga):
 * o professor marca os alunos (pode ser a turma toda), o app divide em pedidos de até 10 alunos (rubrica + textos,
 * cada aluno só com um código e o primeiro nome), o professor cola cada pedido no claude.ai e cola a resposta de volta.
 * A resposta vira RASCUNHO: nada chega ao aluno antes de o professor revisar e publicar (profCorrigirTda com o feedback).
 *
 *   rascunhosIa/{tda~email} { tdaId, email, alvo ('tda'|'reescrita'), rascunho: { criterios, pontos_fortes, melhorar, estudar, versao_corrigida }, criadoEm }
 *   (os da reescrita ficam em rascunhosIa/{tda#r~email}). Na reescrita, o pedido leva a 1ª versão, a correção dela e a reescrita:
 *   a IA só cobra o que foi apontado e nunca dá nível menor que o da 1ª correção.
 * TDA em grupo: cada grupo vai uma vez só no pedido (código "G…", com os primeiros nomes) e o rascunho vale para todos do grupo.
 */
import { createHash } from 'node:crypto';
import { db, erro, alunoTeste } from './base.js';
import { idResposta } from './questionarios.js';
import { lerTda, profResultadosTda, correcaoDe } from './tdas.js';
import { idReescrita } from './reescritas.js';
import { textoPuro } from './html.js';
import { ehGrupo, equipesDaTda } from './equipes.js';
import { HABILIDADES, catalogoDaSerie } from './habilidades.js';
import { contarAnexos, donoDe } from './anexos.js';

export const LOTE_CORRECAO_IA = 10;
export const MIN_PALAVRAS_IA = 5;
export const MAX_CARACTERES_TEXTO_IA = 4000;

function exigirProfessor(eu) { if (!eu.professor) throw erro('Só o professor pode fazer isso.', 403); }

/** Código estável do aluno no pedido (não expõe o e-mail): "S" + 6 caracteres. */
export function codigoAlunoIa(email) {
  return 'S' + createHash('md5').update('tda-ia:' + String(email).toLowerCase()).digest('hex').slice(0, 6).toUpperCase();
}

/** Código estável do grupo (equipe da TDA) no pedido: "G" + 6 caracteres. */
export function codigoGrupoIa(equipeId) {
  return 'G' + createHash('md5').update('tda-ia-g:' + String(equipeId)).digest('hex').slice(0, 6).toUpperCase();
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

/**
 * alvo 'tda': textos = 1ª entrega; corrigidos = quem já tem nota.
 * alvo 'reescrita': textos = reescritas ainda sem correção; originais = 1ª entrega; anteriores = correção da 1ª entrega.
 */
async function dadosDaTda(q, alvo) {
  const rw = alvo === 'reescrita';
  const [alunosSnap, ents, notas, rws, equipes] = await Promise.all([
    db().collection('alunos').where('serie', '==', q.serie).get(),
    db().collection('entregas').where('tdaId', '==', q.id).get(),
    db().collection('respostas').where('questionarioId', '==', q.id).get(),
    rw ? db().collection('reescritas').where('tdaId', '==', q.id).get() : null,
    ehGrupo(q) ? equipesDaTda(q.id) : [],
  ]);
  const alunos = {};
  alunosSnap.docs.forEach((d) => { alunos[d.data().email] = d.data(); });
  const teste = alunoTeste(q.serie);
  if (teste) alunos[teste.email] = teste; // Aluno Teste: entra no pedido se tiver entrega
  // Unidade do pedido: o aluno ou o grupo inteiro (membros da série).
  const unidades = {};
  equipes.forEach((e) => {
    const membros = e.membros.filter((m) => alunos[m]);
    if (membros.length) unidades['G:' + e.id] = { codigo: codigoGrupoIa(e.id), equipe: e.id, membros, grupo: true, nomes: membros.map((m) => String(alunos[m].nome || '').split(' ')[0]) };
  });
  const unidadeDe = (email) => Object.values(unidades).find((u) => u.membros.includes(email))
    || { codigo: codigoAlunoIa(email), membros: [email], grupo: false, nomes: [String((alunos[email] || {}).nome || '').split(' ')[0]] };
  const originais = {};
  ents.docs.forEach((d) => { originais[d.data().email] = textoDaEntrega(d.data()); });
  const anteriores = {};
  notas.docs.forEach((d) => { anteriores[d.data().email] = correcaoDe(d.data()); });
  if (!rw) return { alunos, textos: originais, originais, anteriores, corrigidos: new Set(Object.keys(anteriores)), unidades, unidadeDe };
  const textos = {};
  const corrigidos = new Set();
  rws.docs.forEach((d) => {
    const x = d.data();
    if (x.correcao) corrigidos.add(x.email); else textos[x.email] = textoDaEntrega({ ...x, formato: 'html' });
  });
  return { alunos, textos, originais, anteriores, corrigidos, unidades, unidadeDe };
}

/** Texto de um pedido (até 10 alunos) para colar no claude.ai. */
export async function profPedidoCorrecaoIa(eu, id, emails, alvo) {
  exigirProfessor(eu);
  const { q } = await lerTda(id);
  const pedidos = [...new Set((Array.isArray(emails) ? emails : []).map((e) => String(e).toLowerCase()).filter(Boolean))];
  if (!pedidos.length) throw erro('Marque pelo menos um aluno.');
  const rw = alvo === 'reescrita';
  const { alunos, textos, originais, anteriores, corrigidos, unidadeDe } = await dadosDaTda(q, alvo);
  pedidos.forEach((e) => { if (!alunos[e]) throw erro(`${e} não é do ${q.serie} ano. Recarregue a página.`); });
  // Em grupo, cada grupo entra uma vez só (com o texto de um dos integrantes: é o mesmo para todos).
  const unidades = [];
  pedidos.forEach((e) => {
    const u = unidadeDe(e);
    if (unidades.some((x) => x.codigo === u.codigo)) return;
    const rep = u.membros.find((m) => textos[m] && !corrigidos.has(m)) || e;
    unidades.push({ ...u, email: rep });
  });
  if (unidades.length > LOTE_CORRECAO_IA) throw erro(`Cada pedido tem no máximo ${LOTE_CORRECAO_IA} alunos ou grupos.`);
  const nAnexos = await contarAnexos(q.id, rw ? 'reescrita' : 'tda');
  const alvos = unidades.map((u) => u.email);
  unidades.forEach((u) => {
    const e = u.email;
    const nome = u.grupo ? 'O grupo de ' + u.nomes.join(', ') : alunos[e].nome;
    if (corrigidos.has(e)) throw erro(`${nome} já foi corrigido${rw ? ' na reescrita' : ''}. Recarregue a página.`);
    if (!textos[e] || textos[e].palavras < MIN_PALAVRAS_IA) throw erro(`${nome} não tem ${rw ? 'reescrita' : 'texto'} suficiente: corrija à mão.`);
  });

  const t = q.tda;
  const daIa = t.rubrica.filter((r) => !r.soProfessor);
  const doProf = t.rubrica.filter((r) => r.soProfessor);
  if (!daIa.length) throw erro('Todos os critérios da rubrica estão marcados como "só o professor avalia": não há o que pedir à IA.');
  const daTda = new Set(t.habilidades || []);
  const linha = (h) => `- "${h.id}" = ${h.nome.replace(/^Base: /, '')}${h.codigo && !/^BASE/.test(h.codigo) ? ` (${h.codigo})` : ''}`;
  const serie = HABILIDADES[q.serie] || [];

  const L = [];
  if (rw) {
    L.push(`Você vai me ajudar a corrigir a REESCRITA de uma TDA (Tarefa de Desempenho Autêntico) de inglês de alunos do ${q.serie} ano de uma escola pública de Joinville (SC).`);
    L.push('Cada aluno recebeu a correção da 1ª versão (níveis, comentário e erros apontados) e reescreveu o texto. Avalie a REESCRITA com a mesma rubrica e mostre o que melhorou.');
  } else {
    L.push(`Você vai me ajudar a corrigir uma TDA (Tarefa de Desempenho Autêntico) de inglês de alunos do ${q.serie} ano de uma escola pública de Joinville (SC).`);
  }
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
  if (rw) {
    // Decidido com o professor: na reescrita, só conta o que foi pedido na 1ª correção.
    L.push('- REESCRITA: avalie SÓ se o aluno atendeu ao que foi apontado na correção da 1ª versão (níveis, "porque", comentário e erros apontados). Não cobre nada novo.');
    L.push('- Níveis: para cada critério, suba o nível conforme o aluno corrigiu o que foi apontado nele. Erros que a 1ª correção NÃO citou não baixam o nível. Nunca dê nível MENOR que o da 1ª correção.');
    L.push('- "porque": diga o que o aluno corrigiu do que foi pedido (e o que ainda falta do que foi pedido), citando trechos da reescrita.');
    L.push('- "pontos_fortes": as correções que o aluno fez.');
    L.push('- "melhorar": SOMENTE erros da lista "Erros apontados" (ou do comentário) que AINDA estão na reescrita. Não aponte nenhum erro novo. Se ele corrigiu tudo, deixe a lista vazia [].');
    L.push('- "estudar": só habilidades ligadas ao que ainda falta corrigir (pode ficar vazio).');
    L.push('- "versao_corrigida": a REESCRITA com apenas os erros apontados que restaram corrigidos; não mude mais nada.');
  }
  L.push('- Fale com o aluno pelo primeiro nome, em tom encorajador e direto (ex.: "Ana, você…").');
  if (unidades.some((u) => u.grupo)) L.push('- Trabalhos em GRUPO (marcados com "grupo:"): o texto é do grupo todo. Fale com os integrantes juntos, pelos primeiros nomes (ex.: "Ana, Bia e Caio, vocês…").');
  L.push('- Use exatamente o "codigo" de cada aluno. Responda SOMENTE com o JSON, dentro de um bloco ```json, sem comentários.');
  L.push('');
  L.push('FORMATO (o conteúdo é só exemplo):');
  L.push('```json');
  L.push(JSON.stringify({ tipo: rw ? 'reescrita' : 'correcao', alunos: [{
    codigo: unidades[0].codigo,
    criterios: daIa.map(() => ({ nivel: 3, porque: 'Exemplo: você usou bem o passado em "I visited my grandma", mas trocou o verbo em "I go to the beach".' })),
    pontos_fortes: ['Exemplo: seu texto responde à situação e tem começo, meio e fim.'],
    melhorar: [{ trecho: 'I go to the beach yesterday', correcao: 'I went to the beach yesterday', explicacao: 'Com "yesterday", use o passado: go → went.' }],
    estudar: [{ habilidade: (habTda[0] || serie[0] || HABILIDADES.base[0]).id, motivo: 'Verbos irregulares no passado.' }],
    versao_corrigida: 'Last weekend I went to the beach with my family...',
  }] }, null, 1));
  L.push('```');
  L.push('');
  L.push(`${rw ? 'REESCRITAS' : 'TEXTOS'} DOS ALUNOS (${alvos.length}${unidades.some((u) => u.grupo) ? ', contando cada grupo uma vez' : ''}):`);
  const corta = (s) => (s.length > MAX_CARACTERES_TEXTO_IA ? s.slice(0, MAX_CARACTERES_TEXTO_IA) + ' […]' : s);
  unidades.forEach((u) => {
    const e = u.email;
    const x = textos[e];
    L.push('');
    L.push(u.grupo ? `=== codigo: ${u.codigo} · grupo: ${u.nomes.join(', ')} ===` : `=== codigo: ${u.codigo} · primeiro nome: ${u.nomes[0]} ===`);
    const n = nAnexos[donoDe(e, u.equipe)] || 0;
    if (n) L.push(`(${u.grupo ? 'O grupo' : 'O aluno'} também mandou ${n} ${n === 1 ? 'anexo, que não aparece' : 'anexos, que não aparecem'} aqui: avalie só o texto.)`);
    if (rw) {
      const o = originais[e];
      const c = anteriores[e];
      L.push('1ª VERSÃO (já corrigida):');
      L.push('<<<');
      L.push(o ? corta(o.texto) : '(sem texto no app)');
      L.push('>>>');
      if (c) {
        L.push('CORREÇÃO DA 1ª VERSÃO: ' + daIa.map((r) => `${r.criterio} = nível ${c.niveis[t.rubrica.indexOf(r)] || '?'}`).join('; ') + '.');
        if (c.comentario) L.push('Comentário do professor: ' + c.comentario);
        const fb = c.feedback || {};
        daIa.forEach((r) => {
          const pq = (fb.porques || [])[t.rubrica.indexOf(r)];
          if (pq) L.push(`Por que (${r.criterio}): ${pq}`);
        });
        if ((fb.melhorar || []).length) L.push('Erros apontados: ' + fb.melhorar.map((m) => `"${m.trecho}" → "${m.correcao}"`).join('; '));
      }
      L.push('REESCRITA (avalie esta):');
    }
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
  // A resposta diz se é das reescritas ("tipo": "reescrita"): os rascunhos ficam separados ("<id>#r").
  const rw = d.tipo === 'reescrita';
  const lista = Array.isArray(d.alunos) ? d.alunos : [];
  if (!lista.length) throw erro('A resposta não tem a lista "alunos". Peça ao Claude para enviar o JSON completo no formato do pedido.');
  // A IA avalia só os critérios que não são "só o professor"; esses voltam sem nível, para o professor marcar.
  const indicesIa = [];
  q.tda.rubrica.forEach((r, i) => { if (!r.soProfessor) indicesIa.push(i); });
  const n = indicesIa.length;
  const { alunos, textos, corrigidos, unidades } = await dadosDaTda(q, rw ? 'reescrita' : 'tda');
  const porCodigo = {};
  Object.keys(alunos).forEach((e) => { porCodigo[codigoAlunoIa(e)] = e; });
  // Grupo: o código aponta para um integrante com texto; o rascunho é copiado para os outros no fim.
  const doGrupo = {};
  Object.values(unidades).forEach((u) => {
    const rep = u.membros.find((m) => textos[m] && !corrigidos.has(m)) || u.membros[0];
    porCodigo[u.codigo] = rep;
    doGrupo[rep] = u;
  });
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
    const nome = doGrupo[email] ? 'Grupo de ' + doGrupo[email].nomes.join(', ') : alunos[email].nome || email;
    if (corrigidos.has(email)) { avisos.push(nome + (rw ? ': a reescrita já foi corrigida, ignorado.' : ': já tem correção publicada, ignorado.')); return; }
    if (!textos[email]) { avisos.push(nome + (rw ? ': não tem reescrita para corrigir, ignorado.' : ': não tem entrega nesta TDA, ignorado.')); return; }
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
  const importados = Object.keys(novos).length;
  if (!importados) throw erro('Nenhum rascunho importado. ' + avisos.join(' '));
  Object.keys(novos).forEach((rep) => {
    if (doGrupo[rep]) doGrupo[rep].membros.forEach((m) => { if (m !== rep && textos[m] && !corrigidos.has(m)) novos[m] = novos[rep]; });
  });
  const emails = Object.keys(novos);
  const lote = db().batch();
  const agora = new Date();
  const qidRasc = rw ? idReescrita(q.id) : q.id;
  emails.forEach((e) => lote.set(db().collection('rascunhosIa').doc(idResposta(qidRasc, e)), { tdaId: q.id, alvo: rw ? 'reescrita' : 'tda', email: e, rascunho: novos[e], criadoEm: agora }));
  await lote.commit();
  return { importados, avisos, reescrita: rw, ...(await profResultadosTda(eu, id)) };
}

export async function profDescartarRascunhoIa(eu, id, email, alvo) {
  exigirProfessor(eu);
  const { q } = await lerTda(id);
  email = String(email || '').toLowerCase();
  // Em grupo, o rascunho é do grupo: sai de todos.
  const e = ehGrupo(q) ? (await equipesDaTda(q.id)).find((x) => x.membros.includes(email)) : null;
  await Promise.all((e ? e.membros : [email]).map((m) => db().collection('rascunhosIa').doc(idResposta(alvo === 'reescrita' ? idReescrita(q.id) : q.id, m)).delete()));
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
