// Configuração central do Painel de Produção por Vistoriador (ECVs).
// Fonte de dados = Supabase (schema `starcheck`), a MESMA base que o Painel de
// Qualidade alimenta com o upload diário do CSV da Oxxy. Um upload, dois painéis.

// Marca travada por deploy (VITE_DEFAULT_BRAND). O empresa_id é resolvido
// dinamicamente pela tabela starcheck.empresa (não hardcode).
export const DEFAULT_BRAND = (
  import.meta.env?.VITE_DEFAULT_BRAND || "LOG"
).toUpperCase();

// "ALL" mostra seletor de marca (uso interno). Qualquer outra marca trava o
// painel nela e esconde o seletor (deploy por marca p/ os gerentes).
export const LOCK_BRAND = DEFAULT_BRAND !== "ALL";

// Cores por marca (memória Brave: STC azul / TKY vermelho / VLX cinza / LOG verde).
export const BRAND_COLORS = {
  TOKYO: "#d23b3b",
  STARCHECK: "#3a5bd0",
  LOG: "#15803d",
  VELOX: "#5b6472",
};

// Unidades inválidas (lixo da planilha). No Supabase as unidades já vêm
// normalizadas (nome_exibicao), então isto raramente filtra algo — mantido por
// segurança e paridade com o app.py original.
export const BAN_UNIDS = new Set([
  "POSTO CÓDIGO",
  "POSTO CODIGO",
  "CÓDIGO",
  "CODIGO",
  "",
  "—",
  "NAN",
]);
