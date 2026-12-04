/**
 * Anexos da TDA (como no app antigo): até 3 arquivos por trabalho (foto, PDF, Word ou PowerPoint), de até 10 MB cada.
 * O arquivo vai direto do navegador para o Firebase Storage, em anexos/{e-mail da conta}/{id} (storage.rules só deixa
 * cada conta criar na própria pasta, com tamanho e tipo certos). Depois o aluno chama alunoAnexarTda e o servidor confere
 * tudo (TDA aberta, não corrigida, bloqueio, limite) e põe o arquivo na lista. A lista vale na hora ("salvo já"):
 * é a do trabalho (do aluno ou do grupo), serve para o rascunho e para a entrega, e muda até o professor corrigir.
 *
 *   anexos/{tda~alvo~dono}  { tdaId, alvo ('tda'|'reescrita'), email (individual) | null, equipe (id do grupo) | null,
 *                             arquivos: [{ id, caminho, nome, tipo, tamanho, url, por, em }] }
 *   dono = e-mail do aluno ou "g:" + id da equipe.
 * O link (url) leva o token de download do Firebase: abre sem login para quem tem o endereço (só o aluno, o grupo e o professor o recebem).
 */
import { randomUUID } from 'node:crypto';
import { db, erro, bucket } from './base.js';

export const MAX_ANEXOS = 3;
export const MAX_BYTES = 10 * 1024 * 1024;
/** Tipo do arquivo → rótulo. O mesmo conjunto está em storage.rules. */
export const TIPOS = {
  'image/jpeg': 'foto', 'image/png': 'foto', 'image/webp': 'foto', 'image/gif': 'foto',
  'application/pdf': 'pdf',
  'application/msword': 'word', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'word',
  'application/vnd.ms-powerpoint': 'powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'powerpoint',
};

export const donoDe = (email, equipeId) => (equipeId ? 'g:' + equipeId : email);
export const idAnexos = (tdaId, alvo, dono) => `${tdaId}~${alvo === 'reescrita' ? 'reescrita' : 'tda'}~${dono}`;
const ref = (tdaId, alvo, dono) => db().collection('anexos').doc(idAnexos(tdaId, alvo, dono));
const quando = (t) => (t && t.toDate ? t.toDate().toISOString() : t instanceof Date ? t.toISOString() : '');

function urlDe(caminho, token) {
  const host = process.env.FIREBASE_STORAGE_EMULATOR_HOST;
  const base = host ? `http://${host.replace(/^https?:\/\//, '')}` : 'https://firebasestorage.googleapis.com';
  return `${base}/v0/b/${bucket().name}/o/${encodeURIComponent(caminho)}?alt=media&token=${token}`;
}

const publico = (a) => ({ id: a.id, nome: a.nome, tipo: a.tipo, tamanho: a.tamanho, url: a.url, em: quando(a.em) });

/** Lista do trabalho (para o aluno e para o professor). */
export async function listaAnexos(tdaId, alvo, dono) {
  if (!dono) return [];
  const s = await ref(tdaId, alvo, dono).get();
  return s.exists ? (s.data().arquivos || []).map(publico) : [];
}

/** Anexos de uma entrega (ou reescrita) já gravada: do grupo, se ela é de grupo; senão, do aluno. */
export const anexosDaEntrega = (tdaId, alvo, e) => listaAnexos(tdaId, alvo, donoDe(e.email, e.equipe));

/** Quantos anexos cada trabalho da TDA tem: { dono: n }. */
export async function contarAnexos(tdaId, alvo) {
  const s = await db().collection('anexos').where('tdaId', '==', tdaId).get();
  const n = {};
  s.docs.forEach((d) => {
    const x = d.data();
    if ((x.alvo || 'tda') !== (alvo === 'reescrita' ? 'reescrita' : 'tda')) return;
    n[donoDe(x.email, x.equipe)] = (x.arquivos || []).length;
  });
  return n;
}

async function apagarArquivo(caminho) {
  try { await bucket().file(caminho).delete({ ignoreNotFound: true }); } catch (e) { /* já não existe */ }
}

/**
 * Põe na lista um arquivo que o navegador acabou de mandar para o Storage.
 * t = { tdaId, alvo, email, equipe } (o trabalho); conta = e-mail da conta logada (pasta do Storage); por = e-mail do aluno.
 */
export async function adicionarAnexo(t, conta, por, dados) {
  dados = dados || {};
  const caminho = String(dados.caminho || '');
  if (!caminho.startsWith(`anexos/${conta}/`) || !/^[A-Za-z0-9_-]{8,64}$/.test(caminho.slice(`anexos/${conta}/`.length))) {
    throw erro('Arquivo inválido. Escolha o arquivo de novo.');
  }
  const arq = bucket().file(caminho);
  let meta;
  try { [meta] = await arq.getMetadata(); } catch (e) { throw erro('O arquivo não chegou ao servidor. Tente anexar de novo.'); }
  const tamanho = Number(meta.size) || 0;
  const tipo = TIPOS[meta.contentType];
  if (!tipo || tamanho > MAX_BYTES || !tamanho) {
    await apagarArquivo(caminho);
    throw erro(!tipo ? 'Só dá para anexar foto, PDF, Word ou PowerPoint.' : 'Cada arquivo pode ter no máximo 10 MB.');
  }
  let token = String((meta.metadata && meta.metadata.firebaseStorageDownloadTokens) || '').split(',')[0];
  if (!token) {
    token = randomUUID();
    await arq.setMetadata({ metadata: { firebaseStorageDownloadTokens: token } });
  }
  const nome = String(dados.nome || caminho.split('/').pop()).replace(/[\r\n\t]/g, ' ').trim().slice(0, 120) || 'arquivo';
  const dono = donoDe(t.email, t.equipe);
  const novo = { id: caminho.split('/').pop(), caminho, nome, tipo, tamanho, url: urlDe(caminho, token), por, em: new Date() };
  const r = ref(t.tdaId, t.alvo, dono);
  const cheio = await db().runTransaction(async (tx) => {
    const s = await tx.get(r);
    const arquivos = s.exists ? s.data().arquivos || [] : [];
    if (arquivos.some((a) => a.id === novo.id)) return false;
    if (arquivos.length >= MAX_ANEXOS) return true;
    tx.set(r, {
      tdaId: t.tdaId, alvo: t.alvo === 'reescrita' ? 'reescrita' : 'tda', email: t.equipe ? null : t.email, equipe: t.equipe || null,
      arquivos: arquivos.concat(novo),
    });
    return false;
  });
  if (cheio) {
    await apagarArquivo(caminho);
    throw erro(`Já há ${MAX_ANEXOS} anexos. Remova um para anexar outro.`);
  }
  return listaAnexos(t.tdaId, t.alvo, dono);
}

/** Tira um anexo da lista e apaga o arquivo. */
export async function removerAnexo(t, anexoId) {
  const dono = donoDe(t.email, t.equipe);
  const r = ref(t.tdaId, t.alvo, dono);
  const tirado = await db().runTransaction(async (tx) => {
    const s = await tx.get(r);
    if (!s.exists) return null;
    const arquivos = s.data().arquivos || [];
    const a = arquivos.find((x) => x.id === anexoId);
    if (!a) return null;
    tx.update(r, { arquivos: arquivos.filter((x) => x.id !== anexoId) });
    return a;
  });
  if (!tirado) throw erro('Este anexo já foi removido. Recarregue a página.');
  await apagarArquivo(tirado.caminho);
  return listaAnexos(t.tdaId, t.alvo, dono);
}

/** Apaga as listas (documentos) e os arquivos. */
export async function apagarAnexos(docs) {
  for (const d of docs) {
    await Promise.all(((d.data() || {}).arquivos || []).map((a) => apagarArquivo(a.caminho)));
    await d.ref.delete();
  }
}
export async function apagarAnexosDaTda(tdaId) {
  await apagarAnexos((await db().collection('anexos').where('tdaId', '==', tdaId).get()).docs);
}
export async function apagarAnexosDoTrabalho(tdaId, email) {
  const snaps = await Promise.all(['tda', 'reescrita'].map((alvo) => ref(tdaId, alvo, email).get()));
  await apagarAnexos(snaps.filter((s) => s.exists));
}
export async function apagarAnexosDosEmails(emails) {
  if (!emails.length) return;
  await apagarAnexos((await db().collection('anexos').where('email', 'in', emails.slice(0, 30)).get()).docs);
}
