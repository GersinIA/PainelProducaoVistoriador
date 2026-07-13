import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Em dev (`npm run dev`) não há Netlify Function, e o endpoint gviz do Google
// não manda CORS. Então o front fala com `/gsheet/...` e o Vite faz proxy pro
// docs.google.com server-side. Em produção, quem lê é a Netlify Function.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/gsheet": {
        target: "https://docs.google.com",
        changeOrigin: true,
        secure: true,
        rewrite: (p) => p.replace(/^\/gsheet/, ""),
      },
    },
  },
});
