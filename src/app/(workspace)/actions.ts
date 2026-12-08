"use server";

import { redirect } from "next/navigation";
import { createRequestDb } from "@/lib/supabase/server";
import { signOut } from "@/server/sign-in";

export async function signOutAction() {
  await signOut(await createRequestDb());
  redirect("/sign-in");
}
