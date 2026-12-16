/**
 * Casos e jogadas no Firestore. Mesmas regras do app atual (Casos.gs); muda só onde os dados ficam.
 *
 * Coleções (só o servidor lê e grava; o navegador não acessa o banco direto — ver firestore.rules):
 *   casos/{id}    { id, serie, mes, titulo, status, numero, travas, missao, degrau, ordem, tema, dadosJson, criadoEm, atualizadoEm }
 *                 (missao/degrau: as versões ★/★★/★★★ de um caso têm a mesma missao — ver degraus.js)
 *   jogadas/{id}  { id, casoId, email, numero, status, pontos, total, estadoJson, finalTexto, finalFeedback, iniciadoEm, atualizadoEm, concluidoEm }
 * O JSON do caso e o estado da jogada ficam como texto: o Firestore não aceita listas dentro de listas (ex.: respostas do "montar").
 * Id da jogada: "<caso>~<email>~<número>" — dá para achar o caso sem ler o banco e evita jogadas duplicadas.
 */
import { db, erro, alunosCompactos, umaVez } from './base.js';
import {
  CUSTO_DICA, CUSTO_ERRO, MAX_ERROS, STATUS_CASO, SERIE_TODAS,
  estadoInicial_, corrigirTrava_, casoParaAluno_, visaoJogada_, patente_, avancar_, validarCaso_, somaPontos_,
} from './regras.js';
import { abrirTreinoRec, exigirRecLiberada } from './treinos-rec.js';
import { abrirReforco } from './reforco.js';
import { fichasLidasDe } from './fichas.js';
import { camposMissao, agruparMissoes, degrauDoAluno, versaoPara } from './degraus.js';
import { nivelDoAluno, calcularNiveis } from './questionarios.js';
import { ciclosDaTurma, cicloLibera, atualizarNotasDoAluno, prazoDoAluno, dentroDoPrazo, notaDoCiclo, hojeIso, reforcosDe, missoesDoAluno, atribuirReforcos } from './ciclos.js';
import { perfilDoAluno } from './dificuldades.js';
import { habilidadeDe } from './habilidades.js';
import { CASOS_BASE } from './casos-base.js';

const MSG_FINAL = 'Obrigado! Sua frase foi enviada e o professor vai ler. 😊';

// ---------- Casos (com cópia na memória do servidor por 20 s: cada cadeado não precisa reler o caso) ----------
const MEMORIA = new Map();
const MEMORIA_MS = 20000;
let LISTA_CASOS = null;
const LISTA_CASOS_POR_SERIE = new Map();
const LISTA_CASOS_MS = 60000;
let listaProfCasosCache = null;
const CACHE_PROF_MS = 300000;
export const esquecerCacheProfCasos = () => { listaProfCasosCache = null; };

function casoDoDoc(d) {
  let dados = {};
  try { dados = JSON.parse(d.dadosJson || '{}'); } catch (e) { /* caso corrompido: fica sem travas */ }
  return { id: String(d.id), serie: String(d.serie), mes: String(dados.mes || d.mes), titulo: String(d.titulo), status: String(d.status || 'rascunho'), dados };
}

async function lerCaso(id) {
  id = String(id || '');
  const m = MEMORIA.get(id);
  if (m && m.ate > Date.now()) return m.caso;
  if (!/^[\w-]+$/.test(id)) throw erro('Caso não encontrado.');
  const s = await db().collection('casos').doc(id).get();
  if (!s.exists) throw erro('Caso não encontrado.');
  const caso = casoDoDoc(s.data());
  MEMORIA.set(id, { caso, ate: Date.now() + MEMORIA_MS });
  return caso;
}

// ---------- Jogadas ----------
const idJogada = (casoId, email, numero) => casoId + '~' + email + '~' + numero;

function jogadaDoDoc(d) {
  return {
    id: d.id, casoId: d.casoId, email: d.email, numero: Number(d.numero) || 1, status: d.status,
    pontos: Number(d.pontos) || 0, total: Number(d.total) || 100, estado: JSON.parse(d.estadoJson || 'null'),
    final_texto: d.finalTexto || '', final_feedback: d.finalFeedback || '',
  };
}

function camposJogada(j) {
  return {
    status: j.status, pontos: j.pontos, estadoJson: JSON.stringify(j.estado), finalTexto: j.final_texto || '',
    finalFeedback: j.final_feedback || '', atualizadoEm: new Date(), concluidoEm: j.concluido_em || null,
  };
}

async function criarJogada(caso, eu, numero) {
  if (!(caso.dados.travas || []).length) throw erro('Este caso ainda não tem cadeados.');
  const id = idJogada(caso.id, eu.email, numero);
  const ref = db().collection('jogadas').doc(id);
  const agora = new Date();
  const doc = {
    id, casoId: caso.id, email: eu.email, numero, status: 'andamento', pontos: 0, total: 100,
    estadoJson: JSON.stringify(estadoInicial_(caso)), finalTexto: '', finalFeedback: '',
    professor: !!eu.professor, iniciadoEm: agora, atualizadoEm: agora, concluidoEm: null,
    ...(eu.demo ? { demo: true } : {}), // link de demonstração: fora de tudo; aparece em "Quem usou"
  };
  try { await ref.create(doc); return jogadaDoDoc(doc); } catch (e) {
    if (e.code !== 6) throw e; // 6 = já existe (dois cliques ao mesmo tempo): usa a que foi criada
    return jogadaDoDoc((await ref.get()).data());
  }
}

/** Lê a jogada dentro de uma transação, confere o dono e o caso. */
async function minhaJogada(tx, eu, jogadaId) {
  jogadaId = String(jogadaId || '');
  const partes = jogadaId.split('~');
  if (partes.length !== 3 || partes[1] !== eu.email) throw erro('Esta jogada não é sua.');
  const ref = db().collection('jogadas').doc(jogadaId);
  const [s, caso] = await Promise.all([tx.get(ref), lerCaso(partes[0])]);
  if (!s.exists) throw erro('Jogada não encontrada. Recarregue a página.');
  // Treino da recuperação: só enquanto o professor deixa liberado (na aula).
  if (caso.dados.recuperacao && !eu.professor) await exigirRecLiberada(caso.dados.recuperacao.questionario_id, eu.email);
  return { ref, j: jogadaDoDoc(s.data()), caso };
}

const jogadasDoAluno = async (email) => (await db().collection('jogadas').where('email', '==', email).get()).docs.map((d) => d.data());

/** Casos montados para um aluno (treinos da recuperação e do Meu reforço): fora das listas. */
const TREINOS = ['rec', 'reforco'];
const CAMPOS_LISTA = ['id', 'serie', 'mes', 'titulo', 'status', 'numero', 'travas', 'missao', 'degrau', 'ordem', 'tema'];

/** Casos para as listas (sem o JSON). Casos importados antes dos degraus ganham missao/degrau na 1ª leitura. */
async function casosDeDocsDaLista(docs) {
  const faltam = docs.filter((d) => d.get('missao') === undefined);
  const extra = {};
  for (let i = 0; i < faltam.length; i += 300) {
    const cheios = await db().getAll(...faltam.slice(i, i + 300).map((d) => d.ref));
    const lote = db().batch();
    cheios.forEach((s) => { const c = casoDoDoc(s.data()); extra[s.id] = camposMissao(c.dados, c.id); lote.update(s.ref, extra[s.id]); });
    await lote.commit();
  }
  return docs.map((d) => ({ ...d.data(), ...(extra[d.id] || {}) })).filter((c) => !TREINOS.includes(c.status));
}

function invalidarListaCasos() {
  LISTA_CASOS = null;
  LISTA_CASOS_POR_SERIE.clear();
}

/** Casos para as telas que realmente precisam da lista completa. */
export async function casosDaLista() {
  if (LISTA_CASOS && LISTA_CASOS.ate > Date.now()) return LISTA_CASOS.casos;
  return umaVez('casos-lista', async () => {
    const docs = (await db().collection('casos').select(...CAMPOS_LISTA).get()).docs;
    const casos = await casosDeDocsDaLista(docs);
    LISTA_CASOS = { casos, ate: Date.now() + LISTA_CASOS_MS };
    return casos;
  });
}

/** Lista da série do aluno e da Trilha Base; inclui casos antigos que ele já jogou para calcular o degrau. */
export async function casosDaListaDoAluno(serie, jogadas) {
  const jogadasPromise = Promise.resolve(jogadas);
  if (!serie) return casosDaLista();
  if (LISTA_CASOS && LISTA_CASOS.ate > Date.now()) return LISTA_CASOS.casos;

  let casos = LISTA_CASOS_POR_SERIE.get(serie);
  if (!casos || casos.ate <= Date.now()) {
    casos = await umaVez('casos-serie-' + serie, async () => {
      const col = db().collection('casos');
      const series = [...new Set([serie, SERIE_TODAS])];
      const q = series.length === 1 ? col.where('serie', '==', series[0]) : col.where('serie', 'in', series);
      const docs = (await q.select(...CAMPOS_LISTA).get()).docs;
      const novo = { casos: await casosDeDocsDaLista(docs), ate: Date.now() + LISTA_CASOS_MS };
      LISTA_CASOS_POR_SERIE.set(serie, novo);
      return novo;
    });
  }

  const [lista, minhas] = await Promise.all([Promise.resolve(casos.casos), jogadasPromise]);
  const ids = new Set(lista.map((c) => c.id));
  const antigas = [...new Set(minhas.map((j) => j.casoId).filter((id) => id && !ids.has(id)))];
  const historico = [];
  for (let i = 0; i < antigas.length; i += 300) {
    const docs = (await db().getAll(...antigas.slice(i, i + 300).map((id) => db().collection('casos').doc(id))))
      .filter((d) => d.exists && !TREINOS.includes(d.get('status')));
    const casosAntigos = await casosDeDocsDaLista(docs);
    casosAntigos.forEach((c) => { if (!ids.has(c.id)) { ids.add(c.id); historico.push(c); } });
  }
  return lista.concat(historico);
}

/** Degrau atual do aluno e as 1ªs jogadas dele por caso. */
async function degrauEPrimeiras(email, casos, jogadas) {
  const comDegrau = new Set(casos.filter((c) => Number(c.degrau)).map((c) => c.id));
  const primeiras = new Map(jogadas.filter((j) => Number(j.numero) === 1).map((j) => [j.casoId, j]));
  return { degrau: degrauDoAluno(await nivelDoAluno(email), jogadas, comDegrau), primeiras };
}

/**
 * Trilha Base do aluno (igual ao app atual): uma linha por missão aberta (série "todas"), em ordem, na versão do degrau dele;
 * cada missão libera a seguinte (bloqueada = a anterior ainda não foi concluída). null = não há Trilha aberta.
 */
export function trilhaDoAluno(todos, primeiras, degrau) {
  const base = agruparMissoes(todos.filter((c) => c.serie === SERIE_TODAS && c.status === 'aberto')).sort((a, b) => a.ordem - b.ordem);
  if (!base.length) return null;
  let anteriorFeita = true;
  const missoes = base.map((m) => {
    const v = versaoPara(m.versoes, primeiras, degrau);
    const situacao = v.jogada ? v.jogada.status : '';
    const it = {
      id: v.caso.id, missao: m.missao, ordem: m.ordem, tema: m.tema, titulo: m.titulo, numero: v.caso.numero || '', degrau: Number(v.caso.degrau) || 0,
      travas: v.caso.travas || 0, situacao, pontos: situacao === 'concluido' ? Number(v.jogada.pontos) || 0 : 0, bloqueada: !anteriorFeita,
    };
    anteriorFeita = !it.bloqueada && situacao === 'concluido';
    return it;
  });
  return { degrau, missoes, feitas: missoes.filter((m) => m.situacao === 'concluido').length, total: missoes.length };
}

// ---------- Ações do aluno ----------

/** O aluno vê os casos da série da turma dele e os de "todas" (Trilha Base). O professor vê tudo. */
const daMinhaSerie = (eu, serie) => eu.professor || serie === SERIE_TODAS || serie === eu.serie;

/**
 * Lista do aluno: uma linha por missão, na versão do degrau dele (ou a que ele já começou), só com versões abertas.
 * O professor vê todas as versões, uma por linha.
 */
export async function alunoListarCasos(eu) {
  if (eu.equipe) return { equipe: true, professor: true, email: eu.email, casos: [], ciclos: [] }; // a página manda ao painel
  const minhasPromise = jogadasDoAluno(eu.email);
  const todosPromise = eu.professor ? casosDaLista() : casosDaListaDoAluno(eu.serie, minhasPromise);
  const [todos, minhas] = await Promise.all([todosPromise, minhasPromise]);
  const daSerie = todos.filter((c) => daMinhaSerie(eu, c.serie) && (eu.professor || c.status === 'aberto'));
  const item = (c, j, jogadas) => ({
    id: c.id, missao: c.missao || c.id, serie: c.serie, mes: c.mes, titulo: c.titulo, status: c.status, numero: c.numero || '', travas: c.travas || 0,
    degrau: Number(c.degrau) || 0, situacao: j ? j.status : '', pontos: j ? Number(j.pontos) || 0 : 0, jogadas,
  });
  const ordem = (a, b) => a.serie.localeCompare(b.serie) || b.mes.localeCompare(a.mes) || a.titulo.localeCompare(b.titulo) || a.degrau - b.degrau;
  const base = { professor: eu.professor, email: eu.email, nome: eu.nome || '', turma: eu.turma || '' };
  if (eu.professor) {
    return { ...base, degrau: null, ciclos: [], casos: daSerie.map((c) => {
      const m = minhas.filter((j) => j.casoId === c.id).sort((a, b) => a.numero - b.numero);
      return item(c, m[0], m.length);
    }).sort(ordem) };
  }
  const [{ degrau, primeiras }, abertos] = await Promise.all([degrauEPrimeiras(eu.email, todos, minhas), ciclosDaTurma(eu.turma, true)]);
  const contar = (id) => minhas.filter((j) => j.casoId === id).length;
  // Ciclos abertos da turma: os casos aparecem mesmo em Rascunho e valem nota.
  const todasDaSerie = new Map(agruparMissoes(todos.filter((c) => daMinhaSerie(eu, c.serie))).map((m) => [m.missao, m]));
  // Reforço no ciclo: na 1ª vez, escolhe os casos de reforço do aluno (pelas habilidades mais fracas).
  let perfil = null;
  for (const ci of abertos) {
    if (ci.reforco > 0 && !reforcosDe(ci, eu.email)) {
      perfil = perfil || await perfilDoAluno(eu.email, eu.serie);
      const feitas = new Set([...primeiras.values()].filter((j) => j.status === 'concluido').map((j) => j.casoId));
      ci.reforcos = ci.reforcos.concat([{ email: eu.email, missoes: await atribuirReforcos(ci, eu.email, perfil, feitas) }]);
    }
  }
  const ciclos = abertos.sort((a, b) => a.prazo.localeCompare(b.prazo)).map((ci) => {
    const prazo = prazoDoAluno(ci, eu.email);
    const reforcos = reforcosDe(ci, eu.email) || [];
    const itens = missoesDoAluno(ci, eu.email).filter((k) => todasDaSerie.has(k)).map((k) => {
      const v = versaoPara(todasDaSerie.get(k).versoes, primeiras, degrau);
      const it = item(v.caso, v.jogada, contar(v.caso.id));
      it.reforco = reforcos.includes(k);
      it.noPrazo = !!(v.jogada && v.jogada.status === 'concluido' && dentroDoPrazo(v.jogada.concluidoEm, prazo));
      return it;
    });
    return { id: ci.id, titulo: ci.titulo, prazo, vencido: hojeIso() > prazo, missoes: itens, nota: notaDoCiclo(itens) };
  });
  const noCiclo = new Set(ciclos.flatMap((ci) => ci.missoes.map((m) => m.missao)));
  // A Trilha Base aparece no bloco dela (em sequência), fora dos casos para treinar.
  return { ...base, degrau, ciclos, trilha: trilhaDoAluno(todos, primeiras, degrau), casos: agruparMissoes(daSerie.filter((c) => c.serie !== SERIE_TODAS)).filter((m) => !noCiclo.has(m.missao)).map((m) => {
    const v = versaoPara(m.versoes, primeiras, degrau);
    return item(v.caso, v.jogada, contar(v.caso.id));
  }).sort(ordem) };
}

/** Para o aluno: se o caso é uma versão de missão, abre a que ele já começou ou a do degrau dele. */
async function versaoDoAluno(eu, caso, todas, peloCiclo) {
  if (!caso.dados.missao) return caso;
  const versoes = (await db().collection('casos').where('missao', '==', String(caso.dados.missao)).select(...CAMPOS_LISTA).get())
    .docs.map((d) => d.data()).filter((c) => (peloCiclo ? !TREINOS.includes(c.status) : c.status === 'aberto') || c.id === caso.id);
  if (versoes.length < 2) return caso;
  const todos = await casosDaLista();
  const { degrau, primeiras } = await degrauEPrimeiras(eu.email, todos, todas);
  const v = versaoPara(versoes, primeiras, degrau);
  return v.caso.id === caso.id ? caso : lerCaso(v.caso.id);
}

export async function alunoAbrirCaso(eu, id) {
  let [caso, todas] = await Promise.all([lerCaso(id), jogadasDoAluno(eu.email)]);
  if (eu.demo && (caso.dados.recuperacao || (caso.dados.reforco && caso.dados.reforco.email !== eu.email))) throw erro('Este caso não está disponível no modo Aluno teste.');
  const lidas = !eu.professor && (caso.dados.recuperacao || caso.dados.reforco) ? await fichasLidasDe(eu.email) : [];
  const rec = caso.dados.recuperacao ? await abrirTreinoRec(caso, eu, lidas) : caso.dados.reforco ? await abrirReforco(caso, eu, lidas) : null;
  const peloCiclo = !rec && !eu.professor && daMinhaSerie(eu, caso.serie) && await cicloLibera(eu, caso.dados.missao || caso.id);
  if (!rec && !eu.professor && !peloCiclo && (caso.status !== 'aberto' || !daMinhaSerie(eu, caso.serie))) throw erro('Este caso não está disponível agora.');
  if (!rec && !eu.professor) caso = await versaoDoAluno(eu, caso, todas, peloCiclo);
  // Trilha Base: as missões abrem em sequência; o jogo mostra a barra "ACADEMY".
  let trilha = null;
  if (!rec && !eu.professor && caso.serie === SERIE_TODAS) {
    const todos = await casosDaLista();
    const { degrau, primeiras } = await degrauEPrimeiras(eu.email, todos, todas);
    const t = trilhaDoAluno(todos, primeiras, degrau);
    const it = t && t.missoes.find((m) => m.missao === (caso.dados.missao || caso.id));
    if (it && it.bloqueada) throw erro('Termine a missão anterior primeiro.');
    if (t) trilha = { degrau: t.degrau, feitas: t.feitas, total: t.total };
  }
  const minhas = todas.filter((j) => j.casoId === caso.id).sort((a, b) => b.numero - a.numero);
  const j = minhas[0] ? jogadaDoDoc(minhas[0]) : await criarJogada(caso, eu, 1);
  const concluidos = todas.filter((x) => Number(x.numero) === 1 && x.status === 'concluido').length;
  return {
    caso: casoParaAluno_(caso), jogada: visaoJogada_(caso, j), professor: eu.professor, teste: !!eu.demo,
    patente: patente_(caso.serie === SERIE_TODAS ? eu.serie || '6º' : caso.serie, concluidos),
    trilha, ciclo: null, estudo: rec ? rec.estudo : null, recuperacao: rec ? rec.recuperacao || null : null, appUrl: rec && !eu.professor ? rec.appUrl || null : null,
  };
}

/** Confere um cadeado. Resposta incompleta não custa pontos. Mesmo pedido repetido (queda de conexão) não cobra duas vezes. */
export async function alunoVerificar(eu, jogadaId, indice, respostas, pedido) {
  let concluiu = null;
  const res = await db().runTransaction(async (tx) => {
    concluiu = null;
    const { ref, j, caso } = await minhaJogada(tx, eu, jogadaId);
    indice = Number(indice);
    pedido = pedido ? String(pedido).slice(0, 40) : '';
    const ultimo = j.estado.ultimoPedido;
    if (pedido && ultimo && ultimo.id === pedido) return { resultado: ultimo.resultado, msg: ultimo.msg || '', jogada: visaoJogada_(caso, j) };
    // Clique repetido num cadeado que já abriu: mostra o resultado, sem erro.
    const jaAberta = j.estado.travas[indice];
    if (indice < j.estado.atual && jaAberta && jaAberta.aberta) {
      return { resultado: jaAberta.revelada ? 'revelado' : 'certo', msg: '', jogada: visaoJogada_(caso, j) };
    }
    if (j.status !== 'andamento') throw erro('Esta jogada já terminou.');
    if (indice !== j.estado.atual) throw erro('Este cadeado não é o atual. Recarregue a página.');
    const t = j.estado.travas[indice];
    const r = corrigirTrava_(caso.dados.travas[indice], respostas);
    if (!r.completo) return { resultado: 'incompleto', msg: r.msg, jogada: visaoJogada_(caso, j) };
    let resultado;
    if (r.certo) {
      t.aberta = true;
      resultado = 'certo';
    } else {
      t.erros++;
      t.pontos = Math.max(0, t.pontos - CUSTO_ERRO);
      if (t.tentativas.length < 10) t.tentativas.push(respostas);
      if (t.erros >= MAX_ERROS) { t.pontos = 0; t.aberta = true; t.revelada = true; resultado = 'revelado'; } else resultado = 'errado';
    }
    if (t.aberta) avancar_(j);
    if (j.status === 'concluido' && j.numero === 1 && !caso.dados.recuperacao) concluiu = caso;
    if (pedido) j.estado.ultimoPedido = { id: pedido, resultado, msg: r.msg || '' };
    tx.update(ref, camposJogada(j));
    return { resultado, msg: r.msg || '', jogada: visaoJogada_(caso, j) };
  });
  // 1ª jogada concluída: atualiza a nota dos ciclos abertos da turma (se falhar, é refeita no fechamento do ciclo).
  if (concluiu && !eu.professor) {
    esquecerCacheProfCasos();
    try { await atualizarNotasDoAluno(eu, concluiu.dados.missao || concluiu.id); } catch (e) { console.error('nota do ciclo', e); }
  }
  return res;
}

export async function alunoDica(eu, jogadaId, indice) {
  return db().runTransaction(async (tx) => {
    const { ref, j, caso } = await minhaJogada(tx, eu, jogadaId);
    indice = Number(indice);
    if (j.status !== 'andamento' || indice !== j.estado.atual) throw erro('Recarregue a página.');
    const t = j.estado.travas[indice];
    const total = (caso.dados.travas[indice].dicas || []).length;
    if (t.dicas < total) {
      t.dicas++;
      t.pontos = Math.max(0, t.pontos - CUSTO_DICA);
      tx.update(ref, camposJogada(j));
    }
    return { jogada: visaoJogada_(caso, j) };
  });
}

/** Frase final (bônus, sem nota). O comentário da IA fica para uma etapa seguinte. */
export async function alunoEnviarFinal(eu, jogadaId, texto) {
  texto = String(texto || '').trim().slice(0, 400);
  if (texto.split(/\s+/).length < 3) throw erro('Escreva uma frase um pouco maior (pelo menos 3 palavras).');
  return db().runTransaction(async (tx) => {
    const { ref, j, caso } = await minhaJogada(tx, eu, jogadaId);
    if (j.status !== 'concluido') throw erro('Termine os cadeados primeiro.');
    j.final_texto = texto;
    j.final_feedback = MSG_FINAL;
    tx.update(ref, { finalTexto: texto, finalFeedback: MSG_FINAL, atualizadoEm: new Date() });
    return { jogada: visaoJogada_(caso, j) };
  });
}

/** Começa de novo. Para o aluno, só depois de concluir; a partir da 2ª jogada é treino (não vale nota). */
export async function alunoNovaJogada(eu, id) {
  const [caso, todas] = await Promise.all([lerCaso(id), jogadasDoAluno(eu.email)]);
  if (caso.dados.recuperacao && !eu.professor) throw erro('Na recuperação, a 2ª tentativa é montada sozinha: toque em "NEXT".');
  if (caso.dados.reforco && !eu.professor) throw erro('No Meu reforço, toque em "NEW TRAINING" para um treino novo.');
  if (!eu.professor && (!daMinhaSerie(eu, caso.serie) || (caso.status !== 'aberto' && !await cicloLibera(eu, caso.dados.missao || caso.id)))) throw erro('Este caso não está disponível agora.');
  const minhas = todas.filter((j) => j.casoId === caso.id);
  if (!eu.professor && minhas.some((j) => j.status === 'andamento')) throw erro('Termine a jogada atual primeiro.');
  const numero = minhas.reduce((m, j) => Math.max(m, Number(j.numero) || 0), 0) + 1;
  return { jogada: visaoJogada_(caso, await criarJogada(caso, eu, numero)) };
}

// ---------- Professor ----------

function exigirProfessor(eu) { if (!eu.professor) throw erro('Só o professor pode fazer isso.', 403); }

export async function profListarCasos(eu) {
  exigirProfessor(eu);
  if (String(process.env.GCLOUD_PROJECT || '') !== 'demo-english-app' && listaProfCasosCache && listaProfCasosCache.ate > Date.now()) return listaProfCasosCache.v;
  const [casos, jogadas] = await Promise.all([
    casosDaLista(),
    db().collection('jogadas').where('numero', '==', 1).select('casoId', 'status', 'professor').get(),
  ]);
  const js = jogadas.docs.map((d) => d.data()).filter((j) => !j.professor);
  const v = casos.map((c) => ({
    id: c.id, serie: c.serie, mes: c.mes, titulo: c.titulo, status: c.status, numero: c.numero || '', travas: c.travas || 0,
    missao: c.missao || c.id, degrau: Number(c.degrau) || 0, ordem: Number(c.ordem) || 0, tema: c.tema || '',
    jogaram: js.filter((j) => j.casoId === c.id).length,
    concluiram: js.filter((j) => j.casoId === c.id && j.status === 'concluido').length,
  })).sort((a, b) => a.serie.localeCompare(b.serie) || b.mes.localeCompare(a.mes) || a.titulo.localeCompare(b.titulo) || a.degrau - b.degrau);
  if (String(process.env.GCLOUD_PROJECT || '') !== 'demo-english-app') listaProfCasosCache = { v, ate: Date.now() + CACHE_PROF_MS };
  return v;
}

/** Importa um ou mais casos (JSON, mesmo formato do app atual). Caso com o mesmo id é substituído, mantendo a situação. */
export async function profImportarCasos(eu, texto) {
  exigirProfessor(eu);
  let dados;
  try { dados = typeof texto === 'string' ? JSON.parse(texto) : texto; } catch (e) { throw erro('JSON inválido: ' + e.message); }
  const lista = Array.isArray(dados) ? dados : (dados && Array.isArray(dados.casos) ? dados.casos : [dados]);
  if (!lista.length) throw erro('Nenhum caso no JSON.');
  let validos;
  try { validos = lista.map((c, i) => validarCaso_(c, i + 1)); } catch (e) { throw erro(e.message); }
  const col = db().collection('casos');
  const existentes = await db().getAll(...validos.map((c) => col.doc(String(c.id))));
  const lote = db().batch();
  const agora = new Date();
  validos.forEach((c, i) => {
    const atual = existentes[i].exists ? existentes[i].data() : null;
    lote.set(col.doc(String(c.id)), {
      id: String(c.id), serie: c.serie, mes: c.mes, titulo: c.titulo, status: atual ? atual.status : 'rascunho',
      numero: c.numero || '', travas: c.travas.length, ...camposMissao(c, c.id), dadosJson: JSON.stringify(c),
      criadoEm: atual ? atual.criadoEm : agora, atualizadoEm: agora,
    });
    MEMORIA.delete(String(c.id));
  });
  await lote.commit();
  invalidarListaCasos();
  esquecerCacheProfCasos();
  return { importados: validos.length, casos: await profListarCasos(eu) };
}

export async function profStatusCaso(eu, id, status) {
  exigirProfessor(eu);
  if (STATUS_CASO.indexOf(status) === -1) throw erro('Situação inválida.');
  const ref = db().collection('casos').doc(String(id));
  if (!(await ref.get()).exists) throw erro('Caso não encontrado.');
  await ref.update({ status, atualizadoEm: new Date() });
  MEMORIA.delete(String(id));
  invalidarListaCasos();
  esquecerCacheProfCasos();
  return profListarCasos(eu);
}

export async function profExcluirCaso(eu, id) {
  exigirProfessor(eu);
  await db().collection('casos').doc(String(id)).delete();
  MEMORIA.delete(String(id));
  invalidarListaCasos();
  esquecerCacheProfCasos();
  return profListarCasos(eu);
}

/** Carrega (ou atualiza) as 9 missões da Trilha Base. Novas ficam em Rascunho; as que já existiam mantêm a situação. */
export async function profCarregarTrilhaBase(eu) {
  return profImportarCasos(eu, JSON.stringify(CASOS_BASE));
}

/** Abre ou fecha a Trilha Base inteira (todas as missões e degraus). */
export async function profStatusTrilha(eu, status) {
  exigirProfessor(eu);
  if (STATUS_CASO.indexOf(status) === -1) throw erro('Situação inválida.');
  const base = (await casosDaLista()).filter((c) => c.serie === SERIE_TODAS);
  if (!base.length) throw erro('A trilha ainda não foi carregada. Clique em "Carregar Trilha Base".');
  const lote = db().batch();
  base.forEach((c) => { lote.update(db().collection('casos').doc(c.id), { status, atualizadoEm: new Date() }); MEMORIA.delete(c.id); });
  await lote.commit();
  invalidarListaCasos();
  esquecerCacheProfCasos();
  return profListarCasos(eu);
}

/** Abre ou fecha todas as versões (degraus) de uma missão. */
export async function profStatusMissao(eu, missao, status) {
  exigirProfessor(eu);
  if (STATUS_CASO.indexOf(status) === -1) throw erro('Situação inválida.');
  const versoes = (await casosDaLista()).filter((c) => (c.missao || c.id) === String(missao));
  if (!versoes.length) throw erro('Caso não encontrado. Recarregue a página.');
  const lote = db().batch();
  versoes.forEach((c) => { lote.update(db().collection('casos').doc(c.id), { status, atualizadoEm: new Date() }); MEMORIA.delete(c.id); });
  await lote.commit();
  invalidarListaCasos();
  esquecerCacheProfCasos();
  return profListarCasos(eu);
}

/** Exclui todas as versões de uma missão (as jogadas dos alunos continuam guardadas). */
export async function profExcluirMissao(eu, missao) {
  exigirProfessor(eu);
  const versoes = (await casosDaLista()).filter((c) => (c.missao || c.id) === String(missao));
  const lote = db().batch();
  versoes.forEach((c) => { lote.delete(db().collection('casos').doc(c.id)); MEMORIA.delete(c.id); });
  await lote.commit();
  invalidarListaCasos();
  esquecerCacheProfCasos();
  return profListarCasos(eu);
}

// ---------- Resultados de um caso numa turma ----------

const media1 = (l) => (l.length ? Math.round((l.reduce((s, x) => s + x, 0) / l.length) * 10) / 10 : null);
const quando = (t) => (t && t.toDate ? t.toDate().toISOString() : t ? new Date(t).toISOString() : '');

/** Versões da missão do caso (com o JSON), em ordem de degrau. Caso sem missão: só ele. */
async function versoesDaMissao(caso) {
  if (!caso.dados.missao) return [caso];
  const s = await db().collection('casos').where('missao', '==', String(caso.dados.missao)).get();
  const vs = s.docs.map((d) => casoDoDoc(d.data())).filter((c) => !c.dados.recuperacao);
  if (!vs.some((c) => c.id === caso.id)) vs.push(caso);
  return vs.sort((a, b) => (Number(a.dados.degrau) || 0) - (Number(b.dados.degrau) || 0));
}

/** Nome da habilidade do 1º rótulo do cadeado (ou o foco, se não estiver no catálogo). */
export function habilidadeDaTrava(serie, trava) {
  const e = (trava.etiquetas || [])[0];
  const h = e ? habilidadeDe(serie, e.foco, e.codigo) : null;
  return h ? h.nome.replace(/^Base: /, '') : (e ? e.foco : '');
}

/** Estatística de cada cadeado de uma versão. */
function cadeadosDa(caso, estados, serie) {
  const cadeados = (caso.dados.travas || []).map((t, i) => {
    const est = estados.map((e) => e.travas[i]).filter((x) => x && (x.aberta || x.erros || x.dicas));
    const abertas = est.filter((x) => x.aberta);
    return {
      n: i + 1, titulo: t.titulo || '', tipo: t.tipo || '', etiquetas: (t.etiquetas || []).map((e) => e.codigo + ' · ' + e.foco), habilidade: habilidadeDaTrava(serie, t),
      chegaram: est.length, abertas: abertas.length,
      acerto: media1(abertas.map((x) => (x.valor ? (x.pontos / x.valor) * 100 : 0))),
      erros: est.reduce((s, x) => s + x.erros, 0), dicas: est.reduce((s, x) => s + x.dicas, 0),
      revelados: est.filter((x) => x.revelada).length, retomar: false,
    };
  });
  // Para retomar em aula: os 2 cadeados com menor acerto (abaixo de 70%), como no relatório do app atual.
  cadeados.filter((t) => t.acerto !== null && t.acerto < 70)
    .sort((a, b) => a.acerto - b.acerto || b.revelados - a.revelados).slice(0, 2)
    .forEach((t) => { t.retomar = true; });
  return cadeados;
}

/**
 * Resultados de um caso (todas as versões ★/★★/★★★ da missão) numa turma. Vale a 1ª jogada de cada aluno; as outras são treino.
 * Cada aluno traz o degrau que jogou e o degrau atual dele.
 */
export async function profResultadosCaso(eu, id, turma) {
  exigirProfessor(eu);
  const caso = await lerCaso(id);
  const [versoes, todosAlunos, todosCasos] = await Promise.all([
    versoesDaMissao(caso), alunosCompactos(), casosDaLista(),
  ]);
  const niveis = await calcularNiveis(todosAlunos);
  const ids = versoes.map((v) => v.id);
  const porId = new Map(versoes.map((v) => [v.id, v]));
  const todos = todosAlunos;
  const turmas = [...new Set(todos.filter((a) => caso.serie === SERIE_TODAS || a.serie === caso.serie).map((a) => a.turma))].sort();
  turma = turmas.includes(turma) ? turma : (turmas[0] || '');
  const alunos = todos.filter((a) => a.turma === turma).sort((a, b) => a.nome.localeCompare(b.nome));
  const emails = new Set(alunos.map((a) => a.email));
  const [jogadasSnap, primeirasSnap] = await Promise.all([
    db().collection('jogadas').where('casoId', 'in', ids).get(),
    db().collection('jogadas').where('numero', '==', 1).select('casoId', 'email', 'numero', 'status', 'pontos', 'concluidoEm').get(),
  ]);
  const jogadas = jogadasSnap.docs.map((d) => d.data());
  const comDegrau = new Set(todosCasos.filter((c) => Number(c.degrau)).map((c) => c.id));
  const primeirasPorAluno = {};
  primeirasSnap.docs.forEach((d) => { const j = d.data(); if (emails.has(j.email)) (primeirasPorAluno[j.email] = primeirasPorAluno[j.email] || []).push(j); });
  const temDegrau = versoes.some((v) => Number(v.dados.degrau));
  // Missão da Trilha Base: quantas missões da trilha cada aluno já concluiu (contando a trilha inteira, aberta ou não).
  const trilhaToda = caso.serie === SERIE_TODAS ? todosCasos.filter((c) => c.serie === SERIE_TODAS).map((c) => ({ ...c, status: 'aberto' })) : null;

  const estados = new Map(ids.map((x) => [x, []]));
  const linhas = alunos.map((a) => {
    const js = jogadas.filter((j) => j.email === a.email);
    const v = js.find((j) => Number(j.numero) === 1);
    const linha = {
      email: a.email, nome: a.nome, situacao: 'nao', pontos: null, erros: 0, dicas: 0, revelados: 0, travas: [],
      treinos: js.filter((j) => Number(j.numero) > 1).length, final_texto: '', concluido_em: '',
      degrau: null, degrauAtual: temDegrau ? degrauDoAluno((niveis.niveis[a.email] || {}).nivel || '', primeirasPorAluno[a.email] || [], comDegrau) : null,
    };
    if (trilhaToda) {
      const t = trilhaDoAluno(trilhaToda, new Map((primeirasPorAluno[a.email] || []).map((j) => [j.casoId, j])), linha.degrauAtual || 1);
      linha.trilha = t ? t.feitas : 0;
    }
    if (!v) return linha;
    let estado;
    try { estado = JSON.parse(v.estadoJson); } catch (e) { return linha; }
    estados.get(v.casoId).push(estado);
    linha.degrau = Number(porId.get(v.casoId).dados.degrau) || 0;
    linha.situacao = v.status === 'concluido' ? 'concluido' : 'andamento';
    linha.pontos = v.status === 'concluido' ? Number(v.pontos) || 0 : somaPontos_(estado);
    linha.erros = estado.travas.reduce((s, t) => s + t.erros, 0);
    linha.dicas = estado.travas.reduce((s, t) => s + t.dicas, 0);
    linha.revelados = estado.travas.filter((t) => t.revelada).length;
    linha.travas = estado.travas.map((t) => ({ pontos: t.pontos, valor: t.valor, aberta: t.aberta, revelada: t.revelada, dicas: t.dicas, erros: t.erros }));
    linha.final_texto = v.finalTexto || '';
    linha.concluido_em = v.status === 'concluido' ? quando(v.concluidoEm) : '';
    return linha;
  });

  const porVersao = versoes.map((v) => ({
    id: v.id, degrau: Number(v.dados.degrau) || 0, travas: (v.dados.travas || []).length, status: v.status,
    jogaram: estados.get(v.id).length, cadeados: cadeadosDa(v, estados.get(v.id), caso.serie === SERIE_TODAS ? (alunos[0] || {}).serie || '' : caso.serie),
  }));
  const concl = linhas.filter((l) => l.situacao === 'concluido');
  return {
    caso: { id: caso.id, titulo: caso.titulo, serie: caso.serie, mes: caso.mes, status: caso.status, missao: caso.dados.missao || '' },
    turma, turmas, temDegrau, trilhaTotal: trilhaToda ? new Set(trilhaToda.map((c) => c.missao || c.id)).size : null,
    resumo: {
      alunos: linhas.length, jogaram: linhas.filter((l) => l.situacao !== 'nao').length, concluiram: concl.length,
      media: media1(concl.map((l) => l.pontos)), erros: media1(concl.map((l) => l.erros)), dicas: media1(concl.map((l) => l.dicas)),
    },
    linhas, versoes: porVersao, cadeados: porVersao.length === 1 ? porVersao[0].cadeados : [],
  };
}

/** Apaga todas as jogadas de um aluno nesse caso (em todas as versões): ele recomeça do zero, valendo. */
export async function profZerarJogadas(eu, id, email, turma) {
  exigirProfessor(eu);
  email = String(email || '').toLowerCase();
  const ids = (await versoesDaMissao(await lerCaso(id))).map((v) => v.id);
  const s = await db().collection('jogadas').where('casoId', 'in', ids).where('email', '==', email).get();
  const lote = db().batch();
  s.docs.forEach((d) => lote.delete(d.ref));
  await lote.commit();
  return profResultadosCaso(eu, id, turma);
}

export { somaPontos_ };
