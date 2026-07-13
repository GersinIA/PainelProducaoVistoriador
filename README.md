# Painel de Produção por Vistoriador — ECVs (Brave)

Porte do Streamlit `github.com/vistorias/*-producaovistoriadordia` (autor Wendel)
pra **Vite + React**, lendo do **Supabase** (a mesma base do Painel de Qualidade).
Base de UI/lógica = versão **VELOX** (a mais completa).

## Fonte de dados — Supabase (unificado com o Qualidade)

**Um upload, dois painéis.** O CSV diário da Oxxy é carregado **uma vez** na tela
"Importar produção" do Painel de Qualidade → grava em `starcheck.producao` →
este painel lê de lá. Não há mais copia-e-cola no Google Sheets.

```
CSV Oxxy (1 upload/dia, na tela do Qualidade)
      ▼
Supabase · starcheck.producao  (multiempresa: STC/TKY/LOG/…)
      ├──► Painel QUALIDADE  → cruza com starcheck.erro (filtro de qualidade)
      └──► Painel PRODUÇÃO   → cruza com starcheck.meta_vistoriador (metas)
```

- Projeto Supabase: `itinlyjnsvbvyqfatnsd`, schema `starcheck` (org separada).
- Credenciais em `.env` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) — anon key,
  mesma do Qualidade. Schema fixado no client (`db: { schema: "starcheck" }`).
- Marca travável por deploy em `VITE_DEFAULT_BRAND` (default LOG). O seletor de
  marca lê as empresas ativas do banco.

### Tabela de metas

`starcheck.meta_vistoriador` (criada por `supabase/migration_meta_vistoriador.sql`):
`empresa_id, ym, vistoriador_id, tipo, meta_mensal, dias_uteis`. Editável pelo
botão **⚙️ Metas** no painel (grava direto no Supabase). Backfill inicial das
metas LOG (12 meses) via `test/backfill_metas_log.mjs` (lê as abas METAS antigas
do Google Sheets e casa nome→vistoriador_id normalizando acento).

## Lógica (fiel ao app.py)

- Vistoriador = PERITO (no banco, `vistoriador_id`).
- **Revistoria = chassi repetido no mês** — recalculado no painel a partir das
  linhas (a `is_revistoria` do Qualidade é "mesma unidade", definição diferente;
  cada painel mantém a sua).
- Meta/dia = meta_mensal ÷ dias_uteis. Dias passados = dias úteis (seg–sex)
  distintos com registro. Projeção = líquido + (líquido/dias_passados)×dias_restantes.
- Histórico de Meta: meta × geral por mês + meses consecutivos sem bater.

> ⚠️ Igual ao original: o mês corrente (incompleto) entra no "não bateu".
> Observação: a base Supabase é mais completa que o Google Sheets antigo (que era
> copia-cola manual defasado), então os números podem ser maiores que o painel
> Streamlit legado.

## Rodar

```bash
npm install
npm run dev          # http://localhost:5173 (lê o Supabase via anon key)
npm run build
npm run test:calc    # valida o núcleo de revistoria/cálculo (dados do Sheets, legado)
```

## Deploy — UM SITE POR MARCA (sigilo entre empresas)

As 4 ECVs **não podem ver os dados uma da outra**. Por isso cada marca tem o
**seu próprio site Netlify**, buildado travado em `VITE_DEFAULT_BRAND`. Com a
marca travada (`!= ALL`), `LOCK_BRAND=true`: o seletor de marca some, e o painel
só busca a própria empresa (`carregarEmpresas`/`carregarMetasMarca` recebem a
marca e filtram — nada de concorrente chega ao browser).

| Marca | Site Netlify | Site ID |
|---|---|---|
| TOKYO | producao-tokyo.netlify.app | 4387ac93-ab6d-48cb-820b-910dc483f52f |
| LOG | producao-log.netlify.app | 972e159b-9f40-447e-8edd-544e8e69df4f |
| STARCHECK | producao-starcheck.netlify.app | 8d5dd052-a2f9-4f15-99dd-eedb1a749f4e |
| VELOX | producao-velox.netlify.app | f008ecfc-71ef-485a-a773-be0a1add6ea0 |

`producao-brave-geral` (ALL) = visão interna Brave (mostra o seletor). **Não
distribuir esse link para as empresas.**

### Como deployar uma marca

```bash
VITE_DEFAULT_BRAND=TOKYO npm run build
netlify deploy --prod --no-build --dir dist --functions netlify/functions --site <SITE_ID>
```

> ⚠️ **`--no-build` é obrigatório.** Sem ele o CLI roda o build dele lendo o
> `.env` local (que está em `ALL`) e **sobrescreve** o `dist` travado — o site
> sobe como "Todas as marcas" e o seletor reaparece (vazamento). Com `--no-build`
> ele publica o `dist` que você acabou de buildar com a marca certa.

Login (`PAINEL_USERS`) é env de servidor, setado por site via API
(`netlify api createEnvVars`, pois `env:set` não aceita `--site`). Trocar a env
exige **redeploy** do site para a function enxergar. Hoje os 4 sites usam os
mesmos usuários Brave; ao entregar um link a um gestor externo, criar usuário
próprio por site.

> Sigilo: a trava é de **UI + camada de dados do app** (chega só a marca certa no
> uso normal). As 4 marcas ainda dividem a mesma anon key do Supabase — um usuário
> técnico via DevTools conseguiria consultar outra marca. Blindagem total = RLS
> por marca (não feito; decisão de manter só a trava de UI por ora).

## Pendências

- [ ] 4 vistoriadores LOG sem meta casada (grafia divergente): DIOGO FARIAS DA
      SILVA LIMA, ISAAC FIGUEREDO AGUIAR, GUILHERME(EM TREINAMENTO), RAYLSON
      AUGUSTO DINIZ PINTO — ajustar no editor ⚙️ Metas.
- [ ] Onboarding das outras marcas (TOKYO/VELOX) no Supabase + metas.
- [ ] Login (copiar de MetaProducao se exigir senha) e deploy no Netlify.
- [ ] Aba comparativa "meta por cidade × meta por vistoriador".
- [ ] Histórico lê todos os meses do banco (pesado) — avaliar RPC de agregação
      server-side se ficar lento.
