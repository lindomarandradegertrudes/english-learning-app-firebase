/** Testes dos anexos da TDA: limite, tipo, tamanho, pasta da conta, bloqueio, envio só com anexo, grupo, reescrita, professor, IA e exclusões. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as tdas from '../api/_lib/tdas.js';
import * as rw from '../api/_lib/reescritas.js';
import * as ia from '../api/_lib/correcao-ia.js';
import * as quest from '../api/_lib/questionarios.js';
import * as grupos from '../api/_lib/grupos.js';
import * as teste from '../api/_lib/aluno-teste.js';
import { comoAlunoTeste } from '../api/app.js';
import { db, bucket, esquecerConfigPainel } from '../api/_lib/base.js';

const prof = { email: 'professor@escola.test', professor: true };
const turma = '9ºX';
const al = (n, nome) => ({ email: `ax-${n}@escola.test`, professor: false, turma, serie: '9º', nome });
const [ana, bia, caio] = [al(1, 'Ana Lima'), al(2, 'Bia Reis'), al(3, 'Caio Melo')];
const falha = async (p) => { try { await p; return ''; } catch (e) { return e.message; } };
const RUB = (c) => ({ criterio: c, n4: 'ótimo', n3: 'bom', n2: 'regular', n1: 'insuficiente' });
const TEXTO = '<p>Last weekend I went to the beach with my family and we played a lot.</p>';
let n = 0;
/** Faz o papel do navegador: grava o arquivo no Storage, na pasta da conta. */
async function subir(conta, tipo = 'image/png', bytes = 2000) {
  const caminho = `anexos/${conta}/arq${String(++n).padStart(6, '0')}x`;
  await bucket().file(caminho).save(Buffer.alloc(bytes, 7), { contentType: tipo });
  return caminho;
}
const existe = async (caminho) => (await bucket().file(caminho).exists())[0];
const anexar = (eu, id, alvo, caminho, nome = 'foto.png') => tdas.alunoAnexoTda(eu, id, alvo, 'anexar', { caminho, nome });

test('Anexos da TDA', async (t) => {
  for (const col of ['questionarios', 'respostas', 'entregas', 'rascunhos', 'rascunhosIa', 'reescritas', 'equipes', 'historicoTda', 'grupos', 'anexos']) {
    const s = await db().collection(col).get();
    await Promise.all(s.docs.map((d) => d.ref.delete()));
  }
  await db().collection('config').doc('painel').set({ canvaBloqueado: false }, { merge: true });
  esquecerConfigPainel();
  for (const a of [ana, bia, caio]) await db().collection('alunos').doc(a.email).set({ email: a.email, nome: a.nome, turma: a.turma, serie: a.serie });
  // Uma TDA por série/mês (só a final entra na importação).
  for (const [mes, x] of [['2027-06', { id: 'ax-ind', titulo: 'Individual' }], ['2027-07', { id: 'ax-grp', titulo: 'Grupo', modo: 'grupo' }],
    ['2027-08', { id: 'ax-texto', titulo: 'Só texto', canva: false }]]) {
    await quest.profImportarQuestionarios(prof, JSON.stringify({ serie: '9º', mes, tdas: [{ ...x, situacao: 's', produto: 'p', rubrica: [RUB('Language'), RUB('Content')] }] }));
  }
  for (const id of ['ax-ind', 'ax-grp', 'ax-texto']) await quest.profAbrirQuestionarioTurmas(prof, id, [turma], 0);
  await grupos.profSalvarGrupos(prof, turma, '2027-06', [[ana.email, bia.email]], 2);

  await t.test('anexar: até 3, só foto/PDF/Word/PowerPoint, até 10 MB, só da própria pasta', async () => {
    let r = await anexar(ana, 'ax-ind', 'tda', await subir(ana.email), 'praia.png');
    assert.equal(r.anexos.length, 1);
    assert.deepEqual([r.anexos[0].nome, r.anexos[0].tipo], ['praia.png', 'foto']);
    const resp = await fetch(r.anexos[0].url);
    assert.equal(resp.status, 200, 'o link de download abre');
    r = await anexar(ana, 'ax-ind', 'tda', await subir(ana.email, 'application/pdf'), 'texto.pdf');
    r = await anexar(ana, 'ax-ind', 'tda', await subir(ana.email, 'application/vnd.openxmlformats-officedocument.presentationml.presentation'), 'slides.pptx');
    assert.deepEqual(r.anexos.map((a) => a.tipo), ['foto', 'pdf', 'powerpoint']);
    const quarto = await subir(ana.email);
    assert.match(await falha(anexar(ana, 'ax-ind', 'tda', quarto)), /Já há 3 anexos/);
    assert.equal(await existe(quarto), false, 'o 4º arquivo é apagado');
    const exe = await subir(bia.email, 'application/x-msdownload');
    assert.match(await falha(anexar(bia, 'ax-ind', 'tda', exe)), /foto, PDF, Word ou PowerPoint/);
    assert.equal(await existe(exe), false);
    const grande = await subir(bia.email, 'application/pdf', 10 * 1024 * 1024 + 1);
    assert.match(await falha(anexar(bia, 'ax-ind', 'tda', grande)), /10 MB/);
    assert.match(await falha(anexar(bia, 'ax-ind', 'tda', await subir(ana.email))), /Arquivo inválido/, 'pasta de outra conta');
    assert.match(await falha(anexar(bia, 'ax-ind', 'tda', `anexos/${bia.email}/naoexiste123`)), /não chegou/);
  });

  await t.test('aparece ao abrir; remover apaga o arquivo; envio só com anexo vale', async () => {
    let a = await tdas.alunoAbrirTda(ana, 'ax-ind');
    assert.equal(a.anexos.length, 3);
    const pdf = a.anexos.find((x) => x.tipo === 'pdf');
    const doc = (await db().collection('anexos').doc('ax-ind~tda~' + ana.email).get()).data();
    const caminhoPdf = doc.arquivos.find((x) => x.id === pdf.id).caminho;
    const r = await tdas.alunoAnexoTda(ana, 'ax-ind', 'tda', 'remover', { id: pdf.id });
    assert.equal(r.anexos.length, 2);
    assert.equal(await existe(caminhoPdf), false);
    assert.match(await falha(tdas.alunoAnexoTda(ana, 'ax-ind', 'tda', 'remover', { id: pdf.id })), /já foi removido/);
    assert.match(await falha(tdas.alunoEnviarTda(bia, 'ax-ind', { titulo: '', texto: '' })), /anexe um arquivo/);
    a = await tdas.alunoEnviarTda(ana, 'ax-ind', { titulo: 'Fotos', texto: '' });
    assert.ok(a.entrega);
    assert.equal(a.anexos.length, 2);
  });

  await t.test('professor: lista com a contagem e a entrega com os anexos', async () => {
    const res = await tdas.profResultadosTda(prof, 'ax-ind');
    assert.equal(res.alunos.find((x) => x.email === ana.email).entrega.anexos, 2);
    const e = await tdas.profEntregaTda(prof, 'ax-ind', ana.email);
    assert.equal(e.anexos.length, 2);
    assert.ok(e.anexos[0].url.includes('token='));
  });

  await t.test('bloqueio: TDA só texto e Canva bloqueado nas Configurações', async () => {
    assert.match(await falha(anexar(ana, 'ax-texto', 'tda', await subir(ana.email))), /só o título e o texto/);
    await db().collection('config').doc('painel').set({ canvaBloqueado: true }, { merge: true });
    esquecerConfigPainel();
    assert.match(await falha(anexar(bia, 'ax-ind', 'tda', await subir(bia.email))), /só o título e o texto/);
    await db().collection('config').doc('painel').set({ canvaBloqueado: false }, { merge: true });
    esquecerConfigPainel();
  });

  await t.test('professor testando: nada é gravado', async () => {
    assert.equal((await tdas.alunoAnexoTda(prof, 'ax-ind', 'tda', 'anexar', {})).teste, true);
  });

  await t.test('grupo: a lista é do grupo (qualquer um vê e remove) e a entrega leva para todos', async () => {
    let r = await anexar(ana, 'ax-grp', 'tda', await subir(ana.email), 'cartaz.png');
    assert.equal(r.anexos.length, 1);
    const b = await tdas.alunoAbrirTda(bia, 'ax-grp');
    assert.equal(b.anexos.length, 1, 'Bia vê o anexo da Ana');
    r = await anexar(bia, 'ax-grp', 'tda', await subir(bia.email, 'application/msword'), 'texto.doc');
    assert.equal(r.anexos.length, 2);
    r = await tdas.alunoAnexoTda(bia, 'ax-grp', 'tda', 'remover', { id: r.anexos[0].id });
    assert.deepEqual(r.anexos.map((a) => a.nome), ['texto.doc']);
    await tdas.alunoGrupoTda(ana, 'ax-grp', 'tda', 'pegar');
    await tdas.alunoEnviarTda(ana, 'ax-grp', { titulo: 'Grupo', texto: TEXTO });
    assert.equal((await tdas.profEntregaTda(prof, 'ax-grp', bia.email)).anexos.length, 1, 'a entrega da Bia mostra os anexos do grupo');
  });

  await t.test('IA: o pedido avisa os anexos; depois de corrigida não muda mais', async () => {
    await tdas.alunoEnviarTda(ana, 'ax-ind', { titulo: 'Fotos', texto: TEXTO });
    const p = await ia.profPedidoCorrecaoIa(prof, 'ax-ind', [ana.email]);
    assert.match(p, /também mandou 2 anexos, que não aparecem aqui/);
    await tdas.profCorrigirTda(prof, 'ax-ind', ana.email, [3, 2], 'ok');
    assert.match(await falha(anexar(ana, 'ax-ind', 'tda', await subir(ana.email))), /já foi corrigida/);
  });

  await t.test('reescrita: anexos próprios, enquanto ela está aberta', async () => {
    assert.match(await falha(anexar(ana, 'ax-ind', 'reescrita', await subir(ana.email))), /reescrita não está aberta/);
    await rw.profAbrirReescritaTurmas(prof, 'ax-ind', [turma], 30);
    const r = await anexar(ana, 'ax-ind', 'reescrita', await subir(ana.email), 'nova.png');
    assert.equal(r.anexos.length, 1);
    const a = await tdas.alunoAbrirTda(ana, 'ax-ind');
    assert.deepEqual([a.anexos.length, a.reescrita.anexos.length], [2, 1]);
    await rw.alunoEnviarReescrita(ana, 'ax-ind', { titulo: 'R', texto: TEXTO });
    assert.equal((await rw.profReescritaTda(prof, 'ax-ind', ana.email)).anexos.length, 1);
  });

  await t.test('Aluno Teste: "Apagar o envio" e "Apagar todos os dados de teste" apagam os arquivos', async () => {
    const t9 = comoAlunoTeste(prof, '9', 'alunoAnexoTda');
    assert.equal(t9.conta, prof.email);
    const c1 = await subir(prof.email);
    await anexar(t9, 'ax-ind', 'tda', c1);
    assert.match(await falha(anexar(t9, 'ax-ind', 'tda', await subir(t9.email))), /Arquivo inválido/, 'a pasta é a da conta do professor');
    await teste.alunoApagarTdaTeste(t9, 'ax-ind');
    assert.equal(await existe(c1), false);
    const c2 = await subir(prof.email);
    await anexar(t9, 'ax-ind', 'tda', c2);
    await teste.profLimparTeste(prof);
    assert.equal(await existe(c2), false);
    assert.equal((await db().collection('anexos').where('email', '==', t9.email).get()).size, 0);
  });

  await t.test('excluir a TDA apaga os anexos (listas e arquivos)', async () => {
    const docs = (await db().collection('anexos').where('tdaId', '==', 'ax-grp').get()).docs;
    const caminhos = docs.flatMap((d) => d.data().arquivos.map((a) => a.caminho));
    assert.ok(caminhos.length);
    await quest.profExcluirQuestionario(prof, 'ax-grp');
    for (const c of caminhos) assert.equal(await existe(c), false);
    assert.equal((await db().collection('anexos').where('tdaId', '==', 'ax-grp').get()).size, 0);
  });
});
