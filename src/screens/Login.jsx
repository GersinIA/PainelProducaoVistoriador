import React, { useState } from "react";
import { login } from "../lib/auth.js";
import { DEFAULT_BRAND, BRAND_COLORS } from "../lib/config.js";

export default function Login({ onOk }) {
  const [user, setUser] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [busy, setBusy] = useState(false);
  const accent = BRAND_COLORS[DEFAULT_BRAND] || "#15803d";

  async function submit(e) {
    e.preventDefault();
    setErro("");
    setBusy(true);
    const res = await login(user, senha);
    setBusy(false);
    if (res.ok) onOk(res.user);
    else setErro(res.error || "Falha no login");
  }

  return (
    <div className="login-wrap">
      <form className="login-card" onSubmit={submit}>
        <div className="login-dot" style={{ background: accent }} />
        <h1>Produção por Vistoriador</h1>
        <p className="muted">{DEFAULT_BRAND === "ALL" ? "Todas as marcas" : DEFAULT_BRAND}</p>
        <label>Usuário</label>
        <input value={user} onChange={(e) => setUser(e.target.value)} autoFocus autoCapitalize="none" />
        <label>Senha</label>
        <input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} />
        {erro && <div className="errbox" style={{ padding: "8px 0" }}>⚠️ {erro}</div>}
        <button className="btn primary" type="submit" disabled={busy} style={{ marginTop: 12, width: "100%" }}>
          {busy ? "Entrando…" : "Entrar"}
        </button>
      </form>
    </div>
  );
}
