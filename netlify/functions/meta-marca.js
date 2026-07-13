// Lê a META DA MARCA da planilha-índice (Google, aba METAS) no servidor e devolve
// o mapa { "STARCHECK|2026-06": 9363, ... }. Server-side pra evitar CORS do gviz.
// Autossuficiente de propósito (sem importar src/) pra não depender do bundler.

const SHEET = "1L55P-vJifVEg6BHBGVLd00m3AXsz7hEyCPMA60G6Jms";
// Aba correta das metas (MÊS/EMPRESA/UNIDADE/DIAS_UTEIS/META_MENSAL), com todos os
// meses até o corrente. NÃO usar `?sheet=METAS`: existe uma aba homônima antiga com
// dados só de 08/2025, e o gviz ainda serve cache dela. O `export?gid=` traz o vivo.
const GID = "174979377";

// Parser CSV simples com aspas (gviz out:csv: campos string entre aspas, "" = aspa).
function parseCSV(text) {
  const rows = [];
  let row = [], field = "", inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQ = false;
      } else field += c;
    } else if (c === '"') inQ = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; }
    else if (c === "\r") { /* ignora */ }
    else field += c;
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  return rows;
}

export async function handler(event) {
  try {
    // ?brand=TOKYO (painel travado numa marca) -> devolve só as metas dessa marca.
    // Sigilo entre empresas: o browser nunca recebe as metas das concorrentes.
    const brand = String(event?.queryStringParameters?.brand || "").toUpperCase().trim();
    // ?level=unidade -> chave por cidade (EMPRESA|UNIDADE|AAAA-MM) p/ cruzar no
    // editor de metas. Padrão (nível marca) soma as unidades: EMPRESA|AAAA-MM.
    const porUnidade = String(event?.queryStringParameters?.level || "").toLowerCase() === "unidade";

    const url = `https://docs.google.com/spreadsheets/d/${SHEET}/export?format=csv&gid=${GID}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`gviz ${res.status}`);
    const rows = parseCSV(await res.text());
    const hdr = (rows[0] || []).map((h) => String(h).toUpperCase().trim());
    const iMes = hdr.indexOf("MÊS") >= 0 ? hdr.indexOf("MÊS") : hdr.indexOf("MES");
    const iEmp = hdr.indexOf("EMPRESA");
    const iUni = hdr.indexOf("UNIDADE");
    const iMeta = hdr.indexOf("META_MENSAL");
    const map = {};
    for (let r = 1; r < rows.length; r++) {
      const row = rows[r];
      const m = /(\d{2})\/(\d{4})/.exec(String(row[iMes] || ""));
      if (!m) continue;
      const empresa = String(row[iEmp] || "").toUpperCase().trim();
      if (!empresa) continue;
      if (brand && empresa !== brand) continue;
      const meta = parseInt(String(row[iMeta] || "0").replace(/\D/g, ""), 10) || 0;
      const ym = `${m[2]}-${m[1]}`;
      let key;
      if (porUnidade) {
        const unidade = String(row[iUni] || "").toUpperCase().trim();
        if (!unidade) continue;
        key = `${empresa}|${unidade}|${ym}`;
      } else {
        key = `${empresa}|${ym}`;
      }
      map[key] = (map[key] || 0) + meta;
    }
    return {
      statusCode: 200,
      headers: { "content-type": "application/json", "cache-control": "public, max-age=600" },
      body: JSON.stringify(map),
    };
  } catch (e) {
    console.error(e);
    return { statusCode: 200, headers: { "content-type": "application/json" }, body: "{}" };
  }
}
