/** Testes da correção de TDA com IA (pedido, importação da resposta, rascunho e publicação). Emulador do Firestore. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as tdas from '../api/_lib/tdas.js';
import * as ia from '../api/_lib/correcao-ia.js';
import * as quest from '../api/_lib/questionarios.js';
import { db } from '../api/_lib/base.js';

const prof = { email: 'professor@escola.test', professor: true };
const turma = '8ºA';
const aluno = (n) => ({ email: `ia-${n}@escola.test`, professor: false, turma, serie: '8º', nome: `Aluno${n} Teste` });
const ALUNOS = [...Array(12)].map((_, i) => aluno(i + 1));
const [a1, a2] = ALUNOS;
const falha = async (p) => { try { await p; return ''; } catch (e) { return e.message; } };
const RUB = (c, so) => ({ criterio: c, n4: 'ótimo', n3: 'bom', n2: 'regular', n1: 'insuficiente', soProfessor: !!so });

test('Correção com IA', async (t) => {
  for (const col of ['questionarios', 'respostas', 'entregas', 'rascunhos', 'rascunhosIa']) {
    const s = await db().collection(col).get();
    await Promise.all(s.docs.map((d) => d.ref.delete()));
  }
  for (const a of ALUNOS) await db().collection('alunos').doc(a.email).set({ email: a.email, nome: a.nome, turma: a.turma, serie: a.serie });
  await quest.profImportarQuestionarios(prof, JSON.stringify({
    serie: '8º', mes: '2027-05',
    tdas: [{ id: 'ia-tda', titulo: 'My town', situacao: 'Turistas visitam a cidade.', produto: 'Folheto', obsIa: 'Seja gentil.',
      habilidades: ['8-goingto', 'nao-existe'], mostrarCorrigida: true, rubrica: [RUB('Language'), RUB('Apresentação oral', true), RUB('Content')] }],
  }));
  await quest.profAbrirQuestionarioTurmas(prof, 'ia-tda', [turma], 0);
  for (const a of ALUNOS) await tdas.alunoEnviarTda(a, 'ia-tda', { titulo: 'Joinville', texto: `<p>${a.nome} say Joinville is a beautiful city with many flowers.</p>` });

  await t.test('importação guarda só habilidades válidas da série', async () => {
    const r = await tdas.profResultadosTda(prof, 'ia-tda');
    const daTda = r.ia.habilidades.filter((h) => h.daTda).map((h) => h.id);
    assert.ok(daTda.every((id) => id.startsWith('8-')), 'só ids do 8º');
    assert.ok(!daTda.includes('nao-existe'));
    assert.equal(r.ia.lote, 10);
    assert.ok(r.alunos.filter((a) => a.email.startsWith('ia-')).every((a) => a.ia.podePedir && !a.ia.rascunho));
  });

  await t.test('pedido: lote de até 10, só código e primeiro nome, sem critério do professor', async () => {
    assert.match(await falha(ia.profPedidoCorrecaoIa(prof, 'ia-tda', ALUNOS.map((a) => a.email))), /no máximo 10/);
    assert.match(await falha(ia.profPedidoCorrecaoIa(a1, 'ia-tda', [a1.email])), /Só o professor/);
    const p = await ia.profPedidoCorrecaoIa(prof, 'ia-tda', [a1.email, a2.email]);
    assert.match(p, /são 2 critérios/);
    assert.match(p, /"Apresentação oral"\) são avaliados pelo professor/);
    assert.match(p, /Seja gentil/);
    assert.ok(p.includes(ia.codigoAlunoIa(a1.email)));
    assert.ok(p.includes('primeiro nome: Aluno1 ==='));
    assert.ok(!p.includes('@escola.test'), 'não leva e-mail');
    assert.ok(!p.includes('Aluno1 Teste ==='), 'não leva o sobrenome');
  });

  const resposta = (extra) => 'Aqui está:\n```json\n' + JSON.stringify({ tipo: 'correcao', alunos: [
    { codigo: ia.codigoAlunoIa(a1.email), criterios: [{ nivel: 3, porque: 'Bom "beautiful city".' }, { nivel: 4, porque: 'Completo.' }],
      pontos_fortes: ['Texto claro.'], melhorar: [{ trecho: 'say', correcao: 'says', explicacao: 'he/she + s' }],
      estudar: [{ habilidade: '8-goingto', motivo: 'm' }, { habilidade: 'xx', motivo: 'm' }], versao_corrigida: 'Aluno1 says Joinville is a beautiful city with many flowers.' },
    { codigo: 'SZZZZZZ', criterios: [] },
    { codigo: ia.codigoAlunoIa(a2.email), criterios: [{ nivel: 3, porque: '' }] },
    ...(extra || []),
  ] }) + '\n```\nEspero ter ajudado {:}';

  await t.test('importar resposta: rascunho, avisos e critério do professor sem nível', async () => {
    const r = await ia.profImportarCorrecaoIa(prof, 'ia-tda', resposta());
    assert.equal(r.importados, 1);
    const av = r.avisos.join(' | ');
    assert.match(av, /código desconhecido/);
    assert.match(av, /1 critérios \(a rubrica tem 2\)/);
    assert.match(av, /habilidade desconhecida/);
    const x = r.alunos.find((a) => a.email === a1.email).ia.rascunho;
    assert.deepEqual(x.criterios.map((c) => c.nivel), [3, null, 4]);
    assert.equal(x.estudar.length, 1);
    assert.ok(x.criado_em);
    assert.match(await falha(ia.profImportarCorrecaoIa(prof, 'ia-tda', 'sem json')), /Não encontrei o JSON/);
    // O aluno ainda não vê nada.
    assert.equal((await tdas.alunoAbrirTda(a1, 'ia-tda')).correcao, null);
  });

  await t.test('descartar rascunho', async () => {
    const r = await ia.profDescartarRascunhoIa(prof, 'ia-tda', a1.email);
    assert.equal(r.alunos.find((a) => a.email === a1.email).ia.rascunho, null);
    await ia.profImportarCorrecaoIa(prof, 'ia-tda', resposta());
  });

  await t.test('publicar com feedback: aluno vê tudo; rascunho some; reimportar ignora', async () => {
    const fb = { porques: ['Bom.', '', 'Completo.'], pontos_fortes: ['Texto claro.'], melhorar: [{ trecho: 'say', correcao: 'says', explicacao: 'he/she + s' }],
      estudar: [{ habilidade: '8-goingto', motivo: 'comparar' }, { habilidade: 'inventada', motivo: '' }], versao_corrigida: 'Aluno1 says…' };
    const r = await tdas.profCorrigirTda(prof, 'ia-tda', a1.email, [3, 4, 4], 'Muito bem!', fb);
    const l = r.alunos.find((a) => a.email === a1.email);
    assert.equal(l.correcao.percentual, 91.7);
    assert.equal(l.ia.rascunho, null);
    assert.equal(l.correcao.feedback.estudar.length, 1, 'habilidade inventada sai');
    assert.ok(!(await db().collection('rascunhosIa').doc(quest.idResposta('ia-tda', a1.email)).get()).exists);
    const v = await tdas.alunoAbrirTda(a1, 'ia-tda');
    assert.equal(v.correcao.feedback.pontos_fortes[0], 'Texto claro.');
    assert.equal(v.correcao.feedback.versao_corrigida, 'Aluno1 says…');
    assert.ok(v.correcao.feedback.estudar[0].nome, 'vai com o nome da habilidade');
    const r2 = await ia.profImportarCorrecaoIa(prof, 'ia-tda', resposta([{ codigo: ia.codigoAlunoIa(ALUNOS[2].email), criterios: [{ nivel: 2 }, { nivel: 2 }] }]));
    assert.match(r2.avisos.join(' '), /já tem correção publicada/);
    assert.match(await falha(ia.profPedidoCorrecaoIa(prof, 'ia-tda', [a1.email])), /já foi corrigido/);
  });

  await t.test('sem "mostrar versão corrigida" o aluno não a recebe; correção sem feedback continua valendo', async () => {
    const ref = db().collection('questionarios').doc('ia-tda');
    const tda = JSON.parse((await ref.get()).data().tdaJson);
    await ref.update({ tdaJson: JSON.stringify({ ...tda, mostrarCorrigida: false }) });
    assert.equal((await tdas.alunoAbrirTda(a1, 'ia-tda')).correcao.feedback.versao_corrigida, '');
    const r = await tdas.profCorrigirTda(prof, 'ia-tda', a2.email, [2, 2, 2], '', null);
    assert.equal(r.alunos.find((a) => a.email === a2.email).correcao.feedback, null);
  });

  await t.test('excluir a TDA apaga os rascunhos da IA', async () => {
    await quest.profExcluirQuestionario(prof, 'ia-tda');
    assert.equal((await db().collection('rascunhosIa').where('tdaId', '==', 'ia-tda').get()).size, 0);
  });
});
