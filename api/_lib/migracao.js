/**
 * Importar do app antigo (Apps Script): o professor escolhe o .json baixado no app antigo ("🚚 Exportar para o app novo")
 * e o navegador manda cada aba por partes. Aqui cada aba vira as coleções do app novo.
 * Regra: o mesmo id substitui (dá para importar de novo sem duplicar); o resto do app novo continua.
 *
 * Arquivo: { app, formato: 1, ano, virada, geradoEm, linhas, abas: { Nome: { cabecalho: [...], linhas: [[...]] } } }
 * Datas vêm como { _data: 'ISO' }; dentro dos JSON antigos, como "dd/MM/yyyy HH:mm" (horário de Brasília).
 */
import { FieldValue } from 'firebase-admin/firestore';
import { db, erro, esquecerAlunos } from './base.js';
import { idResposta, recalcularResumosNiveis } from './questionarios.js';
import { formatarTurma } from './alunos.js';
import { camposMissao } from './degraus.js';
import { habilidadeDe, carregarExtras } from './habilidades.js';

/** Ordem da importação (cada aba pode precisar das anteriores) e o que cada uma vira. */
export const ABAS_MIGRACAO = [
  ['Config', 'faixas dos níveis, cores das diárias e trimestres'],
  ['HabilidadesExtras', 'habilidades criadas'],
  ['Alunos', 'alunos'],
  ['Questionarios', 'questionários e TDAs'],
  ['Aberturas', 'turmas com tempo aberto'],
  ['Casos', 'casos, treinos e exercícios'],
  ['Ciclos', 'ciclos de jogos'],
  ['Grupos', 'grupos do mês'],
  ['Reescritas', 'reescritas das TDAs'],
  ['Recuperacoes', 'recuperações das TDAs'],
  ['PacotesRec', 'pacotes de questões da recuperação'],
  ['Respostas', 'notas (questionários, TDAs e ciclos)'],
  ['Entregas', 'entregas das TDAs'],
  ['RascunhosEntrega', 'rascunhos das TDAs'],
  ['RascunhosTda', 'rascunhos da correção com IA'],
  ['Jogadas', 'jogadas'],
  ['Periodos', 'períodos das diárias'],
  ['Aulas', 'aulas das diárias'],
  ['EntregasDiarias', 'marcações das diárias'],
  ['Fichas', 'fichas editadas'],
  ['FichasLidas', 'fichas lidas'],
  ['Virada', 'rascunho da promoção'],
];
/** Abas que não vêm: as turmas saem dos alunos; o desempenho é só medição do app antigo. */
export const ABAS_IGNORADAS = { Turmas: 'as turmas saem da lista de alunos', Desempenho: 'medição de velocidade do app antigo' };
const NOMES = new Set(ABAS_MIGRACAO.map((a) => a[0]));
/** Abas que precisam vir inteiras (as linhas de um mesmo documento podem estar espalhadas). */
export const ABAS_INTEIRAS = ['Grupos', 'Virada', 'Config'];

const SUFIXO_REESCRITA = '#r';
const FUSO_MS = 3 * 60 * 60 * 1000; // Brasília (UTC−3, sem horário de verão)

function exigirProfessor(eu) { if (!eu.professor) throw erro('Só o professor pode fazer isso.', 403); }

// ---------- Valores ----------

const texto = (v) => (v == null ? '' : String(v)).trim();
const emailDe = (v) => texto(v).toLowerCase();
const num = (v) => (v === '' || v == null || isNaN(Number(v)) ? 0 : Number(v));

/** Data do arquivo: { _data }, ISO, "dd/MM/yyyy HH:mm" (Brasília) ou ms. Vazio = null. */
export function data(v) {
  if (v == null || v === '') return null;
  if (v instanceof Date) return v;
  if (typeof v === 'object' && v._data) return new Date(v._data);
  if (typeof v === 'number') return v > 0 ? new Date(v) : null;
  const s = String(v).trim();
  const br = s.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:[ ,]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (br) return new Date(Date.UTC(+br[3], +br[2] - 1, +br[1], +(br[4] || 0), +(br[5] || 0), +(br[6] || 0)) + FUSO_MS);
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) { const d = new Date(s); return isNaN(d) ? null : d; }
  if (/^\d{10,}$/.test(s)) return new Date(Number(s));
  return null;
}
const ms = (v) => { const d = data(v); return d ? d.getTime() : 0; };

/** "AAAA-MM-DD" no horário de Brasília (datas da planilha chegam como meia-noite de Brasília). */
export function dia(v) {
  if (typeof v === 'string') {
    const s = v.trim().replace(/^'/, '');
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    if (/^\d{4}-\d{2}$/.test(s)) return s + '-01';
  }
  const d = data(v);
  return d ? new Date(d.getTime() - FUSO_MS).toISOString().slice(0, 10) : '';
}
export const mes = (v) => {
  if (typeof v === 'string' && /^'?\d{4}-\d{2}$/.test(v.trim())) return v.trim().replace(/^'/, '');
  return dia(v).slice(0, 7);
};

function json(v, padrao) {
  if (v && typeof v === 'object' && !v._data) return v;
  if (!texto(v)) return padrao;
  try { return JSON.parse(String(v)); } catch (e) { return padrao; }
}
const comoTexto = (v) => (v && typeof v === 'object' ? JSON.stringify(v) : texto(v));
const membrosDe = (v, email) => { const l = texto(v).split(',').map(emailDe).filter((e) => e.includes('@')); return l.length ? [...new Set(l)] : (email ? [email] : []); };
const baseTda = (qid) => String(qid).replace(/#r$/, '');

/** Linhas → objetos pelo cabeçalho. */
export function objetos(cabecalho, linhas) {
  const cab = (cabecalho || []).map(texto);
  return (linhas || []).map((l) => Object.fromEntries(cab.map((c, i) => [c, l[i] === undefined ? '' : l[i]])));
}

// ---------- Conversão de uma aba ----------

/**
 * Converte as linhas de uma aba. ctx: { agora, professores:Set, questionarios:Set, aulas:Map(id → {turma,data}), alunos:Map(email → turma) }.
 * Devolve { docs: [{ col, id, dados, merge }], avisos: [texto] }.
 */
export function converterAba(nome, cabecalho, linhas, ctx) {
  const L = objetos(cabecalho, linhas);
  const docs = [];
  const avisos = [];
  const pular = {};
  const contarPulo = (motivo) => { pular[motivo] = (pular[motivo] || 0) + 1; };
  const por = (col, id, dados, merge) => docs.push({ col, id: String(id), dados, merge: !!merge });
  const agora = ctx.agora || new Date();

  switch (nome) {
    case 'Config': {
      const v = Object.fromEntries(L.map((l) => [texto(l.chave), l.valor]));
      const g = {};
      [['faixa_basico', 'faixaBasico'], ['faixa_intermediario', 'faixaIntermediario'], ['faixa_avancado', 'faixaAvancado'],
        ['diaria_verde', 'diariaVerde'], ['diaria_amarelo', 'diariaAmarelo'], ['diaria_laranja', 'diariaLaranja']]
        .forEach(([a, b]) => { if (texto(v[a]) !== '' && !isNaN(Number(v[a]))) g[b] = Number(v[a]); });
      const tri = json(v.trimestres_jogos, null);
      if (Array.isArray(tri) && tri.length) g.trimestresJogos = JSON.stringify(tri);
      if (Object.keys(g).length) por('config', 'geral', g, true);
      break;
    }
    case 'HabilidadesExtras':
      L.forEach((l) => {
        if (!texto(l.id)) return;
        por('habilidadesExtras', texto(l.id), {
          id: texto(l.id), serie: texto(l.serie), nome: texto(l.nome), codigo: texto(l.codigo),
          chaves: texto(l.chaves).split(',').map((c) => c.trim()).filter(Boolean), criadoEm: data(l.criado_em) || agora,
        });
      });
      break;
    case 'Alunos':
      L.forEach((l) => {
        const email = emailDe(l.email);
        if (!email.includes('@')) return;
        const turma = formatarTurma(l.turma);
        if (!turma) { contarPulo(`turma fora do padrão 6ºA…9ºZ (ex.: "${texto(l.turma)}")`); return; }
        por('alunos', email, {
          email, nome: texto(l.nome), turma, serie: turma.slice(0, 2),
          criadoEm: data(l.cadastrado_em) || agora, atualizadoEm: data(l.atualizado_em) || agora,
        }, true);
      });
      break;
    case 'Questionarios':
      L.forEach((l) => {
        const id = texto(l.id);
        if (!id) return;
        const tda = texto(l.tipo) === 'tda';
        const q = json(l.questoes_json, tda ? null : []);
        por('questionarios', id, {
          id, tipo: texto(l.tipo) || 'mensal', serie: texto(l.serie), mes: mes(l.mes), titulo: texto(l.titulo), conteudo: texto(l.conteudo),
          status: texto(l.status) || 'rascunho', monitorar: texto(l.monitorar).toUpperCase().replace('NAO', 'NÃO') !== 'NÃO',
          tempo: num(l.tempo_min), cor: texto(l.cor),
          questoesJson: tda ? '[]' : JSON.stringify(Array.isArray(q) ? q : []), total: tda || !Array.isArray(q) ? 0 : q.length,
          ...(tda ? { tdaJson: JSON.stringify(q) } : {}),
          aberturas: {}, aberturasReescrita: {}, criadoEm: data(l.criado_em) || agora, atualizadoEm: agora,
        });
      });
      break;
    case 'Aberturas':
      L.forEach((l) => {
        const qid = texto(l.questionario_id);
        const base = baseTda(qid);
        const turma = formatarTurma(l.turma);
        if (!turma || !ctx.questionarios.has(base)) return;
        const campo = qid.endsWith(SUFIXO_REESCRITA) ? 'aberturasReescrita' : 'aberturas';
        por('questionarios', base, { [campo]: { [turma]: ms(l.aberto_ate) } }, true);
      });
      break;
    case 'Casos':
      L.forEach((l) => {
        const id = texto(l.id);
        const d = json(l.dados_json, null);
        if (!id || !d) return;
        const serie = texto(l.serie) || texto(d.serie);
        if (d.avulso) { exerciciosDoAvulso(id, serie, texto(l.status), d, ctx).forEach((x) => (x.erro ? contarPulo(x.erro) : por('exercicios', x.id, x))); return; }
        const c = {
          id, serie, mes: mes(l.mes) || texto(d.mes), titulo: texto(l.titulo) || texto(d.titulo), status: texto(l.status) || 'rascunho',
          numero: d.numero || '', travas: (d.travas || []).length, ...camposMissao(d, id), dadosJson: JSON.stringify(d),
          criadoEm: data(l.criado_em) || agora, atualizadoEm: agora,
        };
        if (d.recuperacao) Object.assign(c, { status: 'rec', recTda: texto(d.recuperacao.questionario_id), recEmail: emailDe(d.recuperacao.email) });
        if (d.reforco) Object.assign(c, { status: 'reforco', reforcoEmail: emailDe(d.reforco.email), missao: id, degrau: 0, ordem: 0, tema: '' });
        por('casos', id, c);
      });
      break;
    case 'Ciclos':
      L.forEach((l) => {
        const id = texto(l.id);
        if (!id) return;
        const ext = json(l.extensoes_json, {});
        const refs = json(l.reforcos_json, {});
        por('ciclos', id, {
          id, turma: formatarTurma(l.turma) || texto(l.turma), serie: texto(l.serie), mes: mes(l.mes), titulo: texto(l.titulo),
          missoes: json(l.missoes_json, []).map(String), prazo: dia(l.prazo), status: texto(l.status) || 'aberto',
          extensoes: Array.isArray(ext) ? ext : Object.entries(ext).map(([email, prazo]) => ({ email: emailDe(email), prazo: dia(prazo) })),
          reforco: Math.min(Math.max(num(l.reforco), 0), 2),
          reforcos: Array.isArray(refs) ? refs : Object.entries(refs).map(([email, missoes]) => ({ email: emailDe(email), missoes: (missoes || []).map(String) })),
          criadoEm: data(l.criado_em) || agora, fechadoEm: data(l.fechado_em),
        });
      });
      break;
    case 'Grupos': {
      const docsG = new Map();
      L.forEach((l) => {
        const turma = formatarTurma(l.turma);
        const m = mes(l.mes);
        const email = emailDe(l.email);
        if (!turma || !m || !email.includes('@')) return;
        const k = turma + '~' + m;
        if (!docsG.has(k)) docsG.set(k, { turma, mes: m, grupos: new Map(), aplicadoEm: null });
        const g = docsG.get(k);
        const n = num(l.grupo);
        if (!g.grupos.has(n)) g.grupos.set(n, []);
        g.grupos.get(n).push(email);
        const quando = data(l.aplicado_em);
        if (quando && (!g.aplicadoEm || quando > g.aplicadoEm)) g.aplicadoEm = quando;
      });
      docsG.forEach((g, k) => {
        const grupos = [...g.grupos.entries()].sort((a, b) => a[0] - b[0]).map(([numero, membros]) => ({ numero, membros }));
        por('grupos', k, { turma: g.turma, mes: g.mes, tamanho: Math.max(...grupos.map((x) => x.membros.length)), grupos, aplicadoEm: g.aplicadoEm || agora });
      });
      break;
    }
    case 'Reescritas':
      L.forEach((l) => {
        const tdaId = texto(l.questionario_id);
        const corr = json(l.correcao_json, {}) || {};
        membrosDe(l.membros, emailDe(l.email)).forEach((m) => {
          const c = corr[m];
          por('reescritas', idResposta(tdaId, m), {
            tdaId, email: m, turma: formatarTurma(l.turma) || texto(l.turma), titulo: texto(l.titulo), texto: texto(l.texto), formato: texto(l.formato) || 'html',
            saidas: json(l.saidas_json, {}) || {}, enviadoEm: data(l.enviado_em) || agora, atualizadoEm: data(l.atualizado_em) || agora,
            correcao: c ? { pontuacao: num(c.pontuacao), total: num(c.total), percentual: num(c.percentual), detalhe: c.detalhe || null, corrigidoEm: data(c.corrigido_em) || data(l.corrigido_em) || agora } : null,
          });
        });
      });
      break;
    case 'Recuperacoes':
      L.forEach((l) => {
        const tdaId = texto(l.questionario_id);
        const email = emailDe(l.email);
        if (!tdaId || !email) return;
        const d = json(l.dados_json, {}) || {};
        const a = d.avaliacao;
        por('recuperacoes', idResposta(tdaId, email), {
          tdaId, email, turma: formatarTurma(l.turma) || texto(l.turma), indicadoEm: data(l.indicado_em) || agora, liberadoAte: ms(l.liberado_ate),
          nota: d.concluida_em && d.nota != null ? num(d.nota) : null, concluidaEm: data(d.concluida_em),
          avaliacao: a ? {
            iniciadaEm: data(a.iniciada_em) || agora, questoes: a.questoes || [], respostas: a.respostas || [], saidas: a.saidas || { vezes: 0, segundos: 0 },
            concluidaEm: data(a.concluida_em), acertos: a.acertos == null ? null : num(a.acertos), motivo: a.motivo || '', reaberta: !!a.reaberta, reaberturas: num(a.reaberturas),
          } : null,
          treinos: d.treinos || {}, origens: d.origens || [], treinosConcluidosEm: data(d.treinos_concluidos_em),
          atualizadoEm: data(l.atualizado_em) || agora,
        });
      });
      break;
    case 'PacotesRec':
      L.forEach((l) => {
        const tdaId = texto(l.questionario_id);
        if (!tdaId) return;
        por('pacotesRec', tdaId, { tdaId, itens: json(l.itens_json, []) || [], criadoEm: data(l.criado_em) || agora, editadoEm: null });
      });
      break;
    case 'Respostas':
      L.forEach((l) => {
        const qid = texto(l.questionario_id);
        const email = emailDe(l.email);
        if (!qid || !email.includes('@')) return;
        const p = num(l.percentual);
        const origem = texto(l.origem) || 'online';
        por('respostas', idResposta(qid, email), {
          questionarioId: qid, email, turma: formatarTurma(l.turma) || texto(l.turma), pontuacao: num(l.pontuacao), total: num(l.total), percentual: p,
          detalheJson: comoTexto(l.acertos_json), origem, respondidoEm: data(l.respondido_em) || agora,
          ...(origem === 'tda' ? { percentualTda: p } : {}),
        });
      });
      break;
    case 'Entregas':
      L.forEach((l) => {
        const tdaId = texto(l.questionario_id);
        if (!tdaId) return;
        membrosDe(l.membros, emailDe(l.email)).forEach((m) => por('entregas', idResposta(tdaId, m), {
          tdaId, email: m, turma: formatarTurma(l.turma) || texto(l.turma), titulo: texto(l.titulo), texto: texto(l.texto),
          formato: texto(l.formato) === 'html' ? 'html' : 'texto', link: texto(l.link), origem: texto(l.origem) || 'online',
          saidas: json(l.saidas_json, {}) || {}, anexos: json(l.anexos_json, []) || [],
          enviadoEm: data(l.enviado_em) || agora, atualizadoEm: data(l.atualizado_em) || agora,
        }));
      });
      break;
    case 'RascunhosEntrega':
      L.forEach((l) => {
        const qid = texto(l.questionario_id);
        const chave = texto(l.chave);
        if (!qid || !chave.includes('@')) { if (chave.startsWith('g:')) contarPulo('rascunho de TDA em grupo (o grupo continua do texto que já enviou)'); return; }
        const rw = qid.endsWith(SUFIXO_REESCRITA);
        por('rascunhos', idResposta(qid, chave.toLowerCase()), {
          tdaId: baseTda(qid), ...(rw ? { alvo: 'reescrita' } : {}), email: chave.toLowerCase(),
          titulo: texto(l.titulo), texto: texto(l.texto), link: rw ? '' : texto(l.link), atualizadoEm: data(l.atualizado_em) || agora,
        });
      });
      break;
    case 'RascunhosTda':
      L.forEach((l) => {
        const qid = texto(l.questionario_id);
        const email = emailDe(l.email);
        const r = json(l.rascunho_json, null);
        if (!qid || !email || !r) return;
        por('rascunhosIa', idResposta(qid, email), {
          tdaId: baseTda(qid), alvo: qid.endsWith(SUFIXO_REESCRITA) ? 'reescrita' : 'tda', email, rascunho: r, criadoEm: data(l.criado_em) || agora,
        });
      });
      break;
    case 'Jogadas':
      L.forEach((l) => {
        const casoId = texto(l.caso_id);
        const email = emailDe(l.email);
        const numero = num(l.numero) || 1;
        if (!casoId || !email) return;
        const id = `${casoId}~${email}~${numero}`;
        por('jogadas', id, {
          id, casoId, email, numero, status: texto(l.status) || 'andamento', pontos: num(l.pontos), total: num(l.total) || 100,
          estadoJson: comoTexto(l.estado_json) || 'null', finalTexto: texto(l.final_texto), finalFeedback: texto(l.final_feedback),
          professor: ctx.professores.has(email), iniciadoEm: data(l.iniciado_em) || agora, atualizadoEm: data(l.atualizado_em) || agora,
          concluidoEm: data(l.concluido_em),
        });
      });
      break;
    case 'Periodos':
      L.forEach((l) => {
        const id = texto(l.id);
        if (!id) return;
        por('periodos', id, { id, nome: texto(l.nome), inicio: dia(l.inicio), fim: dia(l.fim), status: texto(l.status) || 'aberto', fechadoEm: data(l.fechado_em) });
      });
      break;
    case 'Aulas':
      L.forEach((l) => {
        const id = texto(l.id);
        if (!id) return;
        por('aulas', id, { id, turma: formatarTurma(l.turma) || texto(l.turma), data: dia(l.data), descricao: texto(l.descricao), criadoEm: data(l.criado_em) || agora });
      });
      break;
    case 'EntregasDiarias':
      L.forEach((l) => {
        const aulaId = texto(l.aula_id);
        const email = emailDe(l.email);
        const aula = ctx.aulas.get(aulaId);
        if (!aula) { contarPulo('marcação de aula que não existe mais'); return; }
        if (!email || !texto(l.status)) return;
        por('marcacoes', aulaId + '~' + email, { aulaId, email, turma: aula.turma, data: aula.data, status: texto(l.status).toUpperCase(), atualizadoEm: data(l.atualizado_em) || agora });
      });
      break;
    case 'Fichas':
      L.forEach((l) => {
        const habId = texto(l.hab_id);
        const ficha = json(l.ficha_json, null);
        if (!habId || !ficha) return;
        por('fichas', habId, { habId, ficha, atualizadoEm: data(l.atualizado_em) || agora });
      });
      break;
    case 'FichasLidas': {
      const porEmail = new Map();
      L.forEach((l) => {
        const email = emailDe(l.email);
        if (!email || !texto(l.hab_id)) return;
        if (!porEmail.has(email)) porEmail.set(email, new Set());
        porEmail.get(email).add(texto(l.hab_id));
      });
      porEmail.forEach((ids, email) => por('fichasLidas', email, { ids: FieldValue.arrayUnion(...ids), atualizadoEm: agora }, true));
      break;
    }
    case 'Virada': {
      const plano = [];
      L.forEach((l) => {
        const email = emailDe(l.email);
        const de = ctx.alunos.get(email);
        if (!de) return;
        const nova = texto(l.turma_nova).toUpperCase() === 'SAI' ? 'SAI' : formatarTurma(l.turma_nova);
        plano.push({ email, de, nova });
      });
      if (plano.length) por('config', 'virada', { plano, planoSalvoEm: agora }, true);
      break;
    }
    default:
      throw erro(`Aba "${nome}" não é importada.`);
  }
  Object.entries(pular).forEach(([motivo, n]) => avisos.push(`${nome}: ${n} ficaram de fora (${motivo}).`));
  return { docs, avisos };
}

/** Exercícios avulsos do app antigo (casos ocultos) → exercícios do app novo (um por cadeado). */
export function exerciciosDoAvulso(casoId, serie, status, d, ctx) {
  return (d.travas || []).map((t, i) => {
    const e = (t.etiquetas || [])[0] || {};
    const hab = d.materialHab || ((ctx.habilidadeDe || habilidadeDe)(serie, e.foco, e.codigo) || {}).id;
    if (!hab) return { erro: 'exercício sem habilidade conhecida' };
    const base = { id: `mig-${casoId}-${i + 1}`.replace(/[^\w-]/g, '-'), serie, hab, foco: texto(e.foco), liberado: status === 'aberto', lote: 'app-antigo', criadoEm: ctx.agora || new Date() };
    const montar = (t.partes || []).find((p) => p.tipo === 'montar');
    const escolha = (t.partes || []).find((p) => p.tipo === 'escolha');
    const pista = (t.partes || []).find((p) => p.tipo === 'pista');
    if (montar && (montar.blocos || []).length) {
      const certa = montar.blocos.indexOf(((montar.resposta || [])[0] || [])[0]);
      if (certa < 0) return { erro: 'exercício de completar sem resposta' };
      return { ...base, tipo: 'completar', frase: texto(montar.frase), opcoes: montar.blocos.map(texto), certa, dica: texto((t.dicas || [])[0]) || 'Leia a frase inteira.', figura: texto(montar.figura) };
    }
    if (escolha && pista) {
      const txt = texto(((pista.blocos || []).find((b) => b.tipo === 'texto') || {}).texto);
      return { ...base, tipo: 'leitura', texto: txt, pergunta: texto(escolha.pergunta), opcoes: (escolha.opcoes || []).map(texto), certa: num(escolha.resposta) };
    }
    return { erro: 'exercício em formato desconhecido' };
  });
}

// ---------- Ações ----------

/** O que dá para importar e os alunos do app novo (para escolher de quem apagar os registros de teste). */
export async function profMigracaoInfo(eu) {
  exigirProfessor(eu);
  const s = await db().collection('alunos').select('nome', 'turma').get();
  return {
    abas: ABAS_MIGRACAO.map(([nome, descricao]) => ({ nome, descricao, inteira: ABAS_INTEIRAS.includes(nome) })),
    ignoradas: ABAS_IGNORADAS,
    alunos: s.docs.map((d) => ({ email: d.id, nome: d.get('nome'), turma: d.get('turma') })).sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR')),
  };
}

/** Coleções com registros do aluno (campo "email") e os treinos montados para ele. */
const REGISTROS_DO_ALUNO = ['respostas', 'jogadas', 'entregas', 'rascunhos', 'rascunhosIa', 'reescritas', 'recuperacoes', 'marcacoes', 'historicoTda'];

/** Apaga só os REGISTROS dos alunos escolhidos no app novo (o cadastro fica). Devolve quantos documentos saíram. */
export async function profMigracaoLimpar(eu, emails) {
  exigirProfessor(eu);
  const lista = [...new Set((Array.isArray(emails) ? emails : []).map(emailDe).filter((e) => e.includes('@')))];
  let apagados = 0;
  for (const email of lista) {
    const consultas = REGISTROS_DO_ALUNO.map((c) => db().collection(c).where('email', '==', email))
      .concat([db().collection('casos').where('reforcoEmail', '==', email), db().collection('casos').where('recEmail', '==', email)]);
    for (const q of consultas) {
      const s = await q.select().get();
      for (let i = 0; i < s.size; i += 400) {
        const lote = db().batch();
        s.docs.slice(i, i + 400).forEach((d) => lote.delete(d.ref));
        await lote.commit();
      }
      apagados += s.size;
    }
    const lidas = db().collection('fichasLidas').doc(email);
    if ((await lidas.get()).exists) { await lidas.delete(); apagados++; }
  }
  await recalcularResumosNiveis(lista);
  return { apagados, alunos: lista.length };
}

/** O que cada aba precisa já estar no banco. */
async function contexto(nome) {
  const ctx = { agora: new Date(), professores: new Set(String(process.env.PROFESSORES || '').split(/[,;\s]+/).map(emailDe).filter(Boolean)) };
  if (nome === 'Aberturas') ctx.questionarios = new Set((await db().collection('questionarios').select().get()).docs.map((d) => d.id));
  if (nome === 'EntregasDiarias') ctx.aulas = new Map((await db().collection('aulas').select('turma', 'data').get()).docs.map((d) => [d.id, { turma: d.get('turma'), data: d.get('data') }]));
  if (nome === 'Virada') ctx.alunos = new Map((await db().collection('alunos').select('turma').get()).docs.map((d) => [d.id, d.get('turma')]));
  if (nome === 'Casos') await carregarExtras(true);
  return ctx;
}

/** Converte e grava uma parte de uma aba. Devolve { gravados, avisos }. */
export async function profMigrarParte(eu, nome, cabecalho, linhas) {
  exigirProfessor(eu);
  if (!NOMES.has(String(nome))) throw erro(`Aba "${nome}" não é importada.`);
  if (!Array.isArray(cabecalho) || !Array.isArray(linhas)) throw erro('Parte inválida.');
  const ctx = await contexto(nome);
  const { docs, avisos } = converterAba(nome, cabecalho, linhas, ctx);
  for (let i = 0; i < docs.length; i += 400) {
    const lote = db().batch();
    docs.slice(i, i + 400).forEach((x) => {
      const ref = db().collection(x.col).doc(x.id);
      if (x.merge) lote.set(ref, x.dados, { merge: true }); else lote.set(ref, x.dados);
    });
    await lote.commit();
  }
  if (nome === 'Respostas') {
    await recalcularResumosNiveis(docs.filter((d) => d.col === 'respostas').map((d) => d.dados.email));
  }
  if (nome === 'Alunos') esquecerAlunos();
  return { gravados: docs.length, avisos };
}

/**
 * Depois de todas as abas: a nota que vale nas TDAs (a maior entre a TDA, a reescrita e a recuperação)
 * e a última virada feita no app antigo.
 */
export async function profMigracaoFim(eu, virada) {
  exigirProfessor(eu);
  const [resp, rws, recs] = await Promise.all([
    db().collection('respostas').where('origem', '==', 'tda').get(),
    db().collection('reescritas').select('correcao').get(),
    db().collection('recuperacoes').select('nota', 'concluidaEm').get(),
  ]);
  const rw = new Map(rws.docs.filter((d) => d.get('correcao')).map((d) => [d.id, Number(d.get('correcao').percentual)]));
  const rec = new Map(recs.docs.filter((d) => d.get('concluidaEm') && d.get('nota') != null).map((d) => [d.id, Number(d.get('nota')) * 10]));
  const mudar = [];
  resp.docs.forEach((d) => {
    const r = d.data();
    const tda = typeof r.percentualTda === 'number' ? r.percentualTda : Number(r.percentual) || 0;
    const x = rec.has(d.id) ? rec.get(d.id) : -1;
    const vale = Math.max(tda, rw.has(d.id) ? rw.get(d.id) : -1, x);
    if (vale !== r.percentual || r.percentualTda !== tda || (x >= 0) !== (r.percentualRec != null)) mudar.push([d.ref, { percentualTda: tda, percentual: vale, percentualRec: x >= 0 ? x : null }, r.email]);
  });
  for (let i = 0; i < mudar.length; i += 400) {
    const lote = db().batch();
    mudar.slice(i, i + 400).forEach(([ref, campos]) => lote.update(ref, campos));
    await lote.commit();
  }
  await recalcularResumosNiveis(mudar.map(([, , email]) => email));
  if (virada && Number(virada.ano)) {
    const feita = { ano: Number(virada.ano), em: Number(virada.em) || Date.now(), quando: texto(virada.quando) };
    const atual = (await db().collection('config').doc('virada').get()).data() || {};
    if (!atual.feita || atual.feita.ano < feita.ano) await db().collection('config').doc('virada').set({ feita }, { merge: true });
  }
  esquecerAlunos();
  return { notasTda: mudar.length };
}
