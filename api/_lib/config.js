/**
 * Aba Configurações (como no app antigo, só com o que ainda não tem lugar em outra aba):
 * professores com acesso ao painel, equipe diretiva (só ver) e Canva/link nas TDAs (liberado ou bloqueado em todas).
 * Fica em config/painel. Os professores da variável PROFESSORES da Vercel são fixos: ninguém tranca o dono do app fora.
 */
import { db, erro, configPainel, esquecerConfigPainel, professoresFixos } from './base.js';

function exigirProfessor(eu) {
  if (!eu.professor || eu.equipe) throw erro('Só o professor pode fazer isso.', 403);
}

const EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;

/** Texto livre (vírgula, ponto e vírgula, espaço ou linha) → lista de e-mails sem repetição. */
export function lerEmails(texto, rotulo) {
  const itens = String(texto || '').split(/[,;\s]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);
  const ruins = itens.filter((e) => !EMAIL.test(e));
  if (ruins.length) throw erro(`${rotulo}: "${ruins[0]}" não é um e-mail.`);
  return [...new Set(itens)];
}

async function estado() {
  const c = await configPainel(true);
  return { fixos: professoresFixos(), professores: c.professores, equipe: c.equipe, canvaLiberado: !c.canvaBloqueado };
}

export async function profConfig(eu) {
  exigirProfessor(eu);
  return estado();
}

/** dados = { professores: texto, equipe: texto, canvaLiberado: bool } */
export async function profSalvarConfig(eu, dados) {
  exigirProfessor(eu);
  dados = dados || {};
  const fixos = professoresFixos();
  const professores = lerEmails(dados.professores, 'Professores').filter((e) => !fixos.includes(e));
  const equipe = lerEmails(dados.equipe, 'Equipe diretiva');
  const nasDuas = equipe.find((e) => professores.includes(e) || fixos.includes(e));
  if (nasDuas) throw erro(`${nasDuas} está como professor e como equipe diretiva. Deixe em uma lista só.`);
  if (equipe.includes(eu.email)) throw erro('Você não pode colocar o seu próprio e-mail na equipe diretiva.');
  if (!fixos.includes(eu.email) && !professores.includes(eu.email)) throw erro('Você não pode tirar o seu próprio e-mail da lista de professores.');
  await db().collection('config').doc('painel').set({ professores, equipe, canvaBloqueado: dados.canvaLiberado === false }, { merge: true });
  esquecerConfigPainel();
  return estado();
}

/** Usado pelo painel ao abrir: quem é (professor ou equipe diretiva, só leitura). */
export async function profAcesso(eu) {
  if (!eu.professor) throw erro('Só o professor pode fazer isso.', 403);
  return { email: eu.email, equipe: !!eu.equipe };
}
