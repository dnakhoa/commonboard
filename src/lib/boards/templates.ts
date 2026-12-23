// Starting points for a new board: each is a set of typed columns, named for what it tracks, and for
// some of them fields and the first cards. They only seed the board; all of it can be changed.

import type { ColumnType } from "./column-types";
import type { FieldType } from "./fields";

export type BoardTemplate = {
  id: string;
  name: string;
  icon: string;
  blurb: string;
  columns: { name: string; type: ColumnType }[];
  fields?: { name: string; type: FieldType; options?: string[] }[];
  /** The cards it starts with. `column` counts from 0, and is the first to-do when left out. */
  cards?: { title: string; column?: number; checklist?: { text: string; done: boolean }[]; fields?: Record<string, string> }[];
};

const steps = (...texts: string[]) => texts.map((text) => ({ text, done: false }));

export const BOARD_TEMPLATES: BoardTemplate[] = [
  {
    id: "reading",
    name: "Reading list",
    icon: "📚",
    blurb: "Papers, books and articles: what to read, what you're reading, and notes still to write.",
    columns: [
      { name: "To read", type: "todo" },
      { name: "Reading", type: "doing" },
      { name: "Notes to write", type: "waiting" },
      { name: "Done", type: "done" },
    ],
  },
  {
    id: "todos",
    name: "Personal to-dos",
    icon: "✅",
    blurb: "Errands, admin and the things you keep meaning to get round to.",
    columns: [
      { name: "To do", type: "todo" },
      { name: "Doing", type: "doing" },
      { name: "Waiting on someone", type: "waiting" },
      { name: "Done", type: "done" },
    ],
  },
  {
    id: "project",
    name: "A project",
    icon: "🧭",
    blurb: "A goal with steps: a thesis chapter, a trip, a move, a side project.",
    columns: [
      { name: "Ideas", type: "set_aside" },
      { name: "To do", type: "todo" },
      { name: "Doing", type: "doing" },
      { name: "Done", type: "done" },
    ],
  },
  {
    id: "team",
    name: "The usual five",
    icon: "🗂️",
    blurb: "To do, doing, waiting, done and not doing. Good for ongoing work.",
    columns: [
      { name: "To do", type: "todo" },
      { name: "Doing", type: "doing" },
      { name: "Waiting", type: "waiting" },
      { name: "Done", type: "done" },
      { name: "Not doing", type: "set_aside" },
    ],
  },
  {
    id: "hiring",
    name: "Hiring",
    icon: "🪪",
    blurb: "Everyone who applied, one card each, from first read to an answer.",
    columns: [
      { name: "To read", type: "todo" },
      { name: "Interviewing", type: "doing" },
      { name: "Waiting on references", type: "waiting" },
      { name: "Decided", type: "done" },
      { name: "Not this time", type: "set_aside" },
    ],
    fields: [
      { name: "Role", type: "text" },
      { name: "Interview", type: "date" },
      { name: "Reply sent", type: "checkbox" },
    ],
  },
  {
    id: "starter",
    name: "Someone new starts",
    icon: "🔑",
    blurb: "Their desk, their access and their first week, ready before they walk in.",
    columns: [
      { name: "Before day one", type: "todo" },
      { name: "Doing", type: "doing" },
      { name: "Waiting on someone", type: "waiting" },
      { name: "Done", type: "done" },
    ],
    fields: [
      { name: "Kind", type: "choice", options: ["Desk", "Access", "People", "Paperwork"] },
      { name: "Who helps", type: "person" },
    ],
    cards: [
      { title: "Send the contract and get it back", fields: { 0: "Paperwork" } },
      { title: "Order a laptop and phone", fields: { 0: "Desk" } },
      {
        title: "Set up their accounts",
        checklist: steps("Email", "Calendar", "Shared files", "The boards they'll work on"),
        fields: { 0: "Access" },
      },
      { title: "Get a desk and a door key ready", fields: { 0: "Desk" } },
      { title: "Plan the first week", checklist: steps("Welcome", "Lunch with the team", "A first task"), fields: { 0: "People" } },
      { title: "Ask how it's going after a month", fields: { 0: "People" } },
    ],
  },
  {
    id: "payroll",
    name: "Payroll month",
    icon: "🪙",
    blurb: "The same steps every month, with the days that can't slip.",
    columns: [
      { name: "To do", type: "todo" },
      { name: "Doing", type: "doing" },
      { name: "With finance", type: "waiting" },
      { name: "Paid", type: "done" },
    ],
    fields: [
      { name: "Pay day", type: "date" },
      { name: "Total", type: "number" },
    ],
    cards: [
      { title: "Collect timesheets and leave" },
      { title: "Check who joined, left or changed pay" },
      { title: "Work out pay and deductions" },
      { title: "Get the total approved" },
      { title: "Pay everyone and send payslips" },
      { title: "File and pay the tax" },
    ],
  },
];

/** Icons offered when making a board. Each is drawn as a pixel picture (components/board-mark.tsx). */
export const BOARD_ICONS = [
  "📚", "✅", "🧭", "🗂️", "🎓", "💼", "🏠", "✈️", "💡", "🎯", "🛠️", "🌱",
  "🪪", "🔑", "🪙", "📦", "✉️", "🍵", "🌸", "⛩️", "🪴",
];

/** What a screen reader says for each of BOARD_ICONS, in the same order. */
export const BOARD_ICON_NAMES = [
  "Books",
  "Tick",
  "Compass",
  "Folders",
  "Graduation cap",
  "Briefcase",
  "House",
  "Plane",
  "Light bulb",
  "Target",
  "Tools",
  "Seedling",
  "Name badge",
  "Key",
  "Coins",
  "Box",
  "Letter",
  "Cup of tea",
  "Blossom",
  "Garden gate",
  "Plant in a pot",
];

export function boardTemplate(id: string): BoardTemplate | undefined {
  return BOARD_TEMPLATES.find((template) => template.id === id);
}
