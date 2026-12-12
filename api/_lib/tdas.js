/**
 * TDAs (Tarefas de Desempenho Autêntico): o aluno escreve o trabalho (texto formatado + link do Canva), com rascunho
 * salvo no servidor; o professor corrige pela rubrica de 4 níveis e o aluno vê a correção.
 * A nota vai para "respostas" e entra na média do nível com o mesmo peso de um questionário (igual ao app atual).
 * Individual ou em grupo (modo 'grupo': ver equipes.js), com link do trabalho e até 3 anexos (ver anexos.js).
 *
 * A TDA mora em questionarios/{id} com tipo "tda" e tdaJson (abrir, encerrar e excluir são os mesmos dos questionários).
 *   entregas/{tda~email}  { tdaId, email, turma, titulo, texto, formato ('html'|'texto'), link, origem ('online'|'papel'), saidas, enviadoEm, atualizadoEm }
 *   rascunhos/{tda~email} { tdaId, email, titulo, texto, link, atualizadoEm }
 *   respostas/{tda~email} { questionarioId, email, turma, pontuacao, total, percentual, detalheJson: { rubrica, comentario, feedback? }, origem: 'tda', respondidoEm }
 *   rascunhosIa/{tda~email} rascunhos da correção com IA (ver correcao-ia.js); da reescrita: {tda#r~email}
 *   reescritas/{tda~email} a reescrita (ver reescritas.js). Na resposta, percentualTda = nota da 1ª entrega e percentual = a que vale.
 */
import { db, erro, configPainel, comAlunoTeste, alunoTesteDoEmail, ehTurmaTeste } from './base.js';
import { SERIES } from './regras.js';
import {
  lerQuestionario, idResposta, pct, horaMin, disponivel, normalizarSaidas, turmasPorSerie, tempoValido, corValida,
  TEMPO_PADRAO_MIN, TOLERANCIA_ENVIO_MS, recalcularResumosNiveis,
} from './questionarios.js';
import { limparHtml, textoPuro, MAX_HTML } from './html.js';
import { HABILIDADES, catalogoDaSerie, resolverHabilidadesJson, MAX_HABILIDADES_TDA } from './habilidades.js';
import { textoDaEntrega, validarFeedback, LOTE_CORRECAO_IA, MIN_PALAVRAS_IA } from './correcao-ia.js';
import {
  reescritaParaAluno, podeReescrever, aberturaReescrita, resumoReescrita, notaTda, feedbackParaAluno, reescritaAbertaParaGrupo,
  atualizarNotaQueVale,
} from './reescritas.js';
import { recuperacaoParaAluno, recuperacoesDaTda, recuperacoesDoAluno, removerRecuperacoesNaoIniciadas } from './recuperacoes.js';
import {
  ehGrupo, equipeDoAluno, equipeParaEscrever, equipeDoAlunoOuNova, equipesDaTda, estadoEquipe, estadoGrupoNovo,
  salvarNaEquipe, mudarVez, contribuicoes, historicoDaEquipe,
} from './equipes.js';
import { grupoAtualDoAluno } from './grupos.js';
import { listaAnexos, anexosDaEntrega, contarAnexos, adicionarAnexo, removerAnexo, donoDe } from './anexos.js';

function exigirProfessor(eu) { if (!eu.professor) throw erro('Só o professor pode fazer isso.', 403); }
const quando = (t) => (t && t.toDate ? t.toDate().toISOString() : '');

const CACHE_MS = 300000;
const cacheAtivo = () => String(process.env.GCLOUD_PROJECT || '') !== 'demo-english-app';
let listaTdasCache = null;
const cacheResultadosTda = new Map();
export const esquecerCacheTdas = () => { listaTdasCache = null; cacheResultadosTda.clear(); };

// ---------- Validação e importação ----------

/** serie (opcional): para conferir as habilidades da TDA (ids do catálogo da série). */
export function validarTda(t, serie) {
  t = t || {};
  const texto = (v) => String(v == null ? '' : v).trim();
  const lista = (v) => (Array.isArray(v) ? v : String(v || '').split('\n')).map(texto).filter(Boolean);
  const tda = {
    modo: t.modo === 'grupo' ? 'grupo' : 'individual',
    situacao: texto(t.situacao), produto: texto(t.produto), tarefas: lista(t.tarefas), criterios: lista(t.criterios),
    canva: t.canva !== false,
    // Guardados para a correção com IA (etapa 4): mostrar a versão corrigida e orientações do professor.
    mostrarCorrigida: t.mostrarCorrigida === true, obsIa: texto(t.obsIa).slice(0, 2000),
    // Habilidades que a TDA cobra (ids do catálogo da série): vão primeiro no "O que estudar" da correção com IA.
    habilidades: [...new Set((Array.isArray(t.habilidades) ? t.habilidades : []).map(texto))]
      .filter((h) => (HABILIDADES[serie] || []).some((x) => x.id === h)),
    rubrica: (Array.isArray(t.rubrica) ? t.rubrica : []).map((r) => ({
      criterio: texto(r && r.criterio), n4: texto(r && r.n4), n3: texto(r && r.n3), n2: texto(r && r.n2), n1: texto(r && r.n1), soProfessor: !!(r && r.soProfessor === true),
    })).filter((r) => r.criterio),
  };
  if (!tda.situacao) throw erro('Preencha a situação-problema da TDA.');
  if (!tda.produto) throw erro('Preencha o produto final da TDA.');
  if (!tda.rubrica.length) throw erro('A TDA precisa de pelo menos um critério na rubrica.');
  tda.rubrica.forEach((r, i) => {
    if (!r.n4 || !r.n3 || !r.n2 || !r.n1) throw erro(`Rubrica, critério ${i + 1} ("${r.criterio}"): descreva os 4 níveis.`);
  });
  return tda;
}

/** Chamada pela importação dos questionários. Só a TDA da entrega final (a última) de cada série/mês entra, como no app atual. */
export async function importarTdas(itens) {
  const avisos = [];
  const ultima = {};
  itens.forEach((t) => { ultima[t.serie + '|' + (t.mes || '')] = t; });
  const escolhidas = itens.filter((t) => ultima[t.serie + '|' + (t.mes || '')] === t);
  if (escolhidas.length < itens.length) avisos.push(`${itens.length - escolhidas.length} TDA(s) de etapa intermediária não entraram: só a TDA final de cada série/mês vai para o app.`);
  const col = db().collection('questionarios');
  const agora = new Date();
  let importadas = 0;
  for (const [i, t] of escolhidas.entries()) {
    const n = `TDA ${i + 1}${t.titulo ? ' ("' + t.titulo + '")' : ''}: `;
    if (!SERIES.includes(t.serie)) throw erro(n + 'informe a "serie" (6º, 7º, 8º ou 9º).');
    // Habilidades do planejamento ({ codigo, nome }, nome, código ou id): acha no catálogo ou cria a habilidade nova.
    const habs = await resolverHabilidadesJson(t.serie, t.habilidades);
    habs.avisos.forEach((a) => avisos.push(`"${t.titulo || 'TDA'}": ${a}`));
    let tda;
    try { tda = validarTda({ ...t, habilidades: habs.ids }, t.serie); } catch (e) { throw erro(n + e.message); }
    const id = t.id ? String(t.id).replace(/[^\w-]/g, '-').slice(0, 80) : '';
    const ref = id ? col.doc(id) : col.doc();
    const atual = await ref.get();
    if (atual.exists) {
      const a = atual.data();
      const textos = (rub) => JSON.stringify((rub || []).map((r) => [r.criterio, r.n4, r.n3, r.n2, r.n1]));
      const tem = await db().collection('respostas').where('questionarioId', '==', ref.id).limit(1).get();
      let antiga = null;
      try { antiga = JSON.parse(a.tdaJson || 'null'); } catch (e) { /* ignora */ }
      if (!tem.empty && antiga && textos(antiga.rubrica) !== textos(tda.rubrica)) {
        avisos.push(`"${t.titulo || 'TDA'}": já tem correções, então a rubrica antiga foi mantida.`);
        tda.rubrica = antiga.rubrica;
      }
      // Individual/em grupo só muda enquanto ninguém começou.
      if (antiga && (antiga.modo || 'individual') !== tda.modo && await jaComecou(ref.id)) {
        avisos.push(`"${t.titulo || 'TDA'}": alunos já começaram, então continua ${antiga.modo === 'grupo' ? 'em grupo' : 'individual'}.`);
        tda.modo = antiga.modo || 'individual';
      }
    }
    await ref.set({
      id: ref.id, tipo: 'tda', serie: t.serie, mes: /^\d{4}-\d{2}$/.test(t.mes) ? t.mes : new Date().toISOString().slice(0, 7),
      titulo: String(t.titulo || 'TDA importada').trim().slice(0, 200), conteudo: String(t.conteudo || '').slice(0, 4000),
      tdaJson: JSON.stringify(tda), questoesJson: '[]', total: 0, monitorar: t.monitorar !== false, tempo: tempoValido(t.tempo, TEMPO_PADRAO_MIN),
      ...(atual.exists ? { atualizadoEm: agora } : { status: 'rascunho', aberturas: {}, criadoEm: agora, atualizadoEm: agora }),
    }, { merge: true });
    importadas++;
  }
  return { importadas, avisos };
}

export async function lerTda(id) {
  const r = await lerQuestionario(id);
  if (r.q.tipo !== 'tda' || !r.q.tda) throw erro('Esta atividade não é uma TDA.');
  return r;
}

// ---------- Aluno ----------

export function correcaoDe(r) {
  if (!r) return null;
  let d = {};
  try { d = JSON.parse(r.detalheJson || '{}'); } catch (e) { /* sem detalhe */ }
  // percentual = nota da 1ª entrega; vale = a maior entre a TDA e a reescrita (a que entra na média).
  return {
    pontuacao: r.pontuacao, total: r.total, percentual: notaTda(r), vale: r.percentual, niveis: d.rubrica || [], comentario: d.comentario || '', ajustado: !!r.ajustado,
    feedback: d.feedback || null, respondido_em: quando(r.respondidoEm),
  };
}

function entregaPublica(e, comSaidas) {
  if (!e) return null;
  const pub = {
    titulo: e.titulo || '', texto: e.formato === 'html' ? limparHtml(e.texto) : String(e.texto || ''), formato: e.formato || 'html',
    link: e.link || '', origem: e.origem || 'online', enviado_em: quando(e.enviadoEm), atualizado_em: quando(e.atualizadoEm),
  };
  if (comSaidas) pub.saidas = e.saidas || { vezes: 0, segundos: 0 };
  return pub;
}

/** TDAs da série do aluno: abertas agora, aguardando abrir (com tempo) ou já enviadas/corrigidas. */
export async function alunoListarTdas(eu) {
  if (eu.professor) return [];
  const [qs, minhasEntregas, minhasNotas, minhasRw, minhasRec] = await Promise.all([
    db().collection('questionarios').where('tipo', '==', 'tda').where('serie', '==', eu.serie).get(),
    db().collection('entregas').where('email', '==', eu.email).select('tdaId').get(),
    db().collection('respostas').where('email', '==', eu.email).select('questionarioId', 'percentual', 'percentualTda').get(),
    db().collection('reescritas').where('email', '==', eu.email).select('tdaId', 'correcao').get(),
    recuperacoesDoAluno(eu.email),
  ]);
  const enviadas = new Set(minhasEntregas.docs.map((d) => d.data().tdaId));
  const notas = {}, dadosNota = {}, rws = {};
  minhasNotas.docs.forEach((d) => { notas[d.data().questionarioId] = d.data().percentual; dadosNota[d.data().questionarioId] = d.data(); });
  minhasRw.docs.forEach((d) => { rws[d.data().tdaId] = d.data(); });
  return qs.docs.map((d) => d.data()).filter((q) => q.status !== 'rascunho').map((q) => {
    const ab = disponivel({ status: q.status, tempo: Number(q.tempo) || 0, aberturas: q.aberturas || {} }, eu.turma);
    const situacao = notas[q.id] !== undefined ? 'corrigida' : enviadas.has(q.id) ? 'enviada' : 'pendente';
    const qq = { ...q, aberturasReescrita: q.aberturasReescrita || {} };
    const rw = podeReescrever(qq, dadosNota[q.id]) ? (() => {
      const a = aberturaReescrita(qq, eu.turma, 0);
      const x = rws[q.id];
      return { aberta: a.aberta && !(x && x.correcao), ate: a.ate, enviada: !!x, corrigida: !!(x && x.correcao) };
    })() : null;
    return {
      reescrita: rw, recuperacao: minhasRec[q.id] || null,
      id: q.id, titulo: q.titulo, mes: q.mes, aberta: !!ab, ate: ab ? ab.ate : '', situacao, nota: situacao === 'corrigida' ? notas[q.id] : null, cor: corValida(q.cor),
      aguardando: !ab && q.status === 'aberto' && Number(q.tempo) > 0,
    };
  }).filter((t) => t.aberta || t.aguardando || t.situacao !== 'pendente').sort((a, b) => b.mes.localeCompare(a.mes) || a.titulo.localeCompare(b.titulo));
}

export async function alunoAbrirTda(eu, id) {
  const { q } = await lerTda(id);
  if (!eu.professor && (q.serie !== eu.serie || q.status === 'rascunho')) throw erro('Esta TDA não está disponível para você.');
  const chave = idResposta(q.id, eu.email);
  const [ent, rasc, nota, equipe] = await Promise.all([
    db().collection('entregas').doc(chave).get(),
    db().collection('rascunhos').doc(chave).get(),
    db().collection('respostas').doc(chave).get(),
    !eu.professor && ehGrupo(q) ? equipeDoAluno(q.id, eu.email) : null,
  ]);
  // Em grupo: o estado do grupo (quem escreve, o texto em comum). Sem equipe ainda: o grupo atual, se não entregou sozinho.
  let grupo = equipe ? estadoEquipe(equipe, 'tda', eu.email) : null;
  if (!grupo && !eu.professor && ehGrupo(q) && !ent.exists) {
    const g = await grupoAtualDoAluno(eu.email, eu.turma);
    if (g) grupo = estadoGrupoNovo(g);
  }
  const ab = eu.professor ? { restanteMs: null, ate: '' } : disponivel(q, eu.turma);
  // O aluno vê a versão corrigida só se a TDA permitir; as habilidades do "estudar" vão com o nome.
  const correcao = nota.exists ? feedbackParaAluno(q, correcaoDe(nota.data())) : null;
  const [reescrita, recuperacao] = nota.exists ? await Promise.all([reescritaParaAluno(q, eu, nota.data()), recuperacaoParaAluno(q, eu)]) : [null, null];
  const r = rasc.exists ? rasc.data() : null;
  const anexos = eu.professor ? [] : await listaAnexos(q.id, 'tda', donoDe(eu.email, equipe && equipe.id));
  return {
    modoTda: q.tda.modo, grupo, anexos,
    alunoTeste: !!eu.alunoTeste, // "🗑 Apagar o envio (teste)"
    id: q.id, titulo: q.titulo, teste: !!eu.professor, aberta: !!ab && !correcao, comTempo: q.tempo > 0,
    restanteMs: ab ? ab.restanteMs : null, ate: ab ? ab.ate : '', monitorar: q.monitorar, canva: q.tda.canva && !(await configPainel()).canvaBloqueado,
    situacao: q.tda.situacao, produto: q.tda.produto, tarefas: q.tda.tarefas, criterios: q.tda.criterios,
    // A rubrica só aparece para o aluno depois da correção, junto com os níveis que ele recebeu.
    rubrica: correcao ? q.tda.rubrica.map((x) => ({ criterio: x.criterio, n4: x.n4, n3: x.n3, n2: x.n2, n1: x.n1 })) : null,
    correcao, reescrita, recuperacao,
    entrega: entregaPublica(ent.exists ? ent.data() : null),
    rascunho: grupo ? grupo.rascunho : r && (r.titulo || r.texto || r.link) ? { titulo: r.titulo || '', texto: limparHtml(r.texto), link: r.link || '', atualizado_em: quando(r.atualizadoEm) } : null,
  };
}

/** Confere se o aluno ainda pode mexer na TDA (aberta, não corrigida). Devolve { q }. */
async function podeEditar(eu, id) {
  const { q } = await lerTda(id);
  if ((await configPainel()).canvaBloqueado) q.tda.canva = false; // Configurações: Canva bloqueado em todas as TDAs
  if (q.serie !== eu.serie) throw erro('Esta TDA não é da sua série.');
  if (q.status !== 'aberto') throw erro('Esta TDA não está mais recebendo entregas.');
  if (!disponivel(q, eu.turma, TOLERANCIA_ENVIO_MS)) throw erro('A TDA não está aberta agora: o seu trabalho continua salvo para a próxima aula.');
  if ((await db().collection('respostas').doc(idResposta(q.id, eu.email)).get()).exists) throw erro('Esta TDA já foi corrigida pelo professor e não pode mais ser alterada.');
  return { q };
}

function lerDados(q, dados) {
  dados = dados || {};
  const texto = limparHtml(dados.texto);
  if (texto.length > MAX_HTML) throw erro('O texto ficou muito longo. Divida em partes.');
  const link = q.tda.canva ? String(dados.link || '').trim().slice(0, 2000) : '';
  if (link && !/^https?:\/\/\S+$/i.test(link)) throw erro('O link precisa começar com http:// ou https://');
  return { titulo: String(dados.titulo || '').replace(/\s+/g, ' ').trim().slice(0, 200), texto: textoPuro(texto) ? texto : '', link };
}

/** Salva o trabalho em andamento no servidor (o aluno continua de qualquer Chromebook). */
export async function alunoSalvarRascunhoTda(eu, id, dados) {
  if (eu.professor) return { teste: true, salvo_em: horaMin(Date.now()) };
  const { q } = await podeEditar(eu, id);
  const d = lerDados(q, dados);
  const equipe = await equipeParaEscrever(q, eu);
  if (equipe) {
    const e = await salvarNaEquipe(equipe, eu, 'tda', d, 'salvar');
    return { salvo_em: horaMin(Date.now()), grupo: estadoEquipe(e, 'tda', eu.email) };
  }
  await db().collection('rascunhos').doc(idResposta(q.id, eu.email)).set({ tdaId: q.id, email: eu.email, ...d, atualizadoEm: new Date() });
  return { salvo_em: horaMin(Date.now()) };
}

/** Envia (ou reenvia, enquanto não for corrigida). */
export async function alunoEnviarTda(eu, id, dados) {
  if (eu.professor) return { teste: true };
  const { q } = await podeEditar(eu, id);
  const d = lerDados(q, dados);
  const equipe = await equipeParaEscrever(q, eu);
  if (!d.texto && !d.link && !(await listaAnexos(q.id, 'tda', donoDe(eu.email, equipe && equipe.id))).length) {
    throw erro('Escreva sua resposta, cole o link do trabalho ou anexe um arquivo.');
  }
  if (equipe) {
    // A entrega do grupo vale para todos: uma cópia igual para cada integrante (as saídas da tela ficam com quem enviou).
    const e = await salvarNaEquipe(equipe, eu, 'tda', d, 'enviar');
    const novas = normalizarSaidas(q.monitorar ? dados && dados.saidas : null);
    const agora = new Date();
    await Promise.all(e.membros.map(async (m) => {
      const ref = db().collection('entregas').doc(idResposta(q.id, m));
      const atual = await ref.get();
      const antes = atual.exists && atual.data().saidas ? atual.data().saidas : { vezes: 0, segundos: 0 };
      await ref.set({
        tdaId: q.id, email: m, turma: e.turma, ...d, formato: 'html', origem: 'online', equipe: e.id, grupo: e.numero, enviadoPor: eu.email,
        saidas: m === eu.email ? { vezes: antes.vezes + novas.vezes, segundos: antes.segundos + novas.segundos } : antes,
        enviadoEm: atual.exists ? atual.data().enviadoEm : agora, atualizadoEm: agora,
      });
    }));
    esquecerCacheTdas();
    return alunoAbrirTda(eu, id);
  }
  const chave = idResposta(q.id, eu.email);
  const ref = db().collection('entregas').doc(chave);
  const atual = await ref.get();
  // Saídas da tela: soma o que veio agora ao que já estava registrado.
  const antes = atual.exists && atual.data().saidas ? atual.data().saidas : { vezes: 0, segundos: 0 };
  const novas = normalizarSaidas(q.monitorar ? dados && dados.saidas : null);
  const agora = new Date();
  await ref.set({
    tdaId: q.id, email: eu.email, turma: eu.turma, ...d, formato: 'html', origem: 'online',
    saidas: { vezes: antes.vezes + novas.vezes, segundos: antes.segundos + novas.segundos },
    enviadoEm: atual.exists ? atual.data().enviadoEm : agora, atualizadoEm: agora,
  });
  await db().collection('rascunhos').doc(chave).delete();
  esquecerCacheTdas();
  return alunoAbrirTda(eu, id);
}

/**
 * TDA em grupo: ver o estado (o texto atualiza sozinho para quem não está escrevendo), pegar a vez ou passar a vez.
 * alvo: 'tda' | 'reescrita'. acao: 'ver' | 'pegar' | 'passar'.
 */
export async function alunoGrupoTda(eu, id, alvo, acao) {
  if (eu.professor) return null;
  alvo = alvo === 'reescrita' ? 'reescrita' : 'tda';
  const { q } = await lerTda(id);
  if (q.serie !== eu.serie || !ehGrupo(q)) throw erro('Esta TDA não é em grupo.');
  let e = await equipeDoAluno(q.id, eu.email);
  if (acao === 'pegar') {
    if (alvo === 'tda') {
      await podeEditar(eu, id);
      e = e || await equipeParaEscrever(q, eu);
    } else {
      await reescritaAbertaParaGrupo(eu, id);
    }
    if (!e) throw erro('Você não está em um grupo nesta TDA: faça o trabalho sozinho.');
    e = await mudarVez(e, eu, alvo, true);
  } else if (acao === 'passar' && e) {
    e = await mudarVez(e, eu, alvo, false);
  }
  return e ? estadoEquipe(e, alvo, eu.email) : null;
}

/** Já há trabalho de aluno nesta TDA (entrega, rascunho ou grupo)? */
export async function jaComecou(tdaId) {
  const r = await Promise.all(['entregas', 'rascunhos', 'equipes'].map((c) => db().collection(c).where('tdaId', '==', tdaId).limit(1).get()));
  return r.some((x) => !x.empty);
}

/** Individual ou em grupo: só enquanto nenhum aluno começou. */
export async function profModoTda(eu, id, modo) {
  exigirProfessor(eu);
  const { ref, q } = await lerTda(id);
  modo = modo === 'grupo' ? 'grupo' : 'individual';
  if (q.tda.modo !== modo) {
    if (await jaComecou(q.id)) throw erro('Alunos já começaram esta TDA: não dá mais para mudar entre individual e em grupo.');
    await ref.update({ tdaJson: JSON.stringify({ ...q.tda, modo }), atualizadoEm: new Date() });
  }
  esquecerCacheTdas();
  return profListarTdas(eu);
}

// ---------- Professor ----------

export async function profListarTdas(eu) {
  exigirProfessor(eu);
  if (cacheAtivo() && listaTdasCache && listaTdasCache.ate > Date.now()) return listaTdasCache.v;
  const [qs, entregas, notas, turmas, rascs, eqs] = await Promise.all([
    db().collection('questionarios').where('tipo', '==', 'tda').get(),
    db().collection('entregas').select('tdaId').get(),
    db().collection('respostas').where('origem', '==', 'tda').select('questionarioId').get(),
    turmasPorSerie(),
    db().collection('rascunhos').select('tdaId').get(),
    db().collection('equipes').select('tdaId').get(),
  ]);
  const comecadas = new Set(entregas.docs.concat(rascs.docs, eqs.docs).map((d) => d.data().tdaId));
  const conta = (snap, campo) => {
    const m = {};
    snap.docs.forEach((d) => { const k = d.data()[campo]; m[k] = (m[k] || 0) + 1; });
    return m;
  };
  const nEnt = conta(entregas, 'tdaId');
  const nCor = conta(notas, 'questionarioId');
  const agora = Date.now();
  const v = qs.docs.map((d) => d.data()).map((q) => {
    const tempo = Number(q.tempo) || 0;
    const aberturas = q.aberturas || {};
    let modo = 'individual';
    try { modo = JSON.parse(q.tdaJson || '{}').modo === 'grupo' ? 'grupo' : 'individual'; } catch (e) { /* individual */ }
    return {
      modo, podeMudarModo: !comecadas.has(q.id),
      id: q.id, tipo: 'tda', serie: q.serie, mes: q.mes, titulo: q.titulo, status: q.status || 'rascunho', monitorar: q.monitorar !== false, tempo, cor: corValida(q.cor),
      entregas: nEnt[q.id] || 0, corrigidas: nCor[q.id] || 0,
      turmas: (turmas[q.serie] || []).map((t) => {
        const ate = Number(aberturas[t]) || 0;
        const aberta = q.status === 'aberto' && (tempo ? ate > agora : true);
        return { turma: t, aberta, ate: aberta && tempo ? horaMin(ate) : '' };
      }),
    };
  }).sort((a, b) => b.mes.localeCompare(a.mes) || a.serie.localeCompare(b.serie) || a.titulo.localeCompare(b.titulo));
  if (cacheAtivo()) listaTdasCache = { v, ate: Date.now() + CACHE_MS };
  return v;
}

/** Alunos da série com a entrega (só um trecho; o texto inteiro vem em profEntregaTda) e a correção de cada um. */
export async function profResultadosTda(eu, id) {
  exigirProfessor(eu);
  const { q } = await lerTda(id);
  const chaveCache = eu.email + '|' + id;
  if (cacheAtivo()) {
    const atual = cacheResultadosTda.get(chaveCache);
    if (atual && atual.ate > Date.now()) return atual.v;
  }
  const [alunosSnap, ents, notas, rascIa, rwSnap, equipes, contrib] = await Promise.all([
    db().collection('alunos').where('serie', '==', q.serie).get(),
    db().collection('entregas').where('tdaId', '==', q.id).get(),
    db().collection('respostas').where('questionarioId', '==', q.id).get(),
    db().collection('rascunhosIa').where('tdaId', '==', q.id).get(),
    db().collection('reescritas').where('tdaId', '==', q.id).get(),
    ehGrupo(q) ? equipesDaTda(q.id) : [],
    ehGrupo(q) ? contribuicoes(q.id) : {},
  ]);
  const [rec, nAnexos] = await Promise.all([recuperacoesDaTda(q), contarAnexos(q.id, 'tda')]);
  const equipeDe = {};
  equipes.forEach((e) => e.membros.forEach((m) => { equipeDe[m] = e; }));
  const rascunhos = {}, rascunhosRw = {};
  rascIa.docs.forEach((d) => {
    const x = d.data();
    (x.alvo === 'reescrita' ? rascunhosRw : rascunhos)[x.email] = { ...x.rascunho, criado_em: quando(x.criadoEm) };
  });
  const rws = {};
  rwSnap.docs.forEach((d) => { rws[d.data().email] = d.data(); });
  const ehTextoIa = (puro) => (puro.match(/[A-Za-zÀ-ÿ']+/g) || []).length >= MIN_PALAVRAS_IA;
  const ent = {};
  ents.docs.forEach((d) => { ent[d.data().email] = d.data(); });
  const nota = {};
  notas.docs.forEach((d) => { nota[d.data().email] = d.data(); });
  const comTeste = comAlunoTeste(alunosSnap.docs.map((d) => d.data()), q.serie, (e) => !!(ent[e] || nota[e] || rws[e] || rec.porAluno[e] || rascunhos[e]));
  const alunos = comTeste.sort((a, b) => a.turma.localeCompare(b.turma) || a.nome.localeCompare(b.nome)).map((a) => {
    const e = ent[a.email];
    const puro = e ? (e.formato === 'html' ? textoPuro(e.texto) : String(e.texto || '')) : '';
    const correcao = nota[a.email] ? correcaoDe(nota[a.email]) : null;
    const rw = resumoReescrita(rws[a.email], ehTextoIa);
    if (rw) rw.rascunhoIa = !rw.correcao ? rascunhosRw[a.email] || null : null;
    const eq = equipeDe[a.email];
    return {
      equipe: eq ? { id: eq.id, numero: eq.numero, nomes: eq.membros.map((m) => eq.nomes[m] || m), escreveu: (contrib[eq.id] || {})[a.email] || { mais: 0, menos: 0, vezes: 0 } } : null,
      podeReescrever: podeReescrever(q, nota[a.email]), reescrita: rw, recuperacao: rec.porAluno[a.email] || null,
      teste: /teste/i.test(a.nome || ''),
      email: a.email, nome: a.nome, turma: a.turma,
      entrega: e ? { titulo: e.titulo || '', link: e.link || '', anexos: nAnexos[donoDe(e.email, e.equipe)] || 0, origem: e.origem || 'online', trecho: puro.slice(0, 240), palavras: puro ? puro.split(/\s+/).filter(Boolean).length : 0,
        saidas: e.saidas || null, enviado_em: quando(e.enviadoEm), atualizado_em: quando(e.atualizadoEm) } : null,
      correcao,
      // Correção com IA: texto suficiente para o pedido? Rascunho importado (só de quem ainda não foi corrigido)?
      ia: { podePedir: !!e && !correcao && textoDaEntrega(e).palavras >= MIN_PALAVRAS_IA, rascunho: !correcao ? rascunhos[a.email] || null : null },
    };
  });
  const v = {
    tda: { id: q.id, titulo: q.titulo, serie: q.serie, mes: q.mes, status: q.status, tempo: q.tempo, ...q.tda },
    turmas: [...new Set(alunos.map((a) => a.turma))].sort(), alunos,
    reescritaTurmas: [...new Set(alunos.map((a) => a.turma))].filter((t) => !ehTurmaTeste(t)).sort().map((t) => {
      const ab = aberturaReescrita(q, t, 0);
      return { turma: t, aberta: ab.aberta, ate: ab.ate };
    }),
    recuperacao: { pacote: rec.pacote, habilidades: (q.tda.habilidades || []).length, material: rec.material },
    ia: {
      lote: LOTE_CORRECAO_IA,
      habilidades: catalogoDaSerie(q.serie).map((h) => ({ id: h.id, nome: h.nome.replace(/^Base: /, ''), daTda: (q.tda.habilidades || []).includes(h.id) })),
    },
  };
  if (cacheAtivo()) cacheResultadosTda.set(chaveCache, { v, ate: Date.now() + CACHE_MS });
  return v;
}

/** Texto completo de uma entrega (ao abrir a correção). */
export async function profEntregaTda(eu, id, email) {
  exigirProfessor(eu);
  const { q } = await lerTda(id);
  const s = await db().collection('entregas').doc(idResposta(q.id, String(email || '').toLowerCase())).get();
  if (!s.exists) throw erro('Entrega não encontrada. Clique em ↻ para atualizar.');
  return { ...entregaPublica(s.data(), true), anexos: await anexosDaEntrega(q.id, 'tda', s.data()) };
}

/**
 * Anexos do trabalho (alvo 'tda' ou 'reescrita'): acao 'anexar' (dados = { caminho, nome }, o arquivo já está no Storage)
 * ou 'remover' (dados = { id }). Valem na hora, até o professor corrigir. Devolve { anexos }.
 */
export async function alunoAnexoTda(eu, id, alvo, acao, dados) {
  if (eu.professor) return { teste: true, anexos: [] };
  const rw = alvo === 'reescrita';
  let q, equipe;
  if (rw) {
    ({ q } = await reescritaAbertaParaGrupo(eu, id));
    if ((await configPainel()).canvaBloqueado) q.tda.canva = false;
    equipe = ehGrupo(q) ? await equipeDoAluno(q.id, eu.email) : null;
  } else {
    ({ q } = await podeEditar(eu, id));
    equipe = acao === 'anexar' ? await equipeParaEscrever(q, eu) : await equipeDoAluno(q.id, eu.email);
  }
  if (!q.tda.canva) throw erro('Esta TDA aceita só o título e o texto (sem anexos).');
  const t = { tdaId: q.id, alvo: rw ? 'reescrita' : 'tda', email: eu.email, equipe: equipe ? equipe.id : null };
  if (acao === 'remover') return { anexos: await removerAnexo(t, String((dados && dados.id) || '')) };
  if (acao !== 'anexar') throw erro('Ação inválida.');
  return { anexos: await adicionarAnexo(t, eu.conta || eu.email, eu.email, dados) };
}

async function alunoDaSerie(q, email) {
  email = String(email || '').toLowerCase();
  const t = alunoTesteDoEmail(email);
  if (t && t.serie === q.serie) return t;
  const s = await db().collection('alunos').doc(email).get();
  if (!s.exists || s.data().serie !== q.serie) throw erro(`Este aluno não é do ${q.serie} ano. Recarregue a página.`);
  return s.data();
}

/**
 * Grava a correção: um nível (1 a 4) por critério e um comentário. Nota = soma ÷ (4 × critérios).
 * feedback (opcional): o feedback detalhado revisado (vindo do rascunho da IA). Publicar apaga o rascunho.
 */
/**
 * Em quem a correção vale: o aluno sozinho ou, na TDA em grupo, todos do grupo (soEste = ajuste só deste aluno).
 * Devolve [{ email, turma }] dos alunos da série.
 */
export async function alvosDaCorrecao(q, email, soEste) {
  const a = await alunoDaSerie(q, email);
  if (!ehGrupo(q) || soEste) return { alvos: [a], grupo: ehGrupo(q) && !!(await equipeDoAluno(q.id, a.email)) };
  const e = await equipeDoAluno(q.id, a.email);
  if (!e) return { alvos: [a], grupo: false };
  const snaps = await Promise.all(e.membros.map((m) => db().collection('alunos').doc(m).get()));
  return { alvos: snaps.filter((s) => s.exists && s.data().serie === q.serie).map((s) => s.data()), grupo: true };
}

export async function profCorrigirTda(eu, id, email, niveis, comentario, feedback, soEste) {
  exigirProfessor(eu);
  const { q } = await lerTda(id);
  const n = q.tda.rubrica.length;
  const lv = (Array.isArray(niveis) ? niveis : []).map(Number);
  if (lv.length !== n || lv.some((v) => ![1, 2, 3, 4].includes(v))) throw erro(`Marque um nível em todos os ${n} critérios.`);
  const { alvos, grupo } = await alvosDaCorrecao(q, email, soEste);
  const fb = validarFeedback(feedback, q);
  const soma = lv.reduce((s, v) => s + v, 0);
  await Promise.all(alvos.map(async (a) => {
    await db().collection('respostas').doc(idResposta(q.id, a.email)).set({
      questionarioId: q.id, email: a.email, turma: a.turma, pontuacao: soma, total: 4 * n,
      percentualTda: pct(soma, 4 * n), percentual: pct(soma, 4 * n),
      detalheJson: JSON.stringify({ rubrica: lv, comentario: String(comentario || '').trim().slice(0, 5000), ...(fb ? { feedback: fb } : {}) }),
      // Em grupo: a nota de um aluno mudada só para ele fica marcada como ajustada.
      ajustado: !!(grupo && soEste),
      origem: 'tda', respondidoEm: new Date(),
    });
    await db().collection('rascunhosIa').doc(idResposta(q.id, a.email)).delete();
    // Vale a maior nota entre a TDA, a reescrita e a recuperação.
    await atualizarNotaQueVale(q, a.email);
  }));
  esquecerCacheTdas();
  return profResultadosTda(eu, id);
}

/** Apaga a correção: o aluno volta a poder mexer na entrega (se a TDA estiver aberta) e a nota sai da média. */
export async function profApagarCorrecaoTda(eu, id, email, soEste) {
  exigirProfessor(eu);
  const { q } = await lerTda(id);
  const { alvos } = await alvosDaCorrecao(q, email, soEste);
  await Promise.all(alvos.map((a) => db().collection('respostas').doc(idResposta(q.id, a.email)).delete()));
  await recalcularResumosNiveis(alvos.map((a) => a.email));
  await removerRecuperacoesNaoIniciadas(q.id, alvos.map((a) => a.email));
  esquecerCacheTdas();
  return profResultadosTda(eu, id);
}

/** Marca as habilidades que a TDA cobra (1 a 3, do catálogo da série): montam a recuperação e o "o que estudar". */
export async function profHabilidadesTda(eu, id, ids) {
  exigirProfessor(eu);
  const { ref, q } = await lerTda(id);
  const validas = (HABILIDADES[q.serie] || []).map((h) => h.id);
  const lista = [...new Set((Array.isArray(ids) ? ids : []).map(String))].filter((h) => validas.includes(h));
  if (!lista.length) throw erro('Marque pelo menos uma habilidade.');
  if (lista.length > MAX_HABILIDADES_TDA) throw erro(`Marque no máximo ${MAX_HABILIDADES_TDA} habilidades.`);
  await ref.update({ tdaJson: JSON.stringify({ ...q.tda, habilidades: lista }), atualizadoEm: new Date() });
  return profResultadosTda(eu, id);
}

/** Linha do tempo de um grupo: quem escreveu, quando e o que acrescentou/apagou. */
export async function profHistoricoEquipe(eu, id, equipeId) {
  exigirProfessor(eu);
  const { q } = await lerTda(id);
  const s = await db().collection('equipes').doc(String(equipeId || '')).get();
  if (!s.exists || s.data().tdaId !== q.id) throw erro('Grupo não encontrado. Clique em ↻ para atualizar.');
  const e = s.data();
  return { numero: e.numero, turma: e.turma, membros: e.membros.map((m) => ({ email: m, nome: e.nomes[m] || m })), linhas: await historicoDaEquipe(q.id, e.id) };
}

/** Entrega no papel: o professor digita o texto do aluno para corrigir no app. Substitui a entrega online, se houver. */
export async function profEntregaPapel(eu, id, email, titulo, texto) {
  exigirProfessor(eu);
  const { q } = await lerTda(id);
  const a = await alunoDaSerie(q, email);
  const t = String(texto || '').replace(/\r\n/g, '\n').trim().slice(0, 20000);
  if (!t) throw erro('Digite o texto da entrega.');
  // Em grupo: o texto do papel vale para todos do grupo (o grupo é congelado agora, se ainda não estava).
  const e = await equipeDoAlunoOuNova(q, a);
  const membros = e ? e.membros : [a.email];
  const agora = new Date();
  await Promise.all(membros.map(async (m) => {
    const ref = db().collection('entregas').doc(idResposta(q.id, m));
    const atual = await ref.get();
    await ref.set({
      tdaId: q.id, email: m, turma: a.turma, titulo: String(titulo || '').trim().slice(0, 200), texto: t, formato: 'texto', link: '',
      origem: 'papel', saidas: null, enviadoEm: atual.exists ? atual.data().enviadoEm : agora, atualizadoEm: agora,
      ...(e ? { equipe: e.id, grupo: e.numero } : {}),
    });
  }));
  return profResultadosTda(eu, id);
}
