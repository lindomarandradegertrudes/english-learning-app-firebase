/**
 * Recuperação da TDA (2ª chance), igual ao app atual — parte 1 (5d-1): as 10 atividades avaliativas.
 * - O professor indica quem faz (nota que vale < 10; reescrita enviada precisa estar corrigida; a TDA precisa de habilidades).
 * - Libera por aluno, por 1 hora (ou até "Encerrar"). Se a liberação acaba no meio, o que faltou vale zero.
 * - Pacote de questões gerado no claude.ai ("📋 Copiar pedido" → colar → Importar); o professor pode editar o pacote.
 *   Cada aluno recebe 10 sorteadas equilibrando as habilidades, com as opções embaralhadas (cópia guardada: editar o pacote
 *   depois só vale para quem ainda não começou).
 * - Uma resposta por questão, sem dicas, sem voltar; monitor de saída da tela. Nota 0–10; vale a maior (TDA, reescrita, recuperação).
 * - Reabrir (quem foi interrompido continua de onde parou), ver respostas (aluno e professor) e zerar (só alunos "Teste").
 * Na TDA em grupo a recuperação é individual.
 *
 *   recuperacoes/{tda~email} { tdaId, email, turma, indicadoEm, liberadoAte (ms), nota (0–10) | null, concluidaEm | null,
 *                              avaliacao: { iniciadaEm, questoes: [{ tipo, hab, contexto, enunciado, opcoes, certa, porque }],
 *                                           respostas: [{ o, ok }], saidas, concluidaEm, acertos, motivo ('completa'|'tempo'),
 *                                           reaberta, reaberturas } | null }
 *   pacotesRec/{tdaId}       { tdaId, itens: [mesmo formato das questões], criadoEm, editadoEm }
 */
import { db, erro, alunoTesteDoEmail } from './base.js';
import { idResposta, horaMin, normalizarSaidas } from './questionarios.js';
import { lerTda, profResultadosTda } from './tdas.js';
import { notaTda, atualizarNotaQueVale } from './reescritas.js';
import { nomeHabilidade, semAcento } from './habilidades.js';
import { extrairJson } from './correcao-ia.js';
import { jogadasDosTreinos, resumoTreinos, textoTreinos, materialDaTda, apagarTreinos } from './treinos-rec.js';

export const DURACAO_LIBERACAO_REC_MS = 60 * 60 * 1000;
export const QUESTOES_PACOTE_REC = 15;
export const ATIVIDADES_REC = 10;
export const MAX_QUESTOES_PACOTE = 30;
export const TIPOS_QUESTAO_REC = ['leitura', 'completar', 'erro'];

function exigirProfessor(eu) { if (!eu.professor) throw erro('Só o professor pode fazer isso.', 403); }
const quando = (t) => (t && t.toDate ? t.toDate().toISOString() : t instanceof Date ? t.toISOString() : '');
const ref = (tdaId, email) => db().collection('recuperacoes').doc(idResposta(tdaId, email));
const emailsDe = (lista) => [...new Set((Array.isArray(lista) ? lista : []).map((e) => String(e || '').toLowerCase()).filter(Boolean))];

function embaralhar(lista) {
  const a = lista.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function exigirHabilidades(q) {
  if (!(q.tda.habilidades || []).length) {
    throw erro('Esta TDA não tem habilidades marcadas: a recuperação é montada com elas. Importe a TDA de novo com "habilidades" no JSON.');
  }
}

// ---------- Situação ----------

/** Fecha a avaliação: o que não foi respondido vale zero. Nota de 0 a 10 (1 ponto por questão). Muda r. */
function concluir(r, motivo) {
  const a = r.avaliacao;
  a.acertos = a.respostas.filter((x) => x.ok).length;
  a.concluidaEm = new Date();
  a.motivo = motivo;
  r.nota = a.acertos;
  r.concluidaEm = a.concluidaEm;
}

/** A liberação acabou (1 hora ou "Encerrar") com a avaliação no meio: fecha. Reaberta espera a nova liberação. */
function vencida(r, agora) {
  const a = r && r.avaliacao;
  return !!(a && !a.concluidaEm && !a.reaberta && !(r.liberadoAte > agora));
}

/** Lê as recuperações (da TDA ou de um aluno), fechando as vencidas e recalculando a nota que vale. */
async function lerRecuperacoes(q, email) {
  const docs = email ? [await ref(q.id, email).get()].filter((d) => d.exists)
    : (await db().collection('recuperacoes').where('tdaId', '==', q.id).get()).docs;
  const agora = Date.now();
  const lista = [];
  for (const d of docs) {
    let r = d.data();
    if (vencida(r, agora)) {
      r = await db().runTransaction(async (tx) => {
        const x = (await tx.get(d.ref)).data();
        if (vencida(x, Date.now())) {
          concluir(x, 'tempo');
          tx.set(d.ref, x);
        }
        return x;
      });
      await atualizarNotaQueVale(q, r.email);
    }
    lista.push(r);
  }
  return lista;
}

/** Andamento das 10 atividades (sem as respostas). */
function avaliacaoPublica(r) {
  const a = r.avaliacao;
  if (!a) return null;
  return {
    iniciada_em: quando(a.iniciadaEm), respondidas: a.respostas.length, total: a.questoes.length,
    acertos: a.concluidaEm ? a.acertos : null, concluida: !!a.concluidaEm, motivo: a.motivo || '', saidas: a.saidas || null,
    reaberta: !!a.reaberta, reaberturas: a.reaberturas || 0,
  };
}

function situacaoRec(r, agora) {
  if (!r) return null;
  const liberada = r.liberadoAte > agora && !r.concluidaEm;
  return {
    indicado_em: quando(r.indicadoEm), liberada, ate: liberada ? horaMin(r.liberadoAte) : '',
    restanteMs: liberada ? r.liberadoAte - agora : null,
    avaliacao: avaliacaoPublica(r), nota: r.concluidaEm && r.nota != null ? r.nota : null,
  };
}

/** Para a tela do professor: { email: situação } e o pacote da TDA. */
export async function recuperacoesDaTda(q) {
  const [lista, p, material] = await Promise.all([lerRecuperacoes(q), db().collection('pacotesRec').doc(q.id).get(), materialDaTda(q)]);
  const agora = Date.now();
  const porAluno = {};
  const habs = q.tda.habilidades || [];
  const jogadas = await jogadasDosTreinos(lista);
  lista.forEach((r) => {
    const t = resumoTreinos(r, habs, jogadas);
    porAluno[r.email] = { ...situacaoRec(r, agora), treinos: t, treinosTexto: textoTreinos(t) };
  });
  const pac = p.exists ? p.data() : null;
  return {
    porAluno, material,
    pacote: pac ? { questoes: pac.itens.length, criado_em: quando(pac.criadoEm), editado_em: quando(pac.editadoEm) } : null,
  };
}

/** Para o aluno, na tela da TDA (ou null se não foi indicado). */
export async function recuperacaoParaAluno(q, eu) {
  if (eu.professor) return null;
  const [r] = await lerRecuperacoes(q, eu.email);
  if (!r) return null;
  const [p, jogadas] = await Promise.all([db().collection('pacotesRec').doc(q.id).get(), jogadasDosTreinos([r])]);
  // Quem já começou as 10 atividades (antes dos treinos existirem) não precisa dos treinos.
  const treinos = r.avaliacao ? null : resumoTreinos(r, q.tda.habilidades || [], jogadas);
  return { ...situacaoRec(r, Date.now()), temPacote: p.exists, treinos };
}

/** Para a lista de TDAs do aluno: { tdaId: { liberada, ate, concluida, nota } }. */
export async function recuperacoesDoAluno(email) {
  const s = await db().collection('recuperacoes').where('email', '==', email).get();
  const agora = Date.now();
  const res = {};
  s.docs.forEach((d) => {
    const r = d.data();
    const liberada = r.liberadoAte > agora && !r.concluidaEm;
    res[r.tdaId] = { liberada, ate: liberada ? horaMin(r.liberadoAte) : '', concluida: !!r.concluidaEm, nota: r.concluidaEm ? r.nota : null };
  });
  return res;
}

// ---------- Professor: indicar, liberar, encerrar ----------

/** Confere os alunos: da série, corrigidos, nota que vale (TDA ou reescrita) < 10 e reescrita enviada já corrigida. */
async function alvosRecuperacao(q, emails) {
  const alvos = emailsDe(emails);
  if (!alvos.length) throw erro('Marque pelo menos um aluno.');
  const res = {};
  for (const e of alvos) {
    const [a, n, rw] = await Promise.all([
      db().collection('alunos').doc(e).get(),
      db().collection('respostas').doc(idResposta(q.id, e)).get(),
      db().collection('reescritas').doc(idResposta(q.id, e)).get(),
    ]);
    if (!a.exists || a.data().serie !== q.serie) throw erro(`Há um aluno que não é do ${q.serie} ano. Recarregue a página.`);
    const nome = a.data().nome;
    if (!n.exists) throw erro(`${nome} ainda não tem correção nesta TDA.`);
    const rwNota = rw.exists && rw.data().correcao ? rw.data().correcao.percentual : -1;
    if (rw.exists && !rw.data().correcao) throw erro(`${nome} enviou a reescrita e ela ainda não foi corrigida: corrija a reescrita antes de indicar para a 2ª chance.`);
    if (Math.max(notaTda(n.data()), rwNota) >= 100) throw erro(`${nome} já tem nota 10 nesta TDA (contando a reescrita) e não precisa da 2ª chance.`);
    res[e] = a.data().turma;
  }
  return res;
}

const novaRec = (q, e, turma) => ({ tdaId: q.id, email: e, turma, indicadoEm: new Date(), liberadoAte: 0, avaliacao: null, nota: null, concluidaEm: null });

export async function profIndicarRecuperacao(eu, id, emails) {
  exigirProfessor(eu);
  const { q } = await lerTda(id);
  exigirHabilidades(q);
  const alvos = await alvosRecuperacao(q, emails);
  await Promise.all(Object.keys(alvos).map(async (e) => {
    try { await ref(q.id, e).create(novaRec(q, e, alvos[e])); } catch (x) { if (x.code !== 6) throw x; }
  }));
  return profResultadosTda(eu, id);
}

/** Tira a indicação. Quem já começou as atividades não pode ser retirado. */
export async function profTirarRecuperacao(eu, id, emails) {
  exigirProfessor(eu);
  const { q } = await lerTda(id);
  const lista = emailsDe(emails);
  if (!lista.length) throw erro('Marque pelo menos um aluno.');
  const snaps = await Promise.all(lista.map((e) => ref(q.id, e).get()));
  if (snaps.some((s) => s.exists && s.data().avaliacao)) throw erro('Há aluno que já começou a recuperação: a indicação não pode mais ser retirada.');
  await Promise.all(snaps.filter((s) => s.exists).map((s) => s.ref.delete()));
  return profResultadosTda(eu, id);
}

/** Libera agora, por 1 hora (indica quem ainda não estava indicado). Concluída não libera de novo. */
export async function profLiberarRecuperacao(eu, id, emails) {
  exigirProfessor(eu);
  const { q } = await lerTda(id);
  exigirHabilidades(q);
  const alvos = await alvosRecuperacao(q, emails);
  const ate = Date.now() + DURACAO_LIBERACAO_REC_MS;
  await Promise.all(Object.keys(alvos).map((e) => db().runTransaction(async (tx) => {
    const s = await tx.get(ref(q.id, e));
    const r = s.exists ? s.data() : novaRec(q, e, alvos[e]);
    // Atividades interrompidas numa liberação anterior ficam fechadas (o que faltou vale zero).
    if (vencida(r, Date.now())) { concluir(r, 'tempo'); tx.set(s.ref, r); return; }
    if (r.concluidaEm) return;
    if (r.avaliacao && r.avaliacao.reaberta) delete r.avaliacao.reaberta; // reaberta: volta a valer o tempo
    r.liberadoAte = ate;
    tx.set(s.ref, r);
  })));
  await Promise.all(Object.keys(alvos).map((e) => atualizarNotaQueVale(q, e)));
  return profResultadosTda(eu, id);
}

/** Encerra a liberação agora: quem estava no meio fecha com o que respondeu. */
export async function profEncerrarRecuperacao(eu, id, emails) {
  exigirProfessor(eu);
  const { q } = await lerTda(id);
  const lista = emailsDe(emails);
  if (!lista.length) throw erro('Marque pelo menos um aluno.');
  await Promise.all(lista.map((e) => db().runTransaction(async (tx) => {
    const s = await tx.get(ref(q.id, e));
    if (!s.exists || !(s.data().liberadoAte > Date.now())) return;
    const r = s.data();
    r.liberadoAte = 0;
    if (vencida(r, Date.now())) concluir(r, 'tempo');
    tx.set(s.ref, r);
  })));
  await Promise.all(lista.map((e) => atualizarNotaQueVale(q, e)));
  return profResultadosTda(eu, id);
}

/** Reabre as atividades de quem foi interrompido: continua de onde parou na próxima liberação. */
export async function profReabrirAvaliacaoRec(eu, id, email) {
  exigirProfessor(eu);
  const { q } = await lerTda(id);
  email = String(email || '').toLowerCase();
  await lerRecuperacoes(q, email); // fecha a vencida antes
  await db().runTransaction(async (tx) => {
    const s = await tx.get(ref(q.id, email));
    const r = s.exists ? s.data() : null;
    const a = r && r.avaliacao;
    if (!a || !a.concluidaEm || a.motivo !== 'tempo' || a.respostas.length >= a.questoes.length) {
      throw erro('Só dá para reabrir as atividades de quem foi interrompido antes de responder as 10 questões.');
    }
    delete a.concluidaEm;
    delete a.acertos;
    delete a.motivo;
    a.reaberta = true;
    a.reaberturas = (a.reaberturas || 0) + 1;
    r.nota = null;
    r.concluidaEm = null;
    tx.set(s.ref, r);
  });
  await atualizarNotaQueVale(q, email);
  return profResultadosTda(eu, id);
}

/** Zera a recuperação de um aluno de teste (com "Teste" no nome): a nota volta à anterior. */
export async function profZerarRecuperacao(eu, id, email) {
  exigirProfessor(eu);
  const { q } = await lerTda(id);
  email = String(email || '').toLowerCase();
  const a = alunoTesteDoEmail(email) ? { exists: true, data: () => alunoTesteDoEmail(email) } : await db().collection('alunos').doc(email).get();
  if (!a.exists || !/teste/i.test(a.data().nome || '')) throw erro('Só alunos com "Teste" no nome podem ter a recuperação zerada.');
  await ref(q.id, email).delete();
  await apagarTreinos(q.id, email);
  await atualizarNotaQueVale(q, email);
  return profResultadosTda(eu, id);
}

/** Correção da TDA apagada: tira a indicação de quem ainda não começou. */
export async function removerRecuperacoesNaoIniciadas(tdaId, emails) {
  await Promise.all(emails.map(async (e) => {
    const s = await ref(tdaId, e).get();
    if (s.exists && !s.data().avaliacao) await s.ref.delete();
  }));
}

// ---------- Pacote de questões ----------

/** Texto do pedido para o claude.ai: questões difíceis e contextualizadas das habilidades da TDA. */
function pedidoRecuperacao(q) {
  const habs = q.tda.habilidades || [];
  const L = [];
  L.push(`Você vai criar uma AVALIAÇÃO DE RECUPERAÇÃO de inglês para alunos do ${q.serie} ano de uma escola pública de Joinville (SC).`);
  L.push('Ela substitui a nota de uma tarefa (TDA) em que o aluno não tirou 10. Os alunos já estudaram e treinaram as habilidades abaixo.');
  L.push('A recuperação NÃO pode ser mais fácil que a TDA: se for, os alunos deixam de se esforçar na TDA.');
  L.push('');
  L.push(`TDA: "${q.titulo}"`);
  if (q.tda.situacao) L.push('Situação da TDA: ' + q.tda.situacao);
  if (q.tda.produto) L.push('Produto da TDA: ' + q.tda.produto);
  const crit = (q.tda.rubrica || []).map((r) => r.criterio).filter(Boolean);
  if (crit.length) L.push('Critérios da rubrica: ' + crit.join('; '));
  L.push('');
  L.push('HABILIDADES (use o id no campo "habilidade"; distribua as questões de forma equilibrada entre elas):');
  habs.forEach((id) => L.push(`- "${id}" = ${nomeHabilidade(id)}`));
  L.push('');
  L.push(`TAREFA: crie EXATAMENTE ${QUESTOES_PACOTE_REC} questões de múltipla escolha. O app sorteia ${ATIVIDADES_REC} para cada aluno e embaralha as opções.`);
  L.push('REGRAS');
  L.push('- Dificuldade: no nível da TDA ou acima. Nada de questões óbvias, que se resolvem só olhando a forma das palavras.');
  L.push('- TODAS contextualizadas: cada questão parte de uma situação curta (mensagem, post, diálogo, cartaz, e-mail, notícia de 1 a 4 frases).');
  L.push('- Sempre 4 opções, com UMA única resposta certa e sem ambiguidade. Proibido verdadeiro/falso, sim/não ou questões de 2 opções.');
  L.push('- Distratores fortes: baseados em erros comuns de alunos brasileiros (tradução literal, falta do -s, did + passado, he/she trocados, falsos cognatos, preposição do português etc.). Todas as opções devem ter tamanho e forma parecidos.');
  L.push('- Tipos (misture): "leitura" (cerca de 6) = situação + pergunta de compreensão ou inferência; "completar" (cerca de 6) = situação + frase com UMA lacuna ___; "erro" (cerca de 3) = situação + "Which sentence is correct?" ou "Which sentence has a mistake?", com 4 frases como opções.');
  L.push('- Conteúdo em INGLÊS; só o campo "por_que" em português (explicação curta da resposta, que o aluno vê depois de terminar).');
  L.push('- Nada de violência, marcas reais, pessoas reais ou temas sensíveis. Pode citar Joinville.');
  L.push('- Responda SOMENTE com o JSON, dentro de um bloco ```json, sem comentários.');
  L.push('');
  L.push('FORMATO (siga exatamente; o conteúdo abaixo é só exemplo):');
  L.push('```json');
  L.push(JSON.stringify({ tipo: 'recuperacao', itens: [
    { tipo: 'leitura', habilidade: habs[0], texto: 'Hi Leo! I couldn\'t go to the party yesterday because my grandma was sick. Did you have fun? – Mia', pergunta: 'Why didn\'t Mia go to the party?', opcoes: ['Her grandmother was ill.', 'She was sick.', 'She didn\'t want to go.', 'Leo didn\'t invite her.'], certa: 0, por_que: 'A avó estava doente; "she was sick" troca a pessoa.' },
    { tipo: 'completar', habilidade: habs[0], texto: 'Text message from Ben:', frase: 'Sorry, I ___ your message last night. My phone was off.', opcoes: ['didn\'t see', 'didn\'t saw', 'don\'t saw', 'not saw'], certa: 0, por_que: 'Depois de didn\'t o verbo fica na forma base.' },
    { tipo: 'erro', habilidade: habs[habs.length - 1], texto: 'Ana is writing about her weekend.', pergunta: 'Which sentence is correct?', opcoes: ['We went to the beach on Saturday.', 'We go to the beach on Saturday last.', 'We goed to the beach on Saturday.', 'We did went to the beach on Saturday.'], certa: 0, por_que: 'Passado irregular: go → went.' },
  ] }, null, 1));
  L.push('```');
  return L.join('\n');
}

export async function profPedidoRecuperacao(eu, id) {
  exigirProfessor(eu);
  const { q } = await lerTda(id);
  exigirHabilidades(q);
  return pedidoRecuperacao(q);
}

/**
 * Confere as questões (do claude.ai ou editadas no painel) e devolve no formato guardado.
 * Aceita os nomes do pedido (habilidade, texto, pergunta/frase, por_que) e os do app (hab, contexto, enunciado, porque).
 */
export function validarItensRec(itens, q, minimo, maximo) {
  const habs = q.tda.habilidades || [];
  const lista = Array.isArray(itens) ? itens : [];
  if (lista.length < minimo || lista.length > maximo) {
    throw erro(minimo === maximo ? `O pacote precisa ter ${minimo} questões (veio ${lista.length}).`
      : `O pacote precisa ter de ${minimo} a ${maximo} questões (tem ${lista.length}).`);
  }
  const texto = (v) => String(v == null ? '' : v).trim();
  const res = lista.map((it, k) => {
    it = it || {};
    const onde = `Questão ${k + 1}: `;
    const tipo = semAcento(texto(it.tipo));
    if (!TIPOS_QUESTAO_REC.includes(tipo)) throw erro(onde + 'o tipo deve ser "leitura", "completar" ou "erro".');
    const v = semAcento(texto(it.habilidade || it.hab));
    const hab = habs.find((id) => semAcento(id) === v || semAcento(nomeHabilidade(id)) === v);
    if (!hab) throw erro(onde + `a habilidade deve ser uma das habilidades da TDA (${habs.map(nomeHabilidade).join(', ')}).`);
    const opcoes = (Array.isArray(it.opcoes) ? it.opcoes : []).map(texto);
    if (opcoes.length !== 4 || opcoes.some((o) => !o)) throw erro(onde + 'precisa de 4 opções preenchidas.');
    if (new Set(opcoes.map(semAcento)).size !== 4) throw erro(onde + 'as 4 opções precisam ser diferentes.');
    const certa = Number(it.certa);
    if (!Number.isInteger(certa) || certa < 0 || certa > 3) throw erro(onde + 'marque qual opção é a certa.');
    const contexto = texto(it.contexto != null ? it.contexto : it.texto).slice(0, 700);
    let enunciado;
    if (tipo === 'completar') {
      enunciado = texto(it.enunciado || it.frase || it.pergunta).replace(/_{3,}/g, '___');
      if ((enunciado.match(/___/g) || []).length !== 1) throw erro(onde + 'a frase precisa ter exatamente UMA lacuna ___.');
    } else {
      enunciado = texto(it.enunciado || it.pergunta);
      if (!enunciado) throw erro(onde + 'falta a pergunta.');
      if (tipo === 'leitura' && !contexto) throw erro(onde + 'a leitura precisa do texto (situação).');
    }
    return { tipo, hab, contexto, enunciado: enunciado.slice(0, 400), opcoes: opcoes.map((o) => o.slice(0, 300)), certa, porque: texto(it.porque || it.por_que).slice(0, 400) };
  });
  return res;
}

export async function profImportarPacoteRec(eu, id, texto) {
  exigirProfessor(eu);
  const { q } = await lerTda(id);
  exigirHabilidades(q);
  const d = extrairJson(texto);
  if (!d) throw erro('Não encontrei o JSON na resposta colada. Copie a resposta inteira do claude.ai.');
  const itens = validarItensRec(d.itens, q, ATIVIDADES_REC + 2, 20);
  (q.tda.habilidades || []).forEach((h) => {
    if (itens.filter((x) => x.hab === h).length < 2) throw erro(`Cada habilidade precisa de pelo menos 2 questões (faltou "${nomeHabilidade(h)}").`);
  });
  await db().collection('pacotesRec').doc(q.id).set({ tdaId: q.id, itens, criadoEm: new Date(), editadoEm: null });
  return profResultadosTda(eu, id);
}

/** As questões do pacote com as respostas (para o professor ver e editar). */
export async function profVerPacoteRec(eu, id) {
  exigirProfessor(eu);
  const { q } = await lerTda(id);
  const p = await db().collection('pacotesRec').doc(q.id).get();
  if (!p.exists) throw erro('Esta TDA ainda não tem pacote de recuperação.');
  const comecaram = (await db().collection('recuperacoes').where('tdaId', '==', q.id).get()).docs.filter((d) => d.data().avaliacao).length;
  return {
    itens: p.data().itens, comecaram,
    habilidades: (q.tda.habilidades || []).map((h) => ({ id: h, nome: nomeHabilidade(h) })),
  };
}

/** Grava o pacote editado no painel. Vale só para quem ainda não começou (quem começou tem a sua cópia). */
export async function profSalvarPacoteRec(eu, id, itens) {
  exigirProfessor(eu);
  const { q } = await lerTda(id);
  exigirHabilidades(q);
  const limpos = validarItensRec(itens, q, ATIVIDADES_REC, MAX_QUESTOES_PACOTE);
  const pr = db().collection('pacotesRec').doc(q.id);
  const atual = await pr.get();
  await pr.set({ tdaId: q.id, itens: limpos, criadoEm: atual.exists ? atual.data().criadoEm : new Date(), editadoEm: new Date() });
  return profVerPacoteRec(eu, id);
}

export async function profApagarPacoteRec(eu, id) {
  exigirProfessor(eu);
  const { q } = await lerTda(id);
  await db().collection('pacotesRec').doc(q.id).delete();
  return profResultadosTda(eu, id);
}

/** Sorteia 10 questões equilibrando as habilidades; embaralha as opções (a certa muda de lugar para cada aluno). */
export function sortearAvaliacaoRec(itens) {
  const porHab = {};
  itens.forEach((x) => { (porHab[x.hab] = porHab[x.hab] || []).push(x); });
  const filas = Object.keys(porHab).map((h) => embaralhar(porHab[h]));
  const escolhidas = [];
  for (let i = 0; escolhidas.length < ATIVIDADES_REC && filas.some((f) => f.length); i++) {
    const f = filas[i % filas.length];
    if (f.length) escolhidas.push(f.shift());
  }
  return embaralhar(escolhidas).map((x) => {
    const ordem = embaralhar(x.opcoes.map((_, k) => k));
    return { tipo: x.tipo, hab: x.hab, contexto: x.contexto, enunciado: x.enunciado, opcoes: ordem.map((k) => x.opcoes[k]), certa: ordem.indexOf(x.certa), porque: x.porque || '' };
  });
}

// ---------- Respostas ----------

/** As questões com o que o aluno marcou (null = não respondida), a certa, a explicação e a habilidade. */
function respostasAvaliacao(r) {
  const a = r.avaliacao;
  if (!a) return [];
  return a.questoes.map((x, k) => {
    const resp = a.respostas[k];
    return { numero: k + 1, tipo: x.tipo, hab: x.hab, habNome: nomeHabilidade(x.hab), contexto: x.contexto, enunciado: x.enunciado,
      opcoes: x.opcoes, certa: x.certa, marcada: resp ? resp.o : null, ok: !!(resp && resp.ok), porque: x.porque || '' };
  });
}

export async function profRespostasRecuperacao(eu, id, email) {
  exigirProfessor(eu);
  const { q } = await lerTda(id);
  email = String(email || '').toLowerCase();
  const [r] = await lerRecuperacoes(q, email);
  if (!r || !r.avaliacao) throw erro('Este aluno ainda não começou as 10 atividades.');
  const al = alunoTesteDoEmail(email) ? { exists: true, data: () => alunoTesteDoEmail(email) } : await db().collection('alunos').doc(email).get();
  const a = r.avaliacao;
  return { nome: al.exists ? al.data().nome : email, respondidas: a.respostas.length, total: a.questoes.length,
    acertos: a.respostas.filter((x) => x.ok).length, concluida: !!a.concluidaEm, questoes: respostasAvaliacao(r) };
}

// ---------- Aluno ----------

/** O que o aluno vê: a questão atual (sem a resposta) ou o resultado com a correção. */
function visaoAvaliacao(q, r) {
  const a = r.avaliacao;
  const agora = Date.now();
  const base = { titulo: q.titulo, total: a.questoes.length, respondidas: a.respostas.length,
    ate: r.liberadoAte > agora ? horaMin(r.liberadoAte) : '', restanteMs: r.liberadoAte > agora ? r.liberadoAte - agora : null };
  if (a.concluidaEm) return { ...base, fim: true, acertos: a.acertos, nota: r.nota, motivo: a.motivo, correcao: respostasAvaliacao(r) };
  const x = a.questoes[a.respostas.length];
  return { ...base, questao: { numero: a.respostas.length + 1, tipo: x.tipo, contexto: x.contexto, enunciado: x.enunciado, opcoes: x.opcoes } };
}

function exigirAberta(r) {
  if (!r) throw erro('Você não foi indicado para esta recuperação.');
  if (r.avaliacao && r.avaliacao.concluidaEm) return;
  if (!(r.liberadoAte > Date.now())) throw erro('A recuperação não está liberada agora. Ela é feita na aula, quando o professor libera.');
}

/**
 * Abre as 10 atividades. comecar = false: só mostra as regras (se ainda não começou).
 * comecar = true: sorteia as questões e começa (ou continua, se recarregou a página).
 */
export async function alunoRecAvaliacao(eu, id, comecar) {
  if (eu.professor) throw erro('A recuperação é feita pelo aluno indicado.');
  const { q } = await lerTda(id);
  if (q.serie !== eu.serie) throw erro('Esta TDA não é da sua série.');
  const [r0] = await lerRecuperacoes(q, eu.email);
  exigirAberta(r0);
  if (r0.avaliacao) return visaoAvaliacao(q, r0);
  if (!resumoTreinos(r0, q.tda.habilidades || [], await jogadasDosTreinos([r0])).concluidos) throw erro('Termine os treinos primeiro.');
  const p = await db().collection('pacotesRec').doc(q.id).get();
  if (!p.exists) throw erro('O professor ainda está preparando as atividades. Aguarde.');
  if (!comecar) return { titulo: q.titulo, regras: true, total: ATIVIDADES_REC, ate: horaMin(r0.liberadoAte), restanteMs: r0.liberadoAte - Date.now() };
  const questoes = sortearAvaliacaoRec(p.data().itens);
  const r = await db().runTransaction(async (tx) => {
    const s = await tx.get(ref(q.id, eu.email));
    const x = s.exists ? s.data() : null;
    exigirAberta(x);
    if (!x.avaliacao) {
      x.avaliacao = { iniciadaEm: new Date(), questoes, respostas: [], saidas: { vezes: 0, segundos: 0 } };
      tx.set(s.ref, x);
    }
    return x;
  });
  return visaoAvaliacao(q, r);
}

/** Uma resposta por questão, sem voltar e sem dicas: acertou vale 1, errou vale 0. */
export async function alunoRecResponder(eu, id, numero, opcao, saidas) {
  if (eu.professor) throw erro('A recuperação é feita pelo aluno indicado.');
  const { q } = await lerTda(id);
  await lerRecuperacoes(q, eu.email); // fecha se a liberação já acabou
  const r = await db().runTransaction(async (tx) => {
    const s = await tx.get(ref(q.id, eu.email));
    const x = s.exists ? s.data() : null;
    exigirAberta(x);
    const a = x.avaliacao;
    if (!a) throw erro('Comece as atividades primeiro.');
    if (a.concluidaEm || Number(numero) !== a.respostas.length + 1) return x; // clique repetido: devolve onde está
    const qq = a.questoes[a.respostas.length];
    const o = Number(opcao);
    if (!Number.isInteger(o) || o < 0 || o >= qq.opcoes.length) throw erro('Escolha uma das opções.');
    a.respostas.push({ o, ok: o === qq.certa });
    const sd = normalizarSaidas(saidas);
    a.saidas = { vezes: Math.max(a.saidas.vezes, sd.vezes), segundos: Math.max(a.saidas.segundos, sd.segundos) };
    if (a.respostas.length === a.questoes.length) concluir(x, 'completa');
    tx.set(s.ref, x);
    return x;
  });
  if (r.concluidaEm) await atualizarNotaQueVale(q, eu.email);
  return visaoAvaliacao(q, r);
}
