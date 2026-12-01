
import { createClient } from '@supabase/supabase-js';

export const TCP_TEST_URL = 'https://vzyebkipetojowilwcyj.supabase.co';
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export const configured = Boolean(
  url === TCP_TEST_URL &&
  typeof key === 'string' && /^sb_publishable_[A-Za-z0-9_-]+$/.test(key)
);

export const supabase = configured
  ? createClient(TCP_TEST_URL, key)
  : null;
