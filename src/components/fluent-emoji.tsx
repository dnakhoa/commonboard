import Image from "next/image";
import { type FluentEmojiName, fluentEmojiSrc } from "@/lib/fluent-emoji";

/**
 * A Fluent Emoji 3D image at `size` pixels square. It is decoration: a text label always sits
 * beside it, so its alt text is empty unless `label` says otherwise.
 */
export function FluentEmoji({
  name,
  size,
  label = "",
  className,
}: {
  name: FluentEmojiName;
  size: number;
  label?: string;
  className?: string;
}) {
  return (
    <Image
      src={fluentEmojiSrc(name)}
      width={size}
      height={size}
      alt={label}
      unoptimized
      className={`block flex-none ${className ?? ""}`}
    />
  );
}
