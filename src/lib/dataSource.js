// Camada de dados — lê do Supabase (schema `starcheck`), a MESMA base que o
// Painel de Qualidade alimenta com o CSV diário da Oxxy.
//   producao        -> linhas de vistoria (recalcula revistoria por chassi/mês)
//   meta_vistoriador -> metas por vistoriador/mês (cruzamento do painel)
// Trocar de fonte = reescrever só este arquivo.

import { supabase } from "./supabaseClient.js";
import { marcarRevistoria, normalizeMetasMarca, normalizeMetasUnidade } from "./normalize.js";
import { BAN_UNIDS } from "./config.js";

const PAGE = 1000;

// Planilha-índice externa (Google) com a META DA MARCA por unidade/mês (aba METAS).
// É a mesma base do painel de Meta Mensal. Soma as unidades da marca = meta da marca.
const META_MARCA_SHEET = "1L55P-vJifVEg6BHBGVLd00m3AXsz7hEyCPMA60G6Jms";
// Aba correta (gid). NÃO usar `sheet=METAS`: há uma aba homônima antiga (só 08/2025)
// que o gviz ainda serve em cache. O `export?gid=` traz os meses vivos até o corrente.
const META_MARCA_GID = "174979377";

// Mapa { "STARCHECK|2026-06": 9363, ... }. Em dev usa o proxy /gsheet; em prod a
// Netlify Function (evita CORS do gviz). Falha vira mapa vazio (KPI some, sem quebrar).
// `brand` (quando o painel está travado numa marca) filtra o mapa pra NÃO trazer
// as metas das concorrentes pro browser — sigilo entre empresas.
export async function carregarMetasMarca(brand) {
  const soDaMarca = (mapa) => {
    if (!brand) return mapa;
    const out = {};
    const pref = `${brand.toUpperCase()}|`;
    for (const k of Object.keys(mapa)) if (k.startsWith(pref)) out[k] = mapa[k];
    return out;
  };
  try {
    if (import.meta.env.DEV) {
      const url = `/gsheet/spreadsheets/d/${META_MARCA_SHEET}/export?format=csv&gid=${META_MARCA_GID}`;
      const res = await fetch(url);
      if (!res.ok) return {};
      return soDaMarca(normalizeMetasMarca(await res.text()));
    }
    const qs = brand ? `?brand=${encodeURIComponent(brand)}` : "";
    const res = await fetch(`/.netlify/functions/meta-marca${qs}`);
    if (!res.ok) return {};
    return await res.json();
  } catch (e) {
    console.error(e);
    return {};
  }
}

// Meta do Mapa POR CIDADE (mesma planilha, aba METAS, sem somar as unidades).
// Mapa { "STARCHECK|SÃO LUÍS|2026-06": 3272, ... }. Usada no editor de metas p/
// cruzar a soma dos vistoriadores da cidade com a meta da cidade. `brand` filtra
// (sigilo entre empresas). Falha vira mapa vazio (o cruzamento só some).
export async function carregarMetasUnidade(brand) {
  const soDaMarca = (mapa) => {
    if (!brand) return mapa;
    const out = {};
    const pref = `${brand.toUpperCase()}|`;
    for (const k of Object.keys(mapa)) if (k.startsWith(pref)) out[k] = mapa[k];
    return out;
  };
  try {
    if (import.meta.env.DEV) {
      const url = `/gsheet/spreadsheets/d/${META_MARCA_SHEET}/export?format=csv&gid=${META_MARCA_GID}`;
      const res = await fetch(url);
      if (!res.ok) return {};
      return soDaMarca(normalizeMetasUnidade(await res.text()));
    }
    const qs = brand ? `&brand=${encodeURIComponent(brand)}` : "";
    const res = await fetch(`/.netlify/functions/meta-marca?level=unidade${qs}`);
    if (!res.ok) return {};
    return await res.json();
  } catch (e) {
    console.error(e);
    return {};
  }
}

// Marcas disponíveis (empresas ativas). [{ brand, empresaId }].
// `brandFilter` (painel travado numa marca) restringe a consulta a UMA empresa,
// pra não baixar a lista das concorrentes pro browser — sigilo entre empresas.
export async function carregarEmpresas(brandFilter) {
  let q = supabase.from("empresa").select("id,nome,ativo").eq("ativo", true);
  if (brandFilter) q = q.ilike("nome", brandFilter);
  const { data, error } = await q.order("nome");
  if (error) throw new Error(error.message);
  return (data || []).map((e) => ({ brand: e.nome.toUpperCase(), empresaId: e.id }));
}

// Lista de meses com dados pra uma empresa. [{ ym, mes }] do +antigo ao +novo.
export async function carregarIndice(empresaId) {
  const [{ data: mn }, { data: mx }] = await Promise.all([
    supabase.from("producao").select("data").eq("empresa_id", empresaId).order("data", { ascending: true }).limit(1),
    supabase.from("producao").select("data").eq("empresa_id", empresaId).order("data", { ascending: false }).limit(1),
  ]);
  if (!mn?.length || !mx?.length) return [];
  return mesesEntre(mn[0].data, mx[0].data);
}

function mesesEntre(d0, d1) {
  let [y, m] = [parseInt(d0.slice(0, 4), 10), parseInt(d0.slice(5, 7), 10)];
  const [yf, mf] = [parseInt(d1.slice(0, 4), 10), parseInt(d1.slice(5, 7), 10)];
  const out = [];
  while (y < yf || (y === yf && m <= mf)) {
    const ym = `${y}-${String(m).padStart(2, "0")}`;
    out.push({ ym, mes: `${String(m).padStart(2, "0")}/${y}` });
    m += 1;
    if (m > 12) { m = 1; y += 1; }
  }
  return out;
}

function ultimoDia(ym) {
  const [y, m] = [parseInt(ym.slice(0, 4), 10), parseInt(ym.slice(5, 7), 10)];
  const d = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${ym}-${String(d).padStart(2, "0")}`;
}

// Dados de um mês: { rows: [...produção normalizada], metas: [...] }.
export async function carregarMes(empresaId, ym) {
  const ini = `${ym}-01`;
  const fim = ultimoDia(ym);

  const rows = [];
  for (let off = 0; ; off += PAGE) {
    const { data, error } = await supabase
      .from("producao")
      .select("data,chassi,vistoriador_id,uni:unidade_id(nome_exibicao),vist:vistoriador_id(nome)")
      .eq("empresa_id", empresaId)
      .gte("data", ini)
      .lte("data", fim)
      .order("data", { ascending: true })
      .range(off, off + PAGE - 1);
    if (error) throw new Error(error.message);
    if (!data.length) break;
    for (const r of data) {
      const unidade = (r.uni?.nome_exibicao || "").toUpperCase().trim();
      if (BAN_UNIDS.has(unidade)) continue;
      rows.push({
        data: r.data,
        ano: parseInt(r.data.slice(0, 4), 10),
        mes: parseInt(r.data.slice(5, 7), 10),
        unidade,
        chassi: (r.chassi || "").toUpperCase().trim(),
        vistoriador: (r.vist?.nome || "").toUpperCase().trim(),
        vistoriadorId: r.vistoriador_id,
        isRev: 0,
      });
    }
    if (data.length < PAGE) break;
  }
  marcarRevistoria(rows);

  return { rows, metas: await carregarMetas(empresaId, ym) };
}

// Metas de um mês. Tolera a tabela ainda não existir (devolve []).
export async function carregarMetas(empresaId, ym) {
  const { data, error } = await supabase
    .from("meta_vistoriador")
    .select("vistoriador_id,vistoriador_nome,tipo,meta_mensal,dias_uteis,uni:unidade_id(nome_exibicao),vist:vistoriador_id(nome)")
    .eq("empresa_id", empresaId)
    .eq("ym", ym);
  if (error) return []; // tabela ausente ou sem metas ainda
  return (data || []).map((m) => ({
    vistoriador: (m.vist?.nome || m.vistoriador_nome || "").toUpperCase().trim(),
    unidade: (m.uni?.nome_exibicao || "").toUpperCase().trim(),
    tipo: (m.tipo || "").toUpperCase().replace("MOVEL", "MÓVEL"),
    metaMensal: m.meta_mensal || 0,
    diasUteis: m.dias_uteis || 0,
    vistoriadorId: m.vistoriador_id,
  }));
}
