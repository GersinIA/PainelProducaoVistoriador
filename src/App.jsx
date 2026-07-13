import React, { useEffect, useMemo, useState } from "react";
import { DEFAULT_BRAND, LOCK_BRAND, BRAND_COLORS } from "./lib/config.js";
import { getSession, logout } from "./lib/auth.js";
import Login from "./screens/Login.jsx";
import { carregarEmpresas, carregarIndice, carregarMes, carregarMetasMarca } from "./lib/dataSource.js";
import {
  filtrar,
  kpis,
  metaMapDe,
  resumoVistoriador,
  porUnidade,
  evolucaoDiaria,
  chassisMultiplos,
  rankingMensal,
  consolidadoMes,
  projecaoMarca,
  historicoMeta,
} from "./lib/calc.js";
import MultiSelect from "./components/MultiSelect.jsx";
import MetasEditor from "./screens/MetasEditor.jsx";
import {
  Cards,
  ResumoTabela,
  EvolucaoDiaria,
  ProducaoUnidade,
  Ranking,
  ChassisMultiplos,
  HistoricoMeta,
  MetasMarca,
} from "./screens/blocks.jsx";

const ymLabel = (ym) => `${ym.slice(5)}/${ym.slice(0, 4)}`;

export default function App() {
  const [sessao, setSessao] = useState(() => getSession());
  if (!sessao) return <Login onOk={(u) => setSessao({ user: u })} />;
  return <Painel sessao={sessao} onLogout={() => { logout(); setSessao(null); }} />;
}

function Painel({ sessao, onLogout }) {
  const [empresas, setEmpresas] = useState([]); // [{brand, empresaId}]
  const [brand, setBrand] = useState(DEFAULT_BRAND);
  const [meses, setMeses] = useState([]); // [{ym, mes}]
  const [ymSel, setYmSel] = useState(null);
  const [mesData, setMesData] = useState(null); // {rows, metas}
  const [metaMarcaMap, setMetaMarcaMap] = useState({}); // { "STARCHECK|2026-06": 9363 }
  const [erro, setErro] = useState(null);
  const [carregando, setCarregando] = useState(true);

  // filtros
  const [unidades, setUnidades] = useState([]);
  const [vistSel, setVistSel] = useState([]);
  const [dataIni, setDataIni] = useState("");
  const [dataFim, setDataFim] = useState("");
  const [tipos, setTipos] = useState(["FIXO", "MÓVEL"]);
  const [fastMode, setFastMode] = useState(false);
  const [editorAberto, setEditorAberto] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  // histórico (todos os meses) — carregado sob demanda
  const [hist, setHist] = useState(null);
  const [histLoading, setHistLoading] = useState(false);

  const accent = BRAND_COLORS[brand] || "#15803d";
  const empresaId = useMemo(
    () => empresas.find((e) => e.brand === brand)?.empresaId,
    [empresas, brand]
  );

  // 0) empresas disponíveis (uma vez)
  useEffect(() => {
    let vivo = true;
    // Travado numa marca (deploy por empresa) -> só busca ESSA empresa, pra não
    // baixar a lista das concorrentes pro browser (sigilo entre empresas).
    carregarEmpresas(LOCK_BRAND ? DEFAULT_BRAND : null)
      .then((es) => {
        if (!vivo) return;
        setEmpresas(es);
        if (!es.some((e) => e.brand === DEFAULT_BRAND) && es.length) setBrand(es[0].brand);
      })
      .catch((e) => { console.error(e); if (vivo) setErro("Não consegui carregar os dados. Atualize a página ou fale com o suporte."); });
    // Meta da Marca (planilha externa) — uma vez; falha vira mapa vazio (KPI some).
    // Travado numa marca -> só as metas dessa marca chegam ao browser.
    carregarMetasMarca(LOCK_BRAND ? DEFAULT_BRAND : null).then((m) => vivo && setMetaMarcaMap(m || {})).catch(() => {});
    return () => (vivo = false);
  }, []);

  // 1) índice (meses) da marca
  useEffect(() => {
    if (!empresaId) return;
    let vivo = true;
    setCarregando(true);
    setErro(null);
    setHist(null);
    carregarIndice(empresaId)
      .then((m) => {
        if (!vivo) return;
        setMeses(m);
        setYmSel(m.length ? m[m.length - 1].ym : null);
      })
      .catch((e) => { console.error(e); if (vivo) setErro("Não consegui carregar os dados. Atualize a página ou fale com o suporte."); })
      .finally(() => vivo && setCarregando(false));
    return () => (vivo = false);
  }, [empresaId]);

  // 2) dados do mês selecionado
  useEffect(() => {
    if (!ymSel || !empresaId) return;
    const m = meses.find((x) => x.ym === ymSel);
    if (!m) return;
    let vivo = true;
    setCarregando(true);
    setErro(null);
    carregarMes(empresaId, ymSel)
      .then((d) => {
        if (!vivo) return;
        setMesData(d);
        // reset de filtros dependentes do mês
        setUnidades([]);
        setVistSel([]);
        const datas = d.rows.map((r) => r.data).sort();
        setDataIni(datas[0] || "");
        setDataFim(datas[datas.length - 1] || "");
      })
      .catch((e) => { console.error(e); if (vivo) setErro("Não consegui carregar os dados. Atualize a página ou fale com o suporte."); })
      .finally(() => vivo && setCarregando(false));
    return () => (vivo = false);
  }, [ymSel, meses, empresaId, refreshKey]);

  const rows = mesData?.rows || [];
  const metaMap = useMemo(() => metaMapDe(mesData?.metas || []), [mesData]);

  const unidadesOpts = useMemo(
    () => [...new Set(rows.map((r) => r.unidade))].filter(Boolean).sort((a, b) => a.localeCompare(b, "pt-BR")),
    [rows]
  );
  // opções de vistoriador cascateiam da(s) cidade(s) selecionada(s) + mês atual
  const vistOpts = useMemo(() => {
    const base = unidades.length ? rows.filter((r) => unidades.includes(r.unidade)) : rows;
    return [...new Set(base.map((r) => r.vistoriador))]
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [rows, unidades]);

  // se mudar a cidade, remove vistoriadores que saíram da lista (sem re-render
  // se nada mudou — retorna o MESMO array pra React dar bail-out)
  useEffect(() => {
    setVistSel((prev) => {
      const next = prev.filter((v) => vistOpts.includes(v));
      return next.length === prev.length ? prev : next;
    });
  }, [vistOpts]);

  const view = useMemo(
    () => filtrar(rows, { unidades, vistoriadores: vistSel, dataIni, dataFim }),
    [rows, unidades, vistSel, dataIni, dataFim]
  );
  // mês inteiro (só filtro de unidade/vist, sem período) — pra ranking/consolidado
  const viewMes = useMemo(
    () => filtrar(rows, { unidades, vistoriadores: vistSel }),
    [rows, unidades, vistSel]
  );

  const kpi = useMemo(() => kpis(view), [view]);
  const resumoAll = useMemo(() => resumoVistoriador(view, metaMap, { ym: ymSel }), [view, metaMap, ymSel]);
  // filtro de tipo só esconde FIXO/MÓVEL explicitamente excluídos; linhas sem
  // meta cadastrada (tipo "—") sempre aparecem
  const resumo = useMemo(
    () => resumoAll.filter((r) => r.tipo !== "FIXO" && r.tipo !== "MÓVEL" ? true : tipos.includes(r.tipo)),
    [resumoAll, tipos]
  );
  const unidadeData = useMemo(() => porUnidade(view), [view]);
  const evo = useMemo(() => evolucaoDiaria(view), [view]);
  const dups = useMemo(() => chassisMultiplos(view), [view]);
  const ranking = useMemo(() => rankingMensal(viewMes, metaMap), [viewMes, metaMap]);
  const consol = useMemo(() => consolidadoMes(viewMes, metaMap), [viewMes, metaMap]);

  // Comparativo de metas (nível MARCA, mês inteiro, sem reagir aos filtros):
  //  Meta da Marca   = soma das unidades da marca na planilha (planilha de metas)
  //  Meta Vistor.    = soma de TODAS as metas individuais (gordura ~10% maior)
  //  Atingimento     = líquido do mês (marca toda) / cada meta
  const metasMarca = useMemo(() => {
    const metaMarca = ymSel ? metaMarcaMap[`${brand}|${ymSel}`] || 0 : 0;
    const metaVistSoma = (mesData?.metas || []).reduce((s, m) => s + (m.metaMensal || 0), 0);
    const p = projecaoMarca(rows, mesData?.metas || []);
    return {
      metaMarca,
      metaVistSoma,
      atingMarca: metaMarca ? (p.liquido / metaMarca) * 100 : null,
      atingVist: metaVistSoma ? (p.liquido / metaVistSoma) * 100 : null,
      projecao: p.projecao,
      mediaDia: p.mediaDia,
      diasPassados: p.diasPassados,
      diasRestantes: p.diasRestantes,
      projPctMarca: metaMarca ? (p.projecao / metaMarca) * 100 : null,
      projPctVist: metaVistSoma ? (p.projecao / metaVistSoma) * 100 : null,
    };
  }, [metaMarcaMap, brand, ymSel, mesData, rows]);

  // carregar histórico (todos os meses) sob demanda
  async function carregarHistorico() {
    if (fastMode || !meses.length || !ymSel) return;
    setHistLoading(true);
    try {
      const ate = ymSel;
      const alvo = meses.filter((m) => m.ym <= ate);
      const carregados = await Promise.all(
        alvo.map(async (m) => {
          const d = await carregarMes(empresaId, m.ym);
          return { ym: m.ym, mes: m.mes, rows: d.rows, metas: d.metas };
        })
      );
      setHist(historicoMeta(carregados, ate));
    } catch (e) {
      console.error(e);
      setErro("Não consegui carregar o histórico. Tente de novo.");
    } finally {
      setHistLoading(false);
    }
  }

  function exportCSV() {
    const cols = ["vistoriador", "unidade", "tipo", "metaMensal", "diasUteis", "metaDia", "vistorias", "revistorias", "liquido", "faltante", "necessidadeDia", "tendencia", "projecao"];
    // Colunas calculadas que saem com dízima longa — arredonda p/ 2 casas.
    const decimais = new Set(["metaDia", "necessidadeDia", "tendencia"]);
    // Excel pt-BR: separador de coluna = ";" e decimal = ",".
    const fmt = (c, v) => {
      if (v === null || v === undefined || v === "") return "";
      if (decimais.has(c)) {
        const n = Number(v);
        if (Number.isFinite(n)) return n.toFixed(2).replace(".", ",");
      }
      return String(v);
    };
    const esc = (s) => `"${String(s).replace(/"/g, '""')}"`;
    const head = cols.map(esc).join(";");
    const body = resumo.map((r) => cols.map((c) => esc(fmt(c, r[c]))).join(";")).join("\n");
    const blob = new Blob(["﻿" + head + "\n" + body], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `resumo_${brand}_${ymSel}.csv`;
    a.click();
  }

  return (
    <>
      <header className="topbar">
        <h1>
          <span className="brand-dot" style={{ background: accent }} />
          Produção por Vistoriador — <span className="notranslate">{brand}</span>
        </h1>
        <div className="right">
          {!LOCK_BRAND && empresas.length > 1 && (
            <select value={brand} onChange={(e) => setBrand(e.target.value)} style={{ width: "auto" }}>
              {empresas.map((e) => <option key={e.brand}>{e.brand}</option>)}
            </select>
          )}
          {empresaId && ymSel && (
            <button className="btn" onClick={() => setEditorAberto(true)}>⚙️ Metas</button>
          )}
          <label className="toggle">
            <input type="checkbox" checked={fastMode} onChange={(e) => setFastMode(e.target.checked)} />
            Modo rápido (pular tabelas pesadas)
          </label>
          <span className="muted notranslate" style={{ fontSize: 12 }}>{sessao.user}</span>
          <button className="btn" onClick={onLogout}>Sair</button>
        </div>
      </header>

      {editorAberto && empresaId && ymSel && (
        <MetasEditor
          empresaId={empresaId}
          ym={ymSel}
          brand={brand}
          onClose={() => setEditorAberto(false)}
          onSaved={() => setRefreshKey((k) => k + 1)}
        />
      )}

      <div className="wrap">
        {erro && <div className="errbox">⚠️ {erro}</div>}
        {carregando && <div className="loading">Carregando dados…</div>}

        {!carregando && mesData && (
          <>
            <h2 className="section">🔎 Filtros</h2>
            <div className="filters">
              <div className="field">
                <label>Mês de referência</label>
                <select value={ymSel || ""} onChange={(e) => setYmSel(e.target.value)}>
                  {meses.map((m) => <option key={m.ym} value={m.ym}>{ymLabel(m.ym)}</option>)}
                </select>
              </div>
              <div className="field">
                <label>Período — de</label>
                <input type="date" value={dataIni} min={rows.length ? rows.map(r=>r.data).sort()[0] : ""} max={dataFim} onChange={(e) => setDataIni(e.target.value)} />
              </div>
              <div className="field">
                <label>Período — até</label>
                <input type="date" value={dataFim} min={dataIni} onChange={(e) => setDataFim(e.target.value)} />
              </div>
              <MultiSelect
                label="Unidades"
                options={unidadesOpts}
                value={unidades}
                onChange={setUnidades}
                placeholderTodos="Todas"
                searchable={false}
              />
              <MultiSelect
                label="Vistoriadores"
                options={vistOpts}
                value={vistSel}
                onChange={setVistSel}
                placeholderTodos="Todos"
              />
            </div>

            <Cards kpi={kpi} />

            <h2 className="section">🎯 Metas do mês — Marca x Soma dos Vistoriadores</h2>
            <MetasMarca {...metasMarca} accent={accent} />

            <h2 className="section">📋 Resumo por Vistoriador</h2>
            <ResumoTabela linhas={resumo} tipos={tipos} setTipos={setTipos} />
            <div style={{ marginTop: 10 }}>
              <button className="btn" onClick={exportCSV}>⬇️ Baixar resumo (CSV)</button>
            </div>

            <h2 className="section">📈 Evolução diária</h2>
            {evo.length ? <EvolucaoDiaria data={evo} /> : <p className="muted">Sem dados no período.</p>}

            <h2 className="section">🏙️ Produção por Unidade (Líquido)</h2>
            {unidadeData.length ? <ProducaoUnidade data={unidadeData} accent={accent} /> : <p className="muted">Sem dados.</p>}

            {!fastMode && (
              <>
                <h2 className="section">🧮 Consolidado do Mês + Ranking por Vistoriador</h2>
                <div className="cards">
                  <div className="kpi"><h4>Mês</h4><div className="big">{ymLabel(ymSel)}</div></div>
                  <div className="kpi"><h4>Meta (soma)</h4><div className="big">{consol.metaTot.toLocaleString("pt-BR")}</div></div>
                  <div className="kpi"><h4 className="notranslate">Vistorias</h4><div className="big">{consol.vistorias.toLocaleString("pt-BR")}</div></div>
                  <div className="kpi"><h4>Líquido</h4><div className="big">{consol.liquido.toLocaleString("pt-BR")}</div></div>
                  <div className="kpi"><h4>% Ating.</h4><div className="big">{consol.ating != null ? `${consol.ating.toFixed(0)}%` : "—"}</div></div>
                </div>
                <MetasMarca {...metasMarca} accent={accent} />
                <Ranking ranking={ranking} />

                <h2 className="section">🕵️ Chassis com múltiplas vistorias</h2>
                <ChassisMultiplos data={dups} />

                <h2 className="section">📚 Histórico de Meta (quem não bateu)</h2>
                {hist ? (
                  <>
                    <HistoricoMeta hist={hist} />
                    <p className="muted" style={{ fontSize: 12, marginTop: 8 }}>
                      Cada célula = <span className="hist-meta">meta</span> / <span>geral</span> do mês.
                      Vermelho = não bateu. "Meses s/ meta" = sequência consecutiva terminando em {ymLabel(ymSel)}.
                    </p>
                  </>
                ) : (
                  <button className="btn" onClick={carregarHistorico} disabled={histLoading}>
                    {histLoading ? "Carregando todos os meses…" : "📥 Carregar histórico (lê todos os meses)"}
                  </button>
                )}
              </>
            )}
          </>
        )}
      </div>
    </>
  );
}
