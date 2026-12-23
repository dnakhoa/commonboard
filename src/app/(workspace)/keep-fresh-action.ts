"use server";

import { refresh } from "next/cache";

/** Reads the page being looked at again. It changes nothing; the page checks who is asking, as always. */
export async function readAgainAction() {
  refresh();
}
