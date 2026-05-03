import { createClient } from "@/lib/supabase/server";
import { getAuthContext, type AuthContext } from "./auth";

/** Server Components, Route Handlers, and Server Actions — uses cookie session. */
export async function getServerAuthContext(): Promise<AuthContext | null> {
  const supabase = await createClient();
  return getAuthContext(supabase);
}
