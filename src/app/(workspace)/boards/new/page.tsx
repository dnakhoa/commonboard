import type { Metadata } from "next";
import { NewBoardForm } from "./new-board-form";

export const metadata: Metadata = { title: "New board · CommonBoard" };

export default function NewBoardPage() {
  return (
    <div className="flex w-full max-w-[480px] flex-col gap-5">
      <h1 className="text-[26px] leading-[34px] font-bold tracking-[-0.02em]">New board</h1>
      <section className="rounded-xl border border-line bg-white p-6 shadow-[0_1px_2px_rgba(4,16,45,0.06)]">
        <NewBoardForm />
      </section>
    </div>
  );
}
