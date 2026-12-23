// Isi dua nilai ini dari Supabase Dashboard > Project Settings > API.
// SUPABASE_ANON_KEY (kunci "anon"/"publishable") memang aman berada di browser
// karena akses data dikunci oleh Row Level Security. JANGAN pernah memasukkan
// kunci "service_role" di sini.
export const SUPABASE_URL = 'https://wiyrtdokorahskjldlwo.supabase.co';       // contoh: https://abcdxyz.supabase.co
export const SUPABASE_ANON_KEY = 'sb_publishable_BDg7vFlw_GrwE9_hXjaCPw_1INoAxPF';

export const isConfigured = () =>
  /^https:\/\/.+\.supabase\.(co|in)/.test(SUPABASE_URL) && SUPABASE_ANON_KEY.length > 30 && !SUPABASE_ANON_KEY.startsWith('GANTI');
