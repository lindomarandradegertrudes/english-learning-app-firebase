/**
 * Relatórios das avaliações (5e-1), igual ao app atual (Relatorios.gs):
 * comparativo das turmas (média, níveis, média por mês), tópicos com mais erros, evolução por aluno,
 * recuperações das TDAs e os dados da planilha (Turmas, Alunos, Tópicos, Grupos, Recuperações) que o navegador baixa em Excel.
 * Alunos com "Teste" no nome ficam de fora (como as turmas de teste no app atual).
 * A nota das TDAs é a que vale (maior entre TDA, reescrita e recuperação).
 */
import { db, erro } from './base.js';
import { NIVEIS, calcularNiveis, nivelDe, lerFaixas } from './questionarios.js';
import { jogadasDosTreinos, resumoTreinos, textoTreinos } from './treinos-rec.js';
import { ciclosComoAvaliacoes } from './ciclos.js';

function exigirProfessor(eu) { if (!eu.professor) throw erro('Só o professor pode fazer isso.', 403); }
const ehTeste = (a) => /teste/i.test((a && a.nome) || '');
const CACHE_MS = 300000;
const cacheAtivo = () => String(process.env.GCLOUD_PROJECT || '') !== 'demo-english-app';
const cacheGeral = new Map();
const cacheAluno = new Map();
const cacheRecuperacoes = new Map();
let contextoCache = null;
const um = (v) => Math.round(v * 10) / 10;
const quando = (t) => (t && t.toDate ? t.toDate() : t instanceof Date ? t : null);
const dataBr = (t) => { const d = quando(t); return d ? d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''; };

function qDoDoc(d) {
  let questoes = [], tda = null;
  try { questoes = JSON.parse(d.questoesJson || '[]'); } catch (e) { /* sem questões */ }
  if (d.tipo === 'tda') { try { tda = JSON.parse(d.tdaJson || 'null'); } catch (e) { /* sem TDA */ } }
  return { id: d.id, tipo: d.tipo, serie: d.serie, mes: d.mes || '', titulo: d.titulo, questoes, tda };
}

function rDoDoc(d) {
  let detalhe = null;
  try { detalhe = d.detalheJson ? JSON.parse(d.detalheJson) : null; } catch (e) { /* sem detalhe */ }
  return { ...d, detalhe };
}

/** Tudo o que os relatórios usam, já sem os alunos de teste. */
async function contexto() {
  if (cacheAtivo() && contextoCache && contextoCache.ate > Date.now()) return contextoCache.v;
  const [al, qs, rs, ciclos] = await Promise.all([
    db().collection('alunos').select('email', 'nome', 'turma', 'serie', 'resumoNivel').get(),
    db().collection('questionarios').select('id', 'tipo', 'serie', 'mes', 'titulo', 'questoesJson', 'tdaJson').get(),
    db().collection('respostas').select('email', 'turma', 'questionarioId', 'percentual', 'percentualTda', 'percentualRec', 'pontuacao', 'total', 'origem', 'respondidoEm', 'detalheJson').get(),
    ciclosComoAvaliacoes(),
  ]);
  const niv = await calcularNiveis(al.docs);
  const alunos = al.docs.map((d) => d.data()).filter((a) => !ehTeste(a));
  const reais = new Set(alunos.map((a) => a.email));
  const v = {
    alunos, niveis: niv.niveis, faixas: niv.faixas,
    // Os ciclos de jogos entram como avaliações "Jogos" (igual ao app atual).
    questionarios: qs.docs.map((d) => qDoDoc(d.data())).concat(ciclos),
    respostas: rs.docs.map((d) => rDoDoc(d.data())).filter((r) => reais.has(r.email) && typeof r.percentual === 'number'),
  };
  if (cacheAtivo()) contextoCache = { v, ate: Date.now() + CACHE_MS };
  return v;
}

/** Acertos por tópico. Só respostas com detalhe por questão (online ou impressas com letras); na TDA, cada critério da rubrica. */
export function acertosPorTopico(questionarios, respostas) {
  const porId = Object.fromEntries(questionarios.map((q) => [q.id, q]));
  const res = {};
  const somar = (q, topico, valor) => {
    const chave = q.serie + '|' + topico.toLowerCase();
    res[chave] = res[chave] || { serie: q.serie, topico, respostas: 0, acertos: 0, questionarios: new Set() };
    res[chave].respostas += 1;
    res[chave].acertos += valor;
    res[chave].questionarios.add(q.id);
  };
  respostas.forEach((r) => {
    const q = porId[r.questionarioId];
    if (!q || !r.detalhe) return;
    if (q.tipo === 'tda' && q.tda && Array.isArray(r.detalhe.rubrica)) {
      // Nível 4 = 100%, 3 = 75%, 2 = 50%, 1 = 25%.
      r.detalhe.rubrica.forEach((nivel, i) => { if (q.tda.rubrica[i]) somar(q, 'TDA – ' + q.tda.rubrica[i].criterio, nivel / 4); });
      return;
    }
    if (!Array.isArray(r.detalhe.acertos)) return;
    r.detalhe.acertos.forEach((ok, i) => { if (q.questoes[i]) somar(q, q.questoes[i].topico || 'Geral', ok ? 1 : 0); });
  });
  return Object.values(res).map((t) => ({
    serie: t.serie, topico: t.topico, respostas: t.respostas, acertos: um(t.acertos),
    percentual: um((t.acertos / t.respostas) * 100), questionarios: [...t.questionarios],
  }));
}

function geral(ctx) {
  const mesDe = Object.fromEntries(ctx.questionarios.map((q) => [q.id, q.mes]));
  const turmas = [...new Map(ctx.alunos.map((a) => [a.turma, { turma: a.turma, serie: a.serie }])).values()]
    .sort((a, b) => a.serie.localeCompare(b.serie) || a.turma.localeCompare(b.turma))
    .map((t) => {
      const daTurma = ctx.alunos.filter((a) => a.turma === t.turma).map((a) => ctx.niveis[a.email]);
      const avaliados = daTurma.filter(Boolean);
      const dist = Object.fromEntries(NIVEIS.map((n) => [n, 0]));
      avaliados.forEach((n) => { dist[n.nivel] += 1; });
      const porMes = {};
      ctx.respostas.filter((r) => r.turma === t.turma && mesDe[r.questionarioId]).forEach((r) => {
        const m = mesDe[r.questionarioId];
        porMes[m] = porMes[m] || { soma: 0, n: 0 };
        porMes[m].soma += r.percentual;
        porMes[m].n += 1;
      });
      return {
        turma: t.turma, serie: t.serie, alunos: daTurma.length, avaliados: avaliados.length,
        media: avaliados.length ? um(avaliados.reduce((s, n) => s + n.media, 0) / avaliados.length) : null,
        niveis: dist, evolucao: Object.keys(porMes).sort().map((m) => ({ mes: m, media: um(porMes[m].soma / porMes[m].n) })),
      };
    });
  return {
    turmas, niveis: NIVEIS,
    faixas: { basico: ctx.faixas.faixaBasico, intermediario: ctx.faixas.faixaIntermediario, avancado: ctx.faixas.faixaAvancado },
    topicos: acertosPorTopico(ctx.questionarios, ctx.respostas),
    alunos: ctx.alunos.map((a) => ({ email: a.email, nome: a.nome, turma: a.turma, nivel: (ctx.niveis[a.email] || {}).nivel || '' }))
      .sort((a, b) => a.turma.localeCompare(b.turma) || a.nome.localeCompare(b.nome, 'pt-BR')),
  };
}

export async function profRelatorioGeral(eu) {
  exigirProfessor(eu);
  const atual = cacheGeral.get(eu.email);
  if (cacheAtivo() && atual && atual.ate > Date.now()) return atual.v;
  const v = geral(await contexto());
  if (cacheAtivo()) cacheGeral.set(eu.email, { v, ate: Date.now() + CACHE_MS });
  return v;
}

/** Histórico de um aluno: cada avaliação (com a média acumulada e o nível), e o desempenho por tópico. */
export async function profEvolucaoAluno(eu, email) {
  exigirProfessor(eu);
  email = String(email || '').toLowerCase();
  const chave = eu.email + '|' + email;
  const atual = cacheAluno.get(chave);
  if (cacheAtivo() && atual && atual.ate > Date.now()) return atual.v;
  const [a, qs, rs, faixas, ciclos] = await Promise.all([
    db().collection('alunos').doc(email).get(), db().collection('questionarios').get(),
    db().collection('respostas').where('email', '==', email).get(), lerFaixas(), ciclosComoAvaliacoes(),
  ]);
  if (!a.exists) throw erro('Aluno não encontrado.');
  const porId = Object.fromEntries(qs.docs.map((d) => qDoDoc(d.data())).concat(ciclos).map((q) => [q.id, q]));
  const respostas = rs.docs.map((d) => rDoDoc(d.data())).filter((r) => porId[r.questionarioId] && typeof r.percentual === 'number')
    .sort((x, y) => porId[x.questionarioId].mes.localeCompare(porId[y.questionarioId].mes)
      || ((quando(x.respondidoEm) || 0) - (quando(y.respondidoEm) || 0)));
  let soma = 0;
  const avaliacoes = respostas.map((r, i) => {
    const q = porId[r.questionarioId];
    soma += r.percentual;
    const acumulada = um(soma / (i + 1));
    const tda = typeof r.percentualTda === 'number' ? r.percentualTda : null;
    return {
      titulo: q.titulo, tipo: q.tipo, mes: q.mes, data: dataBr(r.respondidoEm), origem: r.origem,
      pontuacao: r.pontuacao, total: r.total, percentual: r.percentual,
      // TDA em que a reescrita ou a recuperação subiu a nota: mostra de onde veio.
      notaTda: tda != null && tda !== r.percentual ? tda : null, recuperacao: r.percentualRec != null ? r.percentualRec : null,
      mediaAcumulada: acumulada, nivel: nivelDe(acumulada, faixas),
    };
  });
  const topicos = acertosPorTopico(Object.values(porId), respostas)
    .map((t) => ({ topico: t.topico, respostas: t.respostas, acertos: t.acertos, percentual: t.percentual }))
    .sort((x, y) => x.percentual - y.percentual);
  const ultima = avaliacoes[avaliacoes.length - 1];
  const v = {
    nome: a.data().nome, turma: a.data().turma, email,
    media: ultima ? ultima.mediaAcumulada : null, nivel: ultima ? ultima.nivel : '', avaliacoes, topicos,
  };
  if (cacheAtivo()) cacheAluno.set(chave, { v, ate: Date.now() + CACHE_MS });
  return v;
}

// ---------- Recuperações ----------

const SITUACAO_REC = { indicado: 'Indicado', liberada: '🟢 Liberada', iniciada: 'Começou', concluida: '✅ Concluída' };

/** Uma linha por aluno indicado, em todas as TDAs: notas (0–100), treinos, atividades e saídas da tela. */
async function linhasRecuperacao(ctx) {
  const recs = (await db().collection('recuperacoes').select('email', 'tdaId', 'turma', 'mes', 'avaliacao', 'liberadoAte', 'concluidaEm', 'nota').get()).docs.map((d) => d.data());
  const nomes = Object.fromEntries(ctx.alunos.map((a) => [a.email, a.nome]));
  const porId = Object.fromEntries(ctx.questionarios.map((q) => [q.id, q]));
  const notas = Object.fromEntries(ctx.respostas.map((r) => [r.questionarioId + '~' + r.email, r]));
  const validas = recs.filter((r) => nomes[r.email] && porId[r.tdaId]);
  const jogadas = await jogadasDosTreinos(validas);
  const agora = Date.now();
  return validas.map((r) => {
    const q = porId[r.tdaId];
    const n = notas[r.tdaId + '~' + r.email] || {};
    const a = r.avaliacao;
    const situacao = r.concluidaEm ? 'concluida' : r.liberadoAte > agora ? 'liberada'
      : a || Object.keys(r.treinos || {}).length ? 'iniciada' : 'indicado';
    const treinos = resumoTreinos(r, (q.tda && q.tda.habilidades) || [], jogadas);
    return {
      turma: r.turma, nome: nomes[r.email], email: r.email, tda: q.titulo, mes: q.mes,
      notaTda: typeof n.percentualTda === 'number' ? n.percentualTda : typeof n.percentual === 'number' ? n.percentual : null,
      treinos: treinos.habilidades.filter((h) => h.tentativas).map((h) => ({ nome: h.nome, melhor: h.melhor, atingiu: h.atingiu, encerrado: h.encerrado })),
      treinosTexto: textoTreinos(treinos),
      avaliacao: a ? { respondidas: a.respostas.length, total: a.questoes.length, concluida: !!a.concluidaEm, acertos: a.concluidaEm ? a.acertos : null,
        motivo: a.motivo || '', saidas: a.saidas || null } : null,
      notaRec: r.concluidaEm && r.nota != null ? r.nota : null,
      final: typeof n.percentual === 'number' ? n.percentual : null,
      situacao, situacaoTexto: SITUACAO_REC[situacao],
    };
  }).sort((x, y) => x.turma.localeCompare(y.turma) || x.nome.localeCompare(y.nome, 'pt-BR') || x.mes.localeCompare(y.mes));
}

export async function profRelatorioRecuperacoes(eu) {
  exigirProfessor(eu);
  const atual = cacheRecuperacoes.get(eu.email);
  if (cacheAtivo() && atual && atual.ate > Date.now()) return atual.v;
  const v = { linhas: await linhasRecuperacao(await contexto()) };
  if (cacheAtivo()) cacheRecuperacoes.set(eu.email, { v, ate: Date.now() + CACHE_MS });
  return v;
}

// ---------- Planilha (o navegador monta o .xlsx) ----------

/** As abas da planilha, iguais às da exportação do app atual: [{ nome, cabecalho, linhas }]. */
export async function profDadosPlanilha(eu) {
  exigirProfessor(eu);
  const ctx = await contexto();
  const g = geral(ctx);
  const abas = [];
  abas.push({ nome: 'Turmas', cabecalho: ['Turma', 'Alunos', 'Avaliados', 'Média (%)', ...NIVEIS],
    linhas: g.turmas.map((t) => [t.turma, t.alunos, t.avaliados, t.media == null ? '' : t.media, ...NIVEIS.map((n) => t.niveis[n])]) });

  // Alunos: uma coluna por questionário (do mês mais antigo ao mais recente).
  const qs = ctx.questionarios.slice().sort((a, b) => a.mes.localeCompare(b.mes) || a.serie.localeCompare(b.serie) || a.titulo.localeCompare(b.titulo));
  const nota = Object.fromEntries(ctx.respostas.map((r) => [r.questionarioId + '~' + r.email, r.percentual]));
  const alunos = ctx.alunos.slice().sort((a, b) => a.turma.localeCompare(b.turma) || a.nome.localeCompare(b.nome, 'pt-BR'));
  abas.push({ nome: 'Alunos', cabecalho: ['Turma', 'Nome', 'E-mail', 'Nível', 'Média (%)', 'Avaliações', ...qs.map((q) => `${q.titulo} (${q.serie} ${q.mes})`)],
    linhas: alunos.map((a) => {
      const n = ctx.niveis[a.email];
      return [a.turma, a.nome, a.email, n ? n.nivel : '', n ? n.media : '', n ? n.avaliacoes : 0, ...qs.map((q) => nota[q.id + '~' + a.email] ?? '')];
    }) });

  abas.push({ nome: 'Tópicos', cabecalho: ['Série', 'Tópico', 'Respostas', 'Acertos', 'Acerto (%)'],
    linhas: g.topicos.sort((a, b) => a.serie.localeCompare(b.serie) || a.percentual - b.percentual).map((t) => [t.serie, t.topico, t.respostas, t.acertos, t.percentual]) });

  // Grupos vigentes (o mês mais recente de cada turma). O app novo não guarda o nível do dia da formação: vai o atual.
  const grupos = (await db().collection('grupos').select('turma', 'mes', 'grupos').get()).docs.map((d) => d.data());
  const ultimo = {};
  grupos.forEach((x) => { if (!ultimo[x.turma] || x.mes > ultimo[x.turma].mes) ultimo[x.turma] = x; });
  const nomes = Object.fromEntries(ctx.alunos.map((a) => [a.email, a.nome]));
  const linhasG = [];
  Object.values(ultimo).sort((a, b) => a.turma.localeCompare(b.turma)).forEach((x) => {
    x.grupos.forEach((gr) => gr.membros.filter((e) => nomes[e]).sort((a, b) => nomes[a].localeCompare(nomes[b], 'pt-BR')).forEach((e) => {
      const n = ctx.niveis[e];
      linhasG.push([x.turma, x.mes, gr.numero, nomes[e], n ? n.nivel : '', n ? n.media : '']);
    }));
  });
  abas.push({ nome: 'Grupos', cabecalho: ['Turma', 'Mês', 'Grupo', 'Nome', 'Nível atual', 'Média atual (%)'],
    linhas: linhasG.length ? linhasG : [['', '', '', 'Nenhum grupo formado ainda', '', '']] });

  // Recuperações (notas de 0 a 10; vale a maior entre a TDA, a reescrita e a recuperação).
  const dez = (p) => (p == null ? '' : Math.round(p) / 10);
  const rec = await linhasRecuperacao(ctx);
  abas.push({ nome: 'Recuperações', cabecalho: ['Turma', 'Nome', 'TDA', 'Mês', 'Nota da TDA', 'Treinos', 'Atividades', 'Nota da recuperação', 'Nota final', 'Situação', 'Saídas da tela'],
    linhas: rec.length ? rec.map((l) => {
      const a = l.avaliacao;
      return [l.turma, l.nome, l.tda, l.mes, dez(l.notaTda), l.treinosTexto,
        a ? `${a.concluida ? a.acertos : a.respondidas}/${a.total}${a.motivo === 'tempo' ? ' (tempo acabou)' : a.concluida ? '' : ' (em andamento)'}` : '',
        l.notaRec == null ? '' : l.notaRec, dez(l.final), l.situacaoTexto.replace(/^\S+ /, ''),
        a && a.saidas && a.saidas.vezes ? `${a.saidas.vezes}x (${a.saidas.segundos} s)` : ''];
    }) : [['', 'Nenhuma recuperação ainda', '', '', '', '', '', '', '', '', '']] });
  return { abas, gerado: dataBr(new Date()) };
}
