"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ROW = "flex h-10 items-center gap-[10px] rounded-lg px-[10px] text-[13px]";

/** The sidebar's board links, with the open board marked, then New board. */
export function SidebarBoards({ boards }: { boards: { name: string; href: string }[] }) {
  const pathname = usePathname();

  return (
    <>
      {boards.length === 0 && (
        <p className="px-[10px] pb-1 text-[13px] text-sidebar-muted">No boards yet.</p>
      )}
      {boards.map((board) => {
        const current = pathname === board.href;
        return (
          <Link
            key={board.href}
            href={board.href}
            aria-current={current ? "page" : undefined}
            className={
              current
                ? `${ROW} bg-white/10 font-bold text-white`
                : `${ROW} font-semibold text-sidebar-text hover:bg-white/8`
            }
          >
            <span aria-hidden="true" className="size-[10px] flex-none rounded-[3px] bg-[#8B95F5]" />
            <span className="truncate">{board.name}</span>
          </Link>
        );
      })}
      <Link
        href="/boards/new"
        aria-current={pathname === "/boards/new" ? "page" : undefined}
        className={`${ROW} font-semibold text-sidebar-muted hover:bg-white/8 aria-[current=page]:bg-white/10 aria-[current=page]:text-white`}
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          aria-hidden="true"
        >
          <path d="M12 5v14M5 12h14" />
        </svg>
        New board
      </Link>
    </>
  );
}
