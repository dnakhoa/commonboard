// Which season Home's garden is in. It follows the workspace's time zone, the only thing the app
// knows about where a workspace is: south of the equator the seasons are the other way round.

export type Season = "spring" | "summer" | "autumn" | "winter";

/** The north's season for each month, January first. The south's is the one six months on. */
const NORTH: Season[] = [
  "winter", "winter", "spring", "spring", "spring", "summer",
  "summer", "summer", "autumn", "autumn", "autumn", "winter",
];

/**
 * Zones south of the equator whose clocks don't give them away (isSouth asks the clocks first).
 * Either they never change their clocks and do have four seasons, or, in Antarctica, they keep the
 * clock of a northern country. A zone in the tropics that has no four seasons (Singapore, Lima,
 * Suva) is left out on purpose: those follow the north.
 */
const SOUTH = [
  /^Antarctica\//,
  /^Australia\//,
  /^Africa\/(Johannesburg|Maseru|Mbabane|Maputo|Gaborone|Harare|Windhoek)$/,
  /^America\/(Argentina\/.+|Buenos_Aires|Catamarca|Cordoba|Jujuy|Mendoza|Rosario)$/,
  /^America\/(Montevideo|Asuncion|Sao_Paulo|Punta_Arenas|Coyhaique)$/,
  /^Atlantic\/(Stanley|South_Georgia)$/,
];

/** The zone's offset from UTC at an instant, in minutes. */
function offsetAt(instant: Date, timeZone: string): number {
  const name = new Intl.DateTimeFormat("en-GB", { timeZone, timeZoneName: "longOffset" })
    .formatToParts(instant)
    .find((part) => part.type === "timeZoneName")?.value;
  const [, sign, hours, minutes] = name?.match(/([+-])(\d{2}):(\d{2})/) ?? [];
  return hours ? (sign === "-" ? -1 : 1) * (Number(hours) * 60 + Number(minutes)) : 0;
}

/**
 * Whether a time zone is south of the equator. A place puts its clocks forward for its summer, so
 * clocks that are further ahead in January than in July say "south" by themselves, for Auckland,
 * Sydney or Santiago and for any zone still to be named. The list above is for the rest. The year
 * asked is the day's own, since places do stop and start changing their clocks.
 */
export function isSouth(day: string, timeZone: string): boolean {
  if (SOUTH.some((zones) => zones.test(timeZone))) return true;
  const year = Number(day.slice(0, 4));
  return offsetAt(new Date(Date.UTC(year, 0, 1)), timeZone) > offsetAt(new Date(Date.UTC(year, 6, 1)), timeZone);
}

/**
 * The season on `day` ("YYYY-MM-DD", the workspace's own day) where the workspace is. Seasons turn
 * with the month: in Auckland summer is December to February.
 */
export function seasonOn(day: string, timeZone: string): Season {
  const month = Number(day.slice(5, 7)) - 1;
  return NORTH[(month + (isSouth(day, timeZone) ? 6 : 0)) % 12];
}
