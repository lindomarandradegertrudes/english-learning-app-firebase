/**
 * Única função do servidor (Vercel): recebe { acao, args } e chama a ação com quem está logado.
 * Uma função só = fica "acordada" para todas as ações e cabe no limite do plano gratuito.
 */
import { quem, situacaoChave, erro, alunoTeste, configPainel } from './_lib/base.js';
import * as casos from './_lib/casos.js';
import * as alunos from './_lib/alunos.js';
import * as quest from './_lib/questionarios.js';
import * as tdas from './_lib/tdas.js';
import * as ia from './_lib/correcao-ia.js';
import * as rw from './_lib/reescritas.js';
import * as diarias from './_lib/diarias.js';
import * as grupos from './_lib/grupos.js';
import * as rec from './_lib/recuperacoes.js';
import { carregarExtras } from './_lib/habilidades.js';
import * as fichas from './_lib/fichas.js';
import * as gerador from './_lib/gerador.js';
import { profCarregarCasosAno } from './_lib/casos-ano.js';
import * as treinosRec from './_lib/treinos-rec.js';
import * as relatorios from './_lib/relatorios.js';
import * as ciclos from './_lib/ciclos.js';
import * as reforco from './_lib/reforco.js';
import * as dificuldades from './_lib/dificuldades.js';
import * as relJogos from './_lib/rel-jogos.js';
import * as virada from './_lib/virada.js';
import * as migracao from './_lib/migracao.js';
import * as editor from './_lib/editor.js';
import * as turmas from './_lib/turmas.js';
import * as config from './_lib/config.js';
import * as alunoTesteLib from './_lib/aluno-teste.js';

/** Ações que o aluno da escola pode chamar antes de estar na lista (cadastro pelo link). */
const SEM_CADASTRO = new Set(['alunoCadastroInfo', 'alunoCadastrar']);

/**
 * Equipe diretiva (igual ao app antigo): só ver Turmas, Alunos, Questionários/TDAs, Entregas diárias e Relatórios.
 * Qualquer outra ação é recusada aqui, mesmo que alguém chame direto.
 */
const LEITURA_EQUIPE = new Set([
  'profAcesso', 'alunoListarCasos', 'profTurmas', 'profListarAlunos',
  'profListarQuestionarios', 'profResultadosQuestionario', 'profListarTdas', 'profResultadosTda', 'profEntregaTda',
  'profReescritaTda', 'profHistoricoEquipe', 'profRespostasRecuperacao',
  'profDiariasDados', 'profRelatorioGeral', 'profEvolucaoAluno', 'profRelatorioRecuperacoes',
]);

/** Link de demonstração (modo Aluno teste): só estas ações; as de questionário/TDA/reforço vão para ROTA_DEMO. */
const DEMO_ACOES = new Set(['demoEstado', 'demoNovoReforco', 'demoRecomecar', 'alunoAbrirCaso', 'alunoVerificar', 'alunoDica', 'alunoEnviarFinal',
  'alunoNovaJogada', 'alunoMarcarFichasLidas', 'alunoFichaHabilidade', 'alunoAbrirQuestionario', 'alunoResponder', 'alunoAbrirTda', 'alunoSalvarRascunhoTda', 'alunoEnviarTda', 'alunoAnexoTda',
  'alunoNovoReforco', 'alunoListarCasos']);

// Funções administrativas desativadas. Remova uma ação deste conjunto para reativá-la
// na API; a interface já não oferece atalhos para elas.
const FUNCOES_DESATIVADAS = new Set([
  'profInfoVirada', 'profArquivoParte', 'profArquivoFeito', 'profPlanoVirada', 'profSalvarPlanoVirada', 'profVirarAno',
  'profMigracaoInfo', 'profMigracaoLimpar', 'profMigrarParte', 'profMigracaoFim',
  'profGeradorOpcoes', 'profMontarPedido', 'profImportarGerado', 'profListarPacotes', 'profLiberarPacote', 'profExcluirPacote',
  'profRelJogosOpcoes', 'profRelJogosMissoes', 'profRelTurmaCaso', 'profRelEvolucaoJogos',
  'profRelCoordenacao', 'profSalvarTrimestres', 'profDadosJogos',
]);

/**
 * Quem pode chamar o quê: no modo de demonstração, só DEMO_ACOES; visitante (e-mail só do link de demonstração), nada fora dele;
 * equipe diretiva, só leitura; professor e aluno seguem as regras de cada ação.
 */
export const podeChamar = (eu, acao) => (eu.demo ? DEMO_ACOES.has(acao) : eu.visitante ? false : !eu.equipe || LEITURA_EQUIPE.has(acao));

/** "Entrar como Aluno Teste": o professor chama as ações do aluno como o aluno fictício da série. */
export function comoAlunoTeste(eu, como, acao) {
  if (!eu.professor || eu.equipe) throw erro('Só o professor entra como Aluno Teste.', 403);
  if (!/^aluno[A-Z]/.test(acao) || SEM_CADASTRO.has(acao)) throw erro('Ação não permitida no Aluno Teste.', 403);
  const t = alunoTeste(como);
  if (!t) throw erro('Escolha a série do Aluno Teste (6º ao 9º).');
  return { ...t, professor: false, alunoTeste: true, cadastrado: true, conta: eu.email }; // conta: pasta dos anexos no Storage
}

/** Link de demonstração: professores, equipe diretiva e e-mails extras autorizados (enquanto estiver ligado). */
export async function comoVisitante(eu, serie) {
  const t = alunoTeste(serie);
  if (!t) throw erro('Escolha a série (6º ao 9º).');
  if (!eu.professor && !eu.visitante) throw erro('Seu e-mail não está autorizado no modo Aluno teste. Fale com o professor de inglês.', 403);
  if ((eu.equipe || eu.visitante) && !(await configPainel()).demoLigado) throw erro('O modo Aluno teste está desligado no momento. Fale com o professor de inglês.', 403);
  return { email: eu.email, nome: eu.nome, professor: true, demo: true, serie: t.serie, turma: 'TESTE' };
}
export const acoesEquipeSemFuncao = () => [...LEITURA_EQUIPE].filter((a) => !ACOES[a]);

const ACOES = {
  profAcesso: config.profAcesso,
  alunoApagarTdaTeste: alunoTesteLib.alunoApagarTdaTeste,
  demoEstado: alunoTesteLib.demoEstado,
  demoNovoReforco: alunoTesteLib.demoNovoReforco,
  demoRecomecar: alunoTesteLib.demoRecomecar,
  profAlunoTeste: alunoTesteLib.profAlunoTeste,
  profSalvarAlunoTeste: alunoTesteLib.profSalvarAlunoTeste,
  profLimparTeste: alunoTesteLib.profLimparTeste,
  profConfig: config.profConfig,
  profSalvarConfig: config.profSalvarConfig,
  alunoListarCasos: casos.alunoListarCasos,
  alunoAbrirCaso: casos.alunoAbrirCaso,
  alunoVerificar: casos.alunoVerificar,
  alunoDica: casos.alunoDica,
  alunoEnviarFinal: casos.alunoEnviarFinal,
  alunoNovaJogada: casos.alunoNovaJogada,
  profListarCasos: casos.profListarCasos,
  profImportarCasos: casos.profImportarCasos,
  profCarregarCasosAno,
  profStatusCaso: casos.profStatusCaso,
  profExcluirCaso: casos.profExcluirCaso,
  profStatusMissao: casos.profStatusMissao,
  profExcluirMissao: casos.profExcluirMissao,
  profCarregarTrilhaBase: casos.profCarregarTrilhaBase,
  profStatusTrilha: casos.profStatusTrilha,
  profResultadosCaso: casos.profResultadosCaso,
  profZerarJogadas: casos.profZerarJogadas,
  profListarCiclos: ciclos.profListarCiclos,
  profSalvarCiclo: ciclos.profSalvarCiclo,
  profStatusCiclo: ciclos.profStatusCiclo,
  profExcluirCiclo: ciclos.profExcluirCiclo,
  profProrrogarCiclo: ciclos.profProrrogarCiclo,
  profResultadosCiclo: ciclos.profResultadosCiclo,
  alunoMeuReforco: reforco.alunoMeuReforco,
  alunoNovoReforco: reforco.alunoNovoReforco,
  profTurmasMapa: dificuldades.profTurmasMapa,
  profMapaTurma: dificuldades.profMapaTurma,
  profFichaHabilidades: dificuldades.profFichaHabilidades,
  profRelJogosOpcoes: relJogos.profRelJogosOpcoes,
  profRelJogosMissoes: relJogos.profRelJogosMissoes,
  profRelTurmaCaso: relJogos.profRelTurmaCaso,
  profRelEvolucaoJogos: relJogos.profRelEvolucaoJogos,
  profRelCoordenacao: relJogos.profRelCoordenacao,
  profSalvarTrimestres: relJogos.profSalvarTrimestres,
  profDadosJogos: relJogos.profDadosJogos,
  profInfoVirada: virada.profInfoVirada,
  profArquivoParte: virada.profArquivoParte,
  profArquivoFeito: virada.profArquivoFeito,
  profPlanoVirada: virada.profPlanoVirada,
  profSalvarPlanoVirada: virada.profSalvarPlanoVirada,
  profVirarAno: virada.profVirarAno,
  profMigracaoInfo: migracao.profMigracaoInfo,
  profMigracaoLimpar: migracao.profMigracaoLimpar,
  profMigrarParte: migracao.profMigrarParte,
  profMigracaoFim: migracao.profMigracaoFim,
  profListarAlunos: alunos.profListarAlunos,
  profImportarAlunos: alunos.profImportarAlunos,
  profExcluirAluno: alunos.profExcluirAluno,
  profCadastroAberto: alunos.profCadastroAberto,
  profTurmas: turmas.profTurmas,
  profCriarTurma: turmas.profCriarTurma,
  profExcluirTurma: turmas.profExcluirTurma,
  profRenomearTurma: turmas.profRenomearTurma,
  profSalvarAluno: turmas.profSalvarAluno,
  profTrocarTurma: turmas.profTrocarTurma,
  alunoCadastroInfo: alunos.alunoCadastroInfo,
  alunoCadastrar: alunos.alunoCadastrar,
  profSalvarFaixas: quest.profSalvarFaixas,
  alunoListarQuestionarios: quest.alunoListarQuestionarios,
  alunoAbrirQuestionario: quest.alunoAbrirQuestionario,
  alunoResponder: quest.alunoResponder,
  profListarQuestionarios: quest.profListarQuestionarios,
  profImportarQuestionarios: quest.profImportarQuestionarios,
  profStatusQuestionario: quest.profStatusQuestionario,
  profAbrirQuestionarioTurmas: quest.profAbrirQuestionarioTurmas,
  profEncerrarQuestionarioTurmas: quest.profEncerrarQuestionarioTurmas,
  profExcluirQuestionario: quest.profExcluirQuestionario,
  profResultadosQuestionario: quest.profResultadosQuestionario,
  profLancarRespostas: quest.profLancarRespostas,
  profExcluirResposta: quest.profExcluirResposta,
  alunoListarTdas: tdas.alunoListarTdas,
  alunoAbrirTda: tdas.alunoAbrirTda,
  alunoSalvarRascunhoTda: tdas.alunoSalvarRascunhoTda,
  alunoAnexoTda: tdas.alunoAnexoTda,
  alunoEnviarTda: tdas.alunoEnviarTda,
  profListarTdas: tdas.profListarTdas,
  profResultadosTda: tdas.profResultadosTda,
  profEntregaTda: tdas.profEntregaTda,
  profCorrigirTda: tdas.profCorrigirTda,
  profApagarCorrecaoTda: tdas.profApagarCorrecaoTda,
  profEntregaPapel: tdas.profEntregaPapel,
  profPedidoCorrecaoIa: ia.profPedidoCorrecaoIa,
  profImportarCorrecaoIa: ia.profImportarCorrecaoIa,
  profDescartarRascunhoIa: ia.profDescartarRascunhoIa,
  alunoSalvarRascunhoReescrita: rw.alunoSalvarRascunhoReescrita,
  alunoEnviarReescrita: rw.alunoEnviarReescrita,
  profAbrirReescritaTurmas: rw.profAbrirReescritaTurmas,
  profEncerrarReescritaTurmas: rw.profEncerrarReescritaTurmas,
  profReescritaTda: rw.profReescritaTda,
  profCorrigirReescrita: rw.profCorrigirReescrita,
  profApagarCorrecaoReescrita: rw.profApagarCorrecaoReescrita,
  alunoDiarias: diarias.alunoDiarias,
  profDiariasDados: diarias.profDiariasDados,
  profSalvarPeriodo: diarias.profSalvarPeriodo,
  profExcluirPeriodo: diarias.profExcluirPeriodo,
  profFecharPeriodo: diarias.profFecharPeriodo,
  profSalvarAula: diarias.profSalvarAula,
  profExcluirAula: diarias.profExcluirAula,
  profSalvarMarcacoes: diarias.profSalvarMarcacoes,
  profSalvarFaixasDiarias: diarias.profSalvarFaixasDiarias,
  profPlanilhaDiarias: diarias.profPlanilhaDiarias,
  alunoMeuGrupo: grupos.alunoMeuGrupo,
  alunoGrupoTda: tdas.alunoGrupoTda,
  profModoTda: tdas.profModoTda,
  profEditorQuestionario: editor.profEditorQuestionario,
  profSalvarQuestionario: editor.profSalvarQuestionario,
  profNovaHabilidade: editor.profNovaHabilidade,
  profHistoricoEquipe: tdas.profHistoricoEquipe,
  profHabilidadesTda: tdas.profHabilidadesTda,
  profGruposResumo: grupos.profGruposResumo,
  profGruposTurma: grupos.profGruposTurma,
  profSalvarGrupos: grupos.profSalvarGrupos,
  alunoRecAvaliacao: rec.alunoRecAvaliacao,
  alunoRecResponder: rec.alunoRecResponder,
  profIndicarRecuperacao: rec.profIndicarRecuperacao,
  profTirarRecuperacao: rec.profTirarRecuperacao,
  profLiberarRecuperacao: rec.profLiberarRecuperacao,
  profEncerrarRecuperacao: rec.profEncerrarRecuperacao,
  profReabrirAvaliacaoRec: rec.profReabrirAvaliacaoRec,
  profZerarRecuperacao: rec.profZerarRecuperacao,
  profPedidoRecuperacao: rec.profPedidoRecuperacao,
  profImportarPacoteRec: rec.profImportarPacoteRec,
  profVerPacoteRec: rec.profVerPacoteRec,
  profSalvarPacoteRec: rec.profSalvarPacoteRec,
  profApagarPacoteRec: rec.profApagarPacoteRec,
  profRespostasRecuperacao: rec.profRespostasRecuperacao,
  profHabilidades: fichas.profHabilidades,
  profSalvarFicha: fichas.profSalvarFicha,
  profRestaurarFicha: fichas.profRestaurarFicha,
  profPedidoMaterialHabilidade: fichas.profPedidoMaterialHabilidade,
  profImportarMaterialHabilidade: fichas.profImportarMaterialHabilidade,
  profExerciciosHabilidade: fichas.profExerciciosHabilidade,
  profLiberarMaterialHabilidade: fichas.profLiberarMaterialHabilidade,
  profExcluirExercicio: fichas.profExcluirExercicio,
  profCriarHabilidade: fichas.profCriarHabilidade,
  profExcluirHabilidade: fichas.profExcluirHabilidade,
  profGeradorOpcoes: gerador.profGeradorOpcoes,
  profMontarPedido: gerador.profMontarPedido,
  profImportarGerado: gerador.profImportarGerado,
  profListarPacotes: gerador.profListarPacotes,
  profLiberarPacote: gerador.profLiberarPacote,
  profExcluirPacote: gerador.profExcluirPacote,
  alunoMarcarFichasLidas: fichas.alunoMarcarFichasLidas,
  alunoFichaHabilidade: fichas.alunoFichaHabilidade,
  alunoRecuperacaoProximo: treinosRec.alunoRecuperacaoProximo,
  profRelatorioGeral: relatorios.profRelatorioGeral,
  profEvolucaoAluno: relatorios.profEvolucaoAluno,
  profRelatorioRecuperacoes: relatorios.profRelatorioRecuperacoes,
  profDadosPlanilha: relatorios.profDadosPlanilha,
};

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  // Abrir /api/app no navegador: diagnóstico da configuração (sem mostrar segredos).
  if (req.method === 'GET') return res.status(200).json({ ok: true, servidor: 'no ar', ...situacaoChave() });
  if (req.method !== 'POST') return res.status(405).json({ ok: false, erro: 'Use POST.' });
  try {
    const corpo = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const fn = Object.prototype.hasOwnProperty.call(ACOES, corpo.acao) ? ACOES[corpo.acao] : null;
    if (!fn) return res.status(400).json({ ok: false, erro: 'Ação desconhecida.' });
    if (FUNCOES_DESATIVADAS.has(corpo.acao)) return res.status(403).json({ ok: false, erro: 'Esta função está desativada no momento.' });
    let [eu] = await Promise.all([quem(req, SEM_CADASTRO.has(corpo.acao)), carregarExtras()]); // habilidades novas no catálogo (relidas a cada 60 s)
    const doAluno = /^aluno[A-Z]/.test(corpo.acao);
    if (corpo.como && doAluno) eu = comoAlunoTeste(eu, String(corpo.como), corpo.acao);
    else if (corpo.demo && (doAluno || /^demo[A-Z]/.test(corpo.acao))) eu = await comoVisitante(eu, String(corpo.demo));
    if (eu.visitante && !eu.demo) throw Object.assign(erro('Este e-mail usa só o modo Aluno teste.', 403), { codigo: 'visitante' });
    if (!podeChamar(eu, corpo.acao)) throw erro(eu.demo ? 'Isto não está disponível no modo Aluno teste.' : 'Acesso da equipe diretiva: somente leitura.', 403);
    const exec = eu.demo && alunoTesteLib.ROTA_DEMO[corpo.acao] ? alunoTesteLib.ROTA_DEMO[corpo.acao] : fn;
    const r = await exec(eu, ...(Array.isArray(corpo.args) ? corpo.args : []));
    return res.status(200).json({ ok: true, r, ...(eu.equipe ? { equipe: true } : {}) });
  } catch (e) {
    if (e && e.publico) return res.status(e.status || 400).json({ ok: false, erro: e.message, ...(e.codigo ? { codigo: e.codigo } : {}) });
    console.error(e);
    return res.status(500).json({ ok: false, erro: 'Erro no servidor. Tente de novo em alguns segundos.' });
  }
}
