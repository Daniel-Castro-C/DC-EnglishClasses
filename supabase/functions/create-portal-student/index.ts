import { createClient } from 'npm:@supabase/supabase-js@2.49.8';
import { handleCreateStudent } from './handler.mjs';

const url=Deno.env.get('SUPABASE_URL');
const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
if (!url || !key) throw new Error('Missing server configuration');
const service=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
Deno.serve(req=>handleCreateStudent(req,service));
