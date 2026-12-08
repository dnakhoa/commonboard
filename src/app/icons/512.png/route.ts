import { markImage } from "../mark";

// The 512px app icon the manifest lists, also used for the install splash screen.
export function GET() {
  return markImage(512, "rounded");
}
