import { supabase } from "../lib/supabaseClient";

// Kept with the account of the user, who is the only one to read them.
export async function saveCities(cities) {
  const { error } = await supabase.auth.updateUser({ data: { cities } });

  if (error) {
    throw error;
  }
}
