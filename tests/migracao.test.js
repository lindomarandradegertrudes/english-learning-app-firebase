/** Testes da importação do app antigo: conversão de cada aba, gravação por partes, limpeza dos registros de teste e nota que vale nas TDAs. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as mg from '../api/_lib/migracao.js';
import { db } from '../api/_lib/base.js';

process.env.PROFESSORES = process.env.PROFESSORES || 'professor@escola.test';
const prof = { email: 'professor@escola.test', professor: true };
const aluno = { email: 'mg-1@escola.test', professor: false, turma: '7ºA', serie: '7º', nome: 'Ana Migra' };
const falha = async (p) => { try { await p; return ''; } catch (e) { return e.message; } };
const D = (iso) => ({ _data: iso });
const COLS = ['alunos', 'questionarios', 'respostas', 'casos', 'jogadas', 'ciclos', 'grupos', 'entregas', 'rascunhos', 'rascunhosIa', 'reescritas',
  'recuperacoes', 'pacotesRec', 'periodos', 'aulas', 'marcacoes', 'fichas', 'fichasLidas', 'exercicios', 'habilidadesExtras', 'config'];

const TDA = { modo: 'grupo', situacao: 'S', produto: 'P', tarefas: ['t'], criterios: ['c'], canva: true, habilidades: ['7-past'], mostrarCorrigida: false, obsIa: '',
  rubrica: [{ criterio: 'C1', n4: 'a', n3: 'b', n2: 'c', n1: 'd', soProfessor: false }] };
const trava = { titulo: 'L', tipo: 'G', etiquetas: [{ codigo: 'EF07LI15', foco: 'simple past' }], dicas: ['d'], solucao: 'S', partes: [{ tipo: 'escolha', pergunta: 'P', opcoes: ['a', 'b'], resposta: 0 }] };
const blocos = { titulo: 'Complete the sentence', tipo: 'Blocks', dicas: ['Look at the verb.'], etiquetas: [{ codigo: 'EF07LI15', foco: 'simple past' }],
  partes: [{ tipo: 'montar', frase: 'She ___ home.', blocos: ['go', 'went'], resposta: [['went']] }] };
const leitura = { titulo: 'Read and answer', tipo: 'Reading', etiquetas: [{ codigo: 'EF07LI15', foco: 'ler' }],
  partes: [{ tipo: 'pista', blocos: [{ tipo: 'texto', texto: 'Tom ran.' }] }, { tipo: 'escolha', pergunta: 'Who ran?', opcoes: ['Ann', 'Tom'], resposta: 1 }] };

const ABAS = {
  Config: [['chave', 'valor', 'descricao'], [['faixa_basico', 45, ''], ['diaria_verde', 90, ''], ['dominio', 'x', ''], ['trimestres_jogos', JSON.stringify([{ nome: '1º', inicio: '2026-02-01', fim: '2026-05-15' }]), '']]],
  Alunos: [['email', 'nome', 'turma', 'cadastrado_em', 'atualizado_em'], [
    ['MG-1@escola.test', 'Ana Migra', '7ºA', D('2026-03-01T12:00:00Z'), ''], ['mg-2@escola.test', 'Bia Migra', '7A', '', ''],
    ['mg-3@escola.test', 'Caio Migra', '7ºA', '', ''], ['mg-t@escola.test', 'Turma Teste', 'TESTE', '', '']]],
  Questionarios: [['id', 'tipo', 'serie', 'mes', 'titulo', 'conteudo', 'questoes_json', 'status', 'form_id', 'criado_em', 'monitorar', 'tempo_min', 'cor'], [
    ['q1', 'mensal', '7º', D('2026-09-01T03:00:00.000Z'), 'Set', '', JSON.stringify([{ enunciado: 'E', alternativas: ['a', 'b'], correta: 0 }]), 'aberto', '', '', 'NÃO', 30, ''],
    ['t1', 'tda', '7º', '2026-09', 'TDA Set', '', JSON.stringify(TDA), 'encerrado', '', '', '', '', 'azul']]],
  Aberturas: [['questionario_id', 'turma', 'aberto_ate', 'aberto_em'], [['q1', '7ºA', 1900000000000, ''], ['t1#r', '7ºA', 1900000000001, ''], ['sumiu', '7ºA', 1, '']]],
  Casos: [['id', 'serie', 'mes', 'titulo', 'status', 'dados_json', 'criado_em'], [
    ['c1', '7º', '2026-09', 'Case', 'aberto', JSON.stringify({ id: 'c1', missao: 'm1', degrau: 2, numero: 3, travas: [trava, trava] }), ''],
    ['rec-abc', '7º', '2026-09', 'Recovery', 'aberto', JSON.stringify({ recuperacao: { questionario_id: 't1', email: 'mg-1@escola.test', hab: '7-past' }, travas: [trava] }), ''],
    ['reforco-xyz', '7º', '2026-09', 'My Training #1', 'aberto', JSON.stringify({ reforco: { email: 'mg-1@escola.test', numero: 1 }, travas: [trava] }), ''],
    ['g7-ex-1', '7º', '2026-09', 'AI practice', 'aberto', JSON.stringify({ avulso: true, gerado: true, materialHab: '7-past', travas: [blocos, leitura] }), '']]],
  Ciclos: [['id', 'turma', 'serie', 'mes', 'titulo', 'missoes_json', 'prazo', 'status', 'extensoes_json', 'criado_em', 'fechado_em', 'reforco', 'reforcos_json'], [
    ['ci1', '7ºA', '7º', '2026-09', 'Ciclo', '["m1"]', D('2026-09-30T03:00:00.000Z'), 'aberto', JSON.stringify({ 'mg-1@escola.test': '2026-10-05' }), '', '', 1, JSON.stringify({ 'mg-1@escola.test': ['m2'] })]]],
  Grupos: [['mes', 'turma', 'grupo', 'email', 'nome', 'nivel', 'media', 'aplicado_em'], [
    ['2026-09', '7ºA', 1, 'mg-1@escola.test', '', '', '', ''], ['2026-09', '7ºA', 1, 'mg-2@escola.test', '', '', '', ''], ['2026-09', '7ºA', 2, 'mg-3@escola.test', '', '', '', '']]],
  Reescritas: [['questionario_id', 'turma', 'grupo', 'membros', 'email', 'texto', 'link', 'anexos_json', 'enviado_em', 'atualizado_em', 'saidas_json', 'titulo', 'formato', 'origem', 'correcao_json', 'corrigido_em'], [
    ['t1', '7ºA', 1, 'mg-1@escola.test,mg-2@escola.test', 'mg-1@escola.test', '<p>v2</p>', '', '[]', '', '', '{}', 'T', 'html', '',
      JSON.stringify({ 'mg-1@escola.test': { pontuacao: 4, total: 4, percentual: 100, detalhe: { rubrica: [4] }, corrigido_em: '' } }), '']]],
  Recuperacoes: [['questionario_id', 'email', 'turma', 'indicado_em', 'liberado_ate', 'dados_json', 'atualizado_em'], [
    ['t1', 'mg-2@escola.test', '7ºA', '', '', JSON.stringify({ nota: 8, concluida_em: '10/10/2026 14:30', treinos: { '7-past': ['rec-abc'] },
      avaliacao: { iniciada_em: '10/10/2026 14:00', questoes: [{ tipo: 'completar', opcoes: ['a', 'b'], certa: 0 }], respostas: [{ o: 0, ok: true }], saidas: { vezes: 0, segundos: 0 }, concluida_em: '10/10/2026 14:30', acertos: 8, motivo: 'completa' } }), '']]],
  PacotesRec: [['questionario_id', 'itens_json', 'criado_em'], [['t1', JSON.stringify([{ tipo: 'completar', hab: '7-past', enunciado: 'E', opcoes: ['a', 'b'], certa: 0 }]), '']]],
  Respostas: [['questionario_id', 'email', 'turma', 'pontuacao', 'total', 'percentual', 'acertos_json', 'origem', 'respondido_em'], [
    ['q1', 'mg-1@escola.test', '7ºA', 1, 1, 100, '{"marcadas":[0],"acertos":[true]}', 'online', D('2026-09-10T15:00:00Z')],
    ['t1', 'mg-1@escola.test', '7ºA', 2, 4, 50, '{"rubrica":[2]}', 'tda', ''], ['t1', 'mg-2@escola.test', '7ºA', 1, 4, 25, '{"rubrica":[1]}', 'tda', ''],
    ['t1', 'mg-3@escola.test', '7ºA', 3, 4, 75, '{"rubrica":[3]}', 'tda', '']]],
  Entregas: [['questionario_id', 'turma', 'grupo', 'membros', 'email', 'texto', 'link', 'anexos_json', 'enviado_em', 'atualizado_em', 'saidas_json', 'titulo', 'formato', 'origem'], [
    ['t1', '7ºA', 1, 'mg-1@escola.test,mg-2@escola.test', 'mg-1@escola.test', '<p>v1</p>', 'http://x', '[]', '', '', '{"vezes":1,"segundos":3}', 'T', 'html', '']]],
  RascunhosEntrega: [['questionario_id', 'chave', 'titulo', 'texto', 'formato', 'link', 'anexos_json', 'atualizado_em', 'atualizado_por'], [
    ['t1', 'mg-3@escola.test', 'R', 'rasc', 'html', '', '[]', '', ''], ['t1', 'g:7ºA:2', 'R', 'rasc', 'html', '', '[]', '', '']]],
  RascunhosTda: [['questionario_id', 'email', 'rascunho_json', 'criado_em'], [['t1#r', 'mg-1@escola.test', '{"criterios":[]}', '']]],
  Jogadas: [['id', 'caso_id', 'email', 'turma', 'numero', 'status', 'pontos', 'total', 'estado_json', 'final_texto', 'final_feedback', 'iniciado_em', 'atualizado_em', 'concluido_em'], [
    ['uuid-1', 'c1', 'mg-1@escola.test', '7ºA', 1, 'concluido', 92, 100, '{"travas":[]}', 'I went', '', '', '', D('2026-09-12T12:00:00Z')],
    ['uuid-2', 'c1', 'professor@escola.test', '', 1, 'andamento', 0, 100, '{}', '', '', '', '', '']]],
  Periodos: [['id', 'nome', 'inicio', 'fim', 'status', 'fechado_em', 'planilha_url'], [['p1', '3º tri', D('2026-09-01T03:00:00.000Z'), '2026-12-20', 'aberto', '', '']]],
  Aulas: [['id', 'turma', 'data', 'descricao', 'criado_em'], [['a1', '7ºA', '2026-09-15', 'Aula', '']]],
  EntregasDiarias: [['aula_id', 'email', 'status', 'atualizado_em'], [['a1', 'mg-1@escola.test', 'e', ''], ['zz', 'mg-1@escola.test', 'E', '']]],
  Fichas: [['hab_id', 'ficha_json', 'atualizado_em'], [['7-past', '{"regra":"R"}', '']]],
  FichasLidas: [['email', 'hab_id', 'lida_em'], [['mg-1@escola.test', '7-past', ''], ['mg-1@escola.test', '7-future', '']]],
  HabilidadesExtras: [['id', 'serie', 'nome', 'codigo', 'chaves', 'criado_em'], [['7-x-nova', '7º', 'Nova', 'EF07', 'nova, new', '']]],
  Virada: [['email', 'turma_nova', 'salvo_em'], [['mg-1@escola.test', '8ºA', ''], ['mg-3@escola.test', 'SAI', '']]],
};

test('Importar do app antigo', async (t) => {
  for (const col of COLS) {
    const s = await db().collection(col).get();
    await Promise.all(s.docs.map((d) => d.ref.delete()));
  }

  await t.test('datas: ISO, dd/MM/yyyy (Brasília) e dias da planilha', () => {
    assert.equal(mg.data('10/10/2026 14:30').toISOString(), '2026-10-10T17:30:00.000Z');
    assert.equal(mg.dia(D('2026-09-30T03:00:00.000Z')), '2026-09-30');
    assert.equal(mg.mes(D('2026-09-01T03:00:00.000Z')), '2026-09');
    assert.equal(mg.data(''), null);
  });

  await t.test('só o professor; aba desconhecida', async () => {
    assert.match(await falha(mg.profMigracaoInfo(aluno)), /Só o professor/);
    assert.match(await falha(mg.profMigrarParte(prof, 'Segredos', [], [])), /não é importada/);
    const i = await mg.profMigracaoInfo(prof);
    assert.equal(i.abas[0].nome, 'Config');
    assert.ok(i.ignoradas.Turmas);
  });

  await t.test('limpar os registros de teste de um aluno (o cadastro fica)', async () => {
    await db().collection('alunos').doc('mg-1@escola.test').set({ email: 'mg-1@escola.test', nome: 'Ana Migra', turma: '7ºA', serie: '7º' });
    await db().collection('respostas').doc('x~mg-1@escola.test').set({ email: 'mg-1@escola.test' });
    await db().collection('jogadas').doc('c~mg-1@escola.test~1').set({ email: 'mg-1@escola.test' });
    await db().collection('casos').doc('reforco-teste').set({ reforcoEmail: 'mg-1@escola.test' });
    await db().collection('fichasLidas').doc('mg-1@escola.test').set({ ids: ['a'] });
    await db().collection('respostas').doc('x~outro@escola.test').set({ email: 'outro@escola.test' });
    const r = await mg.profMigracaoLimpar(prof, ['MG-1@escola.test']);
    assert.equal(r.apagados, 4);
    assert.equal((await db().collection('alunos').doc('mg-1@escola.test').get()).exists, true);
    assert.equal((await db().collection('respostas').doc('x~outro@escola.test').get()).exists, true);
  });

  const avisos = [];
  await t.test('importar todas as abas, na ordem', async () => {
    for (const { nome } of (await mg.profMigracaoInfo(prof)).abas) {
      const [cab, linhas] = ABAS[nome];
      const r = await mg.profMigrarParte(prof, nome, cab, linhas);
      avisos.push(...r.avisos);
    }
    const fim = await mg.profMigracaoFim(prof, { ano: 2025, em: 1, quando: '01/03/2026' });
    assert.ok(fim.notasTda >= 2);
  });

  const doc = async (col, id) => { const s = await db().collection(col).doc(id).get(); return s.exists ? s.data() : null; };

  await t.test('alunos, config, habilidades, questionários e aberturas', async () => {
    assert.deepEqual([(await doc('alunos', 'mg-1@escola.test')).turma, (await doc('alunos', 'mg-2@escola.test')).turma], ['7ºA', '7ºA']);
    assert.equal(await doc('alunos', 'mg-t@escola.test'), null);
    assert.ok(avisos.some((a) => /Alunos: 1 ficaram de fora/.test(a)));
    const g = await doc('config', 'geral');
    assert.deepEqual([g.faixaBasico, g.diariaVerde, JSON.parse(g.trimestresJogos)[0].nome], [45, 90, '1º']);
    assert.deepEqual((await doc('habilidadesExtras', '7-x-nova')).chaves, ['nova', 'new']);
    const q1 = await doc('questionarios', 'q1');
    assert.deepEqual([q1.mes, q1.monitorar, q1.tempo, q1.total, q1.aberturas['7ºA']], ['2026-09', false, 30, 1, 1900000000000]);
    const t1 = await doc('questionarios', 't1');
    assert.deepEqual([JSON.parse(t1.tdaJson).modo, t1.aberturasReescrita['7ºA'], t1.status], ['grupo', 1900000000001, 'encerrado']);
    assert.equal(await doc('questionarios', 'sumiu'), null, 'abertura de questionário que não existe não cria nada');
  });

  await t.test('casos, treinos e exercícios; jogadas com o id do app novo', async () => {
    const c1 = await doc('casos', 'c1');
    assert.deepEqual([c1.missao, c1.degrau, c1.travas, c1.status], ['m1', 2, 2, 'aberto']);
    assert.deepEqual([(await doc('casos', 'rec-abc')).status, (await doc('casos', 'rec-abc')).recTda], ['rec', 't1']);
    assert.deepEqual([(await doc('casos', 'reforco-xyz')).status, (await doc('casos', 'reforco-xyz')).reforcoEmail], ['reforco', 'mg-1@escola.test']);
    assert.equal(await doc('casos', 'g7-ex-1'), null, 'exercícios não viram caso');
    const e1 = await doc('exercicios', 'mig-g7-ex-1-1');
    assert.deepEqual([e1.tipo, e1.hab, e1.certa, e1.opcoes, e1.liberado], ['completar', '7-past', 1, ['go', 'went'], true]);
    const e2 = await doc('exercicios', 'mig-g7-ex-1-2');
    assert.deepEqual([e2.tipo, e2.texto, e2.certa], ['leitura', 'Tom ran.', 1]);
    const j = await doc('jogadas', 'c1~mg-1@escola.test~1');
    assert.deepEqual([j.pontos, j.status, j.professor, j.concluidoEm.toDate().toISOString()], [92, 'concluido', false, '2026-09-12T12:00:00.000Z']);
    assert.equal((await doc('jogadas', 'c1~professor@escola.test~1')).professor, true);
  });

  await t.test('ciclos e grupos', async () => {
    const c = await doc('ciclos', 'ci1');
    assert.deepEqual([c.prazo, c.extensoes, c.reforcos, c.reforco], ['2026-09-30', [{ email: 'mg-1@escola.test', prazo: '2026-10-05' }], [{ email: 'mg-1@escola.test', missoes: ['m2'] }], 1]);
    const g = await doc('grupos', '7ºA~2026-09');
    assert.deepEqual([g.tamanho, g.grupos], [2, [{ numero: 1, membros: ['mg-1@escola.test', 'mg-2@escola.test'] }, { numero: 2, membros: ['mg-3@escola.test'] }]]);
  });

  await t.test('TDA em grupo: entrega e reescrita para cada membro; nota que vale = a maior', async () => {
    assert.equal((await doc('entregas', 't1~mg-2@escola.test')).texto, '<p>v1</p>');
    assert.deepEqual((await doc('entregas', 't1~mg-1@escola.test')).saidas, { vezes: 1, segundos: 3 });
    assert.equal((await doc('reescritas', 't1~mg-1@escola.test')).correcao.percentual, 100);
    assert.equal((await doc('reescritas', 't1~mg-2@escola.test')).correcao, null);
    const r1 = await doc('respostas', 't1~mg-1@escola.test');
    assert.deepEqual([r1.percentualTda, r1.percentual], [50, 100], 'reescrita corrigida com 100');
    const r2 = await doc('respostas', 't1~mg-2@escola.test');
    assert.deepEqual([r2.percentualTda, r2.percentual, r2.percentualRec], [25, 80, 80], 'recuperação com nota 8');
    assert.deepEqual([(await doc('respostas', 't1~mg-3@escola.test')).percentual], [75]);
    const rec = await doc('recuperacoes', 't1~mg-2@escola.test');
    assert.deepEqual([rec.nota, rec.concluidaEm.toDate().toISOString(), rec.avaliacao.acertos, rec.treinos['7-past']], [8, '2026-10-10T17:30:00.000Z', 8, ['rec-abc']]);
    assert.equal((await doc('respostas', 'q1~mg-1@escola.test')).detalheJson, '{"marcadas":[0],"acertos":[true]}');
  });

  await t.test('rascunhos, diárias, fichas, promoção e última virada', async () => {
    assert.equal((await doc('rascunhos', 't1~mg-3@escola.test')).texto, 'rasc');
    assert.ok(avisos.some((a) => /RascunhosEntrega: 1 ficaram de fora \(rascunho de TDA em grupo/.test(a)));
    assert.deepEqual([(await doc('rascunhosIa', 't1#r~mg-1@escola.test')).alvo, (await doc('rascunhosIa', 't1#r~mg-1@escola.test')).tdaId], ['reescrita', 't1']);
    assert.deepEqual([(await doc('periodos', 'p1')).inicio, (await doc('aulas', 'a1')).data], ['2026-09-01', '2026-09-15']);
    const m = await doc('marcacoes', 'a1~mg-1@escola.test');
    assert.deepEqual([m.status, m.turma, m.data], ['E', '7ºA', '2026-09-15']);
    assert.ok(avisos.some((a) => /EntregasDiarias: 1 ficaram de fora/.test(a)));
    assert.equal((await doc('pacotesRec', 't1')).itens.length, 1);
    assert.deepEqual((await doc('fichas', '7-past')).ficha, { regra: 'R' });
    assert.deepEqual((await doc('fichasLidas', 'mg-1@escola.test')).ids, ['7-past', '7-future']);
    const v = await doc('config', 'virada');
    assert.deepEqual(v.plano, [{ email: 'mg-1@escola.test', de: '7ºA', nova: '8ºA' }, { email: 'mg-3@escola.test', de: '7ºA', nova: 'SAI' }]);
    assert.equal(v.feita.ano, 2025);
  });

  await t.test('importar de novo não duplica', async () => {
    const antes = (await db().collection('entregas').get()).size;
    await mg.profMigrarParte(prof, 'Entregas', ...ABAS.Entregas);
    await mg.profMigrarParte(prof, 'FichasLidas', ...ABAS.FichasLidas);
    assert.equal((await db().collection('entregas').get()).size, antes);
    assert.deepEqual((await doc('fichasLidas', 'mg-1@escola.test')).ids, ['7-past', '7-future']);
  });

  t.after(async () => {
    for (const col of COLS) {
      const s = await db().collection(col).get();
      await Promise.all(s.docs.map((d) => d.ref.delete()));
    }
  });
});
