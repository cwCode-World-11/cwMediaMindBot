// NOTE:intergating with supabase
import { createClient } from "npm:@supabase/supabase-js@2";

const supabaseUrl = Deno.env.get("cwMediaMindBot_SUPABASE_URL");
const supabaseAnonKey = Deno.env.get("cwMediaMindBot_SUPABASE_ANON_KEY");
const tableName = Deno.env.get("cwMediaMindBot_sessionTableName");

if (!Boolean(supabaseUrl) || !Boolean(supabaseAnonKey)) {
  console.error("Supabase API key was not found");
}

const supabase = createClient(supabaseUrl, supabaseAnonKey);

export async function getPersistentState(chatId) {
  const { data, error } = await supabase
    .from(tableName)
    .select("state")
    .eq("chat_id", chatId)
    .maybeSingle(); //NOTE:if value exist return that,else null

  if (error) {
    console.error("error:", error);
  }

  return (
    data?.state || {
      msgToDelete: [],
      msgToDeleteSpecific: "",
      search: { country: "in" },
      mode: "", //basic,extra,full,custom
      selectedMovieId: "",
      result: [],
      movieDetails: {},
      currentQn: 0,
    }
  );
}

export async function savePersistentState(chatId, state) {
  const { error } = await supabase
    .from(tableName)
    .upsert(
      { chat_id: chatId, state: state, updated_at: new Date() },
      { onConflict: "chat_id" }
    );

  if (error) {
    console.error("error:", error);
    return;
  }
}
