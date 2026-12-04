/**
 * Treinos da recuperação (5d-2b), igual ao app atual (Recuperacao.gs, "Etapa 2"):
 * - Antes das 10 atividades, o aluno faz um treino de cada habilidade da TDA, na ordem: ficha 📖 (obrigatória na 1ª tentativa)
 *   + 4 cadeados do banco da habilidade (cadeados dos casos com etiqueta + exercícios liberados), com dicas e sem nota.
 * - 70 pontos ou mais: passou ✅. Abaixo: 2ª tentativa com cadeados novos; abaixo de novo, segue em frente e o professor vê ⚠️.
 * - Só enquanto a recuperação do aluno está liberada (na aula). Habilidade com menos de 2 itens no banco: "Avise o professor".
 * - Quem já começou as 10 atividades antes dos treinos existirem segue normalmente.
 *
 * Cada treino é um caso próprio do aluno na coleção "casos" (status 'rec', id "rec-…"), jogado no motor de casos:
 *   casos/{rec-…} { …, status: 'rec', recTda, recEmail, dadosJson: { recuperacao: { questionario_id, email, hab, tentativa, origens } } }
 *   recuperacoes/{tda~email} ganha: treinos: { habId: [casoId, …] }, origens: [...], treinosConcluidosEm
 */
import { db, erro } from './base.js';
import { idResposta } from './questionarios.js';
import { nomeHabilidade } from './habilidades.js';
import { cadeadosDosCasos, fichaDe, fichasEditadas } from './fichas.js';
import { lerTda } from './tdas.js';

export const MINIMO_TREINO_REC = 70;
export const TENTATIVAS_TREINO_REC = 2;
export const CADEADOS_POR_TREINO = 4;
export const MINIMO_BANCO_REC = 2;

const refRec = (tdaId, email) => db().collection('recuperacoes').doc(idResposta(tdaId, email));
const nomeCurto = (id) => nomeHabilidade(id).replace(/^Base: /, '');
const hojeMes = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit' }).format(new Date()).slice(0, 7);

function embaralhar(lista) {
  const a = lista.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** A recuperação do aluno nessa TDA precisa estar liberada agora (só se faz em sala). */
export async function exigirRecLiberada(tdaId, email) {
  const s = await refRec(tdaId, email).get();
  if (!s.exists) throw erro('Você não foi indicado para esta recuperação.');
  const r = s.data();
  if (!(r.liberadoAte > Date.now()) || r.concluidaEm) throw erro('A recuperação não está liberada agora. Ela é feita na aula, quando o professor libera.');
  return r;
}

// ---------- Banco da habilidade ----------

/** Exercício gerado no claude.ai → cadeado do motor (completar = blocos; leitura = texto + escolha). */
export function travaDoExercicio(x) {
  const etiquetas = [{ codigo: x.hab, foco: x.foco || '' }];
  if (x.tipo === 'leitura') {
    const ordem = embaralhar(x.opcoes.map((_, i) => i));
    return {
      titulo: 'Read and answer', tipo: 'Reading', onomatopeia: 'YES!',
      passos: [['👀', 'Read the text.', 'Leia o texto curto.'], ['👆', 'Choose the answer.', 'Escolha a resposta.']],
      dicas: ['Read the text again, slowly.', 'Look for the key words of the question in the text.'],
      partes: [{ tipo: 'pista', blocos: [{ tipo: 'texto', texto: x.texto }] },
        { tipo: 'escolha', pergunta: x.pergunta, opcoes: ordem.map((i) => x.opcoes[i]), resposta: ordem.indexOf(x.certa) }],
      solucao: x.pergunta + ' **' + x.opcoes[x.certa] + '**',
      etiquetas,
    };
  }
  const certa = x.opcoes[x.certa];
  const p = { tipo: 'montar', frase: x.frase, blocos: embaralhar(x.opcoes), resposta: [[certa]] };
  if (x.figura) p.figura = x.figura;
  return {
    titulo: 'Complete the sentence', tipo: 'Blocks', onomatopeia: 'POW!',
    passos: [['🧩', 'Complete the sentence.', 'Toque no bloco certo para completar a frase.']],
    dicas: [x.dica || 'Leia a frase inteira.', 'A resposta certa é uma das palavras dos blocos. Leia a frase inteira.'],
    partes: [p],
    solucao: x.frase.replace('___', '**' + certa + '**'),
    etiquetas,
  };
}

/** Banco dos treinos de uma habilidade: [{ origem, trava }]. */
export async function bancoDaHabilidade(serie, hab, casosDaSerie) {
  const [casos, exs] = await Promise.all([
    casosDaSerie || cadeadosDosCasos(serie),
    db().collection('exercicios').where('hab', '==', hab).get(),
  ]);
  return [
    ...casos.filter((x) => x.hab === hab).map((x) => ({ origem: x.origem, trava: x.trava })),
    ...exs.docs.map((d) => d.data()).filter((x) => x.liberado).map((x) => ({ origem: 'ex:' + x.id, trava: travaDoExercicio(x) })),
  ];
}

/** Material das habilidades da TDA (para o painel avisar antes): [{ id, nome, ficha, banco, ok }]. */
export async function materialDaTda(q) {
  const habs = q.tda.habilidades || [];
  if (!habs.length) return [];
  const [editadas, casos] = await Promise.all([fichasEditadas(), cadeadosDosCasos(q.serie)]);
  return Promise.all(habs.map(async (h) => {
    const banco = (await bancoDaHabilidade(q.serie, h, casos)).length;
    const ficha = !!fichaDe(h, editadas);
    return { id: h, nome: nomeCurto(h), ficha, banco, ok: ficha && banco >= MINIMO_BANCO_REC };
  }));
}

// ---------- Situação dos treinos ----------

/** Jogadas nº 1 dos treinos destas recuperações: { casoId: { status, pontos } }. */
export async function jogadasDosTreinos(recs) {
  const refs = [];
  recs.forEach((r) => Object.values(r.treinos || {}).forEach((ids) => ids.forEach((id) => refs.push(db().collection('jogadas').doc(`${id}~${r.email}~1`)))));
  if (!refs.length) return {};
  const res = {};
  (await db().getAll(...refs)).forEach((s) => { if (s.exists) res[s.data().casoId] = { status: s.data().status, pontos: Number(s.data().pontos) || 0 }; });
  return res;
}

/** Uma linha por habilidade da TDA: tentativas, melhor pontuação, se passou (✅) ou se encerrou abaixo de 70 (⚠️). */
export function resumoTreinos(r, habs, jogadas) {
  const treinos = (r && r.treinos) || {};
  const lista = habs.map((h) => {
    const casos = treinos[h] || [];
    const feitas = casos.map((id) => jogadas[id]).filter((j) => j && j.status === 'concluido');
    const melhor = feitas.length ? Math.max(...feitas.map((j) => j.pontos)) : null;
    const atingiu = melhor != null && melhor >= MINIMO_TREINO_REC;
    return { hab: h, nome: nomeCurto(h), tentativas: casos.length, feitas: feitas.length, melhor, atingiu,
      encerrado: atingiu || feitas.length >= TENTATIVAS_TREINO_REC };
  });
  return { habilidades: lista, concluidos: lista.length > 0 && lista.every((x) => x.encerrado), minimo: MINIMO_TREINO_REC };
}

/** Texto curto para a tabela do professor: "Simple past ✅ 85 · Connectors ⚠️ 60". */
export function textoTreinos(t) {
  return t.habilidades.filter((h) => h.tentativas).map((h) => h.nome + ' ' +
    (h.atingiu ? '✅ ' + h.melhor : h.encerrado ? '⚠️ ' + h.melhor : h.melhor != null ? '🔄 ' + h.melhor : '🔄')).join(' · ');
}

// ---------- Aluno: o próximo passo ----------

async function montarTreino(q, r, hab, tentativa) {
  const pool = await bancoDaHabilidade(q.serie, hab);
  if (pool.length < MINIMO_BANCO_REC) throw erro(`Ainda não há exercícios suficientes de "${nomeCurto(hab)}" para a recuperação. Avise o professor.`);
  const usados = new Set(r.origens || []);
  const escolhidos = [...embaralhar(pool.filter((x) => !usados.has(x.origem))), ...embaralhar(pool.filter((x) => usados.has(x.origem)))]
    .slice(0, CADEADOS_POR_TREINO);
  const nome = nomeCurto(hab);
  const id = 'rec-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  const dados = {
    mes: hojeMes(), saga: 'base', numero: '#R' + tentativa,
    recuperacao: { questionario_id: q.id, email: r.email, hab, tentativa, origens: escolhidos.map((x) => x.origem) },
    abertura: { personagem: 'max', nome: 'COACH MAX', texto: `Recovery training: ${nome}. Score ${MINIMO_TREINO_REC} points or more to pass! [[Hints|dicas]] are OK.` },
    evidencias: [], travas: escolhidos.map((x) => JSON.parse(JSON.stringify(x.trava))), final: null,
  };
  return {
    id, serie: q.serie === 'base' ? 'todas' : q.serie, mes: dados.mes, titulo: `Recovery · ${nome}${tentativa > 1 ? ' (2nd try)' : ''}`,
    status: 'rec', numero: dados.numero, travas: dados.travas.length, recTda: q.id, recEmail: r.email,
    dadosJson: JSON.stringify(dados), criadoEm: new Date(), atualizadoEm: new Date(),
  };
}

const urlCaso = (id) => ({ url: './caso.html?caso=' + encodeURIComponent(id) });

/**
 * Próximo passo da recuperação do aluno: continua o treino em andamento, monta a 2ª tentativa
 * (se ficou abaixo de 70) ou o treino da próxima habilidade. Devolve { url } ou { fim: true, atividades }.
 */
export async function alunoRecuperacaoProximo(eu, tdaId) {
  if (eu.professor) throw erro('A recuperação é feita pelo aluno indicado.');
  const { q } = await lerTda(tdaId);
  if (q.serie !== eu.serie) throw erro('Esta TDA não é da sua série.');
  const habs = q.tda.habilidades || [];
  if (!habs.length) throw erro('O professor ainda não marcou as habilidades desta TDA.');
  const r0 = await exigirRecLiberada(q.id, eu.email);
  const fim = async () => {
    const p = await db().collection('pacotesRec').doc(q.id).get();
    return { fim: true, atividades: p.exists ? './recuperacao.html?id=' + encodeURIComponent(q.id) : null };
  };
  if (r0.avaliacao) return fim(); // já começou as 10 atividades: os treinos não se aplicam mais
  const jogadas = await jogadasDosTreinos([r0]);
  const treinos0 = r0.treinos || {};
  let proximo = null, novo = null;
  for (const h of habs) {
    const casos = treinos0[h] || [];
    const ultimo = casos[casos.length - 1];
    if (ultimo && !(jogadas[ultimo] && jogadas[ultimo].status === 'concluido')) { proximo = ultimo; break; }
    if (resumoTreinos(r0, [h], jogadas).habilidades[0].encerrado) continue;
    novo = { hab: h, tentativa: casos.length + 1, caso: await montarTreino(q, r0, h, casos.length + 1) };
    break;
  }
  if (proximo) return urlCaso(proximo);
  proximo = await db().runTransaction(async (tx) => {
    const s = await tx.get(refRec(q.id, eu.email));
    if (!s.exists) throw erro('Você não foi indicado para esta recuperação.');
    const r = s.data();
    r.treinos = r.treinos || {};
    if (novo) {
      const lista = r.treinos[novo.hab] || [];
      if (lista.length >= novo.tentativa) return lista[lista.length - 1]; // clique duplo: o treino já foi montado
      tx.set(db().collection('casos').doc(novo.caso.id), novo.caso);
      const origens = JSON.parse(novo.caso.dadosJson).recuperacao.origens;
      tx.update(s.ref, { [`treinos.${novo.hab}`]: [...lista, novo.caso.id], origens: [...new Set([...(r.origens || []), ...origens])] });
      return novo.caso.id;
    }
    if (!r.treinosConcluidosEm) tx.update(s.ref, { treinosConcluidosEm: new Date() });
    return null;
  });
  return proximo ? urlCaso(proximo) : fim();
}

/** Na tela do caso: o treino é deste aluno e a recuperação está liberada. Devolve os dados para o motor. */
export async function abrirTreinoRec(caso, eu, lidas) {
  const rc = caso.dados.recuperacao;
  if (!eu.professor) {
    if (rc.email !== eu.email) throw erro('Este treino é de outro aluno.');
    await exigirRecLiberada(rc.questionario_id, eu.email);
  }
  const f = fichaDe(rc.hab, await fichasEditadas());
  const fichas = f ? [{ id: rc.hab, nome: nomeCurto(rc.hab), ficha: f, lida: !!(lidas && lidas.includes(rc.hab)) }] : [];
  return {
    // A 1ª tentativa de cada habilidade sempre exige ler a ficha até o fim.
    estudo: fichas.length ? { fichas, obrigatoria: !eu.professor && (rc.tentativa === 1 || !fichas[0].lida) } : null,
    recuperacao: { questionario_id: rc.questionario_id, minimo: MINIMO_TREINO_REC },
    appUrl: './tda.html?id=' + encodeURIComponent(rc.questionario_id),
  };
}

/** Apaga os casos de treino (e as jogadas) de uma TDA; email: só os desse aluno. */
export async function apagarTreinos(tdaId, email) {
  let qy = db().collection('casos').where('recTda', '==', tdaId);
  if (email) qy = qy.where('recEmail', '==', email);
  const casos = (await qy.get()).docs;
  const docs = [...casos];
  for (const c of casos) docs.push(...(await db().collection('jogadas').where('casoId', '==', c.id).get()).docs);
  for (let i = 0; i < docs.length; i += 400) {
    const lote = db().batch();
    docs.slice(i, i + 400).forEach((d) => lote.delete(d.ref));
    await lote.commit();
  }
}
