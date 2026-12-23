const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Whether `text` could be the id of a card, a file or the like. The database throws on one that couldn't. */
export function isUuid(text: string): boolean {
  return UUID.test(text);
}
