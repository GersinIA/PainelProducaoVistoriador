import React from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";

const nf = (n) => Number(n || 0).toLocaleString("pt-BR");
const f1 = (n) => Number(n || 0).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const ymLabel = (ym) => `${ym.slice(5)}/${ym.slice(0, 4)}`;

export function Cards({ kpi }) {
  const cards = [
    { t: "Vistorias (geral)", v: nf(kpi.vistorias) },
    { t: "Vistorias líquidas", v: nf(kpi.liquido) },
    { t: "Revistorias", v: nf(kpi.revistorias) },
    { t: "% Revistorias", v: `${f1(kpi.pctRev)}%` },
  ];
  return (
    <div className="cards">
      {cards.map((c) => (
        <div className="kpi" key={c.t}>
          <h4 className="notranslate">{c.t}</h4>
          <div className="big">{c.v}</div>
        </div>
      ))}
    </div>
  );
}

// Comparativo das duas metas do mês (nível marca): Meta da Marca (planilha) x
// Soma das metas individuais dos vistoriadores, com o atingimento (líquido) de cada.
export function MetasMarca({
  metaMarca, metaVistSoma, atingMarca, atingVist,
  projecao, mediaDia, diasPassados, diasRestantes, projPctMarca, projPctVist, accent,
}) {
  const pct = (p) => (p == null ? "—" : `${p.toFixed(0)}%`);
  const mark = (p) => (p != null && p >= 100 ? " ✓ batida" : p != null ? " · em curso" : "");
  const pmark = (p) => (p != null && p >= 100 ? " ✓ bate a meta" : p != null ? " · abaixo da meta" : "");
  const folga =
    metaMarca > 0 && metaVistSoma > 0 ? (metaVistSoma / metaMarca - 1) * 100 : null;
  return (
    <>
      <div className="cards">
        <div className="kpi" style={{ borderTop: `3px solid ${accent}` }}>
          <h4>Meta da Marca</h4>
          <div className="big">{metaMarca ? nf(metaMarca) : "—"}</div>
          <div className="muted" style={{ fontSize: 12.5, marginTop: 4 }}>
            Atingido (líquido): <b>{pct(atingMarca)}</b>{mark(atingMarca)}
          </div>
        </div>
        <div className="kpi" style={{ borderTop: `3px solid ${accent}` }}>
          <h4>Meta dos Vistoriadores (soma)</h4>
          <div className="big">{metaVistSoma ? nf(metaVistSoma) : "—"}</div>
          <div className="muted" style={{ fontSize: 12.5, marginTop: 4 }}>
            Atingido (líquido): <b>{pct(atingVist)}</b>{mark(atingVist)}
          </div>
        </div>
        <div className="kpi" style={{ borderTop: `3px solid ${accent}` }}>
          <h4>Projeção do mês (líquido)</h4>
          <div className="big">{projecao ? nf(projecao) : "—"}</div>
          <div className="muted" style={{ fontSize: 12.5, marginTop: 4 }}>
            <b>{pct(projPctMarca)}</b> da meta da marca{pmark(projPctMarca)}
            {projPctVist != null && <> · {pct(projPctVist)} da soma</>}
          </div>
        </div>
      </div>
      <p className="muted" style={{ fontSize: 12, marginTop: 6 }}>
        {folga != null && (
          <>A soma das metas individuais traz uma folga de <b>{folga.toFixed(0)}%</b> sobre a meta da marca
          (gordura proposital). </>
        )}
        Projeção = líquido já feito + média/dia (<b>{f1(mediaDia)}</b>) × dias restantes
        (<b>{diasRestantes}</b>), com base em <b>{diasPassados}</b> dia(s) útil(eis) já trabalhado(s).
        {!metaMarca && " Meta da marca não encontrada na planilha para este mês."}
      </p>
    </>
  );
}

function tendChip(p) {
  if (p == null) return "—";
  if (p >= 100) return `${p.toFixed(0)}% 🚀`;
  if (p >= 95) return `${p.toFixed(0)}% 💪`;
  if (p >= 85) return `${p.toFixed(0)}% 😬`;
  return `${p.toFixed(0)}% 😟`;
}
function necChip(x) {
  const v = Number(x || 0);
  return v <= 0 ? "0 ✅" : `${Math.round(v)} 🔥`;
}

// Colunas da tabela de resumo: key (dado bruto p/ ordenar), label, num, render.
const RESUMO_COLS = [
  { key: "vistoriador", label: "Vistoriador", text: true, render: (r) => <span className="notranslate">{r.vistoriador}</span> },
  { key: "unidade", label: "Unidade", text: true, render: (r) => r.unidade },
  { key: "tipo", label: "Tipo", text: true, render: (r) => (r.tipo === "FIXO" ? "🏢 FIXO" : r.tipo === "MÓVEL" ? "🚗 MÓVEL" : "—") },
  { key: "metaMensal", label: "Meta mês", num: true, render: (r) => nf(r.metaMensal) },
  { key: "diasUteis", label: "Dias úteis", num: true, render: (r) => r.diasUteis },
  { key: "metaDia", label: "Meta/dia", num: true, render: (r) => f1(r.metaDia) },
  { key: "vistorias", label: "Vistorias", num: true, render: (r) => nf(r.vistorias) },
  { key: "revistorias", label: "Revist.", num: true, render: (r) => nf(r.revistorias) },
  { key: "liquido", label: "Líquido", num: true, render: (r) => nf(r.liquido) },
  { key: "faltante", label: "Faltante", num: true, render: (r) => nf(r.faltante) },
  { key: "necessidadeDia", label: "Nec./dia", num: true, render: (r) => necChip(r.necessidadeDia) },
  { key: "tendencia", label: "Tendência", num: true, render: (r) => tendChip(r.tendencia) },
  { key: "projecao", label: "Projeção", num: true, render: (r) => nf(r.projecao) },
];

export function ResumoTabela({ linhas, tipos, setTipos }) {
  const opts = ["FIXO", "MÓVEL"];
  // ordenação: padrão projeção desc (igual ao app original)
  const [sortKey, setSortKey] = React.useState("projecao");
  const [sortDir, setSortDir] = React.useState("desc");

  function clickHeader(col) {
    if (sortKey === col.key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(col.key);
      setSortDir(col.text ? "asc" : "desc"); // texto começa A→Z, número maior→menor
    }
  }

  const ordenadas = React.useMemo(() => {
    const col = RESUMO_COLS.find((c) => c.key === sortKey) || RESUMO_COLS[0];
    const dir = sortDir === "asc" ? 1 : -1;
    const arr = [...linhas];
    arr.sort((a, b) => {
      const va = a[col.key];
      const vb = b[col.key];
      if (col.text) return dir * String(va || "").localeCompare(String(vb || ""), "pt-BR");
      // números: nulos sempre por último
      const na = va == null ? null : Number(va);
      const nb = vb == null ? null : Number(vb);
      if (na == null && nb == null) return 0;
      if (na == null) return 1;
      if (nb == null) return -1;
      return dir * (na - nb);
    });
    return arr;
  }, [linhas, sortKey, sortDir]);

  const seta = (col) => (sortKey === col.key ? (sortDir === "asc" ? " ▲" : " ▼") : "");

  return (
    <>
      <div className="chips" style={{ marginBottom: 10 }}>
        <span className="muted" style={{ fontSize: 12, alignSelf: "center", marginRight: 4 }}>
          Tipo (só esta tabela):
        </span>
        {opts.map((t) => (
          <span
            key={t}
            className={"chip" + (tipos.includes(t) ? " on" : "")}
            onClick={() => setTipos(tipos.includes(t) ? tipos.filter((x) => x !== t) : [...tipos, t])}
          >
            {t === "FIXO" ? "🏢 FIXO" : "🚗 MÓVEL"}
          </span>
        ))}
      </div>
      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              {RESUMO_COLS.map((col) => (
                <th
                  key={col.key}
                  className={(col.num ? "num " : "") + "sortable" + (sortKey === col.key ? " sorted" : "")}
                  onClick={() => clickHeader(col)}
                  title="Clique para classificar"
                >
                  {col.label}
                  <span className="sort-ind">{seta(col)}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ordenadas.map((r) => (
              <tr key={r.vistoriador}>
                {RESUMO_COLS.map((col) => (
                  <td key={col.key} className={col.num ? "num" : ""}>
                    {col.render(r)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function EvolucaoDiaria({ data }) {
  const fmt = data.map((d) => ({ ...d, dia: d.data.slice(8, 10) + "/" + d.data.slice(5, 7) }));
  return (
    <div className="panelbox">
      <ResponsiveContainer width="100%" height={320}>
        <LineChart data={fmt} margin={{ top: 8, right: 16, bottom: 0, left: -10 }}>
          <CartesianGrid stroke="#262c37" strokeDasharray="3 3" />
          <XAxis dataKey="dia" stroke="#9aa3b0" fontSize={12} />
          <YAxis stroke="#9aa3b0" fontSize={12} />
          <Tooltip contentStyle={{ background: "#1d222c", border: "1px solid #262c37", borderRadius: 8 }} />
          <Legend />
          <Line type="monotone" dataKey="vistorias" name="Vistorias" stroke="#60a5fa" strokeWidth={2} dot={false} />
          <Line type="monotone" dataKey="revistorias" name="Revistorias" stroke="#f59e0b" strokeWidth={2} dot={false} />
          <Line type="monotone" dataKey="liquido" name="Líquido" stroke="#34d399" strokeWidth={2} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ProducaoUnidade({ data, accent }) {
  return (
    <div className="panelbox">
      <ResponsiveContainer width="100%" height={340}>
        <BarChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: -10 }}>
          <CartesianGrid stroke="#262c37" strokeDasharray="3 3" />
          <XAxis dataKey="unidade" stroke="#9aa3b0" fontSize={11} angle={-20} textAnchor="end" height={60} />
          <YAxis stroke="#9aa3b0" fontSize={12} />
          <Tooltip contentStyle={{ background: "#1d222c", border: "1px solid #262c37", borderRadius: 8 }} />
          <Bar dataKey="liquido" name="Líquido" fill={accent} radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function Ranking({ ranking }) {
  const Box = ({ titulo, linhas, medals }) => (
    <div className="panelbox">
      <div style={{ fontWeight: 800, marginBottom: 8 }} className="notranslate">{titulo}</div>
      <div className="tablewrap">
        <table>
          <thead>
            <tr><th></th><th>Vistoriador</th><th className="num">Meta</th><th className="num">Geral</th><th className="num">Líq.</th><th className="num">% Ating.</th></tr>
          </thead>
          <tbody>
            {linhas.length ? linhas.map((r, i) => (
              <tr key={r.vistoriador}>
                <td>{medals[i] || "•"}</td>
                <td className="notranslate">{r.vistoriador}</td>
                <td className="num">{nf(r.metaMensal)}</td>
                <td className="num">{nf(r.vistorias)}</td>
                <td className="num">{nf(r.liquido)}</td>
                <td className="num">{r.ating != null ? `${r.ating.toFixed(0)}%` : "—"}</td>
              </tr>
            )) : <tr><td colSpan={6} className="muted">Sem dados.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
  const top = ["🥇", "🥈", "🥉", "🏅", "🏅"];
  const bot = ["🆘", "🪫", "🐢", "⚠️", "⚠️"];
  return (
    <>
      {["FIXO", "MÓVEL"].map((tipo) => (
        <div key={tipo} style={{ marginBottom: 18 }}>
          <h2 className="section">{tipo === "FIXO" ? "🏢 FIXO" : "🚗 MÓVEL"}</h2>
          <div className="grid2">
            <Box titulo="TOP BOX" linhas={ranking[tipo].top} medals={top} />
            <Box titulo="BOTTOM BOX" linhas={ranking[tipo].bottom} medals={bot} />
          </div>
        </div>
      ))}
    </>
  );
}

export function ChassisMultiplos({ data }) {
  if (!data.length) return <p className="muted">Nenhum chassi com múltiplas vistorias no recorte.</p>;
  return (
    <div className="tablewrap">
      <table>
        <thead>
          <tr><th>Chassi</th><th className="num">Qtd</th><th>1ª data</th><th>Última data</th><th>1º vistoriador</th><th>Último vistoriador</th></tr>
        </thead>
        <tbody>
          {data.slice(0, 200).map((r) => (
            <tr key={r.chassi}>
              <td className="notranslate">{r.chassi}</td>
              <td className="num">{r.qtd}</td>
              <td>{r.primeira.split("-").reverse().join("/")}</td>
              <td>{r.ultima.split("-").reverse().join("/")}</td>
              <td className="notranslate">{r.primeiroVist}</td>
              <td className="notranslate">{r.ultimoVist}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function HistoricoMeta({ hist }) {
  const meses = hist.meses;
  if (!hist.linhas.length) return <p className="muted">Sem histórico para montar.</p>;
  return (
    <div className="tablewrap">
      <table>
        <thead>
          <tr>
            <th>Cidade</th>
            <th>Vistoriador</th>
            <th>Tipo</th>
            <th>Situação</th>
            <th className="num">Meses s/ meta</th>
            {meses.map((ym) => <th key={ym} className="num">{ymLabel(ym)}</th>)}
          </tr>
        </thead>
        <tbody>
          {hist.linhas.map((r) => (
            <tr key={r.vistoriador}>
              <td>{r.cidade}</td>
              <td className="notranslate">{r.vistoriador}</td>
              <td>{r.tipo === "FIXO" ? "🏢" : r.tipo === "MÓVEL" ? "🚗" : "—"}</td>
              <td>{r.situacao}</td>
              <td className="num">{r.streak}</td>
              {meses.map((ym) => {
                const c = r.por[ym];
                if (!c || c.meta === 0) return <td key={ym} className="num muted">—</td>;
                return (
                  <td key={ym} className="num">
                    <span className="hist-meta">{c.meta}</span>
                    {" / "}
                    <span className={c.bateu === false ? "hist-fail" : "hist-geral"}>
                      {c.liquido}{c.bateu === false ? " ✗" : c.bateu === true ? " ✓" : ""}
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
