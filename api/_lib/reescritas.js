/**
 * Reescrita da TDA (1ª chance de recuperação), igual ao app atual:
 * quem teve a TDA corrigida com nota menor que 10 refaz o texto usando o feedback do professor.
 * - O professor abre a reescrita por turma, com tempo (aberturasReescrita no documento da TDA).
 * - O editor começa com o texto original; o trabalho é salvo no servidor (rascunhos/{tda#r~email}).
 * - Dá para atualizar a reescrita até o professor corrigir. Vale a maior nota entre a TDA e a reescrita.
 *
 *   reescritas/{tda~email} { tdaId, email, turma, titulo, texto (html), saidas, enviadoEm, atualizadoEm,
 *                            correcao: { pontuacao, total, percentual, detalhe: { rubrica, comentario, feedback? }, corrigidoEm } | null }
 *   respostas/{tda~email}: percentualTda = nota da 1ª entrega; percentual = a nota que vale (a maior).
 * Em grupo: o grupo (o mesmo da TDA) reescreve um texto só, um de cada vez (ver equipes.js); a reescrita enviada
 * fica igual para todos do grupo que podem reescrever.
 */
import { db, erro, ehTurmaTeste } from './base.js';
import { idResposta, pct, horaMin, normalizarSaidas, TOLERANCIA_ENVIO_MS, recalcularResumosNiveis } from './questionarios.js';
import { lerTda, profResultadosTda, alunoAbrirTda, alvosDaCorrecao } from './tdas.js';
import { ehGrupo, equipeDoAluno, estadoEquipe, salvarNaEquipe } from './equipes.js';
import { limparHtml, textoPuro, MAX_HTML } from './html.js';
import { nomeHabilidade } from './habilidades.js';
import { validarFeedback } from './correcao-ia.js';
import { listaAnexos, anexosDaEntrega, donoDe } from './anexos.js';

export const SUFIXO_REESCRITA = '#r';
export const MINUTOS_REESCRITA_PADRAO = 60;
export const idReescrita = (id) => id + SUFIXO_REESCRITA;

function exigirProfessor(eu) { if (!eu.professor) throw erro('Só o professor pode fazer isso.', 403); }
const quando = (t) => (t && t.toDate ? t.toDate().toISOString() : '');

/** Nota da 1ª entrega (antes da reescrita). */
export const notaTda = (r) => (typeof r.percentualTda === 'number' ? r.percentualTda : r.percentual);

/** Pode reescrever: a TDA foi corrigida e a nota da TDA ficou abaixo de 10 (100%). */
export function podeReescrever(q, nota) {
  return !!(nota && q.status !== 'rascunho' && notaTda(nota) < 100);
}

/** A reescrita está aberta para a turma? { aberta, restanteMs, ate }. */
export function aberturaReescrita(q, turma, tolerancia) {
  const abs = q.aberturasReescrita || {};
  const ate = ehTurmaTeste(turma) ? Math.max(0, ...Object.values(abs).map(Number).filter(Boolean)) : Number(abs[turma]) || 0; // Aluno Teste: qualquer turma
  const agora = Date.now();
  const aberta = ate + (tolerancia || 0) > agora;
  return { aberta, restanteMs: aberta ? Math.max(0, ate - agora) : null, ate: aberta ? horaMin(ate) : '' };
}

/** Correção da reescrita no mesmo formato de correcaoDe (ou null). */
export function correcaoReescritaDe(rw) {
  const x = rw && rw.correcao;
  if (!x) return null;
  const d = x.detalhe || {};
  return { pontuacao: x.pontuacao, total: x.total, percentual: x.percentual, niveis: d.rubrica || [], comentario: d.comentario || '', ajustado: !!x.ajustado,
    feedback: d.feedback || null, respondido_em: quando(x.corrigidoEm) };
}

export function reescritaPublica(rw) {
  if (!rw) return null;
  return { titulo: rw.titulo || '', texto: limparHtml(rw.texto), formato: 'html', origem: 'online', enviado_em: quando(rw.enviadoEm), atualizado_em: quando(rw.atualizadoEm) };
}

/** Feedback como o aluno vê (versão corrigida só se a TDA permitir; habilidades com o nome). */
export function feedbackParaAluno(q, c) {
  if (c && c.feedback) {
    c.feedback = {
      ...c.feedback,
      versao_corrigida: q.tda.mostrarCorrigida ? c.feedback.versao_corrigida : '',
      estudar: (c.feedback.estudar || []).map((x) => ({ ...x, nome: nomeHabilidade(x.habilidade) })),
    };
  }
  return c;
}

/** Recalcula a nota que vale (a maior entre a TDA, a reescrita e a recuperação) no documento da resposta. */
async function atualizarNotaQueVale(q, email) {
  const ref = db().collection('respostas').doc(idResposta(q.id, email));
  const [nota, rw, rec] = await Promise.all([
    ref.get(), db().collection('reescritas').doc(idResposta(q.id, email)).get(), db().collection('recuperacoes').doc(idResposta(q.id, email)).get(),
  ]);
  if (!nota.exists) return;
  const n = nota.data();
  const tda = notaTda(n);
  const r = rw.exists && rw.data().correcao ? rw.data().correcao.percentual : -1;
  const x = rec.exists && rec.data().concluidaEm && rec.data().nota != null ? rec.data().nota * 10 : -1;
  await ref.update({ percentualTda: tda, percentual: Math.max(tda, r, x), percentualRec: x >= 0 ? x : null });
  await recalcularResumosNiveis([email]);
}
export { atualizarNotaQueVale };

/** O que o aluno vê da reescrita na tela da TDA (ou null, se ele não pode reescrever). */
export async function reescritaParaAluno(q, eu, nota) {
  if (!podeReescrever(q, nota)) return null;
  const chave = idResposta(q.id, eu.email);
  const [rwSnap, rascSnap, equipe] = await Promise.all([
    db().collection('reescritas').doc(chave).get(),
    db().collection('rascunhos').doc(idResposta(idReescrita(q.id), eu.email)).get(),
    !eu.professor && ehGrupo(q) ? equipeDoAluno(q.id, eu.email) : null,
  ]);
  const grupo = equipe ? estadoEquipe(equipe, 'reescrita', eu.email) : null;
  const rw = rwSnap.exists ? rwSnap.data() : null;
  const corrigida = !!(rw && rw.correcao);
  const ab = eu.professor ? { aberta: false, restanteMs: null, ate: '' } : aberturaReescrita(q, eu.turma, 0);
  const r = rascSnap.exists ? rascSnap.data() : null;
  const anexos = eu.professor ? [] : await listaAnexos(q.id, 'reescrita', donoDe(eu.email, equipe && equipe.id));
  return {
    grupo, anexos,
    aberta: ab.aberta && !corrigida, restanteMs: ab.restanteMs, ate: ab.ate, corrigida,
    correcao: feedbackParaAluno(q, correcaoReescritaDe(rw)),
    entrega: reescritaPublica(rw),
    rascunho: grupo ? (!corrigida ? grupo.rascunho : null) : !corrigida && r && (r.titulo || r.texto) ? { titulo: r.titulo || '', texto: limparHtml(r.texto), atualizado_em: quando(r.atualizadoEm) } : null,
  };
}

/** Confere tudo antes de salvar/enviar a reescrita. Devolve { q }. */
async function reescritaAberta(eu, id) {
  if (eu.professor) throw erro('O professor não faz reescrita.');
  const { q } = await lerTda(id);
  if (q.serie !== eu.serie) throw erro('Esta TDA não é da sua série.');
  const nota = await db().collection('respostas').doc(idResposta(q.id, eu.email)).get();
  if (!podeReescrever(q, nota.exists ? nota.data() : null)) throw erro('A reescrita é para quem teve a TDA corrigida com nota menor que 10.');
  const rw = await db().collection('reescritas').doc(idResposta(q.id, eu.email)).get();
  if (rw.exists && rw.data().correcao) throw erro('A sua reescrita já foi corrigida pelo professor e não pode mais ser alterada.');
  if (!aberturaReescrita(q, eu.turma, TOLERANCIA_ENVIO_MS).aberta) throw erro('A reescrita não está aberta agora: o seu trabalho continua salvo para a próxima aula.');
  return { q, atual: rw.exists ? rw.data() : null };
}

/** Para pegar a vez na reescrita do grupo: as mesmas conferências de salvar. */
export async function reescritaAbertaParaGrupo(eu, id) { return reescritaAberta(eu, id); }

function lerTexto(dados) {
  dados = dados || {};
  const texto = limparHtml(dados.texto);
  if (texto.length > MAX_HTML) throw erro('O texto ficou muito longo.');
  return { titulo: String(dados.titulo || '').replace(/\s+/g, ' ').trim().slice(0, 200), texto: textoPuro(texto) ? texto : '' };
}

/** Salvamento da reescrita no servidor (o aluno continua de qualquer Chromebook). */
export async function alunoSalvarRascunhoReescrita(eu, id, dados) {
  const { q } = await reescritaAberta(eu, id);
  const d = lerTexto(dados);
  const equipe = ehGrupo(q) ? await equipeDoAluno(q.id, eu.email) : null;
  if (equipe) {
    const e = await salvarNaEquipe(equipe, eu, 'reescrita', d, 'salvar');
    return { salvo_em: horaMin(Date.now()), grupo: estadoEquipe(e, 'reescrita', eu.email) };
  }
  await db().collection('rascunhos').doc(idResposta(idReescrita(q.id), eu.email)).set({ tdaId: q.id, alvo: 'reescrita', email: eu.email, ...d, link: '', atualizadoEm: new Date() });
  return { salvo_em: horaMin(Date.now()) };
}

/** Envia (ou atualiza) a reescrita. Vale até o professor corrigir. */
export async function alunoEnviarReescrita(eu, id, dados) {
  const { q, atual } = await reescritaAberta(eu, id);
  const d = lerTexto(dados);
  if (!d.texto) throw erro('Escreva o seu texto antes de enviar a reescrita.');
  const equipe = ehGrupo(q) ? await equipeDoAluno(q.id, eu.email) : null;
  if (equipe) {
    const e = await salvarNaEquipe(equipe, eu, 'reescrita', d, 'enviar');
    const novas = normalizarSaidas(q.monitorar ? dados && dados.saidas : null);
    const agora = new Date();
    // Vale para quem do grupo pode reescrever e ainda não teve a reescrita corrigida.
    await Promise.all(e.membros.map(async (m) => {
      const [nota, ref] = [await db().collection('respostas').doc(idResposta(q.id, m)).get(), db().collection('reescritas').doc(idResposta(q.id, m))];
      if (!podeReescrever(q, nota.exists ? nota.data() : null)) return;
      const rw = await ref.get();
      if (rw.exists && rw.data().correcao) return;
      const antes = rw.exists && rw.data().saidas ? rw.data().saidas : { vezes: 0, segundos: 0 };
      await ref.set({
        tdaId: q.id, email: m, turma: e.turma, ...d, equipe: e.id, grupo: e.numero, enviadoPor: eu.email,
        saidas: m === eu.email ? { vezes: antes.vezes + novas.vezes, segundos: antes.segundos + novas.segundos } : antes,
        enviadoEm: rw.exists ? rw.data().enviadoEm : agora, atualizadoEm: agora, correcao: null,
      });
    }));
    return alunoAbrirTda(eu, id);
  }
  const antes = atual && atual.saidas ? atual.saidas : { vezes: 0, segundos: 0 };
  const novas = normalizarSaidas(q.monitorar ? dados && dados.saidas : null);
  const agora = new Date();
  await db().collection('reescritas').doc(idResposta(q.id, eu.email)).set({
    tdaId: q.id, email: eu.email, turma: eu.turma, ...d,
    saidas: { vezes: antes.vezes + novas.vezes, segundos: antes.segundos + novas.segundos },
    enviadoEm: atual ? atual.enviadoEm : agora, atualizadoEm: agora, correcao: null,
  });
  await db().collection('rascunhos').doc(idResposta(idReescrita(q.id), eu.email)).delete();
  return alunoAbrirTda(eu, id);
}

// ---------- Professor ----------

/** Abre a reescrita para as turmas, por "minutos" (5 a 600). */
export async function profAbrirReescritaTurmas(eu, id, turmas, minutos) {
  exigirProfessor(eu);
  const { q } = await lerTda(id);
  const min = Math.round(Number(minutos) || MINUTOS_REESCRITA_PADRAO);
  if (min < 5 || min > 600) throw erro('Escolha entre 5 e 600 minutos.');
  const alvo = (Array.isArray(turmas) ? turmas : []).map(String).filter(Boolean);
  if (!alvo.length) throw erro('Marque pelo menos uma turma.');
  const ate = Date.now() + min * 60 * 1000;
  const mudar = {};
  alvo.forEach((t) => { mudar['aberturasReescrita.' + t] = ate; });
  await db().collection('questionarios').doc(q.id).update(mudar);
  return profResultadosTda(eu, id);
}

export async function profEncerrarReescritaTurmas(eu, id, turmas) {
  exigirProfessor(eu);
  const { q } = await lerTda(id);
  const alvo = (Array.isArray(turmas) ? turmas : []).map(String).filter(Boolean);
  if (!alvo.length) throw erro('Marque pelo menos uma turma.');
  const mudar = {};
  alvo.forEach((t) => { mudar['aberturasReescrita.' + t] = Date.now(); });
  await db().collection('questionarios').doc(q.id).update(mudar);
  return profResultadosTda(eu, id);
}

/** Texto completo da reescrita (ao abrir a correção). */
export async function profReescritaTda(eu, id, email) {
  exigirProfessor(eu);
  const { q } = await lerTda(id);
  const s = await db().collection('reescritas').doc(idResposta(q.id, String(email || '').toLowerCase())).get();
  if (!s.exists) throw erro('Reescrita não encontrada. Clique em ↻ para atualizar.');
  return { ...reescritaPublica(s.data()), saidas: s.data().saidas || null, anexos: await anexosDaEntrega(q.id, 'reescrita', s.data()) };
}

/** Corrige a reescrita (mesma rubrica). Corrigida, ela fecha para o aluno. Vale a maior nota. */
/** Reescritas em que a correção vale: do aluno ou, em grupo, de todos do grupo que enviaram (soEste = só este aluno). */
async function reescritasAlvo(q, email, soEste) {
  email = String(email || '').toLowerCase();
  const { alvos } = await alvosDaCorrecao(q, email, soEste);
  const snaps = await Promise.all(alvos.map((a) => db().collection('reescritas').doc(idResposta(q.id, a.email)).get()));
  const comRw = snaps.filter((x) => x.exists);
  if (!comRw.length || !comRw.some((x) => x.data().email === email)) throw erro('Este aluno não enviou reescrita.');
  return comRw;
}

export async function profCorrigirReescrita(eu, id, email, niveis, comentario, feedback, soEste) {
  exigirProfessor(eu);
  const { q } = await lerTda(id);
  const n = q.tda.rubrica.length;
  const lv = (Array.isArray(niveis) ? niveis : []).map(Number);
  if (lv.length !== n || lv.some((v) => ![1, 2, 3, 4].includes(v))) throw erro(`Marque um nível em todos os ${n} critérios.`);
  const snaps = await reescritasAlvo(q, email, soEste);
  const fb = validarFeedback(feedback, q);
  const soma = lv.reduce((a, v) => a + v, 0);
  const grupo = ehGrupo(q) && snaps.some((x) => x.data().equipe);
  await Promise.all(snaps.map(async (x) => {
    await x.ref.update({ correcao: {
      pontuacao: soma, total: 4 * n, percentual: pct(soma, 4 * n), corrigidoEm: new Date(), ajustado: !!(grupo && soEste),
      detalhe: { rubrica: lv, comentario: String(comentario || '').trim().slice(0, 5000), ...(fb ? { feedback: fb } : {}) },
    } });
    await Promise.all([
      atualizarNotaQueVale(q, x.data().email),
      db().collection('rascunhosIa').doc(idResposta(idReescrita(q.id), x.data().email)).delete(),
    ]);
  }));
  return profResultadosTda(eu, id);
}

/** Apaga a correção da reescrita: ela volta a poder ser atualizada (se estiver aberta) e a nota volta a ser a da TDA. */
export async function profApagarCorrecaoReescrita(eu, id, email, soEste) {
  exigirProfessor(eu);
  const { q } = await lerTda(id);
  const snaps = await reescritasAlvo(q, email, soEste);
  await Promise.all(snaps.map(async (x) => {
    await x.ref.update({ correcao: null });
    await atualizarNotaQueVale(q, x.data().email);
  }));
  return profResultadosTda(eu, id);
}

/** Para a tela do professor: a reescrita de cada aluno (trecho, correção) e as aberturas por turma. */
export function resumoReescrita(rw, ehTextoIa) {
  if (!rw) return null;
  const puro = textoPuro(rw.texto);
  return {
    titulo: rw.titulo || '', trecho: puro.slice(0, 240), palavras: puro ? puro.split(/\s+/).filter(Boolean).length : 0,
    saidas: rw.saidas || null, enviado_em: quando(rw.enviadoEm), atualizado_em: quando(rw.atualizadoEm),
    correcao: correcaoReescritaDe(rw), podePedirIa: !rw.correcao && ehTextoIa(puro),
  };
}

