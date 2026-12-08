import { markImage } from "./icons/mark";

// The home-screen icon on iPhone and iPad. iOS rounds the corners itself, so the colour fills
// the square. Next links it from every page.
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return markImage(size.width, "full");
}
