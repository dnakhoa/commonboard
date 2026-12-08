import { markImage } from "../mark";

// The 512px icon for systems that cut the icon to their own shape (Android's adaptive icons).
export function GET() {
  return markImage(512, "maskable");
}
