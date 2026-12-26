// The letters in Home's letterbox: what somebody did that this person would want to hear about,
// said in a few words.

import { addDays, shortDay, todayIn } from "@/lib/calendar/calendar";
import type { NotificationKind } from "@/server/notifications";

const DID: Record<NotificationKind, string> = {
  assigned: "gave you a card",
  mentioned: "mentioned you",
  replied: "answered you",
  commented: "wrote on your card",
  due: "is due today",
  overdue: "is overdue",
  plan: "was left unfinished",
};

export function letterText(kind: NotificationKind): string {
  return DID[kind];
}

/** "09:20" today, "Yesterday", or "Tue 22 Dec", in `timeZone`. */
export function letterWhen(at: string, now: Date, timeZone: string): string {
  const day = todayIn(new Date(at), timeZone);
  const today = todayIn(now, timeZone);
  if (day === today) {
    return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone }).format(new Date(at));
  }
  return day === addDays(today, -1) ? "Yesterday" : shortDay(day);
}
