// Login com lista fixa de usuários.
//   prod: valida na Netlify Function `login` (senhas no env PAINEL_USERS).
//   dev : valida client-side contra VITE_PAINEL_USERS (ou fallback de demo).

const SS_KEY = "prodvist_auth_v1";
const DEV_FALLBACK = { gerson: "brave" };

const parseUsers = (raw) => {
  try { const o = JSON.parse(raw); return o && typeof o === "object" ? o : null; } catch { return null; }
};

export function getSession() {
  try { return JSON.parse(sessionStorage.getItem(SS_KEY) || "null"); } catch { return null; }
}
export function logout() { sessionStorage.removeItem(SS_KEY); }

export async function login(userRaw, senha) {
  const user = String(userRaw || "").trim().toLowerCase();
  let res;
  if (import.meta.env?.DEV) {
    const list = parseUsers(import.meta.env.VITE_PAINEL_USERS) || DEV_FALLBACK;
    res = list[user] && list[user] === senha
      ? { ok: true, user }
      : { ok: false, error: "Usuário ou senha inválidos" };
  } else {
    try {
      const r = await fetch("/.netlify/functions/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ user, senha }),
      });
      res = await r.json();
    } catch { res = { ok: false, error: "Falha de conexão" }; }
  }
  if (res.ok) sessionStorage.setItem(SS_KEY, JSON.stringify({ user: res.user, at: Date.now() }));
  return res;
}
