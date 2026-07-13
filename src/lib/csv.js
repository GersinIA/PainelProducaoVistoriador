// Parser CSV robusto (lida com aspas, vírgulas dentro de campo, CRLF).
// O endpoint gviz do Google devolve campos sempre entre aspas + colunas
// vazias no fim ("","","") — tratamos pelo cabeçalho.

export function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (c === "\r") {
      // ignora; o \n fecha a linha
    } else {
      field += c;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

// Converte CSV em lista de objetos usando a primeira linha como cabeçalho.
// Descarta colunas de cabeçalho vazio (lixo do gviz) e linhas totalmente vazias.
export function csvToRecords(text) {
  const rows = parseCSV(text);
  if (!rows.length) return [];
  const header = rows[0].map((h) => h.trim());
  const out = [];
  for (let r = 1; r < rows.length; r++) {
    const cells = rows[r];
    if (cells.every((c) => String(c).trim() === "")) continue;
    const obj = {};
    header.forEach((key, idx) => {
      if (!key) return;
      obj[key] = cells[idx] !== undefined ? cells[idx] : "";
    });
    out.push(obj);
  }
  return out;
}
