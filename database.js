// NOTE:intergating with supabase
import { createClient } from "npm:@supabase/supabase-js@2";

const supabaseUrl = Deno.env.get("cwMediaMindBot_SUPABASE_URL");
const supabaseAnonKey = Deno.env.get("cwMediaMindBot_SUPABASE_ANON_KEY");
const tableName = Deno.env.get("cwMediaMindBot_sessionTableName");

if (!Boolean(supabaseUrl) || !Boolean(supabaseAnonKey)) {
  console.error("Supabase API key was not found");
  return;
}

const supabase = createClient(supabaseUrl, supabaseAnonKey);

export async function getPersistentState(chatId) {
  const { data } = await supabase
    .from(tableName)
    .select("state")
    .eq("chat_id", chatId)
    .single();

  return data?.state || null;
}

export async function savePersistentState(chatId, state) {
  await supabase
    .from(tableName)
    .upsert({ chat_id: chatId, state: state, updated_at: new Date() });
}
