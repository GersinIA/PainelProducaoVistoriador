// Gera 1 guia HTML por marca (identidade da própria ECV, nunca a Brave).
// Depois o Chrome headless imprime cada um em PDF de 1 página A4.
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dir, "..");

const MARCAS = [
  { key: "STARCHECK", nome: "StarCheck", url: "producao-starcheck.netlify.app",
    c: "#3a5bd0", cDark: "#22357e", cSoft: "#eef1fb", shot: "shot-starcheck.png" },
  { key: "TOKYO", nome: "Tokyo", url: "producao-tokyo.netlify.app",
    c: "#d23b3b", cDark: "#8f2222", cSoft: "#fdeeee", shot: "shot-tokyo.png" },
  { key: "LOG", nome: "Log", url: "producao-log.netlify.app",
    c: "#15803d", cDark: "#0d5027", cSoft: "#eaf6ee", shot: "shot-log.png" },
  { key: "VELOX", nome: "Velox", url: "producao-velox.netlify.app",
    c: "#4b5563", cDark: "#2b3038", cSoft: "#eef0f3", shot: "shot-velox.png" },
];

const page = (m) => `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8">
<style>
  @page { size: A4 portrait; margin: 0; }
  * { box-sizing: border-box; margin: 0; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  html, body { width: 210mm; }
  body { font-family: "Helvetica Neue", Arial, system-ui, sans-serif; color: #1f2530; background: #fff; }
  .page { width: 210mm; height: 297mm; padding: 0 0 10mm; overflow: hidden; }

  /* Cabeçalho com a cor da marca */
  .top { background: linear-gradient(120deg, ${m.cDark}, ${m.c}); color: #fff; padding: 16px 26px 15px; }
  .top .kicker { font-size: 11px; letter-spacing: 3px; text-transform: uppercase; opacity: .85; }
  .top h1 { font-size: 23px; font-weight: 800; margin-top: 3px; letter-spacing: .3px; }
  .top .sub { font-size: 12.5px; opacity: .92; margin-top: 4px; }
  .top .badge { float: right; border: 1px solid rgba(255,255,255,.55); border-radius: 999px;
    padding: 5px 13px; font-size: 11px; font-weight: 700; letter-spacing: .5px; margin-top: 4px; }

  .body { padding: 16px 26px 0; }
  .lead { font-size: 13px; line-height: 1.5; color: #3a424f; }
  .lead b { color: ${m.cDark}; }

  .h2 { font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 1.5px;
    color: ${m.c}; margin: 13px 0 8px; }

  .cards { display: flex; gap: 10px; }
  .card { flex: 1; border: 1px solid #e4e7ec; border-top: 3px solid ${m.c}; border-radius: 8px;
    padding: 11px 12px 12px; background: #fff; }
  .card .n { display: inline-flex; align-items: center; justify-content: center; width: 22px; height: 22px;
    border-radius: 6px; background: ${m.cSoft}; color: ${m.cDark}; font-weight: 800; font-size: 12px; }
  .card h3 { font-size: 13px; margin: 7px 0 4px; color: #1f2530; }
  .card p { font-size: 11.5px; line-height: 1.42; color: #56606e; }

  .shotwrap { margin-top: 12px; background: #0e1117; border: 1px solid #d7dbe0; border-radius: 10px;
    padding: 10px; text-align: center; }
  .shotwrap img { max-width: 452px; max-height: 300px; width: auto; border-radius: 6px; display: inline-block; }
  .cap { font-size: 10.5px; color: #8a93a0; margin-top: 6px; }

  .legend { margin-top: 12px; border: 1px solid #e4e7ec; border-radius: 8px; padding: 10px 14px; background: #fafbfc; }
  .legend .lt { font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 1px; color: #56606e; margin-bottom: 7px; }
  .legend .row { display: flex; gap: 18px; }
  .legend .item { font-size: 11.5px; color: #3a424f; }
  .legend .ic { font-weight: 800; margin-right: 5px; }
  .ok { color: #16a34a; } .warn { color: #b45309; } .bad { color: #b91c1c; }

  .foot { margin: 13px 26px 0; padding-top: 10px; border-top: 1px solid #e4e7ec;
    display: flex; justify-content: space-between; align-items: center; font-size: 11px; color: #6b7280; }
  .foot .link { font-weight: 800; color: ${m.cDark}; }
</style></head>
<body>
 <div class="page">
  <div class="top">
    <span class="badge">GUIA RÁPIDO</span>
    <div class="kicker">${m.nome} · Vistoria Veicular</div>
    <h1>Painel de Produção por Vistoriador</h1>
    <div class="sub">Aba de Metas — agora com filtro por cidade e comparação com a Meta do Mapa</div>
  </div>

  <div class="body">
    <p class="lead">O painel acompanha a produção de cada vistoriador da ${m.nome} por mês.
    A tela de <b>Metas</b> (botão ⚙️ Metas, no topo) ficou mais fácil de preencher e analisar:
    agora dá para trabalhar <b>cidade por cidade</b> e conferir na hora se a soma das metas dos
    vistoriadores bate com a <b>meta da cidade que vem do Mapa</b>.</p>

    <div class="h2">O que mudou</div>
    <div class="cards">
      <div class="card">
        <span class="n">1</span>
        <h3>Filtro por cidade</h3>
        <p>Escolha uma cidade e veja só os vistoriadores dela. A tabela vem agrupada por cidade,
        uma de cada vez, sem se perder na lista inteira.</p>
      </div>
      <div class="card">
        <span class="n">2</span>
        <h3>Subtotal ao vivo</h3>
        <p>Cada cidade mostra a soma das metas já lançadas e quantos vistoriadores já têm meta.
        O total atualiza sozinho enquanto você digita.</p>
      </div>
      <div class="card">
        <span class="n">3</span>
        <h3>Meta do Mapa</h3>
        <p>Ao lado da soma aparece a meta da cidade que vem do Mapa, já indicando quanto falta
        (ou quanto passou) para fechar o número.</p>
      </div>
    </div>

    <div class="shotwrap">
      <img src="${resolve(__dir, m.shot)}" alt="Aba de Metas — ${m.nome}">
      <div class="cap">Aba de Metas da ${m.nome}: total no topo, e cada cidade com sua soma comparada à Meta do Mapa.</div>
    </div>

    <div class="legend">
      <div class="lt">Como ler a comparação (soma dos vistoriadores × Meta do Mapa)</div>
      <div class="row">
        <span class="item"><span class="ic warn">▲</span>faltam — a soma está <b>abaixo</b> da meta do Mapa; distribua mais.</span>
        <span class="item"><span class="ic ok">✓</span>igual — a soma <b>bateu</b> a meta do Mapa.</span>
        <span class="item"><span class="ic bad">▼</span>acima — a soma <b>passou</b> da meta do Mapa.</span>
      </div>
    </div>
  </div>

  <div class="foot">
    <span>Acesso: <span class="link">${m.url}</span> · use o login da sua marca.</span>
    <span>Dúvidas: Gerson Rios</span>
  </div>
 </div>
</body></html>`;

for (const m of MARCAS) {
  const f = resolve(__dir, `guia-${m.key.toLowerCase()}.html`);
  writeFileSync(f, page(m));
  console.log("HTML:", f);
}
