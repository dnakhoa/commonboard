import { PixelIcon, type PixelIconName } from "@/components/pixel-art/pixel-icon";

/** The emoji the app has its own drawing of. The board keeps the emoji; this is how it is shown. */
const DRAWN: Record<string, PixelIconName> = {
  "📚": "books",
  "✅": "tick",
  "🧭": "compass",
  "🗂": "folder",
  "🎓": "mortarboard",
  "💼": "briefcase",
  "🏠": "house",
  "✈": "paper-plane",
  "💡": "bulb",
  "🎯": "target",
  "🛠": "hammer",
  "🌱": "sprout",
  "🪪": "name-badge",
  "🔑": "key",
  "🪙": "coins",
  "📦": "box",
  "✉": "letter",
  "🍵": "tea",
  "🌸": "blossom",
  "⛩": "gate",
  "🪴": "pot",
};

/**
 * A board's icon: a pixel picture 16 px wide (32 with `scale` 2) for the emoji the app has drawn, and
 * the emoji itself for any other. It is decoration: the board's name always sits beside it.
 */
export function BoardMark({ icon, scale = 1 }: { icon: string; scale?: 1 | 2 }) {
  // Some emoji carry an invisible mark that asks for the coloured kind; it isn't part of which one.
  const drawn = DRAWN[icon.replace("\uFE0F", "")];
  if (drawn) return <PixelIcon name={drawn} scale={scale} />;
  return (
    <span aria-hidden="true" className={`flex-none text-center leading-none ${scale === 2 ? "text-[26px]" : "text-[15px]"}`}>
      {icon}
    </span>
  );
}
