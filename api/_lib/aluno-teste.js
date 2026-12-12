/**
 * Aba "Aluno teste" (igual ao app antigo), com duas ferramentas:
 *
 * A) Entrar como Aluno Teste: o professor, com a própria conta, abre o app do aluno como o aluno fictício da série
 *    (aluno.teste.7@teste.invalid, turma "TESTE 7º"). Tudo grava de verdade. O Aluno Teste não está na coleção alunos,
 *    então fica fora de listas, médias, grupos e relatórios; aparece só dentro da TDA/questionário (para corrigir).
 *    Segue qualquer turma da série (o que estiver aberto para alguma turma, está aberto para ele). app.js monta a identidade.
 *
 * B) Link de demonstração (teste.html): só e-mails autorizados (professores, equipe diretiva e a lista extra), enquanto
 *    estiver ligado. Escolhe a série e experimenta tudo (casos em qualquer degrau, inclusive rascunhos, Trilha inteira,
 *    Meu reforço, questionários e TDAs abertos). Questionários/TDAs são conferidos na hora e não gravam; as jogadas
 *    ficam marcadas "demo" (fora de tudo; aparecem em "Quem usou").
 */
import { createHash } from 'node:crypto';
import { db, erro, configPainel, esquecerConfigPainel, professoresFixos, EMAILS_TESTE, buscarAluno } from './base.js';
import { SERIES, SERIE_TODAS } from './regras.js';
import { casosDaLista } from './casos.js';
import { agruparMissoes } from './degraus.js';
import { lerQuestionario, idResposta } from './questionarios.js';
import * as quest from './questionarios.js';
import * as tdas from './tdas.js';
import { idReescrita } from './reescritas.js';
import { bancoReforco } from './reforco.js';
import { CADEADOS_POR_TREINO } from './treinos-rec.js';
import { nomeHabilidade } from './habilidades.js';
import { COM_EMAIL, emLotes } from './turmas.js';
import { apagarAnexosDoTrabalho, apagarAnexosDosEmails } from './anexos.js';
import { lerEmails } from './config.js';

function exigirProfessor(eu) {
  if (!eu.professor || eu.equipe || eu.demo) throw erro('Só o professor pode fazer isso.', 403);
}
function exigirDemo(eu) {
  if (!eu.demo) throw erro('Abra pelo link do modo Aluno teste.', 403);
}

// ---------- A) Aluno Teste ----------

/** "🗑 Apagar o envio (teste)": a TDA volta a pendente (entrega, correção, reescrita, rascunhos e anexos). A recuperação não muda. */
export async function alunoApagarTdaTeste(eu, id) {
  if (!eu.alunoTeste) throw erro('Só o Aluno Teste pode apagar o envio.');
  const { q } = await tdas.lerTda(id);
  const k = idResposta(q.id, eu.email), kr = idResposta(idReescrita(q.id), eu.email);
  await apagarAnexosDoTrabalho(q.id, eu.email);
  await emLotes([
    ...['entregas', 'respostas', 'rascunhos', 'rascunhosIa', 'reescritas'].map((c) => (l) => l.delete(db().collection(c).doc(k))),
    ...['rascunhos', 'rascunhosIa'].map((c) => (l) => l.delete(db().collection(c).doc(kr))),
  ]);
  await quest.recalcularResumosNiveis([eu.email]);
  tdas.esquecerCacheTdas();
  const { esquecerResumoTurmas } = await import('./turmas.js');
  esquecerResumoTurmas();
  return tdas.alunoAbrirTda(eu, id);
}

// ---------- B) Link de demonstração ----------

const codigo = (email) => createHash('md5').update(String(email)).digest('hex').slice(0, 10);
const hojeMes = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit' }).format(new Date()).slice(0, 7);
function embaralhar(lista) {
  const a = lista.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** Treinos do Meu reforço montados no teste para este e-mail (todas as séries), em ordem. */
async function treinosDemo(email) {
  const s = await db().collection('casos').where('reforcoEmail', '==', email).get();
  return s.docs.map((d) => d.data()).filter((c) => c.demo).map((c) => ({ id: c.id, serie: c.serie, dados: JSON.parse(c.dadosJson || '{}') }))
    .sort((a, b) => (a.dados.reforco.numero || 0) - (b.dados.reforco.numero || 0));
}

const situacaoDe = (j) => (!j ? 'nova' : j.status === 'concluido' ? 'concluida' : 'andamento');

/** Tela do link de demonstração para a série escolhida. */
export async function demoEstado(eu) {
  exigirDemo(eu);
  const serie = eu.serie;
  const [todos, js, qs, banco, treinos] = await Promise.all([
    casosDaLista(), db().collection('jogadas').where('email', '==', eu.email).select('casoId', 'numero', 'status', 'pontos').get(),
    db().collection('questionarios').where('status', '==', 'aberto').where('serie', '==', serie).get(), bancoReforco(serie), treinosDemo(eu.email),
  ]);
  // A jogada mais recente de cada caso.
  const ultima = new Map();
  js.docs.map((d) => d.data()).forEach((j) => { const u = ultima.get(j.casoId); if (!u || Number(j.numero) > Number(u.numero)) ultima.set(j.casoId, j); });
  const versoes = (m) => m.versoes.map((c) => {
    const j = ultima.get(c.id);
    return { id: c.id, degrau: Number(c.degrau) || 0, travas: c.travas || 0, rascunho: c.status !== 'aberto', situacao: situacaoDe(j), pontos: j && j.status === 'concluido' ? Number(j.pontos) || 0 : null };
  });
  const daSerie = treinos.filter((t) => t.serie === serie);
  const ultimo = daSerie[daSerie.length - 1];
  const jUlt = ultimo ? ultima.get(ultimo.id) : null;
  const lista = qs.docs.map((d) => quest.doDoc(d.data()));
  return {
    serie, series: SERIES, email: eu.email,
    casos: agruparMissoes(todos.filter((c) => c.serie === serie)).sort((a, b) => a.mes.localeCompare(b.mes) || a.titulo.localeCompare(b.titulo))
      .map((m) => ({ missao: m.missao, titulo: m.titulo, mes: m.mes, numero: m.numero, versoes: versoes(m) })),
    trilha: agruparMissoes(todos.filter((c) => c.serie === SERIE_TODAS)).sort((a, b) => a.ordem - b.ordem)
      .map((m) => ({ missao: m.missao, titulo: m.titulo, ordem: m.ordem, tema: m.tema, versoes: versoes(m) })),
    reforco: {
      disponivel: banco.length >= 2,
      feitos: daSerie.filter((t) => (ultima.get(t.id) || {}).status === 'concluido').length,
      atual: ultimo && (!jUlt || jUlt.status !== 'concluido') ? ultimo.id : null,
    },
    questionarios: lista.filter((q) => q.tipo !== 'tda').map((q) => ({ id: q.id, titulo: q.titulo, tipo: q.tipo, total: q.questoes.length, cor: q.cor || '' })),
    tdas: lista.filter((q) => q.tipo === 'tda').map((q) => ({ id: q.id, titulo: q.titulo, modo: q.tda ? q.tda.modo : 'individual', cor: q.cor || '' })),
  };
}

/** Meu reforço no teste: 4 cadeados curtos sorteados da série (habilidades diferentes primeiro). { id, url } */
export async function demoNovoReforco(eu) {
  exigirDemo(eu);
  const serie = eu.serie;
  const treinos = await treinosDemo(eu.email);
  const daSerie = treinos.filter((t) => t.serie === serie);
  const ultimo = daSerie[daSerie.length - 1];
  const url = (id) => './caso.html?caso=' + encodeURIComponent(id);
  if (ultimo) {
    const j = await db().collection('jogadas').doc(`${ultimo.id}~${eu.email}~1`).get();
    if (!j.exists || j.get('status') !== 'concluido') return { id: ultimo.id, url: url(ultimo.id) };
  }
  const pool = embaralhar(await bancoReforco(serie));
  const escolhidos = [], habs = new Set();
  pool.forEach((x) => { if (escolhidos.length < CADEADOS_POR_TREINO && !habs.has(x.hab)) { habs.add(x.hab); escolhidos.push(x); } });
  pool.forEach((x) => { if (escolhidos.length < CADEADOS_POR_TREINO && !escolhidos.includes(x)) escolhidos.push(x); });
  if (escolhidos.length < 2) throw erro(`Ainda não há exercícios curtos para o ${serie} ano.`);
  const numero = treinos.length + 1;
  const id = `reforco-t${codigo(eu.email)}-${numero}`;
  const lista = [...new Set(escolhidos.map((x) => x.hab))];
  const dados = {
    mes: hojeMes(), saga: 'base', numero: '#T' + numero,
    reforco: { email: eu.email, numero, origens: escolhidos.map((x) => x.origem), habs: lista, teste: true },
    abertura: { personagem: 'max', nome: 'COACH MAX', texto: "Let's [[practice|praticar]]! Today: " + lista.slice(0, 3).map((h) => nomeHabilidade(h).replace(/^Base: /, '')).join(' + ') + '.' },
    evidencias: [], travas: escolhidos.map((x) => JSON.parse(JSON.stringify(x.trava))), final: null,
  };
  try {
    await db().collection('casos').doc(id).create({
      id, serie, mes: dados.mes, titulo: `My Training #${numero} (test)`, status: 'reforco', numero: dados.numero, travas: dados.travas.length,
      missao: id, degrau: 0, ordem: 0, tema: '', reforcoEmail: eu.email, demo: true, dadosJson: JSON.stringify(dados), criadoEm: new Date(), atualizadoEm: new Date(),
    });
  } catch (e) {
    if (e.code !== 6) throw e; // clique duplo
  }
  return { id, url: url(id) };
}

/** Apaga as jogadas e os treinos de teste de um e-mail (ou de todos, sem e-mail). */
async function apagarDemo(email) {
  const base = db().collection('jogadas').where('demo', '==', true);
  const [js, cs] = await Promise.all([(email ? base.where('email', '==', email) : base).get(), db().collection('casos').where('demo', '==', true).get()]);
  await emLotes([
    ...js.docs.map((d) => (l) => l.delete(d.ref)),
    ...cs.docs.filter((d) => !email || d.get('reforcoEmail') === email).map((d) => (l) => l.delete(d.ref)),
  ]);
}

export async function demoRecomecar(eu) {
  exigirDemo(eu);
  await apagarDemo(eu.email);
  return demoEstado(eu);
}

/** Questionários e TDAs no teste: só os abertos da série escolhida (conferidos na hora, nada é gravado). */
async function exigirAberto(eu, id, ehTda) {
  exigirDemo(eu);
  const { q } = await lerQuestionario(id);
  if (q.status !== 'aberto' || q.serie !== eu.serie || (q.tipo === 'tda') !== ehTda) throw erro('Este item não está aberto no momento.');
}
/** Ações da tela do aluno trocadas no modo de demonstração (o resto usa as funções normais, com eu.demo). */
export const ROTA_DEMO = {
  alunoAbrirQuestionario: async (eu, id) => { await exigirAberto(eu, id, false); return quest.alunoAbrirQuestionario(eu, id); },
  alunoResponder: async (eu, id, ...r) => { await exigirAberto(eu, id, false); return quest.alunoResponder(eu, id, ...r); },
  alunoAbrirTda: async (eu, id) => { await exigirAberto(eu, id, true); return tdas.alunoAbrirTda(eu, id); },
  alunoSalvarRascunhoTda: async (eu, id, ...r) => { await exigirAberto(eu, id, true); return tdas.alunoSalvarRascunhoTda(eu, id, ...r); },
  alunoEnviarTda: async (eu, id, ...r) => { await exigirAberto(eu, id, true); return tdas.alunoEnviarTda(eu, id, ...r); },
  alunoNovoReforco: (eu) => demoNovoReforco(eu),
  alunoListarCasos: () => { throw Object.assign(erro('Abra pelo link do modo Aluno teste.', 403), { codigo: 'visitante' }); },
};

// ---------- Painel: aba Aluno teste ----------

export async function profAlunoTeste(eu) {
  exigirProfessor(eu);
  const [c, js] = await Promise.all([configPainel(true), db().collection('jogadas').where('demo', '==', true).select('email', 'status', 'atualizadoEm', 'iniciadoEm').get()]);
  const vis = new Map();
  js.docs.forEach((d) => {
    const j = d.data();
    const v = vis.get(j.email) || { email: j.email, jogadas: 0, concluidas: 0, ultimo: 0 };
    v.jogadas++;
    if (j.status === 'concluido') v.concluidas++;
    const t = (j.atualizadoEm || j.iniciadoEm);
    const ms = t && t.toMillis ? t.toMillis() : 0;
    if (ms > v.ultimo) v.ultimo = ms;
    vis.set(j.email, v);
  });
  return {
    ligado: c.demoLigado, extras: c.demo, professores: [...new Set(professoresFixos().concat(c.professores))], equipe: c.equipe, series: SERIES,
    visitantes: [...vis.values()].sort((a, b) => b.ultimo - a.ultimo),
  };
}

/** dados = { ligado, extras: texto } */
export async function profSalvarAlunoTeste(eu, dados) {
  exigirProfessor(eu);
  dados = dados || {};
  const extras = lerEmails(dados.extras, 'E-mails autorizados');
  for (const e of extras) if (await buscarAluno(e)) throw erro(`${e} é aluno cadastrado: aluno não pode usar o modo Aluno teste (lá o 3º erro revela a resposta).`);
  await db().collection('config').doc('painel').set({ demoLigado: dados.ligado !== false, demo: extras }, { merge: true });
  esquecerConfigPainel();
  return profAlunoTeste(eu);
}

/** "Apagar todos os dados de teste": tudo dos 4 Alunos Teste e todas as jogadas/treinos do link de demonstração. */
export async function profLimparTeste(eu) {
  exigirProfessor(eu);
  await apagarDemo('');
  await apagarAnexosDosEmails(EMAILS_TESTE); // arquivos do Storage antes das listas
  const ops = [];
  for (const col of COM_EMAIL) {
    const s = await db().collection(col).where('email', 'in', EMAILS_TESTE).get();
    s.docs.forEach((d) => ops.push((l) => l.delete(d.ref)));
  }
  for (const campo of ['recEmail', 'reforcoEmail']) {
    const s = await db().collection('casos').where(campo, 'in', EMAILS_TESTE).get();
    s.docs.forEach((d) => ops.push((l) => l.delete(d.ref)));
  }
  const cs = await db().collection('ciclos').get();
  cs.docs.forEach((d) => {
    const ext = d.get('extensoes') || [], rf = d.get('reforcos') || [];
    if (ext.concat(rf).some((x) => EMAILS_TESTE.includes(x.email))) {
      ops.push((l) => l.update(d.ref, { extensoes: ext.filter((x) => !EMAILS_TESTE.includes(x.email)), reforcos: rf.filter((x) => !EMAILS_TESTE.includes(x.email)) }));
    }
  });
  EMAILS_TESTE.forEach((e) => ops.push((l) => l.delete(db().collection('fichasLidas').doc(e))));
  await emLotes(ops);
  await quest.recalcularResumosNiveis(EMAILS_TESTE);
  const { esquecerResumoTurmas } = await import('./turmas.js');
  esquecerResumoTurmas();
  return profAlunoTeste(eu);
}
