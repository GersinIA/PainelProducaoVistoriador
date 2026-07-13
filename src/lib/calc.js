// Núcleo de cálculo — porte fiel do app_vistoriador.py (versão VELOX, a mais
// completa). Tudo agrega aqui; a UI só desenha.
//
// Conceitos:
//  - vistoria (bruto) = 1 linha de produção.
//  - revistoria       = chassi repetido no mês (já marcado em normalize: isRev).
//  - líquido          = bruto - revistorias.
//  - meta/dia         = meta_mensal / dias_uteis (dias_uteis vem da aba METAS).
//  - dias passados    = dias úteis (seg-sex) distintos com produção NO MÊS
//                       (recorte inteiro) — igual pra todos, reflete o avanço do
//                       mês, não os dias que cada vistoriador trabalhou.
//  - projeção         = líquido + (líquido/dias_passados) * dias_restantes.
//                       Mês fechado => dias_restantes = 0 => projeção = líquido.
//  - tendência %      = projeção / meta_mensal * 100 (meta sempre sobre líquido).

const isWeekday = (iso) => {
  const d = new Date(iso + "T00:00:00");
  const wd = d.getDay(); // 0=dom ... 6=sab
  return wd >= 1 && wd <= 5;
};

// "YYYY-MM" do dia informado (ou de hoje). Usado pra saber se o mês já fechou.
const ymDe = (hoje) => {
  const d = hoje ? (hoje instanceof Date ? hoje : new Date(hoje + "T00:00:00")) : new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

// Filtra linhas de um mês por unidades / intervalo de datas / vistoriadores.
export function filtrar(rows, { unidades, vistoriadores, dataIni, dataFim } = {}) {
  return rows.filter((r) => {
    if (unidades?.length && !unidades.includes(r.unidade)) return false;
    if (vistoriadores?.length && !vistoriadores.includes(r.vistoriador)) return false;
    if (dataIni && r.data < dataIni) return false;
    if (dataFim && r.data > dataFim) return false;
    return true;
  });
}

// KPIs do recorte atual.
export function kpis(view) {
  const vistorias = view.length;
  const revistorias = view.reduce((s, r) => s + r.isRev, 0);
  const liquido = vistorias - revistorias;
  const pctRev = vistorias ? (100 * revistorias) / vistorias : 0;
  return { vistorias, revistorias, liquido, pctRev };
}

// Mapa vistoriador -> meta {unidade, tipo, metaMensal, diasUteis}.
export function metaMapDe(metas) {
  const m = new Map();
  for (const r of metas || []) m.set(r.vistoriador, r);
  return m;
}

// Resumo por vistoriador (tabela principal).
// opts.ym   = "YYYY-MM" do mês em tela (pra saber se já fechou)
// opts.hoje = data de referência (Date ou "YYYY-MM-DD"); default = hoje
export function resumoVistoriador(view, metaMap, opts = {}) {
  // Mês fechado (anterior ao mês de referência) => nada mais a produzir.
  const mesFechado = opts.ym ? opts.ym < ymDe(opts.hoje) : false;
  const grp = new Map(); // vist -> {vistorias, revistorias, diasSet}
  const diasMesSet = new Set(); // dias úteis do MÊS com produção (comum a todos)
  for (const r of view) {
    let g = grp.get(r.vistoriador);
    if (!g) {
      g = { vistorias: 0, revistorias: 0, dias: new Set(), unidades: new Set() };
      grp.set(r.vistoriador, g);
    }
    g.vistorias += 1;
    g.revistorias += r.isRev;
    if (isWeekday(r.data)) { g.dias.add(r.data); diasMesSet.add(r.data); }
    if (r.unidade) g.unidades.add(r.unidade);
  }
  // Progresso do mês = dias úteis distintos com produção no recorte inteiro.
  // É o mesmo pra todo vistoriador (não os dias que cada um trabalhou), pra que
  // a projeção não extrapole dias de quem faltou. Mês fechado => restantes = 0.
  const diasPassadosMes = diasMesSet.size;

  const out = [];
  for (const [vist, g] of grp) {
    const meta = metaMap.get(vist) || {};
    const metaMensal = meta.metaMensal || 0;
    const diasUteis = meta.diasUteis || 0;
    const liquido = g.vistorias - g.revistorias;
    // dias decorridos do mês (nunca além dos dias úteis cadastrados)
    const diasPassados = diasUteis > 0 ? Math.min(diasPassadosMes, diasUteis) : diasPassadosMes;
    const metaDia = diasUteis > 0 ? metaMensal / diasUteis : 0;
    const faltante = Math.max(metaMensal - liquido, 0);
    // Mês fechado não tem dias restantes; senão, o que falta dos dias úteis.
    const diasRestantes = mesFechado ? 0 : (diasUteis > 0 ? Math.max(diasUteis - diasPassados, 0) : 0);
    const necessidadeDia = diasRestantes > 0 ? faltante / diasRestantes : 0;
    const mediaDia = diasPassados > 0 ? liquido / diasPassados : 0;
    const projecao = Math.round(liquido + mediaDia * diasRestantes);
    const tendencia = metaMensal > 0 ? (projecao / metaMensal) * 100 : null;
    out.push({
      vistoriador: vist,
      unidade: meta.unidade || "—",
      tipo: meta.tipo || "—",
      metaMensal,
      diasUteis,
      metaDia,
      vistorias: g.vistorias,
      revistorias: g.revistorias,
      liquido,
      faltante,
      diasPassados,
      diasRestantes,
      necessidadeDia,
      projecao,
      tendencia,
    });
  }
  out.sort((a, b) => b.projecao - a.projecao || b.liquido - a.liquido);
  return out;
}

// Produção líquida por unidade (gráfico de barras).
export function porUnidade(view) {
  const m = new Map();
  for (const r of view) {
    const g = m.get(r.unidade) || { unidade: r.unidade, vist: 0, rev: 0 };
    g.vist += 1;
    g.rev += r.isRev;
    m.set(r.unidade, g);
  }
  return [...m.values()]
    .map((g) => ({ unidade: g.unidade, liquido: g.vist - g.rev }))
    .sort((a, b) => b.liquido - a.liquido);
}

// Evolução diária (linha): por data, vistorias/revistorias/líquido.
export function evolucaoDiaria(view) {
  const m = new Map();
  for (const r of view) {
    const g = m.get(r.data) || { data: r.data, vistorias: 0, revistorias: 0 };
    g.vistorias += 1;
    g.revistorias += r.isRev;
    m.set(r.data, g);
  }
  return [...m.values()]
    .map((g) => ({ ...g, liquido: g.vistorias - g.revistorias }))
    .sort((a, b) => a.data.localeCompare(b.data));
}

// Auditoria: chassis com 2+ vistorias no recorte.
export function chassisMultiplos(view) {
  const m = new Map();
  for (const r of view) {
    const g =
      m.get(r.chassi) ||
      { chassi: r.chassi, qtd: 0, primeira: r.data, ultima: r.data, primeiroVist: r.vistoriador, ultimoVist: r.vistoriador };
    g.qtd += 1;
    if (r.data < g.primeira) {
      g.primeira = r.data;
      g.primeiroVist = r.vistoriador;
    }
    if (r.data >= g.ultima) {
      g.ultima = r.data;
      g.ultimoVist = r.vistoriador;
    }
    m.set(r.chassi, g);
  }
  return [...m.values()].filter((g) => g.qtd >= 2 && g.chassi).sort((a, b) => b.qtd - a.qtd);
}

// Ranking mensal Top/Bottom por % atingimento (líquido / meta mensal).
// Separa por tipo (FIXO / MÓVEL). view = mês inteiro (sem filtro de período).
export function rankingMensal(view, metaMap) {
  const prod = new Map();
  for (const r of view) {
    const g = prod.get(r.vistoriador) || { vistorias: 0, revistorias: 0 };
    g.vistorias += 1;
    g.revistorias += r.isRev;
    prod.set(r.vistoriador, g);
  }
  const linhas = [];
  for (const [vist, g] of prod) {
    const meta = metaMap.get(vist) || {};
    const metaMensal = meta.metaMensal || 0;
    linhas.push({
      vistoriador: vist,
      tipo: meta.tipo || "—",
      metaMensal,
      vistorias: g.vistorias,
      revistorias: g.revistorias,
      liquido: g.vistorias - g.revistorias,
      ating: metaMensal > 0 ? ((g.vistorias - g.revistorias) / metaMensal) * 100 : null,
    });
  }
  const porTipo = (tipo) => {
    const rk = linhas
      .filter((l) => l.tipo === tipo && l.ating != null)
      .sort((a, b) => b.ating - a.ating);
    return { top: rk.slice(0, 5), bottom: rk.slice(-5).reverse() };
  };
  return { FIXO: porTipo("FIXO"), "MÓVEL": porTipo("MÓVEL") };
}

// Consolidado do mês (cards do bloco de ranking).
export function consolidadoMes(view, metaMap) {
  const k = kpis(view);
  let metaTot = 0;
  const vistSet = new Set(view.map((r) => r.vistoriador));
  for (const v of vistSet) metaTot += metaMap.get(v)?.metaMensal || 0;
  const ating = metaTot > 0 ? (k.liquido / metaTot) * 100 : null;
  return { ...k, metaTot, ating };
}

// Projeção do mês a NÍVEL DE MARCA (mesma fórmula do app.py, mas agregada):
//   média/dia = líquido / dias passados (dias úteis distintos com produção)
//   projeção  = líquido + média/dia × dias restantes
// dias úteis do mês = valor mais comum cadastrado nas metas (fixo, ex.: 20);
// sem metas, cai pro nº de dias passados (projeção = líquido, sem inventar).
export function projecaoMarca(rows, metas) {
  const liquido = rows.reduce((s, r) => s + (1 - r.isRev), 0);
  const diasSet = new Set();
  for (const r of rows) if (isWeekday(r.data)) diasSet.add(r.data);
  const diasPassados = diasSet.size;

  const counts = new Map();
  for (const m of metas || []) {
    if (m.diasUteis > 0) counts.set(m.diasUteis, (counts.get(m.diasUteis) || 0) + 1);
  }
  let diasUteis = 0, best = -1;
  for (const [d, c] of counts) if (c > best) { best = c; diasUteis = d; }
  if (!diasUteis) diasUteis = diasPassados;

  const diasRestantes = Math.max(diasUteis - diasPassados, 0);
  const mediaDia = diasPassados > 0 ? liquido / diasPassados : 0;
  const projecao = Math.round(liquido + mediaDia * diasRestantes);
  return { liquido, diasPassados, diasUteis, diasRestantes, mediaDia, projecao };
}

// ---- Histórico de Meta (quem não bateu) — precisa de TODOS os meses ----
// mesesData = [{ ym, mes, rows, metas }] já carregados.
// Retorna { meses:[ym...], linhas:[{vistoriador, cidade, tipo, meses:{ym:{meta,geral,bateu}}, streak, situacao}] }
export function historicoMeta(mesesData, ymAte) {
  const ordenados = [...mesesData].sort((a, b) => a.ym.localeCompare(b.ym));
  const ymsAll = ordenados.map((m) => m.ym).filter((ym) => ym <= ymAte);

  const vistInfo = new Map(); // vist -> {cidade, tipo, por: Map(ym -> {meta, geral, bateu})}
  for (const md of ordenados) {
    if (md.ym > ymAte) continue;
    const metaMap = metaMapDe(md.metas);
    const geralPorVist = new Map(); // vist -> { geral, rev }
    for (const r of md.rows) {
      const g = geralPorVist.get(r.vistoriador) || { geral: 0, rev: 0 };
      g.geral += 1;
      g.rev += r.isRev;
      geralPorVist.set(r.vistoriador, g);
    }
    // todos com meta cadastrada nesse mês + quem produziu
    const vistsMes = new Set([...metaMap.keys(), ...geralPorVist.keys()]);
    for (const v of vistsMes) {
      const meta = metaMap.get(v);
      if (!vistInfo.has(v))
        vistInfo.set(v, { cidade: meta?.unidade || "—", tipo: meta?.tipo || "—", por: new Map() });
      const info = vistInfo.get(v);
      if (meta?.unidade) info.cidade = meta.unidade;
      if (meta?.tipo) info.tipo = meta.tipo;
      const metaMensal = meta?.metaMensal || 0;
      const prod = geralPorVist.get(v) || { geral: 0, rev: 0 };
      const geral = prod.geral;
      const liquido = prod.geral - prod.rev;
      const bateu = metaMensal > 0 ? liquido >= metaMensal : null;
      info.por.set(md.ym, { meta: metaMensal, geral, liquido, bateu });
    }
  }

  const situacao = (streak) => {
    if (streak <= 0) return "🟢 Em dia";
    if (streak === 1) return "🟡 1 mês sem meta";
    if (streak === 2) return "🟠 2 meses sem meta";
    return `🔴 ${streak} meses sem meta`;
  };

  const linhas = [];
  for (const [vist, info] of vistInfo) {
    // streak de meses consecutivos sem bater, terminando em ymAte
    let streak = 0;
    for (let i = ymsAll.length - 1; i >= 0; i--) {
      const cell = info.por.get(ymsAll[i]);
      if (!cell || cell.bateu == null) break; // sem meta cadastrada quebra a sequência
      if (cell.bateu === false) streak += 1;
      else break;
    }
    const ultimo = info.por.get(ymAte);
    linhas.push({
      vistoriador: vist,
      cidade: info.cidade,
      tipo: info.tipo,
      por: Object.fromEntries(info.por),
      meta: ultimo?.meta ?? 0,
      geral: ultimo?.geral ?? 0,
      liquido: ultimo?.liquido ?? 0,
      faltante: ultimo ? Math.max((ultimo.meta || 0) - (ultimo.liquido || 0), 0) : 0,
      streak,
      situacao: situacao(streak),
    });
  }
  // ordena: maior streak primeiro, depois maior faltante
  linhas.sort((a, b) => b.streak - a.streak || b.faltante - a.faltante);
  return { meses: ymsAll, linhas };
}
