import { createClient, SupabaseClient } from '@supabase/supabase-js'

const getEnv = (key: string, fallback: string): string => {
  if (typeof import.meta !== 'undefined' && (import.meta as any).env && (import.meta as any).env[key]) {
    return (import.meta as any).env[key]
  }
  if (typeof process !== 'undefined' && process.env && process.env[key]) {
    return process.env[key]!
  }
  return fallback
}

const supabaseUrl = getEnv('VITE_SUPABASE_URL', 'https://ilubuplvenvebygvpyep.supabase.co')
const supabaseAnonKey = getEnv('VITE_SUPABASE_ANON_KEY', 'sb_publishable_5xCOUsBnN4s_pEkORxt-wg_w3dOlJvs')

export const supabase: SupabaseClient = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
  realtime: {
    params: {
      eventsPerSecond: 20,
    },
  },
})

export const isSupabaseConfigured = (): boolean => {
  return Boolean(supabaseUrl && supabaseAnonKey && !supabaseAnonKey.includes('your-supabase'))
}
