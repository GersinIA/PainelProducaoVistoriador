import React, { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabaseClient.js";
import { carregarMetasUnidade } from "../lib/dataSource.js";

const ymLabel = (ym) => `${ym.slice(5)}/${ym.slice(0, 4)}`;
const up = (x) => (x == null ? "" : String(x).toUpperCase().trim());
const nf = (n) => Number(n || 0).toLocaleString("pt-BR");
// Chave de cidade tolerante a acento/espaço: o Supabase traz "SÃO LUIS" e a
// planilha do Mapa traz "SÃO LUÍS" — sem isto a maior unidade não casava.
const chaveCidade = (s) => up(s).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ");

// Editor de metas por vistoriador/mês. Grava em starcheck.meta_vistoriador.
// Agrupa por cidade e cruza a soma das metas dos vistoriadores com a Meta do
// Mapa da cidade (mesma planilha do Painel de Meta de Produção).
export default function MetasEditor({ empresaId, ym, brand, onClose, onSaved }) {
  const [linhas, setLinhas] = useState(null);
  const [metaMapa, setMetaMapa] = useState({}); // { "SÃO LUÍS": 3272 } p/ a marca+mês
  const [cidadeSel, setCidadeSel] = useState(""); // "" = todas
  const [salvando, setSalvando] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    let vivo = true;
    (async () => {
      const [{ data: vists }, { data: metas }, mapaUnid] = await Promise.all([
        supabase
          .from("vistoriador")
          .select("id,nome,unidade_id,uni:unidade_id(nome_exibicao)")
          .eq("empresa_id", empresaId)
          .eq("ativo", true)
          .order("nome"),
        supabase.from("meta_vistoriador").select("vistoriador_id,tipo,meta_mensal,dias_uteis").eq("empresa_id", empresaId).eq("ym", ym),
        carregarMetasUnidade(brand),
      ]);
      if (!vivo) return;
      const byId = new Map((metas || []).map((m) => [m.vistoriador_id, m]));
      const linhasV = (vists || []).map((v) => {
        const m = byId.get(v.id);
        return {
          vistoriador_id: v.id,
          nome: v.nome,
          unidade_id: v.unidade_id,
          unidade: up(v.uni?.nome_exibicao) || "SEM CIDADE",
          tipo: m?.tipo || "",
          meta_mensal: m?.meta_mensal ?? "",
          dias_uteis: m?.dias_uteis ?? "",
        };
      });
      // ordena por cidade e depois por nome (facilita conferir cidade a cidade)
      linhasV.sort((a, b) => a.unidade.localeCompare(b.unidade, "pt-BR") || a.nome.localeCompare(b.nome, "pt-BR"));
      setLinhas(linhasV);
      // recorta o mapa p/ só a cidade->meta desta marca/mês
      const pref = `${up(brand)}|`;
      const suf = `|${ym}`;
      const porCidade = {}; // chave normalizada (sem acento) -> meta do Mapa
      for (const k of Object.keys(mapaUnid || {})) {
        if (k.startsWith(pref) && k.endsWith(suf)) {
          porCidade[chaveCidade(k.slice(pref.length, k.length - suf.length))] = mapaUnid[k];
        }
      }
      setMetaMapa(porCidade);
    })();
    return () => (vivo = false);
  }, [empresaId, ym, brand]);

  const set = (i, k, val) => setLinhas((ls) => ls.map((l, idx) => (idx === i ? { ...l, [k]: val } : l)));

  // cidades presentes (p/ o filtro)
  const cidades = useMemo(
    () => [...new Set((linhas || []).map((l) => l.unidade))].sort((a, b) => a.localeCompare(b, "pt-BR")),
    [linhas]
  );

  // resumo por cidade (recalcula ao vivo enquanto o gerente digita)
  const resumoCidade = useMemo(() => {
    const acc = {};
    for (const l of linhas || []) {
      const c = (acc[l.unidade] ||= { soma: 0, comMeta: 0, total: 0, mapa: metaMapa[chaveCidade(l.unidade)] ?? null });
      c.total += 1;
      const v = Number(l.meta_mensal) || 0;
      if (v > 0) { c.soma += v; c.comMeta += 1; }
    }
    return acc;
  }, [linhas, metaMapa]);

  // total geral (todas as cidades) p/ a barra do topo
  const totalGeral = useMemo(() => {
    let soma = 0, mapa = 0, temMapa = false;
    for (const c of cidades) {
      soma += resumoCidade[c]?.soma || 0;
      const mc = metaMapa[chaveCidade(c)];
      if (mc != null) { mapa += mc; temMapa = true; }
    }
    return { soma, mapa: temMapa ? mapa : null };
  }, [cidades, resumoCidade, metaMapa]);

  const linhasVis = useMemo(
    () => (linhas || []).filter((l) => !cidadeSel || l.unidade === cidadeSel),
    [linhas, cidadeSel]
  );

  const diasTodos = (v) =>
    setLinhas((ls) => ls.map((l) => (!cidadeSel || l.unidade === cidadeSel ? { ...l, dias_uteis: v } : l)));

  async function salvar() {
    setSalvando(true);
    setMsg("");
    const rows = linhas
      .filter((l) => l.tipo || l.meta_mensal !== "" || l.dias_uteis !== "")
      .map((l) => ({
        empresa_id: empresaId,
        ym,
        vistoriador_id: l.vistoriador_id,
        vistoriador_nome: l.nome,
        unidade_id: l.unidade_id,
        tipo: l.tipo || null,
        meta_mensal: Number(l.meta_mensal) || 0,
        dias_uteis: Number(l.dias_uteis) || 0,
        updated_at: new Date().toISOString(),
      }));
    const { error } = await supabase
      .from("meta_vistoriador")
      .upsert(rows, { onConflict: "empresa_id,ym,vistoriador_id" });
    setSalvando(false);
    if (error) return setMsg("Erro ao salvar: " + error.message);
    setMsg(`✓ ${rows.length} metas salvas.`);
    onSaved?.();
  }

  // badge de comparação soma x mapa, sempre com ícone + texto (não só cor)
  const gapBadge = (soma, mapa) => {
    if (mapa == null) return <span className="muted" style={{ fontSize: 12 }}>Mapa: sem meta cadastrada</span>;
    const gap = mapa - soma;
    const pct = mapa ? Math.round((soma / mapa) * 100) : 0;
    let icon, txt, color;
    if (gap > 0) { icon = "▲"; txt = `faltam ${nf(gap)}`; color = "var(--warn)"; }
    else if (gap < 0) { icon = "▼"; txt = `${nf(-gap)} acima`; color = "var(--bad)"; }
    else { icon = "✓"; txt = "igual à meta"; color = "var(--ok)"; }
    return (
      <span style={{ fontSize: 12 }}>
        <span className="muted">Mapa {nf(mapa)}</span>{" · "}
        <span style={{ color, fontWeight: 700 }}>{icon} {txt}</span>{" "}
        <span className="muted">({pct}%)</span>
      </span>
    );
  };

  // linhas agrupadas por cidade (cada grupo abre com um cabeçalho de subtotal)
  const grupos = useMemo(() => {
    const out = [];
    let atual = null;
    for (const l of linhasVis) {
      if (!atual || atual.cidade !== l.unidade) {
        atual = { cidade: l.unidade, rows: [] };
        out.push(atual);
      }
      atual.rows.push(l);
    }
    return out;
  }, [linhasVis]);

  const idxDe = (l) => linhas.indexOf(l);

  return (
    <div className="modal-overlay" onMouseDown={onClose}>
      <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <strong>⚙️ Metas — {brand} · {ymLabel(ym)}</strong>
          <button className="btn" onClick={onClose}>Fechar</button>
        </div>

        <div className="modal-tools" style={{ flexWrap: "wrap", justifyContent: "space-between" }}>
          <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span className="muted">Cidade:</span>
            <select value={cidadeSel} onChange={(e) => setCidadeSel(e.target.value)} style={{ minWidth: 150 }}>
              <option value="">Todas ({cidades.length})</option>
              {cidades.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </span>
          <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span className="muted">Dias úteis {cidadeSel ? "da cidade" : "p/ todos"}:</span>
            {[18, 19, 20, 21, 22, 23].map((d) => (
              <span key={d} className="chip" onClick={() => diasTodos(d)}>{d}</span>
            ))}
          </span>
        </div>

        {/* barra de total geral (some quando filtra 1 cidade — aí o grupo já mostra) */}
        {linhas && !cidadeSel && (
          <div className="modal-tools" style={{ paddingBottom: 6 }}>
            <span style={{ fontSize: 12 }}>
              <strong>Total {brand}:</strong>{" "}
              <span className="muted">soma vistoriadores</span> <strong>{nf(totalGeral.soma)}</strong>{" · "}
              {gapBadge(totalGeral.soma, totalGeral.mapa)}
            </span>
          </div>
        )}

        <div className="modal-body">
          {!linhas ? (
            <div className="loading">Carregando…</div>
          ) : (
            <table>
              <thead>
                <tr><th>Vistoriador</th><th>Tipo</th><th className="num">Meta mês</th><th className="num">Dias úteis</th></tr>
              </thead>
              <tbody>
                {grupos.map((g) => {
                  const r = resumoCidade[g.cidade] || { soma: 0, comMeta: 0, total: 0, mapa: metaMapa[chaveCidade(g.cidade)] ?? null };
                  return (
                    <React.Fragment key={g.cidade}>
                      <tr className="grp-head">
                        <td colSpan={4} style={{ background: "var(--panel-2)", padding: "8px 10px" }}>
                          <span style={{ fontWeight: 800 }}>🏙️ {g.cidade}</span>{"  "}
                          <span className="muted" style={{ fontSize: 12 }}>
                            {r.comMeta}/{r.total} c/ meta
                          </span>{"  ·  "}
                          <span style={{ fontSize: 12 }}>
                            <span className="muted">soma</span> <strong>{nf(r.soma)}</strong>
                          </span>{"  ·  "}
                          {gapBadge(r.soma, metaMapa[chaveCidade(g.cidade)] ?? null)}
                        </td>
                      </tr>
                      {g.rows.map((l) => {
                        const i = idxDe(l);
                        return (
                          <tr key={l.vistoriador_id}>
                            <td className="notranslate">{l.nome}</td>
                            <td>
                              <select value={l.tipo} onChange={(e) => set(i, "tipo", e.target.value)} style={{ width: 110 }}>
                                <option value="">—</option>
                                <option value="FIXO">🏢 FIXO</option>
                                <option value="MÓVEL">🚗 MÓVEL</option>
                              </select>
                            </td>
                            <td className="num">
                              <input type="number" value={l.meta_mensal} onChange={(e) => set(i, "meta_mensal", e.target.value)} style={{ width: 90, textAlign: "right" }} />
                            </td>
                            <td className="num">
                              <input type="number" value={l.dias_uteis} onChange={(e) => set(i, "dias_uteis", e.target.value)} style={{ width: 80, textAlign: "right" }} />
                            </td>
                          </tr>
                        );
                      })}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
        <div className="modal-foot">
          {msg && <span className={msg.startsWith("Erro") ? "errbox" : "muted"}>{msg}</span>}
          <button className="btn primary" onClick={salvar} disabled={salvando}>
            {salvando ? "Salvando…" : "💾 Salvar metas"}
          </button>
        </div>
      </div>
    </div>
  );
}
