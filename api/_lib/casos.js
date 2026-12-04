/**
 * Casos e jogadas no Firestore. Mesmas regras do app atual (Casos.gs); muda só onde os dados ficam.
 *
 * Coleções (só o servidor lê e grava; o navegador não acessa o banco direto — ver firestore.rules):
 *   casos/{id}    { id, serie, mes, titulo, status, numero, travas, dadosJson, criadoEm, atualizadoEm }
 *   jogadas/{id}  { id, casoId, email, numero, status, pontos, total, estadoJson, finalTexto, finalFeedback, iniciadoEm, atualizadoEm, concluidoEm }
 * O JSON do caso e o estado da jogada ficam como texto: o Firestore não aceita listas dentro de listas (ex.: respostas do "montar").
 * Id da jogada: "<caso>~<email>~<número>" — dá para achar o caso sem ler o banco e evita jogadas duplicadas.
 */
import { db, erro } from './base.js';
import {
  CUSTO_DICA, CUSTO_ERRO, MAX_ERROS, STATUS_CASO, SERIE_TODAS,
  estadoInicial_, corrigirTrava_, casoParaAluno_, visaoJogada_, patente_, avancar_, validarCaso_, somaPontos_,
} from './regras.js';
import { abrirTreinoRec, exigirRecLiberada } from './treinos-rec.js';
import { fichasLidasDe } from './fichas.js';

const MSG_FINAL = 'Obrigado! Sua frase foi enviada e o professor vai ler. 😊';

// ---------- Casos (com cópia na memória do servidor por 20 s: cada cadeado não precisa reler o caso) ----------
const MEMORIA = new Map();
const MEMORIA_MS = 20000;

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

// ---------- Ações do aluno ----------

/** O aluno vê os casos da série da turma dele e os de "todas" (Trilha Base). O professor vê tudo. */
const daMinhaSerie = (eu, serie) => eu.professor || serie === SERIE_TODAS || serie === eu.serie;

export async function alunoListarCasos(eu) {
  const col = db().collection('casos').select('id', 'serie', 'mes', 'titulo', 'status', 'numero', 'travas');
  const [casos, minhas] = await Promise.all([(eu.professor ? col : col.where('status', '==', 'aberto')).get(), jogadasDoAluno(eu.email)]);
  return {
    professor: eu.professor, email: eu.email, nome: eu.nome || '', turma: eu.turma || '',
    casos: casos.docs.map((d) => d.data()).filter((c) => c.status !== 'rec' && daMinhaSerie(eu, c.serie)).map((c) => {
      const m = minhas.filter((j) => j.casoId === c.id).sort((a, b) => a.numero - b.numero);
      const primeira = m[0];
      return {
        id: c.id, serie: c.serie, mes: c.mes, titulo: c.titulo, status: c.status, numero: c.numero || '', travas: c.travas || 0,
        situacao: primeira ? primeira.status : '', pontos: primeira ? Number(primeira.pontos) || 0 : 0, jogadas: m.length,
      };
    }).sort((a, b) => a.serie.localeCompare(b.serie) || b.mes.localeCompare(a.mes) || a.titulo.localeCompare(b.titulo)),
  };
}

export async function alunoAbrirCaso(eu, id) {
  const [caso, todas] = await Promise.all([lerCaso(id), jogadasDoAluno(eu.email)]);
  const rec = caso.dados.recuperacao ? await abrirTreinoRec(caso, eu, eu.professor ? [] : await fichasLidasDe(eu.email)) : null;
  if (!rec && !eu.professor && (caso.status !== 'aberto' || !daMinhaSerie(eu, caso.serie))) throw erro('Este caso não está disponível agora.');
  const minhas = todas.filter((j) => j.casoId === caso.id).sort((a, b) => b.numero - a.numero);
  const j = minhas[0] ? jogadaDoDoc(minhas[0]) : await criarJogada(caso, eu, 1);
  const concluidos = todas.filter((x) => Number(x.numero) === 1 && x.status === 'concluido').length;
  return {
    caso: casoParaAluno_(caso), jogada: visaoJogada_(caso, j), professor: eu.professor, teste: false,
    patente: patente_(caso.serie === SERIE_TODAS ? '6º' : caso.serie, concluidos),
    trilha: null, ciclo: null, estudo: rec ? rec.estudo : null, recuperacao: rec ? rec.recuperacao : null, appUrl: rec && !eu.professor ? rec.appUrl : null,
  };
}

/** Confere um cadeado. Resposta incompleta não custa pontos. Mesmo pedido repetido (queda de conexão) não cobra duas vezes. */
export async function alunoVerificar(eu, jogadaId, indice, respostas, pedido) {
  return db().runTransaction(async (tx) => {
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
    if (pedido) j.estado.ultimoPedido = { id: pedido, resultado, msg: r.msg || '' };
    tx.update(ref, camposJogada(j));
    return { resultado, msg: r.msg || '', jogada: visaoJogada_(caso, j) };
  });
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
  if (!eu.professor && (caso.status !== 'aberto' || !daMinhaSerie(eu, caso.serie))) throw erro('Este caso não está disponível agora.');
  const minhas = todas.filter((j) => j.casoId === caso.id);
  if (!eu.professor && minhas.some((j) => j.status === 'andamento')) throw erro('Termine a jogada atual primeiro.');
  const numero = minhas.reduce((m, j) => Math.max(m, Number(j.numero) || 0), 0) + 1;
  return { jogada: visaoJogada_(caso, await criarJogada(caso, eu, numero)) };
}

// ---------- Professor ----------

function exigirProfessor(eu) { if (!eu.professor) throw erro('Só o professor pode fazer isso.', 403); }

export async function profListarCasos(eu) {
  exigirProfessor(eu);
  const [casos, jogadas] = await Promise.all([
    db().collection('casos').select('id', 'serie', 'mes', 'titulo', 'status', 'numero', 'travas').get(),
    db().collection('jogadas').where('numero', '==', 1).select('casoId', 'status', 'professor').get(),
  ]);
  const js = jogadas.docs.map((d) => d.data()).filter((j) => !j.professor);
  return casos.docs.map((d) => d.data()).filter((c) => c.status !== 'rec').map((c) => ({
    id: c.id, serie: c.serie, mes: c.mes, titulo: c.titulo, status: c.status, numero: c.numero || '', travas: c.travas || 0,
    jogaram: js.filter((j) => j.casoId === c.id).length,
    concluiram: js.filter((j) => j.casoId === c.id && j.status === 'concluido').length,
  })).sort((a, b) => a.serie.localeCompare(b.serie) || b.mes.localeCompare(a.mes) || a.titulo.localeCompare(b.titulo));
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
      numero: c.numero || '', travas: c.travas.length, dadosJson: JSON.stringify(c),
      criadoEm: atual ? atual.criadoEm : agora, atualizadoEm: agora,
    });
    MEMORIA.delete(String(c.id));
  });
  await lote.commit();
  return { importados: validos.length, casos: await profListarCasos(eu) };
}

export async function profStatusCaso(eu, id, status) {
  exigirProfessor(eu);
  if (STATUS_CASO.indexOf(status) === -1) throw erro('Situação inválida.');
  const ref = db().collection('casos').doc(String(id));
  if (!(await ref.get()).exists) throw erro('Caso não encontrado.');
  await ref.update({ status, atualizadoEm: new Date() });
  MEMORIA.delete(String(id));
  return profListarCasos(eu);
}

export async function profExcluirCaso(eu, id) {
  exigirProfessor(eu);
  await db().collection('casos').doc(String(id)).delete();
  MEMORIA.delete(String(id));
  return profListarCasos(eu);
}

// ---------- Resultados de um caso numa turma ----------

const media1 = (l) => (l.length ? Math.round((l.reduce((s, x) => s + x, 0) / l.length) * 10) / 10 : null);
const quando = (t) => (t && t.toDate ? t.toDate().toISOString() : t ? new Date(t).toISOString() : '');

/** Resultados de um caso numa turma. Vale a 1ª jogada de cada aluno; as outras são treino. */
export async function profResultadosCaso(eu, id, turma) {
  exigirProfessor(eu);
  const [caso, alunosSnap, jogadasSnap] = await Promise.all([
    lerCaso(id),
    db().collection('alunos').get(),
    db().collection('jogadas').where('casoId', '==', String(id)).get(),
  ]);
  const todos = alunosSnap.docs.map((d) => d.data());
  const turmas = [...new Set(todos.filter((a) => caso.serie === SERIE_TODAS || a.serie === caso.serie).map((a) => a.turma))].sort();
  turma = turmas.includes(turma) ? turma : (turmas[0] || '');
  const alunos = todos.filter((a) => a.turma === turma).sort((a, b) => a.nome.localeCompare(b.nome));
  const jogadas = jogadasSnap.docs.map((d) => d.data());
  const travasCaso = caso.dados.travas || [];

  const valendo = [];
  const linhas = alunos.map((a) => {
    const js = jogadas.filter((j) => j.email === a.email);
    const v = js.find((j) => Number(j.numero) === 1);
    const linha = {
      email: a.email, nome: a.nome, situacao: 'nao', pontos: null, erros: 0, dicas: 0, revelados: 0, travas: [],
      treinos: js.filter((j) => Number(j.numero) > 1).length, final_texto: '', concluido_em: '',
    };
    if (!v) return linha;
    let estado;
    try { estado = JSON.parse(v.estadoJson); } catch (e) { return linha; }
    valendo.push(estado);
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

  // Cada cadeado: quantos chegaram nele, acerto médio de quem abriu, erros, dicas e respostas reveladas.
  const cadeados = travasCaso.map((t, i) => {
    const est = valendo.map((e) => e.travas[i]).filter((x) => x && (x.aberta || x.erros || x.dicas));
    const abertas = est.filter((x) => x.aberta);
    return {
      n: i + 1, titulo: t.titulo || '', tipo: t.tipo || '', etiquetas: (t.etiquetas || []).map((e) => e.codigo + ' · ' + e.foco),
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

  const concl = linhas.filter((l) => l.situacao === 'concluido');
  return {
    caso: { id: caso.id, titulo: caso.titulo, serie: caso.serie, mes: caso.mes, status: caso.status },
    turma, turmas,
    resumo: {
      alunos: linhas.length, jogaram: linhas.filter((l) => l.situacao !== 'nao').length, concluiram: concl.length,
      media: media1(concl.map((l) => l.pontos)), erros: media1(concl.map((l) => l.erros)), dicas: media1(concl.map((l) => l.dicas)),
    },
    linhas, cadeados,
  };
}

/** Apaga todas as jogadas de um aluno nesse caso: ele recomeça do zero, valendo. */
export async function profZerarJogadas(eu, id, email, turma) {
  exigirProfessor(eu);
  email = String(email || '').toLowerCase();
  const s = await db().collection('jogadas').where('casoId', '==', String(id)).where('email', '==', email).get();
  const lote = db().batch();
  s.docs.forEach((d) => lote.delete(d.ref));
  await lote.commit();
  return profResultadosCaso(eu, id, turma);
}

export { somaPontos_ };
