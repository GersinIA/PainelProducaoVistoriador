// Backfill genérico de metas: lê as abas METAS das planilhas mensais (índice
// gviz URL,MÊS,ATIVO) e faz upsert em starcheck.meta_vistoriador, casando
// nome->vistoriador_id (normalizando acento) e unidade->unidade_id.
//   node test/backfill_metas.mjs <EMPRESA_ID> <INDEX_SHEET_ID>
import { readFileSync } from "node:fs";
import { normalizeIndice, normalizeMetas } from "../src/lib/normalize.js";

const EMPRESA_ID = Number(process.argv[2]);
const INDEX_ID = process.argv[3];
if (!EMPRESA_ID || !INDEX_ID) {
  console.error("Uso: node test/backfill_metas.mjs <EMPRESA_ID> <INDEX_SHEET_ID>");
  process.exit(1);
}

// --- credenciais do .env ---
const env = Object.fromEntries(
  readFileSync(new URL("../.env", import.meta.url), "utf8")
    .split("\n").filter((l) => l.includes("=")).map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^"|"$/g, "")];
    })
);
const URL_ = env.VITE_SUPABASE_URL;
const ANON = env.VITE_SUPABASE_ANON_KEY;
const H = { apikey: ANON, Authorization: `Bearer ${ANON}` };

const norm = (s) =>
  String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/\s+/g, " ").trim();

const gviz = (id, q = "") =>
  `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:csv${q}`;
const getText = async (u) => (await fetch(u)).text();
const getJSON = async (path) =>
  (await fetch(`${URL_}/rest/v1/${path}`, { headers: { ...H, "Accept-Profile": "starcheck" } })).json();

// 1) mapas de vistoriador e unidade (LOG)
const vists = await getJSON(`vistoriador?empresa_id=eq.${EMPRESA_ID}&select=id,nome`);
const unids = await getJSON(`unidade?empresa_id=eq.${EMPRESA_ID}&select=id,nome_exibicao`);
const vistMap = new Map(vists.map((v) => [norm(v.nome), v.id]));
const unidMap = new Map(unids.map((u) => [norm(u.nome_exibicao), u.id]));
console.log(`Vistoriadores LOG: ${vists.length} | Unidades: ${unids.length}`);

// 2) índice -> meses
const meses = normalizeIndice(await getText(gviz(INDEX_ID)));
console.log(`Meses no índice: ${meses.length}`);

// 3) por mês: lê METAS, casa, monta linhas
const linhas = [];
const naoCasados = new Set();
for (const m of meses) {
  const metas = normalizeMetas(await getText(gviz(m.sheetId, "&sheet=METAS")));
  for (const meta of metas) {
    const vid = vistMap.get(norm(meta.vistoriador));
    if (!vid) { naoCasados.add(meta.vistoriador); continue; }
    linhas.push({
      empresa_id: EMPRESA_ID,
      ym: m.ym,
      vistoriador_id: vid,
      vistoriador_nome: meta.vistoriador,
      unidade_id: unidMap.get(norm(meta.unidade)) ?? null,
      tipo: meta.tipo === "MÓVEL" ? "MÓVEL" : meta.tipo === "FIXO" ? "FIXO" : null,
      meta_mensal: meta.metaMensal,
      dias_uteis: meta.diasUteis,
    });
  }
  process.stdout.write(`  ${m.ym}: ${metas.length} metas lidas\n`);
}
console.log(`\nLinhas a inserir: ${linhas.length}`);
if (naoCasados.size)
  console.log(`Não casaram (${naoCasados.size}):`, [...naoCasados].join(" | "));

// 4) upsert em lote (on_conflict empresa_id,ym,vistoriador_id)
const res = await fetch(
  `${URL_}/rest/v1/meta_vistoriador?on_conflict=empresa_id,ym,vistoriador_id`,
  {
    method: "POST",
    headers: {
      ...H,
      "Content-Type": "application/json",
      "Content-Profile": "starcheck",
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify(linhas),
  }
);
console.log(`\nUpsert HTTP ${res.status}`);
if (!res.ok) console.log(await res.text());
else console.log("✅ Metas LOG carregadas.");
