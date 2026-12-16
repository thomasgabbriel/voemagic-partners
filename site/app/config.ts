// Somente valores públicos. Nunca use uma chave secret ou service_role no frontend.
export const url =
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  "https://yyptwyvlpusjmuhghzeh.supabase.co";
export const key =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  "sb_publishable_aZzeXd0kqROC27LsqFREww_QMUDIsAI";
