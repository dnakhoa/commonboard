import type { Metadata } from "next";
import { NewBoardForm } from "./new-board-form";

export const metadata: Metadata = { title: "New board · CommonBoard" };

export default function NewBoardPage() {
  return (
    <div className="flex w-full max-w-[880px] flex-col gap-6 px-4 pt-5 pb-10 md:px-12 md:pt-10">
      <div className="flex flex-col gap-2">
        <h1 className="text-[24px] leading-[30px] font-semibold tracking-[-0.02em] md:text-[28px] md:leading-[34px]">
          New board
        </h1>
        <p className="text-[15px] leading-6 text-ink-muted">
          Pick a starting point. You can rename the columns, add your own and change everything later.
        </p>
      </div>
      <NewBoardForm />
    </div>
  );
}
