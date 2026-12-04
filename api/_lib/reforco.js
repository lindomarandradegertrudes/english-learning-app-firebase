/**
 * "Meu reforço" (Ciclos, parte 3a). Mesmas regras do app atual (Dificuldades.gs):
 * - Treino de 4 cadeados, sem nota, das 2 habilidades mais fracas do aluno que têm exercícios no banco
 *   (primeiro as dificuldades, depois as de menor acerto); completa com outras habilidades se faltar.
 * - Evita repetir os cadeados do treino anterior. Um treino de cada vez: enquanto não terminar, o botão continua o mesmo.
 * - Ficha 📖 de cada habilidade antes do treino: obrigatória na 1ª vez (a mesma leitura registrada na recuperação).
 * - Banco = o mesmo dos treinos da recuperação: cadeados dos casos sem pistas + exercícios liberados na aba HABILIDADES.
 *
 * Cada treino é um caso próprio do aluno: casos/{reforco-<código do aluno>-<n>} { status: 'reforco', reforcoEmail,
 *   dadosJson: { reforco: { email, numero, origens, habs } } } — fica fora das listas, do banco e dos ciclos.
 */
import { createHash } from 'node:crypto';
import { db, erro } from './base.js';
import { catalogoDaSerie, nomeHabilidade } from './habilidades.js';
import { cadeadosDosCasos, fichaDe, fichasEditadas } from './fichas.js';
import { travaDoExercicio, CADEADOS_POR_TREINO } from './treinos-rec.js';
import { perfilDoAluno } from './dificuldades.js';

const nomeCurto = (id) => nomeHabilidade(id).replace(/^Base: /, '');
const hojeMes = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit' }).format(new Date()).slice(0, 7);
const codigoAluno = (email) => createHash('md5').update(String(email)).digest('hex').slice(0, 10);
const url = (id) => './caso.html?caso=' + encodeURIComponent(id);

function embaralhar(lista) {
  const a = lista.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Banco da série: [{ hab, origem, trava }] (cadeados dos casos + exercícios liberados das habilidades da série e da Base). */
export async function bancoReforco(serie) {
  const cat = new Set(catalogoDaSerie(serie).map((h) => h.id));
  const [casos, exs] = await Promise.all([cadeadosDosCasos(serie), db().collection('exercicios').where('liberado', '==', true).get()]);
  return [...casos, ...exs.docs.map((d) => d.data()).filter((x) => cat.has(x.hab)).map((x) => ({ hab: x.hab, origem: 'ex:' + x.id, trava: travaDoExercicio(x) }))];
}

/** As 2 habilidades mais fracas que têm exercícios no banco (primeiro as dificuldades). */
export function alvosReforco(perfil, pool) {
  const comExercicio = new Set(pool.map((x) => x.hab));
  const possiveis = perfil.filter((p) => p.pct < 100 && comExercicio.has(p.id));
  return possiveis.filter((p) => p.dificuldade).concat(possiveis.filter((p) => !p.dificuldade)).slice(0, 2);
}

async function treinosDoAluno(email) {
  const s = await db().collection('casos').where('reforcoEmail', '==', email).get();
  return s.docs.map((d) => { const c = d.data(); return { id: c.id, dados: JSON.parse(c.dadosJson || '{}') }; })
    .sort((a, b) => (a.dados.reforco.numero || 0) - (b.dados.reforco.numero || 0));
}

async function jogadasDe(email, treinos) {
  if (!treinos.length) return new Map();
  const ss = await db().getAll(...treinos.map((t) => db().collection('jogadas').doc(`${t.id}~${email}~1`)));
  return new Map(ss.filter((s) => s.exists).map((s) => [s.get('casoId'), s.data()]));
}

/** Situação para a tela do aluno: { alvos, feitos, atual, disponivel }. */
export async function alunoMeuReforco(eu) {
  if (eu.professor || !eu.serie) return null;
  const [perfil, pool, treinos] = await Promise.all([perfilDoAluno(eu.email, eu.serie), bancoReforco(eu.serie), treinosDoAluno(eu.email)]);
  const alvos = alvosReforco(perfil, pool);
  const js = await jogadasDe(eu.email, treinos);
  const ultimo = treinos[treinos.length - 1];
  const jUlt = ultimo ? js.get(ultimo.id) : null;
  return {
    alvos: alvos.map((p) => ({ nome: p.nome, pct: p.pct, dificuldade: p.dificuldade })),
    feitos: treinos.filter((t) => (js.get(t.id) || {}).status === 'concluido').length,
    atual: ultimo && (!jUlt || jUlt.status !== 'concluido') ? url(ultimo.id) : null,
    disponivel: alvos.length > 0,
  };
}

/** Devolve o treino em andamento ou monta um novo. { id, url } */
export async function alunoNovoReforco(eu) {
  if (eu.professor) throw erro('O "Meu reforço" é montado para cada aluno.');
  const treinos = await treinosDoAluno(eu.email);
  const ultimo = treinos[treinos.length - 1];
  if (ultimo) {
    const j = (await jogadasDe(eu.email, [ultimo])).get(ultimo.id);
    if (!j || j.status !== 'concluido') return { id: ultimo.id, url: url(ultimo.id) };
  }
  const [perfil, pool] = await Promise.all([perfilDoAluno(eu.email, eu.serie), bancoReforco(eu.serie)]);
  const alvos = alvosReforco(perfil, pool);
  if (!alvos.length) throw erro('Ainda não há dados suficientes. Jogue algumas missões primeiro!');
  const usados = new Set(ultimo ? ultimo.dados.reforco.origens || [] : []);
  // Alterna entre as habilidades-alvo; evita repetir os cadeados do treino anterior.
  const filas = alvos.map((a) => {
    const daHab = pool.filter((x) => x.hab === a.id);
    const novos = daHab.filter((x) => !usados.has(x.origem));
    return embaralhar(novos.length ? novos : daHab);
  });
  const escolhidos = [];
  for (let i = 0; escolhidos.length < CADEADOS_POR_TREINO && i < CADEADOS_POR_TREINO * 4; i++) {
    const fila = filas[i % filas.length];
    if (fila.length) escolhidos.push(fila.shift());
    if (filas.every((f) => !f.length)) break;
  }
  // Completa até 4: primeiro as habilidades de menor acerto do aluno, depois as que ele ainda não praticou.
  if (escolhidos.length < CADEADOS_POR_TREINO) {
    const ordem = Object.fromEntries(perfil.map((p, i) => [p.id, p.pct >= 100 ? 1000 + i : i]));
    const ja = new Set(escolhidos.map((x) => x.origem));
    const resto = embaralhar(pool.filter((x) => !ja.has(x.origem) && !usados.has(x.origem)))
      .sort((a, b) => (ordem[a.hab] ?? 500) - (ordem[b.hab] ?? 500));
    while (escolhidos.length < CADEADOS_POR_TREINO && resto.length) escolhidos.push(resto.shift());
  }
  if (escolhidos.length < 2) throw erro('Ainda não há exercícios curtos para as suas habilidades. Fale com o professor.');

  const numero = treinos.length + 1;
  const id = `reforco-${codigoAluno(eu.email)}-${numero}`;
  const habs = [...new Set(escolhidos.map((x) => x.hab))];
  const dados = {
    mes: hojeMes(), saga: 'base', numero: '#T' + numero,
    reforco: { email: eu.email, numero, origens: escolhidos.map((x) => x.origem), habs },
    abertura: { personagem: 'max', nome: 'COACH MAX', texto: "Let's [[practice|praticar]]! Today: " + alvos.map((a) => a.nome).join(' + ') + '.' },
    evidencias: [], travas: escolhidos.map((x) => JSON.parse(JSON.stringify(x.trava))), final: null,
  };
  try {
    await db().collection('casos').doc(id).create({
      id, serie: eu.serie, mes: dados.mes, titulo: 'My Training #' + numero, status: 'reforco', numero: dados.numero, travas: dados.travas.length,
      missao: id, degrau: 0, ordem: 0, tema: '', reforcoEmail: eu.email, dadosJson: JSON.stringify(dados), criadoEm: new Date(), atualizadoEm: new Date(),
    });
  } catch (e) {
    if (e.code !== 6) throw e; // clique duplo: o treino já foi montado
  }
  return { id, url: url(id) };
}

/** Na tela do caso: o treino é deste aluno; as fichas das habilidades (obrigatória se alguma ainda não foi lida). */
export async function abrirReforco(caso, eu, lidas) {
  const rf = caso.dados.reforco;
  if (!eu.professor && rf.email !== eu.email) throw erro('Este treino é de outro aluno.');
  const editadas = await fichasEditadas();
  const fichas = (rf.habs || []).map((h) => ({ h, f: fichaDe(h, editadas) })).filter((x) => x.f)
    .map(({ h, f }) => ({ id: h, nome: nomeCurto(h), ficha: f, lida: !!(lidas && lidas.includes(h)) }));
  return { estudo: fichas.length ? { fichas, obrigatoria: !eu.professor && fichas.some((f) => !f.lida) } : null };
}
