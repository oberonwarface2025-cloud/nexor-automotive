import { createClient } from "@supabase/supabase-js";
import type { Database } from "./types";

const supabaseUrl = import.meta.env.VITE_PAYMENT_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_PAYMENT_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  throw new Error("Configuração do Supabase de pagamentos ausente. Verifique VITE_PAYMENT_SUPABASE_URL e VITE_PAYMENT_SUPABASE_PUBLISHABLE_KEY.");
}

export const paymentSupabase = createClient<Database>(supabaseUrl, supabaseKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});
