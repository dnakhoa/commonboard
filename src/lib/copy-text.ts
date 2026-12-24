import { toast } from "sonner";

/** Copies text to paste in a message or an email, and says whether it worked. */
export async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    toast("Copied. Paste it in a message or an email.");
  } catch {
    toast.error("Couldn't copy it. Try again.");
  }
}
