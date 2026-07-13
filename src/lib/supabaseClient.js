import { createClient } from "@supabase/supabase-js";

// Mesmo projeto/anon key do Painel de Qualidade. Schema `starcheck`.
const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const hasSupabaseConfig = Boolean(url && anonKey);

export const supabase = hasSupabaseConfig
  ? createClient(url, anonKey, { db: { schema: "starcheck" } })
  : null;
