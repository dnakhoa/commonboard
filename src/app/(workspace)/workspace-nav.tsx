"use client";

import { Menu } from "@base-ui/react/menu";
import { CalendarDays, Home, LayoutGrid, List, MoreHorizontal, Plus, Search } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import { BoardMark } from "@/components/board-mark";
import { BottomSheet } from "@/components/bottom-sheet";
import { FocusPill, FocusWidget } from "@/components/focus/focus-timer";
import { LogoMark } from "@/components/logo-mark";
import { MENU_ITEM, MENU_LABEL, MENU_POPUP } from "@/components/ui/styles";
import { Face } from "@/components/face";
import { BOARD_COLOUR_CLASSES, type BoardColour } from "@/lib/boards/colours";
import type { Person } from "@/lib/people/person";
import { useSearchKey } from "@/lib/search/search-key";
import type { ThemeChoice } from "@/lib/theme/theme";
import { THEME_LABELS, useTheme } from "@/lib/theme/use-theme";
import type { AddTarget } from "@/server/work";
import { signOutAction } from "./actions";
import { HomeQuickAdd } from "./home-quick-add";
import { SearchDialog } from "./search-dialog";
import { Shortcuts } from "./shortcuts";

export type NavBoard = {
  name: string;
  href: string;
  icon: string | null;
  colour: BoardColour;
  open: number;
  /** The other people on the board, when it's shared. */
  others: { id: string; label: string }[];
};

// A sidebar row, standing on the sky: its colours follow the sky (see the on-sky tokens).
const ROW =
  "flex h-11 items-center gap-[10px] rounded-xl px-[10px] pointer-fine:h-10 text-[14px] font-medium text-on-sky-soft hover:bg-sky-row-hover aria-[current=page]:bg-sky-row-current aria-[current=page]:text-on-sky aria-[current=page]:shadow-sky-row-current";

/**
 * Finding your way around. On a wide screen a sidebar on the sky (search, Home, Calendar, List,
 * your boards, the focus timer and you). On a phone a top bar in a band of sky (the page's name,
 * search, and your avatar, which opens You), and a tab bar at the bottom: Home, Calendar, + (a
 * sheet to add a card), List and Boards. The focus timer is a pill above the tab bar.
 */
export function WorkspaceNav({ boards, person, targets }: { boards: NavBoard[]; person: Person; targets: AddTarget[] }) {
  const pathname = usePathname();
  const [searching, setSearching] = useState(false);
  const searchKey = useSearchKey();
  const current = boards.find((board) => board.href === pathname);
  const phoneTitle = current ? current.name : pathname === "/" ? "Today" : pathname === "/boards" ? "Boards" : pathname === "/calendar" ? "Calendar" : pathname === "/list" ? "List" : pathname === "/you" ? "You" : pathname === "/share" ? "Add to CommonBoard" : "CommonBoard";

  return (
    <>
      <SearchDialog open={searching} onOpenChange={setSearching} />
      <Shortcuts onSearch={() => setSearching(true)} />
      <FocusPill />

      {/* Wide screens: the sidebar, on the sky. */}
      <nav
        aria-label="Workspace"
        className="steps-aside sticky top-0 hidden h-screen w-[248px] shrink-0 flex-col gap-[18px] px-3 py-[18px] md:flex"
      >
        <Link href="/" className="flex items-center gap-[10px] rounded-lg px-2 py-[2px]">
          <LogoMark />
          <span className="font-display text-[16px] font-semibold tracking-[-0.02em] text-on-sky">CommonBoard</span>
        </Link>

        <button
          type="button"
          onClick={() => setSearching(true)}
          className="flex h-11 items-center gap-2 rounded-[14px] border border-sky-field-line pointer-fine:h-10 bg-sky-field px-3 text-left text-[13px] text-on-sky-faint"
        >
          <Search size={16} strokeWidth={2} aria-hidden="true" />
          <span className="flex-1">Search</span>
          <kbd className="rounded-md bg-sky-field px-[6px] font-sans text-[11px] leading-5 font-semibold">{searchKey}</kbd>
        </button>

        <div className="flex flex-col gap-[2px]">
          <Link href="/" aria-current={pathname === "/" ? "page" : undefined} className={ROW}>
            <Home size={18} strokeWidth={1.8} aria-hidden="true" />
            Home
          </Link>
          <Link href="/calendar" aria-current={pathname === "/calendar" ? "page" : undefined} className={ROW}>
            <CalendarDays size={18} strokeWidth={1.8} aria-hidden="true" />
            Calendar
          </Link>
          <Link href="/list" aria-current={pathname === "/list" ? "page" : undefined} className={ROW}>
            <List size={18} strokeWidth={1.8} aria-hidden="true" />
            List
          </Link>
        </div>

        <div className="flex min-h-0 flex-col gap-[2px] overflow-y-auto">
          <span className="px-[10px] pb-[6px] text-[12px] font-semibold text-on-sky-faint">Boards</span>
          {boards.length === 0 && <p className="px-[10px] py-1 text-[13px] text-on-sky-faint">No boards yet</p>}
          {boards.map((board) => (
            <Link
              key={board.href}
              href={board.href}
              aria-current={board.href === pathname ? "page" : undefined}
              className={ROW}
            >
              <BoardIcon icon={board.icon} colour={board.colour} />
              <span className="min-w-0 flex-1 truncate">{board.name}</span>
              {board.others.length > 0 && (
                <span className="flex flex-none items-center pl-1" aria-label={`Shared with ${board.others.map((one) => one.label).join(", ")}`}>
                  {board.others.slice(0, 2).map((one) => (
                    <span key={one.id} className="-ml-1">
                      <Face id={one.id} label={one.label} size={18} />
                    </span>
                  ))}
                </span>
              )}
              {board.open > 0 && (
                <span className="text-[12px] font-semibold text-on-sky-faint tabular-nums" aria-label={`${board.open} open`}>
                  {board.open}
                </span>
              )}
            </Link>
          ))}
          <Link
            href="/boards/new"
            aria-current={pathname === "/boards/new" ? "page" : undefined}
            className={`${ROW} font-normal`}
          >
            <Plus size={18} aria-hidden="true" />
            New board
          </Link>
        </div>

        <div className="mt-auto flex flex-col gap-[10px]">
          <FocusWidget />
          <AccountMenu person={person} />
        </div>
      </nav>

      {/* Phones: the top bar, in a band of sky that blurs the page scrolling under it. */}
      <header className="steps-aside sticky top-0 z-30 flex h-14 items-center gap-[6px] bg-sky-band pr-1 pl-4 text-on-sky backdrop-blur-xl md:hidden">
        {current ? (
          <BoardIcon icon={current.icon} colour={current.colour} />
        ) : (
          <LogoMark size={24} />
        )}
        <span className="ml-1 min-w-0 flex-1 truncate font-display text-[18px] font-semibold tracking-[-0.02em]">{phoneTitle}</span>
        <button
          type="button"
          onClick={() => setSearching(true)}
          aria-label="Search"
          className="flex size-11 items-center justify-center rounded-[12px] text-on-sky-soft hover:bg-sky-row-hover"
        >
          <Search size={20} aria-hidden="true" />
        </button>
        <Link
          href="/you"
          aria-label="You"
          aria-current={pathname === "/you" ? "page" : undefined}
          className="flex size-11 items-center justify-center rounded-full"
        >
          <Avatar person={person} className="size-8 text-[13px]" />
        </Link>
      </header>

      {/* Phones: the tab bar, with + in the middle. */}
      <nav
        aria-label="Main"
        className="steps-aside fixed inset-x-0 bottom-0 z-30 grid h-16 grid-cols-5 border-t border-line-soft bg-tab-bar pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
      >
        <TabLink href="/" label="Home" current={pathname === "/"}>
          <Home size={22} strokeWidth={2} aria-hidden="true" />
        </TabLink>
        <TabLink href="/calendar" label="Calendar" current={pathname === "/calendar"}>
          <CalendarDays size={22} strokeWidth={2} aria-hidden="true" />
        </TabLink>
        <QuickAddTab targets={targets} />
        <TabLink href="/list" label="List" current={pathname === "/list"}>
          <List size={22} strokeWidth={2} aria-hidden="true" />
        </TabLink>
        <TabLink href="/boards" label="Boards" current={pathname === "/boards" || pathname.startsWith("/b/")}>
          <LayoutGrid size={22} strokeWidth={2} aria-hidden="true" />
        </TabLink>
      </nav>
    </>
  );
}

function TabLink({
  href,
  label,
  current,
  children,
}: {
  href: string;
  label: string;
  current: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={current ? "page" : undefined}
      className="flex flex-col items-center justify-center gap-[3px] text-[11px] font-semibold text-ink-faint aria-[current=page]:text-ink"
    >
      {children}
      {label}
    </Link>
  );
}

/**
 * The tab bar's round +: today's quick add, in a sheet over the page. With no board yet there is
 * nowhere to add to, so it starts a board instead.
 */
function QuickAddTab({ targets }: { targets: AddTarget[] }) {
  const [open, setOpen] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const plus = (
    <span className="flex size-[52px] items-center justify-center rounded-full bg-accent text-on-accent shadow-tab-plus">
      <Plus size={24} strokeWidth={2.4} aria-hidden="true" />
    </span>
  );

  if (targets.length === 0) {
    return (
      <Link href="/boards/new" aria-label="New board" className="-mt-1 flex items-start justify-center pt-[2px]">
        {plus}
      </Link>
    );
  }
  return (
    <>
      <button type="button" aria-label="Add a card" onClick={() => setOpen(true)} className="-mt-1 flex items-start justify-center pt-[2px]">
        {plus}
      </button>
      <BottomSheet open={open} onOpenChange={setOpen} title="Add a card" initialFocus={field}>
        <HomeQuickAdd targets={targets} id="sheet-add" shortcut={false} field={field} onAdded={() => setOpen(false)} />
      </BottomSheet>
    </>
  );
}

/** The person's initial in a round avatar, in the colours of the sky it sits on. */
function Avatar({ person, className }: { person: Person; className: string }) {
  return (
    <span
      aria-hidden="true"
      className={`flex flex-none items-center justify-center rounded-full bg-sky-avatar font-semibold text-sky-avatar-ink ${className}`}
    >
      {person.initial}
    </span>
  );
}

/** A board's icon, or with none a small square in the board's colour, in the same room either way. */
export function BoardIcon({ icon, colour = "lavender" }: { icon: string | null; colour?: BoardColour }) {
  return (
    <span aria-hidden="true" className="flex w-5 flex-none justify-center">
      {icon ? <BoardMark icon={icon} /> : <span className={`size-[10px] rounded-[3px] ${BOARD_COLOUR_CLASSES[colour].mark}`} />}
    </span>
  );
}

function AccountMenu({ person }: { person: Person }) {
  return (
    <Menu.Root>
      <Menu.Trigger className="flex h-11 w-full items-center gap-[10px] rounded-xl px-[10px] text-left text-on-sky-soft hover:bg-sky-row-hover data-[popup-open]:bg-sky-row-hover">
        <Avatar person={person} className="size-7 text-[12px]" />
        <span className="min-w-0 flex-1 truncate text-[13px] font-medium" title={person.email}>
          {person.name ?? person.email}
        </span>
        <MoreHorizontal size={16} className="text-on-sky-faint" aria-hidden="true" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner side="top" align="start" sideOffset={8} className="z-50 outline-none">
          <Menu.Popup className={`${MENU_POPUP} w-[224px]`}>
            <div className="mb-1 border-b border-line-soft px-[10px] pt-2 pb-[10px]">
              <div className="truncate text-[13px] font-medium">{person.name ?? "You"}</div>
              <div className="truncate text-[12px] text-ink-muted">{person.email}</div>
            </div>
            <Menu.LinkItem render={<Link href="/you" />} className={MENU_ITEM}>
              Your name
            </Menu.LinkItem>
            <ThemeChoices />
            <Menu.Item className={MENU_ITEM} onClick={() => signOutAction()}>
              Sign out
            </Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

function ThemeChoices() {
  const [theme, setTheme] = useTheme();
  return (
    <Menu.RadioGroup value={theme} onValueChange={(value) => setTheme(value as ThemeChoice)} className="my-1 border-y border-line-soft py-1">
      <Menu.GroupLabel className={MENU_LABEL}>Appearance</Menu.GroupLabel>
      {THEME_LABELS.map(([value, label]) => (
        <Menu.RadioItem key={value} value={value} closeOnClick={false} className={MENU_ITEM}>
          <span className="flex-1">{label}</span>
          <Menu.RadioItemIndicator className="text-accent-ink">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
          </Menu.RadioItemIndicator>
        </Menu.RadioItem>
      ))}
    </Menu.RadioGroup>
  );
}
