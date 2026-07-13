// Login com lista fixa de usuários. Credenciais ficam no env PAINEL_USERS
// (JSON: {"gerson":"senha","wendel":"senha"}), nunca no bundle do browser.

const json = (body, status = 200) => ({
  statusCode: status,
  headers: { "content-type": "application/json; charset=utf-8" },
  body: JSON.stringify(body),
});

export async function handler(event) {
  if (event.httpMethod !== "POST")
    return json({ ok: false, error: "Método não permitido" }, 405);

  let body;
  try {
    body = JSON.parse(event.body || "{}");
  } catch {
    return json({ ok: false, error: "Payload inválido" }, 400);
  }

  const user = String(body.user || "").trim().toLowerCase();
  const senha = String(body.senha || "");

  let users = {};
  try {
    users = JSON.parse(process.env.PAINEL_USERS || "{}");
  } catch {
    return json({ ok: false, error: "Config de login inválida" }, 500);
  }
  if (!Object.keys(users).length)
    return json(
      { ok: false, error: "Login não configurado (defina PAINEL_USERS)" },
      500
    );

  if (users[user] && users[user] === senha) {
    const resp = { ok: true, user };
    // só o admin recebe o token que autoriza editar a tabela de dias úteis
    if (ADMINS.includes(user)) resp.writeToken = process.env.ADMIN_WRITE_TOKEN || "";
    return json(resp);
  }
  return json({ ok: false, error: "Usuário ou senha inválidos" }, 401);
}

const ADMINS = ["gerson.brave"];
