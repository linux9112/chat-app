import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 'https://mmqasxigasllxcwjwdpj.supabase.co'
const supabaseKey = 'sb_publishable_hfy99kEwkp4YomT9uNf_fQ_2B1k9agn'

export const supabase = createClient(supabaseUrl, supabaseKey)
