/** Testes do gerador de casos com IA: pedido (período + habilidades marcadas), caso em 3 degraus e pacote de exercícios. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as g from '../api/_lib/gerador.js';
import * as casos from '../api/_lib/casos.js';
import * as fichas from '../api/_lib/fichas.js';
import { corrigirTrava_ } from '../api/_lib/regras.js';
import { db } from '../api/_lib/base.js';
import { HABILIDADES, carregarExtras, habilidadeDe } from '../api/_lib/habilidades.js';

const prof = { email: 'professor@escola.test', professor: true };
const ana = { email: 'ana@escola.test', professor: false, turma: '6ºA', serie: '6º' };
const falha = async (p) => { try { await p; return ''; } catch (e) { return e.message; } };
const habs6 = (ids) => ids.map((id) => HABILIDADES['6º'].find((h) => h.id === id));
const resposta = (obj) => 'Aqui está o caso!\n```json\n' + JSON.stringify(obj, null, 1) + '\n```\nBom trabalho.';
const caso = () => g.exemploCaso('6º', habs6(['6-tobe', '6-oral', '6-leitura']), '2026-03');

/** A resposta certa de cada parte (para conferir que a conversão não trocou nenhuma resposta). */
function certas(trava) {
  return trava.partes.map((p) => {
    if (p.tipo === 'escolha') return p.resposta;
    if (p.tipo === 'montar') return p.resposta[0].map((w) => p.blocos.indexOf(w));
    if (p.tipo === 'classificar' || p.tipo === 'separar') return p.itens.map((x) => x.resposta);
    if (p.tipo === 'associar') return p.alvos.map((x) => x.resposta);
    if (p.tipo === 'ordenar') return p.itens.map((_, i) => i);
    return null;
  });
}

test('Gerador de casos com IA', async (t) => {
  for (const col of ['casos', 'exercicios', 'habilidadesExtras']) {
    const s = await db().collection(col).get();
    await Promise.all(s.docs.map((d) => d.ref.delete()));
  }
  await carregarExtras(true);

  await t.test('opções: períodos do Mapa e habilidades de cada série; só professor', async () => {
    const o = await g.profGeradorOpcoes(prof);
    assert.equal(o.periodos['6º'].length, 6);
    assert.deepEqual(o.periodos['6º'][0].habilidades, ['6-tobe', '6-pronomes', '6-possessivos', '6-oral', '6-leitura', '6-inferencia']);
    assert.ok(o.habilidades['9º'].some((h) => h.id === '9-modais'));
    assert.ok(!o.habilidades['6º'].some((h) => h.id.startsWith('b-')), 'sem a Trilha Base');
    assert.match(await falha(g.profGeradorOpcoes(ana)), /Só o professor/);
  });

  await t.test('pedido: período, habilidades marcadas, tema, observações e quantidade', async () => {
    let p = await g.profMontarPedido(prof, { tipo: 'caso', serie: '6º', periodo: 1, habilidades: ['6-paises', '6-oral'], tema: 'World Cup', observacoes: 'Turma agitada' });
    assert.match(p, /SÉRIE: 6º ano/);
    assert.match(p, /Abril–Maio/);
    assert.match(p, /"6-paises" = /);
    assert.match(p, /"6-oral" = /);
    assert.doesNotMatch(p, /"6-tobe" = /, 'desmarcada não entra');
    assert.match(p, /TEMA ESCOLHIDO PELO PROFESSOR: World Cup/);
    assert.match(p, /OBSERVAÇÕES DO PROFESSOR: Turma agitada/);
    assert.match(p, /Joinville Lost & Found Agency/);
    assert.match(p, new RegExp('"mes": "' + new Date().getFullYear() + '-04"'));
    p = await g.profMontarPedido(prof, { tipo: 'exercicios', serie: '9º', periodo: 1, quantidade: 50 });
    assert.match(p, /crie 18 EXERCÍCIOS CURTOS/);
    assert.match(p, /"9-modais" = /);
    assert.match(await g.profMontarPedido(prof, { tipo: 'exercicios', serie: '7º', periodo: 0, quantidade: 1 }), /crie 4 EXERCÍCIOS/);
    assert.match(await falha(g.profMontarPedido(prof, { tipo: 'caso', serie: '6º', periodo: 0, habilidades: [] })), /Marque pelo menos uma/);
    assert.match(await falha(g.profMontarPedido(prof, { tipo: 'caso', serie: '5º', periodo: 0 })), /Escolha a série/);
    assert.match(await falha(g.profMontarPedido(prof, { tipo: 'caso', serie: '6º', periodo: 9 })), /período do Mapa/);
  });

  let missao;
  await t.test('caso: 3 versões em Rascunho, com saga, etiquetas do catálogo e respostas certas preservadas', async () => {
    const r = await g.profImportarGerado(prof, resposta(caso()));
    assert.equal(r.tipo, 'caso');
    assert.deepEqual(r.versoes.map((v) => [v.degrau, v.travas]), [[1, 3], [2, 3], [3, 4]]);
    missao = r.missao;
    const lista = r.casos.filter((c) => c.missao === missao);
    assert.equal(lista.length, 3);
    assert.ok(lista.every((c) => c.status === 'rascunho' && c.serie === '6º' && c.mes === '2026-03' && c.titulo === 'The Lost Dog'));
    for (const v of r.versoes) {
      const doc = (await db().collection('casos').doc(v.id).get()).data();
      const c = JSON.parse(doc.dadosJson);
      assert.equal(c.abertura.personagem, 'kai');
      assert.equal(c.numero, 'IA·MAR');
      c.travas.forEach((tr, i) => {
        assert.deepEqual(corrigirTrava_(tr, certas(tr)), { completo: true, certo: true }, `degrau ${v.degrau}, cadeado ${i + 1}`);
        const e = tr.etiquetas[0];
        assert.ok(habilidadeDe('6º', e.foco, e.codigo), 'a etiqueta aponta para uma habilidade do catálogo');
      });
      if (v.degrau === 3) {
        assert.deepEqual(c.evidencias.map((e) => e.id), ['A', 'B', 'C']);
        assert.deepEqual(c.travas[1].partes[0], { tipo: 'audio', evidencia: 'C' });
      }
    }
    // O professor consegue abrir e jogar (rascunho).
    const a = await casos.alunoAbrirCaso(prof, r.versoes[0].id);
    assert.ok(a);
  });

  await t.test('caso: erros explicados (degraus, habilidade, áudio, resposta)', async () => {
    const semDegrau = caso();
    semDegrau.degraus.pop();
    assert.match(await falha(g.profImportarGerado(prof, resposta(semDegrau))), /os 3 degraus/);
    const hab = caso();
    hab.degraus[0].cadeados[0].habilidade = '9-modais';
    assert.match(await falha(g.profImportarGerado(prof, resposta(hab))), /Degrau ★, cadeado 1 \(figuras\).*"habilidade" deve ser um dos ids/);
    const audio = caso();
    audio.degraus[2].pistas.pop();
    assert.match(await falha(g.profImportarGerado(prof, resposta(audio))), /precisa de uma pista do tipo "audio"/);
    const certa = caso();
    certa.degraus[0].cadeados[2].itens[0].certa = 'am';
    assert.match(await falha(g.profImportarGerado(prof, resposta(certa))), /"certa" \("am"\) precisa ser igual a uma das opções/);
    assert.match(await falha(g.profImportarGerado(prof, 'não tem json aqui')), /Não encontrei o JSON/);
    assert.match(await falha(g.profImportarGerado(prof, resposta({ tipo: 'outro' }))), /"tipo": "caso" ou "exercicios"/);
  });

  await t.test('pacote: entra oculto no banco de cada habilidade; liberar, recolher e excluir', async () => {
    const d = { tipo: 'exercicios', serie: '6º', tema: 'Zoo', itens: [
      { tipo: 'leitura', texto: 'Ben is at the zoo.', pergunta: 'Where is Ben?', opcoes: ['at the zoo', 'at home', 'at school'], certa: 0, habilidade: '6-leitura', foco: 'localizar' },
      { tipo: 'completar', frase: 'The lion ___ big.', opcoes: ['is', 'are'], certa: 'is', habilidade: '6-tobe', foco: 'is/are', dica: 'one lion' },
      { tipo: 'Completar', frase: 'The lions ___ hungry.', opcoes: ['are', 'is'], certa: 0, habilidade: 'Verb to be', foco: 'is/are' },
      { tipo: 'leitura', texto: 'Mia likes monkeys.', pergunta: 'What does Mia like?', opcoes: ['monkeys', 'lions', 'cats'], certa: 'monkeys', habilidade: '6-leitura', foco: 'localizar' },
    ] };
    const r = await g.profImportarGerado(prof, resposta(d));
    assert.deepEqual([r.tipo, r.exercicios, r.pacotes.length], ['exercicios', 4, 1]);
    const p = r.pacotes[0];
    assert.deepEqual([p.tema, p.serie, p.liberado, p.liberados, p.total], ['Zoo', '6º', false, 0, 4]);
    assert.deepEqual(p.habilidades.map((h) => [h.id, h.n]).sort(), [['6-leitura', 2], ['6-tobe', 2]]);
    const tobe = await fichas.profExerciciosHabilidade(prof, '6-tobe');
    assert.equal(tobe.length, 2, 'aparece na aba Habilidades, na habilidade certa');
    assert.ok(tobe.every((x) => !x.liberado && x.pacote === p.pacote));
    assert.equal(tobe.find((x) => x.frase === 'The lions ___ hungry.').certa, 0);
    let ps = await g.profLiberarPacote(prof, p.pacote, true);
    assert.equal(ps[0].liberado, true);
    assert.equal((await db().collection('exercicios').where('liberado', '==', true).get()).size, 4);
    ps = await g.profLiberarPacote(prof, p.pacote, false);
    assert.equal(ps[0].liberados, 0);
    assert.match(await falha(g.profImportarGerado(prof, resposta({ ...d, itens: [d.itens[0], { ...d.itens[1], habilidade: '7-past' }] }))), /Exercício 2.*"habilidade" deve ser um dos ids/);
    assert.match(await falha(g.profImportarGerado(prof, resposta({ ...d, itens: [d.itens[0], { ...d.itens[1], frase: 'No gap.' }] }))), /UMA lacuna/);
    // Material da aba Habilidades (sem pacote) não aparece na lista de pacotes.
    await fichas.profImportarMaterialHabilidade(prof, '```json\n' + JSON.stringify({ tipo: 'material', habilidade: '6-tobe', itens: [d.itens[1]] }) + '\n```');
    assert.equal((await g.profListarPacotes(prof)).length, 1);
    assert.deepEqual(await g.profExcluirPacote(prof, p.pacote), []);
    assert.equal((await fichas.profExerciciosHabilidade(prof, '6-tobe')).length, 1, 'só sobra o da aba Habilidades');
    assert.match(await falha(g.profExcluirPacote(prof, p.pacote)), /Pacote não encontrado/);
    assert.match(await falha(g.profLiberarPacote(ana, 'x', true)), /Só o professor/);
  });
});
