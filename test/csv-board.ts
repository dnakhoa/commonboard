import type { CsvBoard, CsvCard } from "@/lib/csv/board-csv";

/** A board with a field of every kind, for the tests of spreadsheets. */
export const board: CsvBoard = {
  columns: [
    { id: "todo", name: "To do", type: "todo" },
    { id: "done", name: "Done", type: "done" },
  ],
  labels: [
    { id: "urgent", name: "Urgent", colour: "peach" },
    { id: "food", name: "Food, drink", colour: "mint" },
  ],
  fields: [
    { id: "f-text", name: "Room", type: "text", options: [] },
    { id: "f-number", name: "Budget", type: "number", options: [] },
    { id: "f-date", name: "Booked", type: "date", options: [] },
    { id: "f-choice", name: "Size", type: "choice", options: [{ id: "small", name: "Small", colour: "mint" }] },
    { id: "f-person", name: "Helper", type: "person", options: [] },
    { id: "f-link", name: "Page", type: "link", options: [] },
    { id: "f-tick", name: "Paid", type: "checkbox", options: [] },
  ],
  people: [
    { id: "mai", name: "Mai", email: "mai@example.com" },
    { id: "minh", name: null, email: "minh@example.com" },
  ],
};

/** A card with everything on it. */
export const full: CsvCard = {
  number: 7,
  title: "Book the hall, early",
  columnId: "done",
  notes: "=SUM(A1)\nsecond line",
  assigneeId: "mai",
  startOn: "2026-12-01",
  dueOn: "2026-12-24",
  finishedOn: "2026-12-20",
  labelIds: ["urgent", "food"],
  checklist: [
    { text: "Call them", done: true },
    { text: "Pay", done: false },
  ],
  fields: {
    "f-text": "A1",
    "f-number": -12.5,
    "f-date": "2026-12-02",
    "f-choice": "small",
    "f-person": "minh",
    "f-link": "https://example.com/hall",
    "f-tick": true,
  },
};
