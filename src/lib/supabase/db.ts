import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

/**
 * A Supabase client acting as one person (or as nobody, when signed out). Every service
 * function takes one, so the database's row-level security decides what it may read and write.
 */
export type Db = SupabaseClient<Database>;
