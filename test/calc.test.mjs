// Valida o núcleo contra dados reais (LOG, Junho/2026). `node test/calc.test.mjs`
// Números esperados (conferidos na mão a partir da Página1):
//   bruto 4572 | revistorias 267 (chassi duplicado) | líquido 4305
import { normalizeProducao, normalizeMetas } from "../src/lib/normalize.js";
import {
  kpis,
  metaMapDe,
  resumoVistoriador,
  porUnidade,
  rankingMensal,
} from "../src/lib/calc.js";

const JUNHO = "1r9gg2BhnWk8sVu6UISXGhcxkkVnqijuRQwNZTt49wZA";
const gviz = (id, q = "") =>
  `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:csv${q}`;
const get = async (url) => (await fetch(url)).text();

const [prodCsv, metasCsv] = await Promise.all([
  get(gviz(JUNHO)),
  get(gviz(JUNHO, "&sheet=METAS")),
]);

const rows = normalizeProducao(prodCsv);
const metas = normalizeMetas(metasCsv);
const metaMap = metaMapDe(metas);

const k = kpis(rows);
console.log("Linhas válidas (pós-BAN):", rows.length);
console.log("KPIs LOG 06/2026 -> bruto:", k.vistorias, "| rev:", k.revistorias, "| líquido:", k.liquido);

const ESPERADO = { vistorias: 4572, revistorias: 267, liquido: 4305 };
let ok = true;
for (const key of Object.keys(ESPERADO)) {
  if (k[key] !== ESPERADO[key]) {
    ok = false;
    console.error(`  ✗ ${key}: esperado ${ESPERADO[key]}, obtido ${k[key]}`);
  }
}

console.log("\nProdução líquida por unidade:");
for (const u of porUnidade(rows)) console.log(`  ${u.unidade.padEnd(18)} ${u.liquido}`);

// Junho/2026 está FECHADO (referência jul/2026): sem dias restantes, projeção = líquido.
const resumo = resumoVistoriador(rows, metaMap, { ym: "2026-06", hoje: "2026-07-06" });
console.log("\nTop 3 por projeção:");
for (const r of resumo.slice(0, 3))
  console.log(
    `  ${r.vistoriador.padEnd(34)} ${r.tipo.padEnd(6)} meta ${r.metaMensal} | líq ${r.liquido} | proj ${r.projecao} | tend ${r.tendencia?.toFixed(0)}% | nec/dia ${r.necessidadeDia.toFixed(1)}`
  );

// Mês fechado: projeção tem que ser = líquido e nec/dia = 0 pra todos.
const furados = resumo.filter((r) => r.projecao !== r.liquido || r.necessidadeDia !== 0);
if (furados.length) {
  ok = false;
  console.error(`  ✗ ${furados.length} vistoriador(es) com projeção != líquido ou nec/dia != 0 em mês fechado`);
  for (const r of furados.slice(0, 3))
    console.error(`     ${r.vistoriador}: proj ${r.projecao} vs líq ${r.liquido}, nec/dia ${r.necessidadeDia}`);
} else {
  console.log("  ✓ mês fechado: projeção = líquido e nec/dia = 0 pra todos");
}

const rk = rankingMensal(rows, metaMap);
console.log("\nRanking FIXO — top:", rk.FIXO.top.map((x) => `${x.vistoriador.split(" ")[0]} ${x.ating?.toFixed(0)}%`).join(", "));
console.log("Ranking MÓVEL — top:", rk["MÓVEL"].top.map((x) => `${x.vistoriador.split(" ")[0]} ${x.ating?.toFixed(0)}%`).join(", "));

console.log("\nMeta total (Σ vistoriador):", metas.reduce((s, m) => s + m.metaMensal, 0));

console.log(ok ? "\n✅ Núcleo valida com os números reais." : "\n❌ Divergência no núcleo.");
process.exit(ok ? 0 : 1);
