// Onboarding completo da VELOX no Supabase (empresa_id=4):
//  1) cria/garante unidades (a partir das que aparecem na Página1)
//  2) importa produção dos 12 meses via RPC import_producao (dedup por laudo)
//  3) backfill das metas (abas METAS), casando nome->vistoriador_id
// Fonte = pasta Drive da Velox (índice está desatualizado, então uso a lista de
// planilhas mensais direto). node test/import_velox.mjs
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { csvToRecords } from "../src/lib/csv.js";

const EMPRESA_NOME = "VELOX";
const EMPRESA_ID = 4;

// ym -> sheetId (da pasta Drive 17J7sldEr_V_KvDd2RjG8HztOQN51Nyln)
const MESES = {
  "2025-07": "18xJ5M0Mw9RJaS8u7DjB0blc6EZj_fzykzxzmEAQDWxw",
  "2025-08": "16U3hDGlid80Ge4CtXQe5y2yYn7htozOtQpmtN8XGnnA",
  "2025-09": "1i6Hul66AYZlP5h8xp5uaruhO5R_6TOVR7Oj6x_24Ca0",
  "2025-10": "1gYfyyNsjaULo-bW8_BMKNpInvhZMB4KBWpxdEhjJ_b0",
  "2025-11": "19-Gpc2c4Xns0AozlUgSUmduxJqGg46Hssq45Q5fjGt8",
  "2025-12": "1I5UqzEJXtTjaK9ae2pfxqaya-Wnli8g72i57Zh4nU2o",
  "2026-01": "1PZnLpgrQ2O78GkFBFiVtmxnrOmQ2aPEnNuwAiJpI8gU",
  "2026-02": "1mdvHfSJ0Gr4k60SFq8lx5iDofWQK78LC82oRv95il-I",
  "2026-03": "1YOrJI_ypvJxIpubHd6xxA57tFIDcfThG9ed6SNqZuXs",
  "2026-04": "1XhmaWWBpRexPKRjagp6lz9TBTjQjtC0K5MFsBUxNMFM",
  "2026-05": "152aNyOW1O2aXrVGW4P_auSVb_G7-cjmhXJOLsXPsl0c",
  "2026-06": "1s0QeMnnnGsAEMvQtnRrHoB5m_DoYRrSULEvVxgYmpDc",
};

const env = Object.fromEntries(
  readFileSync(new URL("../.env", import.meta.url), "utf8")
    .split("\n").filter((l) => l.includes("=")).map((l) => {
      const i = l.indexOf("="); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^"|"$/g, "")];
    })
);
const URL_ = env.VITE_SUPABASE_URL, ANON = env.VITE_SUPABASE_ANON_KEY;
const H = { apikey: ANON, Authorization: `Bearer ${ANON}` };
const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/\s+/g, " ").trim();
const BAN = new Set(["POSTO CÓDIGO", "POSTO CODIGO", "CÓDIGO", "CODIGO", "", "—", "NAN"]);

const gviz = (id, q = "") => `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:csv${q}`;
const getText = async (u) => (await fetch(u)).text();
async function rest(method, path, body, extra = {}) {
  const r = await fetch(`${URL_}/rest/v1/${path}`, {
    method,
    headers: { ...H, "Content-Type": "application/json", "Accept-Profile": "starcheck", "Content-Profile": "starcheck", ...extra },
    body: body ? JSON.stringify(body) : undefined,
  });
  const t = await r.text();
  return { ok: r.ok, status: r.status, json: t ? JSON.parse(t) : null };
}

function toISO(x) {
  const s = String(x || "").trim();
  let m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}
const numBR = (x) => {
  const s = String(x ?? "").trim().replace(/\./g, "").replace(",", ".");
  const n = parseFloat(s); return isNaN(n) ? null : n;
};
const pick = (r, ...keys) => { for (const k of keys) if (r[k] != null && r[k] !== "") return r[k]; return ""; };

// ---- 1) unidades ----
async function garantirUnidades(nomes) {
  const ex = (await rest("GET", `unidade?empresa_id=eq.${EMPRESA_ID}&select=id,nome_exibicao`)).json || [];
  const map = new Map(ex.map((u) => [norm(u.nome_exibicao), u.id]));
  for (const nome of nomes) {
    if (map.has(norm(nome))) continue;
    const ins = await rest("POST", "unidade", { empresa_id: EMPRESA_ID, nome_exibicao: nome, nome_origem: nome }, { Prefer: "return=representation" });
    if (ins.ok && ins.json?.[0]) { map.set(norm(nome), ins.json[0].id); console.log(`  + unidade ${nome} (id ${ins.json[0].id})`); }
    else console.log(`  ! falha unidade ${nome}: ${JSON.stringify(ins.json)}`);
  }
  return map;
}

// ---- 2) produção ----
async function importarMes(ym, sheetId, unidMap) {
  const recs = csvToRecords(await getText(gviz(sheetId)));
  const temp = [];
  const unidadesVistas = new Set();
  for (const r0 of recs) {
    const r = {}; for (const k of Object.keys(r0)) r[k.trim()] = r0[k];
    const unidade = String(pick(r, "Unidade")).trim();
    if (BAN.has(norm(unidade))) continue;
    const laudo = pick(r, "Nrº", "Nr", "Numero", "Número");
    const data = toISO(pick(r, "Data"));
    if (!laudo || !data) continue;
    unidadesVistas.add(unidade);
    temp.push({
      unidadeNome: unidade,
      laudo_nr: Number(String(laudo).replace(/\D/g, "")) || null,
      data,
      vistoriador: norm(pick(r, "Perito")) || norm(pick(r, "Digitador")),
      servico: pick(r, "Serviço", "Servico"),
      modelo: pick(r, "Modelo"),
      placa: pick(r, "Placa"),
      chassi: norm(pick(r, "Chassi")) || null,
      preco: numBR(pick(r, "Preço", "Preco")),
    });
  }
  // garante todas as unidades vistas ANTES de resolver os ids
  const faltam = [...unidadesVistas].filter((u) => !unidMap.has(norm(u)));
  if (faltam.length) { const m2 = await garantirUnidades(faltam); for (const [k, v] of m2) unidMap.set(k, v); }
  const validas = temp
    .map((r) => { const { unidadeNome, ...rest } = r; return { ...rest, unidade_id: unidMap.get(norm(unidadeNome)) ?? null }; })
    .filter((r) => r.laudo_nr && r.unidade_id);
  let imp = { inseridos: 0, atualizados: 0, vistoriadores_novos: 0 };
  for (let i = 0; i < validas.length; i += 1500) {
    const chunk = validas.slice(i, i + 1500);
    const res = await rest("POST", "rpc/import_producao", { p_empresa: EMPRESA_NOME, p_batch: randomUUID(), p_rows: chunk });
    if (!res.ok) { console.log(`  ! ${ym} erro RPC: ${JSON.stringify(res.json)}`); break; }
    imp.inseridos += res.json.inseridos || 0;
    imp.atualizados += res.json.atualizados || 0;
    imp.vistoriadores_novos += res.json.vistoriadores_novos || 0;
  }
  console.log(`  ${ym}: ${validas.length} válidas -> +${imp.inseridos} ins / ${imp.atualizados} upd / ${imp.vistoriadores_novos} vist novos`);
}

// ---- 3) metas ----
async function backfillMetas(unidMap) {
  const vists = (await rest("GET", `vistoriador?empresa_id=eq.${EMPRESA_ID}&select=id,nome`)).json || [];
  const vmap = new Map(vists.map((v) => [norm(v.nome), v.id]));
  const linhas = []; const naoCasou = new Set();
  for (const [ym, sheetId] of Object.entries(MESES)) {
    const recs = csvToRecords(await getText(gviz(sheetId, "&sheet=METAS")));
    for (const r0 of recs) {
      const r = {}; for (const k of Object.keys(r0)) r[norm(k)] = r0[k];
      const nome = norm(r["VISTORIADOR"]);
      if (!nome) continue;
      const vid = vmap.get(nome);
      if (!vid) { naoCasou.add(r["VISTORIADOR"]); continue; }
      const tipoRaw = norm(r["TIPO"]);
      linhas.push({
        empresa_id: EMPRESA_ID, ym, vistoriador_id: vid, vistoriador_nome: r["VISTORIADOR"],
        unidade_id: unidMap.get(norm(r["UNIDADE"])) ?? null,
        tipo: tipoRaw === "MOVEL" || tipoRaw === "MÓVEL" ? "MÓVEL" : tipoRaw === "FIXO" ? "FIXO" : null,
        meta_mensal: parseInt(String(r["META_MENSAL"] || "0").replace(/\D/g, ""), 10) || 0,
        dias_uteis: parseInt(String(r["DIAS ÚTEIS"] || r["DIAS UTEIS"] || "0").replace(/\D/g, ""), 10) || 0,
      });
    }
  }
  const res = await rest("POST", "meta_vistoriador?on_conflict=empresa_id,ym,vistoriador_id", linhas, { Prefer: "resolution=merge-duplicates,return=minimal" });
  console.log(`Metas: ${linhas.length} upsert -> HTTP ${res.status}; não casaram: ${[...naoCasou].join(" | ") || "—"}`);
}

// ---- run ----
console.log("VELOX onboarding…");
// unidades iniciais conhecidas (06/2026)
let unidMap = await garantirUnidades(["ESTREITO", "GRAJAÚ", "IMPERATRIZ", "PEDREIRAS", "SÃO LUIS"]);
for (const [ym, sheetId] of Object.entries(MESES)) await importarMes(ym, sheetId, unidMap);
await backfillMetas(unidMap);
console.log("✅ VELOX importada.");
