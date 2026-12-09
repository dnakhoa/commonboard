// Microsoft's Fluent Emoji 3D images (MIT; the notice is in THIRD-PARTY-NOTICES.md), served as
// static files from public/fluent. Show them with <FluentEmoji> from @/components/fluent-emoji.

export const FLUENT_EMOJI = [
  "books",
  "card_file_box",
  "crescent_moon",
  "house",
  "neutral_face",
  "party_popper",
  "persevering_face",
  "relieved_face",
  "seedling",
  "sleeping_face",
  "slightly_smiling_face",
  "spiral_calendar",
  "sun",
  "teacup_without_handle",
] as const;

export type FluentEmojiName = (typeof FLUENT_EMOJI)[number];

/** Where the image for `name` is served. */
export function fluentEmojiSrc(name: FluentEmojiName): string {
  return `/fluent/${name}_3d.png`;
}
