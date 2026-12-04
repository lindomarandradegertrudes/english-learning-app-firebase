/**
 * Missões e degraus (Ciclos, parte 1). Mesmas regras do app atual (Casos.gs):
 * - As versões ★/★★/★★★ de um caso têm o mesmo "missao" e formam uma missão. Caso sem "missao" fica sozinho.
 * - Degrau do aluno: começa pelo nível (Iniciante ou sem nível = 1; Básico/Intermediário = 2; Avançado = 3)
 *   e segue o desempenho nas 1ªs jogadas concluídas de casos com degrau: sobe com 80+ em 2 seguidas; desce com menos de 40.
 * - Versão para o aluno: a que ele já começou; senão, a do degrau dele (ou a mais próxima).
 */
export const DEGRAU_SOBE = 80;
export const DEGRAU_DESCE = 40;
export const SEGUIDAS_PARA_SUBIR = 2;

/** Campos de lista gravados no caso (para não precisar abrir o JSON). */
export const camposMissao = (dados, id) => ({
  missao: String((dados && dados.missao) || id), degrau: Number(dados && dados.degrau) || 0,
  ordem: Number(dados && dados.ordem) || 0, tema: String((dados && dados.tema) || ''),
});

export function degrauInicial(nivel) {
  if (nivel === 'Avançado') return 3;
  if (nivel === 'Básico' || nivel === 'Intermediário') return 2;
  return 1;
}

const ms = (t) => (!t ? 0 : t.toMillis ? t.toMillis() : new Date(t).getTime() || 0);

/** jogadas: as do aluno (docs do Firestore); comDegrau: Set com os ids dos casos que têm degrau. */
export function degrauDoAluno(nivel, jogadas, comDegrau) {
  let d = degrauInicial(nivel), seguidas = 0;
  jogadas.filter((j) => Number(j.numero) === 1 && j.status === 'concluido' && comDegrau.has(j.casoId))
    .sort((a, b) => ms(a.concluidoEm) - ms(b.concluidoEm))
    .forEach((j) => {
      if (Number(j.pontos) >= DEGRAU_SOBE) {
        seguidas++;
        if (seguidas >= SEGUIDAS_PARA_SUBIR && d < 3) { d++; seguidas = 0; }
      } else {
        seguidas = 0;
        if (Number(j.pontos) < DEGRAU_DESCE && d > 1) d--;
      }
    });
  return d;
}

/** Agrupa casos (com missao/degrau) por missão: [{ missao, serie, mes, titulo, numero, versoes:[...] }], versões em ordem de degrau. */
export function agruparMissoes(casos) {
  const m = new Map();
  casos.forEach((c) => {
    const k = c.missao || c.id;
    if (!m.has(k)) m.set(k, { missao: k, serie: c.serie, mes: c.mes, titulo: c.titulo, numero: c.numero || '', ordem: c.ordem || 0, tema: c.tema || '', versoes: [] });
    m.get(k).versoes.push(c);
  });
  return [...m.values()].map((x) => { x.versoes.sort((a, b) => (a.degrau || 0) - (b.degrau || 0)); return x; });
}

/** primeiras: Map casoId → 1ª jogada do aluno. Devolve { caso, jogada }. */
export function versaoPara(versoes, primeiras, degrau) {
  const comecada = versoes.find((c) => primeiras.has(c.id));
  if (comecada) return { caso: comecada, jogada: primeiras.get(comecada.id) };
  const caso = versoes.slice().sort((a, b) => Math.abs((a.degrau || degrau) - degrau) - Math.abs((b.degrau || degrau) - degrau))[0];
  return { caso, jogada: null };
}
