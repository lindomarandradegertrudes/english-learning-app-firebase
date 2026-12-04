/**
 * Gera um arquivo Excel (.xlsx) simples no navegador, sem bibliotecas: abas com células de texto/número e cor de fundo.
 *   baixarXlsx('arquivo.xlsx', [{ nome: '7ºA', larguras: [30, 8], linhas: [[{ v: 'Aluno', cor: 'cabecalho' }, ...], ...] }], { verde: 'b2f2bb', ... })
 * Cada célula é { v, cor, negrito } (ou só o valor). Cor = chave do mapa de cores (hex sem #).
 */

const xml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function colunaLetra(i) {
  let s = '';
  for (i += 1; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s;
  return s;
}

// ---------- ZIP sem compressão ----------
const TABELA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = TABELA_CRC[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function zip(arquivos) {
  const enc = new TextEncoder();
  const partes = [];
  const central = [];
  let pos = 0;
  arquivos.forEach(({ nome, texto }) => {
    const n = enc.encode(nome);
    const dados = enc.encode(texto);
    const crc = crc32(dados);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true); // nomes em UTF-8
    local.setUint32(14, crc, true);
    local.setUint32(18, dados.length, true);
    local.setUint32(22, dados.length, true);
    local.setUint16(26, n.length, true);
    const cab = new DataView(new ArrayBuffer(46));
    cab.setUint32(0, 0x02014b50, true);
    cab.setUint16(4, 20, true);
    cab.setUint16(6, 20, true);
    cab.setUint16(8, 0x0800, true);
    cab.setUint32(16, crc, true);
    cab.setUint32(20, dados.length, true);
    cab.setUint32(24, dados.length, true);
    cab.setUint16(28, n.length, true);
    cab.setUint32(42, pos, true);
    partes.push(local, n, dados);
    central.push(cab, n);
    pos += 30 + n.length + dados.length;
  });
  const tamCentral = central.reduce((s, p) => s + p.byteLength, 0);
  const fim = new DataView(new ArrayBuffer(22));
  fim.setUint32(0, 0x06054b50, true);
  fim.setUint16(8, arquivos.length, true);
  fim.setUint16(10, arquivos.length, true);
  fim.setUint32(12, tamCentral, true);
  fim.setUint32(16, pos, true);
  return new Blob([...partes, ...central, fim], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

// ---------- Planilha ----------
function nomeAba(nome, usados) {
  let base = String(nome).replace(/[\[\]:*?/\\]/g, '-').slice(0, 31) || 'Aba';
  let n = base;
  for (let i = 2; usados.has(n); i++) n = base.slice(0, 28) + ' ' + i;
  usados.add(n);
  return n;
}

export function montarXlsx(abas, cores) {
  const chaves = Object.keys(cores || {});
  // Estilos: 0 normal · 1 negrito · depois, para cada cor, (normal, negrito).
  const fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>']
    .concat(chaves.map((k) => `<fill><patternFill patternType="solid"><fgColor rgb="FF${cores[k].toUpperCase()}"/><bgColor indexed="64"/></patternFill></fill>`));
  const xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>', '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>'];
  chaves.forEach((k, i) => {
    [0, 1].forEach((fonte) => xfs.push(`<xf numFmtId="0" fontId="${fonte}" fillId="${i + 2}" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>`));
  });
  const estilo = (c) => {
    const i = c.cor ? chaves.indexOf(c.cor) : -1;
    return i >= 0 ? 2 + i * 2 + (c.negrito ? 1 : 0) : (c.negrito ? 1 : 0);
  };
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="${fills.length}">${fills.join('')}</fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFCED4DA"/></left><right style="thin"><color rgb="FFCED4DA"/></right><top style="thin"><color rgb="FFCED4DA"/></top><bottom style="thin"><color rgb="FFCED4DA"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

  const usados = new Set();
  const nomes = abas.map((a) => nomeAba(a.nome, usados));
  const planilhas = abas.map((a) => {
    const linhas = a.linhas.map((linha, r) => `<row r="${r + 1}">${linha.map((cel, c) => {
      if (cel == null || cel === '') return '';
      const x = typeof cel === 'object' ? cel : { v: cel };
      if (x.v == null || x.v === '') return x.cor ? `<c r="${colunaLetra(c)}${r + 1}" s="${estilo(x)}"/>` : '';
      const ref = `${colunaLetra(c)}${r + 1}`;
      const s = estilo(x);
      return typeof x.v === 'number'
        ? `<c r="${ref}" s="${s}"><v>${x.v}</v></c>`
        : `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${xml(x.v)}</t></is></c>`;
    }).join('')}</row>`).join('');
    const cols = a.larguras && a.larguras.length
      ? `<cols>${a.larguras.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : '';
    const congelar = a.congelar ? `<sheetViews><sheetView workbookViewId="0"><pane xSplit="${a.congelar[0]}" ySplit="${a.congelar[1]}" topLeftCell="${colunaLetra(a.congelar[0])}${a.congelar[1] + 1}" activePane="bottomRight" state="frozen"/></sheetView></sheetViews>` : '';
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${congelar}${cols}<sheetData>${linhas}</sheetData></worksheet>`;
  });

  const arquivos = [
    { nome: '[Content_Types].xml', texto: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${planilhas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>` },
    { nome: '_rels/.rels', texto: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { nome: 'xl/workbook.xml', texto: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${nomes.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>` },
    { nome: 'xl/_rels/workbook.xml.rels', texto: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${planilhas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${planilhas.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
    { nome: 'xl/styles.xml', texto: styles },
  ].concat(planilhas.map((texto, i) => ({ nome: `xl/worksheets/sheet${i + 1}.xml`, texto })));
  return zip(arquivos);
}

/** Baixa a planilha que o servidor montou ({ gerado, abas: [{ nome, cabecalho, linhas }] }). Devolve o nome do arquivo. */
export function baixarAbasDoServidor(p, prefixo) {
  const abas = p.abas.map((a) => {
    const todas = [a.cabecalho, ...a.linhas];
    return {
      nome: a.nome, congelar: [0, 1],
      larguras: a.cabecalho.map((_, j) => Math.min(50, Math.max(8, ...todas.map((l) => String(l[j] == null ? '' : l[j]).length + 2)))),
      linhas: [a.cabecalho.map((v) => ({ v, cor: 'cabecalho', negrito: true })), ...a.linhas],
    };
  });
  const nome = `${prefixo} - English Learning App - ${p.gerado.replace(/[\\/:*?"<>|]/g, '-').replace(/,/g, '')}.xlsx`;
  baixarXlsx(nome, abas, { cabecalho: 'dbe4ff' });
  return nome;
}

export function baixarXlsx(nomeArquivo, abas, cores) {
  const url = URL.createObjectURL(montarXlsx(abas, cores));
  const a = document.createElement('a');
  a.href = url;
  a.download = nomeArquivo;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
