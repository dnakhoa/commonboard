import type { Metadata } from "next";
import { NewBoard } from "./new-board";

export const metadata: Metadata = { title: "New board · CommonBoard" };

export default function NewBoardPage() {
  return <NewBoard />;
}
