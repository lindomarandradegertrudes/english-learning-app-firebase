/**
 * Aba Turmas e edição de alunos (como no app antigo, com o que o professor pediu a mais):
 *  - resumo por série/turma (alunos e níveis), criar, renomear (mesma série) e excluir turma vazia;
 *  - entrada (adicionar aluno), troca de turma e saída (o cadastro sai; notas e entregas ficam guardadas e voltam se ele
 *    for cadastrado de novo, igual ao antigo);
 *  - editar nome, turma e e-mail: se o e-mail muda, todo o histórico vai para o e-mail novo.
 *
 *   turmas/{turma}  { turma, serie, criadaEm }
 */
import { db, erro, esquecerAlunos, dominiosAlunos, alunoTeste, EMAILS_TESTE } from './base.js';
import { formatarNome, formatarTurma, combinarTurmas, cachearTurmas, listarTurmas, esquecerTurmas, profListarAlunos, cadastroAberto, garantirTurmas, esquecerCacheAlunosPainel } from './alunos.js';
import { calcularNiveis, NIVEIS, recalcularResumosNiveis } from './questionarios.js';

function exigirProfessor(eu) { if (!eu.professor) throw erro('Só o professor pode fazer isso.', 403); }

/** Coleções com o campo "turma" (o rótulo acompanha quando a turma é renomeada). */
const COM_TURMA = ['alunos', 'respostas', 'entregas', 'reescritas', 'recuperacoes', 'marcacoes', 'aulas', 'equipes', 'ciclos'];
/** Coleções com o campo "email" do aluno (o histórico acompanha quando o e-mail muda). */
export const COM_EMAIL = ['respostas', 'jogadas', 'entregas', 'rascunhos', 'rascunhosIa', 'reescritas', 'recuperacoes', 'marcacoes', 'historicoTda', 'anexos'];

const RESUMO_TURMAS_MS = 300000;
let resumoTurmasCache = null;
export const esquecerResumoTurmas = () => { resumoTurmasCache = null; };

/** Grava em lotes de até 400 operações. ops: funções (lote) => void. */
export async function emLotes(ops) {
  for (let i = 0; i < ops.length; i += 400) {
    const lote = db().batch();
    ops.slice(i, i + 400).forEach((op) => op(lote));
    await lote.commit();
  }
}

// ---------- Turmas ----------

/** Resumo da aba Turmas: por série, cada turma com o nº de alunos e quantos em cada nível. */
export async function profTurmas(eu) {
  exigirProfessor(eu);
  if (resumoTurmasCache && resumoTurmasCache.ate > Date.now()) return resumoTurmasCache.v;
  const [alunos, aberto, docs, questionarios, respostas, entregas, rascunhos] = await Promise.all([
    db().collection('alunos').select('turma', 'nome', 'email', 'resumoNivel').get(),
    cadastroAberto(),
    db().collection('turmas').select().get(),
    db().collection('questionarios').select('id', 'tipo', 'serie', 'mes', 'titulo', 'status').get(),
    db().collection('respostas').where('email', 'in', EMAILS_TESTE).select('questionarioId', 'email', 'pontuacao', 'total', 'percentual', 'origem', 'respondidoEm').get(),
    db().collection('entregas').where('email', 'in', EMAILS_TESTE).select('tdaId', 'email', 'atualizadoEm', 'enviadoEm').get(),
    db().collection('rascunhos').where('email', 'in', EMAILS_TESTE).select('tdaId', 'email', 'atualizadoEm').get(),
  ]);
  const n = await calcularNiveis(alunos.docs);
  // Turmas que só existiam pelos alunos (ex.: vindas da importação) ganham o registro próprio.
  const comDoc = new Set(docs.docs.map((d) => d.id));
  const turmas = combinarTurmas(alunos.docs.map((d) => d.get('turma')), docs.docs.map((d) => d.id));
  cachearTurmas(turmas);
  await garantirTurmas(turmas.filter((t) => !comDoc.has(t)));
  const res = turmas.map((t) => ({ turma: t, serie: t.slice(0, 2), total: 0, niveis: Object.fromEntries(NIVEIS.map((x) => [x, 0])), semNivel: 0 }));
  const por = Object.fromEntries(res.map((t) => [t.turma, t]));
  alunos.docs.forEach((d) => {
    const t = por[formatarTurma(d.get('turma'))];
    if (!t) return;
    t.total++;
    const nv = n.niveis[d.id];
    if (nv && nv.nivel) t.niveis[nv.nivel]++; else t.semNivel++;
  });
  const atividades = Object.fromEntries(questionarios.docs.map((d) => [d.id, d.data()]));
  const porResposta = {};
  respostas.docs.forEach((d) => {
    const r = d.data();
    const e = porResposta[r.email] || {};
    e[r.questionarioId] = r;
    porResposta[r.email] = e;
  });
  const porEntrega = {};
  entregas.docs.forEach((d) => {
    const r = d.data();
    const e = porEntrega[r.email] || {};
    e[r.tdaId] = r;
    porEntrega[r.email] = e;
  });
  const porRascunho = {};
  rascunhos.docs.forEach((d) => {
    const r = d.data();
    const e = porRascunho[r.email] || {};
    e[r.tdaId] = r;
    porRascunho[r.email] = e;
  });
  const testes = ['6', '7', '8', '9'].map((serie) => {
    const t = alunoTeste(serie);
    const itens = Object.values(atividades).filter((q) => q.serie === t.serie).map((q) => {
      const r = (porResposta[t.email] || {})[q.id];
      const entrega = (porEntrega[t.email] || {})[q.id];
      const rascunho = (porRascunho[t.email] || {})[q.id];
      let situacao = '';
      if (r) situacao = r.origem === 'tda' || q.tipo === 'tda' ? 'corrigida' : 'respondida';
      else if (entrega) situacao = 'entregue';
      else if (rascunho) situacao = 'rascunho';
      if (!situacao) return null;
      return {
        id: q.id, tipo: q.tipo, titulo: q.titulo || (q.tipo === 'tda' ? 'TDA' : 'Questionário'), mes: q.mes || '',
        situacao, nota: r && r.percentual != null ? Math.round(Number(r.percentual) * 10) / 10 : null,
      };
    }).filter(Boolean).sort((a, b) => b.mes.localeCompare(a.mes) || a.titulo.localeCompare(b.titulo));
    return { email: t.email, nome: t.nome, serie: t.serie, turma: t.turma, atividades: itens };
  });
  const resumo = {
    turmas: res, niveis: NIVEIS, totalAlunos: alunos.size, cadastroAberto: aberto,
    testes,
    alunos: alunos.docs.map((d) => ({ email: d.id, nome: String(d.get('nome') || ''), turma: formatarTurma(d.get('turma')), nivel: (n.niveis[d.id] || {}).nivel || '' }))
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
  };
  resumoTurmasCache = { v: resumo, ate: Date.now() + RESUMO_TURMAS_MS };
  return resumo;
}

export async function profCriarTurma(eu, nome) {
  exigirProfessor(eu);
  const turma = formatarTurma(nome);
  if (!turma) throw erro('Escreva a turma como 6ºA, 7ºB… (do 6º ao 9º ano).');
  if ((await listarTurmas(true)).includes(turma)) throw erro(`A turma ${turma} já existe.`);
  await db().collection('turmas').doc(turma).set({ turma, serie: turma.slice(0, 2), criadaEm: new Date() });
  esquecerTurmas();
  esquecerResumoTurmas();
  return profTurmas(eu);
}

/** Exclui só turma sem alunos. */
export async function profExcluirTurma(eu, nome) {
  exigirProfessor(eu);
  const turma = formatarTurma(nome);
  if (!turma) throw erro('Turma inválida.');
  const tem = await db().collection('alunos').where('turma', '==', turma).limit(1).get();
  if (!tem.empty) throw erro(`A turma ${turma} ainda tem alunos: troque-os de turma ou dê saída antes de excluir.`);
  await db().collection('turmas').doc(turma).delete();
  esquecerTurmas();
  esquecerResumoTurmas();
  return profTurmas(eu);
}

/**
 * Renomeia (ex.: 7ºC → 7ºD, só dentro da mesma série). Tudo que é da turma acompanha: alunos, notas, entregas,
 * diárias, ciclos, grupos e as aberturas dos questionários/TDAs.
 */
export async function profRenomearTurma(eu, antigaNome, novaNome) {
  exigirProfessor(eu);
  const antiga = formatarTurma(antigaNome);
  const nova = formatarTurma(novaNome);
  const existentes = await listarTurmas(true);
  if (!antiga || !existentes.includes(antiga)) throw erro('Turma não encontrada.');
  if (!nova) throw erro('Escreva o nome novo como 6ºA, 7ºB…');
  if (nova === antiga) throw erro('O nome novo é igual ao atual.');
  if (nova.slice(0, 2) !== antiga.slice(0, 2)) throw erro('Ao renomear, a série continua a mesma (ex.: 7ºC → 7ºD). Para mudar de série, troque os alunos de turma.');
  if (existentes.includes(nova)) throw erro(`A turma ${nova} já existe. Para juntar turmas, troque os alunos de turma.`);
  const ops = [];
  for (const col of COM_TURMA) {
    const s = await db().collection(col).where('turma', '==', antiga).select().get();
    s.docs.forEach((d) => ops.push((l) => l.update(d.ref, { turma: nova })));
  }
  // Grupos: o id é turma~mês.
  const gs = await db().collection('grupos').where('turma', '==', antiga).get();
  gs.docs.forEach((d) => {
    ops.push((l) => l.set(db().collection('grupos').doc(nova + '~' + d.get('mes')), { ...d.data(), turma: nova }));
    ops.push((l) => l.delete(d.ref));
  });
  // Aberturas por turma nos questionários e TDAs.
  const qs = await db().collection('questionarios').select('aberturas', 'aberturasReescrita').get();
  qs.docs.forEach((d) => {
    const mud = {};
    ['aberturas', 'aberturasReescrita'].forEach((c) => {
      const m = d.get(c);
      if (m && Object.prototype.hasOwnProperty.call(m, antiga)) {
        const n = { ...m, [nova]: m[antiga] };
        delete n[antiga];
        mud[c] = n;
      }
    });
    if (Object.keys(mud).length) ops.push((l) => l.update(d.ref, mud));
  });
  ops.push((l) => l.set(db().collection('turmas').doc(nova), { turma: nova, serie: nova.slice(0, 2), criadaEm: new Date() }));
  ops.push((l) => l.delete(db().collection('turmas').doc(antiga)));
  await emLotes(ops);
  esquecerAlunos();
  esquecerTurmas();
  esquecerResumoTurmas();
  return profTurmas(eu);
}

// ---------- Alunos (entrada, troca, saída e edição) ----------

/** Passa todo o histórico de um e-mail para outro (ids com o e-mail mudam de nome). */
async function moverEmail(antigo, novo) {
  const ops = [];
  const trocaId = (id) => id.split(antigo).join(novo);
  for (const col of COM_EMAIL) {
    const s = await db().collection(col).where('email', '==', antigo).get();
    s.docs.forEach((d) => {
      if (d.id.includes(antigo)) {
        ops.push((l) => l.set(db().collection(col).doc(trocaId(d.id)), { ...d.data(), email: novo }));
        ops.push((l) => l.delete(d.ref));
      } else ops.push((l) => l.update(d.ref, { email: novo }));
    });
  }
  // Treinos da recuperação e do Meu reforço (casos do aluno).
  for (const campo of ['recEmail', 'reforcoEmail']) {
    const s = await db().collection('casos').where(campo, '==', antigo).get();
    s.docs.forEach((d) => ops.push((l) => l.update(d.ref, { [campo]: novo, dadosJson: String(d.get('dadosJson') || '').split(JSON.stringify(antigo)).join(JSON.stringify(novo)) })));
  }
  // Grupos e equipes (listas de membros) e ciclos (prorrogações e reforços).
  const troca = (lista) => (lista || []).map((e) => (e === antigo ? novo : e));
  const gs = await db().collection('grupos').select('turma', 'mes', 'grupos').get();
  gs.docs.forEach((d) => {
    const g = d.get('grupos') || [];
    if (g.some((x) => (x.membros || []).includes(antigo))) ops.push((l) => l.update(d.ref, { grupos: g.map((x) => ({ ...x, membros: troca(x.membros) })) }));
  });
  const eqs = await db().collection('equipes').where('membros', 'array-contains', antigo).get();
  eqs.docs.forEach((d) => {
    const nomes = { ...(d.get('nomes') || {}) };
    if (antigo in nomes) { nomes[novo] = nomes[antigo]; delete nomes[antigo]; }
    ops.push((l) => l.update(d.ref, { membros: troca(d.get('membros')), nomes }));
  });
  const cs = await db().collection('ciclos').select('extensoes', 'reforcos').get();
  cs.docs.forEach((d) => {
    const ext = d.get('extensoes') || [], rf = d.get('reforcos') || [];
    if (ext.some((x) => x.email === antigo) || rf.some((x) => x.email === antigo)) {
      ops.push((l) => l.update(d.ref, {
        extensoes: ext.map((x) => (x.email === antigo ? { ...x, email: novo } : x)), reforcos: rf.map((x) => (x.email === antigo ? { ...x, email: novo } : x)),
      }));
    }
  });
  const lidas = await db().collection('fichasLidas').doc(antigo).get();
  if (lidas.exists) {
    ops.push((l) => l.set(db().collection('fichasLidas').doc(novo), lidas.data()));
    ops.push((l) => l.delete(lidas.ref));
  }
  await emLotes(ops);
}

/**
 * Cria (emailOriginal vazio) ou edita um aluno: nome, turma (troca de turma) e e-mail (o histórico acompanha).
 * dados: { emailOriginal, email, nome, turma }. Devolve a lista de alunos (igual a profListarAlunos).
 */
export async function profSalvarAluno(eu, dados) {
  exigirProfessor(eu);
  dados = dados || {};
  const email = String(dados.email || '').toLowerCase().trim();
  const original = String(dados.emailOriginal || '').toLowerCase().trim();
  const nome = formatarNome(dados.nome);
  const turma = formatarTurma(dados.turma);
  if (!/^[^@\s/]+@[^@\s/]+\.[^@\s/]+$/.test(email)) throw erro('E-mail inválido.');
  const dominios = dominiosAlunos();
  if (dominios.length && !dominios.includes(email.split('@')[1])) throw erro('Use o e-mail da escola do aluno.');
  if (nome.split(' ').length < 2 || nome.length < 5) throw erro('Informe nome e sobrenome.');
  if (!turma || !(await listarTurmas(true)).includes(turma)) throw erro('Turma inválida (crie a turma na aba Turmas).');
  const col = db().collection('alunos');
  const agora = new Date();
  if (email !== original && (await col.doc(email).get()).exists) throw erro('Já existe um aluno com esse e-mail.');
  const anterior = original ? await col.doc(original).get() : null;
  await garantirTurmas([turma, anterior && anterior.exists ? anterior.get('turma') : '']);
  if (!original) {
    await col.doc(email).set({ email, nome, turma, serie: turma.slice(0, 2), criadoEm: agora, atualizadoEm: agora });
  } else {
    const atual = anterior;
    if (!atual.exists) throw erro('Aluno não encontrado. Recarregue a página.');
    const dadosNovos = { ...atual.data(), email, nome, turma, serie: turma.slice(0, 2), atualizadoEm: agora };
    if (email === original) await col.doc(email).set(dadosNovos);
    else {
      await moverEmail(original, email);
      await col.doc(email).set(dadosNovos);
      await col.doc(original).delete();
    }
  }
  if (!original || original !== email) await recalcularResumosNiveis([email]);
  esquecerAlunos();
  esquecerTurmas();
  esquecerCacheAlunosPainel();
  esquecerResumoTurmas();
  return profListarAlunos(eu);
}

/** Troca de turma direto da aba Turmas (sem mexer no nome nem no e-mail). */
export async function profTrocarTurma(eu, email, turma) {
  exigirProfessor(eu);
  const s = await db().collection('alunos').doc(String(email || '').toLowerCase()).get();
  if (!s.exists) throw erro('Aluno não encontrado. Recarregue a página.');
  await profSalvarAluno(eu, { emailOriginal: s.id, email: s.id, nome: s.get('nome'), turma });
  return profTurmas(eu);
}

