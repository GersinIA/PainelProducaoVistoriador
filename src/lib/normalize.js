// Normalização das 3 fontes: índice (meses), produção (Página1) e metas.
// Espelha read_one_sheet() do app_vistoriador.py.

import { csvToRecords } from "./csv.js";
import { BAN_UNIDS } from "./config.js";

const up = (x) => (x == null ? "" : String(x).toUpperCase().trim());

// "MM/AAAA" -> "AAAA-MM"
function ymFromMes(mes) {
  const m = /(\d{2})\/(\d{4})/.exec(String(mes || ""));
  return m ? `${m[2]}-${m[1]}` : null;
}

const ID_RE = /\/d\/([a-zA-Z0-9-_]+)/;
export function extractSheetId(s) {
  s = String(s || "").trim();
  if (!s) return null;
  const m = ID_RE.exec(s);
  if (m) return m[1];
  if (/^[a-zA-Z0-9-_]{20,}$/.test(s)) return s;
  return null;
}

const YES = new Set(["S", "SIM", "TRUE", "T", "1", "Y", "YES"]);
const isYes = (v) => YES.has(up(v));

// Índice de uma marca: 1ª aba com colunas URL, MÊS, ATIVO.
// Retorna [{ ym:"2026-06", mes:"06/2026", sheetId }] ordenado por ym.
export function normalizeIndice(csv) {
  const recs = csvToRecords(csv);
  const out = [];
  for (const r of recs) {
    const norm = {};
    for (const k of Object.keys(r)) norm[up(k)] = r[k];
    if (!isYes(norm["ATIVO"] ?? "S")) continue;
    const sheetId = extractSheetId(norm["URL"]);
    const ym = ymFromMes(norm["MÊS"] ?? norm["MES"]);
    if (sheetId && ym) out.push({ ym, mes: norm["MÊS"] ?? norm["MES"], sheetId });
  }
  out.sort((a, b) => a.ym.localeCompare(b.ym));
  return out;
}

// Meta DA MARCA (planilha-índice externa, aba METAS): 1 linha por unidade/marca/mês.
// Soma as unidades da mesma EMPRESA no mesmo mês -> meta mensal da marca.
// Retorna mapa { "LOG|2026-06": 8096, ... }.
export function normalizeMetasMarca(csv) {
  const recs = csvToRecords(csv);
  const map = {};
  for (const r of recs) {
    const norm = {};
    for (const k of Object.keys(r)) norm[up(k)] = r[k];
    const mes = String(norm["MÊS"] ?? norm["MES"] ?? "");
    const m = /(\d{2})\/(\d{4})/.exec(mes);
    if (!m) continue;
    const ym = `${m[2]}-${m[1]}`;
    const empresa = up(norm["EMPRESA"]);
    if (!empresa) continue;
    const meta = parseInt(String(norm["META_MENSAL"] ?? "0").replace(/\D/g, ""), 10) || 0;
    const key = `${empresa}|${ym}`;
    map[key] = (map[key] || 0) + meta;
  }
  return map;
}

// Meta DA MARCA por UNIDADE (mesma aba METAS), sem somar as unidades.
// Usada no editor de metas p/ cruzar a soma dos vistoriadores da cidade com a
// meta da cidade que vem do Mapa. Retorna { "STARCHECK|SÃO LUÍS|2026-06": 3272 }.
export function normalizeMetasUnidade(csv) {
  const recs = csvToRecords(csv);
  const map = {};
  for (const r of recs) {
    const norm = {};
    for (const k of Object.keys(r)) norm[up(k)] = r[k];
    const mes = String(norm["MÊS"] ?? norm["MES"] ?? "");
    const m = /(\d{2})\/(\d{4})/.exec(mes);
    if (!m) continue;
    const ym = `${m[2]}-${m[1]}`;
    const empresa = up(norm["EMPRESA"]);
    const unidade = up(norm["UNIDADE"]);
    if (!empresa || !unidade) continue;
    const meta = parseInt(String(norm["META_MENSAL"] ?? "0").replace(/\D/g, ""), 10) || 0;
    const key = `${empresa}|${unidade}|${ym}`;
    map[key] = (map[key] || 0) + meta;
  }
  return map;
}

// Metas por vistoriador (aba METAS de um mês).
// Retorna [{ vistoriador, unidade, tipo, metaMensal, diasUteis }].
export function normalizeMetas(csv) {
  const recs = csvToRecords(csv);
  const out = [];
  for (const r of recs) {
    const norm = {};
    for (const k of Object.keys(r)) norm[up(k)] = r[k];
    const vist = up(norm["VISTORIADOR"]);
    if (!vist) continue;
    const metaMensal =
      parseInt(String(norm["META_MENSAL"] ?? "0").replace(/\D/g, ""), 10) || 0;
    const diasUteis =
      parseInt(
        String(norm["DIAS ÚTEIS"] ?? norm["DIAS_UTEIS"] ?? norm["DIAS UTEIS"] ?? "0").replace(
          /\D/g,
          ""
        ),
        10
      ) || 0;
    out.push({
      vistoriador: vist,
      unidade: up(norm["UNIDADE"]),
      tipo: up(norm["TIPO"]).replace("MOVEL", "MÓVEL"),
      metaMensal,
      diasUteis,
    });
  }
  return out;
}

// "01/06/2026" | "2026-06-01" -> "2026-06-01" (ISO date string) ou null.
function parseDataAny(x) {
  const s = String(x || "").trim();
  if (!s) return null;
  let m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(s);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  const d = new Date(s);
  return isNaN(d) ? null : d.toISOString().slice(0, 10);
}

// Produção de um mês (Página1). Marca revistoria (chassi duplicado) sobre o
// mês inteiro, exatamente como o app.py (sort data+chassi -> cumcount>=1).
// Retorna [{ data, ano, mes, unidade, chassi, vistoriador, isRev }].
export function normalizeProducao(csv) {
  const recs = csvToRecords(csv);
  const rows = [];
  for (const r of recs) {
    // cabeçalhos podem vir com caixa variada
    const norm = {};
    for (const k of Object.keys(r)) norm[up(k)] = r[k];
    const unidade = up(norm["UNIDADE"]);
    if (BAN_UNIDS.has(unidade)) continue;
    const data = parseDataAny(norm["DATA"]);
    if (!data) continue;
    const chassi = up(norm["CHASSI"]);
    const vistoriador = up(norm["PERITO"]) || up(norm["DIGITADOR"]);
    rows.push({
      data,
      ano: parseInt(data.slice(0, 4), 10),
      mes: parseInt(data.slice(5, 7), 10),
      unidade,
      chassi,
      vistoriador,
      isRev: 0,
    });
  }
  return marcarRevistoria(rows);
}

// Revistoria = 2ª+ ocorrência do mesmo CHASSI no mês (ordena por data, depois
// chassi, e marca cumcount>=1). Definição do app_vistoriador.py — independente
// da is_revistoria do Qualidade (que é por unidade). Mutaciona e devolve rows.
export function marcarRevistoria(rows) {
  rows.sort((a, b) =>
    a.data === b.data ? a.chassi.localeCompare(b.chassi) : a.data.localeCompare(b.data)
  );
  const seen = new Map();
  for (const row of rows) {
    const n = seen.get(row.chassi) || 0;
    row.isRev = n >= 1 ? 1 : 0;
    seen.set(row.chassi, n + 1);
  }
  return rows;
}
