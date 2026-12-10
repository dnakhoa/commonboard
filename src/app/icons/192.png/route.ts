import { markImage } from "../mark";

// The 192px app icon the manifest lists. The path ends in .png, so the sign-in check in the proxy
// lets a signed-out browser fetch it.
export function GET() {
  return markImage(192, "rounded");
}
