import {createClient, type SupabaseClient} from '@supabase/supabase-js';

const fallbackUrl = 'https://niaglpgjxvptwhltrqsi.supabase.co';
const fallbackAnonKey = 'sb_publishable_NH8a27xTMugij3aFl5Gvzg_C02lJs-E';

const rawUrl = String(import.meta.env.VITE_SUPABASE_URL || fallbackUrl).trim();
const rawAnonKey = String(import.meta.env.VITE_SUPABASE_ANON_KEY || fallbackAnonKey).trim();

function isValidSupabaseUrl(value: string): boolean {
  if (!value) {
    return false;
  }
  try {
    const parsed = new URL(value);
    if (parsed.protocol === 'https:') {
      return true;
    }
    // HTTP autorisé uniquement pour les tests locaux.
    return (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    );
  } catch {
    return false;
  }
}

export const isSupabaseConfigured =
  isValidSupabaseUrl(rawUrl) && rawAnonKey.length > 10;

/**
 * Client Supabase public (clé anon uniquement).
 * Reste `null` tant que VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY
 * ne sont pas renseignés dans `.env`, afin de ne jamais bloquer l'app.
 */
export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(rawUrl, rawAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
      },
    })
  : null;

/**
 * Vérification légère que le serveur Supabase répond.
 * Utile pour le diagnostic et le test de la Phase 1.
 */
export async function checkSupabaseConnection(): Promise<{
  ok: boolean;
  reason?: string;
}> {
  if (!supabase) {
    return {
      ok: false,
      reason: 'Variables VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY manquantes.',
    };
  }

  try {
    const {error} = await supabase
      .from('app_settings')
      .select('key, value_int')
      .limit(1);

    if (error) {
      return {ok: false, reason: error.message};
    }

    return {ok: true};
  } catch (err) {
    return {
      ok: false,
      reason: err instanceof Error ? err.message : 'Erreur réseau Supabase.',
    };
  }
}
