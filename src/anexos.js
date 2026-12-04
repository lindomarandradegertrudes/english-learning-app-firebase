/**
 * Anexos da TDA no navegador: confere o tipo e o tamanho, reduz fotos grandes e manda o arquivo direto para o
 * Firebase Storage (anexos/{e-mail da conta}/{id}). Quem põe o arquivo na lista é o servidor (alunoAnexoTda).
 * No computador (VITE_EMULADOR=1) usa o emulador do Storage.
 */
import { getStorage, ref, uploadBytesResumable, connectStorageEmulator } from 'firebase/storage';
import { app, auth } from './firebase.js';
import { tamanhoTxt } from './anexos-lista.js';

export const MAX_ANEXOS = 3;
export const MAX_BYTES = 10 * 1024 * 1024;
const TIPOS = {
  'image/jpeg': 'foto', 'image/png': 'foto', 'image/webp': 'foto', 'image/gif': 'foto',
  'application/pdf': 'pdf',
  'application/msword': 'word', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'word',
  'application/vnd.ms-powerpoint': 'powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'powerpoint',
};
const POR_EXTENSAO = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', pdf: 'application/pdf',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};
export const ACEITA = '.jpg,.jpeg,.png,.webp,.gif,.pdf,.doc,.docx,.ppt,.pptx';
/** Fotos acima disto (ou maiores que LADO_MAX) são reduzidas antes de enviar. */
const REDUZIR_ACIMA = 1.5 * 1024 * 1024;
const LADO_MAX = 1600;

let storage = null;
function st() {
  if (!storage) {
    storage = getStorage(app);
    if (import.meta.env.VITE_EMULADOR === '1') connectStorageEmulator(storage, '127.0.0.1', 9199);
  }
  return storage;
}

const extensao = (nome) => (String(nome).match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase() || '';
const tipoDo = (f) => (TIPOS[f.type] ? f.type : POR_EXTENSAO[extensao(f.name)] || '');

/** Foto grande → JPEG de até 1600 px (como no app antigo). Se não der para reduzir, manda a original. */
async function reduzirFoto(f, tipo) {
  if (!/^image\/(jpeg|png|webp)$/.test(tipo)) return { arquivo: f, tipo };
  try {
    const img = await createImageBitmap(f);
    const escala = Math.min(1, LADO_MAX / Math.max(img.width, img.height));
    if (escala === 1 && f.size <= REDUZIR_ACIMA) return { arquivo: f, tipo };
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * escala);
    c.height = Math.round(img.height * escala);
    const g = c.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.85));
    if (!blob || blob.size >= f.size) return { arquivo: f, tipo };
    return { arquivo: blob, tipo: 'image/jpeg', nome: f.name.replace(/\.[a-z0-9]+$/i, '') + '.jpg' };
  } catch (e) {
    return { arquivo: f, tipo };
  }
}

/** Confere e envia o arquivo para o Storage. Devolve { caminho, nome } para o servidor pôr na lista. */
export async function enviarArquivo(f, aoProgresso) {
  let tipo = tipoDo(f);
  if (!tipo) throw new Error('Só dá para anexar foto, PDF, Word ou PowerPoint.');
  const r = await reduzirFoto(f, tipo);
  tipo = r.tipo;
  const nome = r.nome || f.name;
  if (r.arquivo.size > MAX_BYTES) throw new Error(`"${f.name}" tem ${tamanhoTxt(r.arquivo.size)}: cada arquivo pode ter no máximo 10 MB.`);
  if (!r.arquivo.size) throw new Error(`"${f.name}" está vazio.`);
  const u = auth.currentUser;
  if (!u || !u.email) throw new Error('Entre de novo na sua conta e tente outra vez.');
  const id = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random()).replace(/[^A-Za-z0-9]/g, '').slice(0, 32);
  const caminho = `anexos/${u.email.toLowerCase()}/${id}`;
  await new Promise((ok, falha) => {
    const envio = uploadBytesResumable(ref(st(), caminho), r.arquivo, { contentType: tipo, customMetadata: { nome } });
    envio.on('state_changed', (s) => aoProgresso && aoProgresso(s.totalBytes ? Math.round((100 * s.bytesTransferred) / s.totalBytes) : 0),
      () => falha(new Error('Não deu para enviar o arquivo agora (a internet pode ter oscilado). Tente de novo.')), ok);
  });
  return { caminho, nome };
}
