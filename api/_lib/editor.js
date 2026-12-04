/**
 * Editor de questionários e TDAs no painel (igual ao app antigo, Questionarios.gs › profSalvarQuestionario):
 * criar do zero ou editar todos os campos, com as mesmas travas —
 *   com respostas: o tipo, a série e as questões não mudam; numa TDA com correções, a rubrica não muda (o resto pode);
 *   TDA que algum aluno já começou: não muda entre individual e em grupo, nem de série.
 * A TDA continua em questionarios/{id} (tipo "tda", tdaJson); a cor fica no campo "cor".
 */
import { db, erro } from './base.js';
import { SERIES } from './regras.js';
import { lerQuestionario, validarQuestoes, tempoValido, corValida, profListarQuestionarios, TEMPO_PADRAO_MIN } from './questionarios.js';
import { validarTda, jaComecou, profListarTdas } from './tdas.js';
import { HABILIDADES, MAX_HABILIDADES_TDA, carregarExtras, criarHabilidade } from './habilidades.js';

const TIPOS = ['diagnostico', 'mensal', 'tda'];

function exigirProfessor(eu) { if (!eu.professor) throw erro('Só o professor pode fazer isso.', 403); }

/** Habilidades de cada série que a TDA pode cobrar (as do catálogo + as criadas pelo professor). */
function catalogo() {
  return Object.fromEntries(SERIES.map((s) => [s, (HABILIDADES[s] || []).map((h) => ({ id: h.id, nome: h.nome, codigo: h.codigo || '', extra: !!h.extra }))]));
}

async function temRespostas(id) {
  return !(await db().collection('respostas').where('questionarioId', '==', id).limit(1).get()).empty;
}

/** Abre no editor: todos os campos, se já tem respostas/começou (para travar) e o catálogo das habilidades. Sem id = novo. */
export async function profEditorQuestionario(eu, id) {
  exigirProfessor(eu);
  await carregarExtras();
  if (!id) return { q: null, respostas: false, comecou: false, catalogo: catalogo() };
  const { q } = await lerQuestionario(id);
  const [respostas, comecou] = await Promise.all([temRespostas(q.id), q.tipo === 'tda' ? jaComecou(q.id) : false]);
  return {
    q: { id: q.id, tipo: q.tipo, serie: q.serie, mes: q.mes, titulo: q.titulo, conteudo: q.conteudo, monitorar: q.monitorar, tempo: q.tempo, cor: q.cor, questoes: q.questoes, tda: q.tda },
    respostas, comecou, catalogo: catalogo(),
  };
}

const textosRubrica = (rub) => JSON.stringify((rub || []).map((r) => [r.criterio, r.n4, r.n3, r.n2, r.n1]));

/** Salva o que veio do editor (novo ou existente). Devolve o id e as duas listas atualizadas. */
export async function profSalvarQuestionario(eu, dados) {
  exigirProfessor(eu);
  dados = dados || {};
  if (!TIPOS.includes(dados.tipo)) throw erro('Tipo inválido.');
  if (!SERIES.includes(dados.serie)) throw erro('Série inválida.');
  const titulo = String(dados.titulo || '').trim().slice(0, 200);
  if (!titulo) throw erro('Informe um título.');
  const mes = /^\d{4}-\d{2}$/.test(dados.mes) ? dados.mes : new Date().toISOString().slice(0, 7);
  const ehTda = dados.tipo === 'tda';
  await carregarExtras();
  let questoes = [], tda = null;
  if (ehTda) {
    const pedidas = Array.isArray(dados.tda && dados.tda.habilidades) ? dados.tda.habilidades : [];
    if (pedidas.length > MAX_HABILIDADES_TDA) throw erro(`Marque no máximo ${MAX_HABILIDADES_TDA} habilidades.`);
    tda = validarTda(dados.tda, dados.serie);
  } else questoes = validarQuestoes(dados.questoes);

  const col = db().collection('questionarios');
  const id = String(dados.id || '');
  const ref = id ? (await lerQuestionario(id)).ref : col.doc();
  const agora = new Date();
  const campos = {
    id: ref.id, tipo: dados.tipo, serie: dados.serie, mes, titulo, conteudo: String(dados.conteudo || '').slice(0, 4000),
    questoesJson: JSON.stringify(questoes), total: questoes.length, tdaJson: ehTda ? JSON.stringify(tda) : null,
    monitorar: dados.monitorar !== false, cor: corValida(dados.cor), atualizadoEm: agora,
  };
  if (!id) {
    await ref.set({ ...campos, tempo: tempoValido(dados.tempo, TEMPO_PADRAO_MIN), status: 'rascunho', aberturas: {}, criadoEm: agora });
  } else {
    const { q: atual } = await lerQuestionario(id);
    const [respostas, comecou] = await Promise.all([temRespostas(id), atual.tipo === 'tda' ? jaComecou(id) : false]);
    if ((respostas || comecou) && atual.tipo !== dados.tipo) throw erro('Já há respostas: o tipo não pode mudar.');
    if ((respostas || comecou) && atual.serie !== dados.serie) throw erro(`${atual.tipo === 'tda' ? 'Esta TDA' : 'Este questionário'} já tem respostas: a série não pode mudar.`);
    if (respostas && !ehTda && JSON.stringify(atual.questoes) !== campos.questoesJson) {
      throw erro('Este questionário já tem respostas: as questões não podem mais ser alteradas.');
    }
    if (ehTda && atual.tda) {
      if (respostas && textosRubrica(atual.tda.rubrica) !== textosRubrica(tda.rubrica)) {
        throw erro('Esta TDA já tem correções: a rubrica não pode mais ser alterada (os demais campos, sim).');
      }
      if (comecou && (atual.tda.modo || 'individual') !== tda.modo) {
        throw erro('Alunos já começaram esta TDA: não dá mais para mudar entre individual e em grupo.');
      }
    }
    await ref.set({ ...campos, tempo: tempoValido(dados.tempo, atual.tempo) }, { merge: true });
  }
  const [questionarios, listaTdas] = await Promise.all([profListarQuestionarios(eu), profListarTdas(eu)]);
  return { id: ref.id, questionarios, listaTdas };
}

/** "+ Nova habilidade" no editor da TDA: cria (ou acha, se já existe com o mesmo nome) e devolve o catálogo. */
export async function profNovaHabilidade(eu, serie, nome, codigo) {
  exigirProfessor(eu);
  if (!SERIES.includes(serie)) throw erro('Escolha a série primeiro.');
  nome = String(nome || '').replace(/\s+/g, ' ').trim();
  if (nome.length < 3) throw erro('Escreva o nome da habilidade.');
  await carregarExtras(true);
  const id = await criarHabilidade(serie, nome, codigo);
  return { id, catalogo: catalogo() };
}
