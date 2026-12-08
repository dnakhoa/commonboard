"use client";

import { Menu } from "@base-ui/react/menu";
import { CalendarDays, Home, LayoutGrid, List, MoreHorizontal, Plus, Search } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { FocusPill, FocusWidget } from "@/components/focus/focus-timer";
import { LogoMark } from "@/components/logo-mark";
import { MENU_ITEM, MENU_LABEL, MENU_POPUP } from "@/components/ui/styles";
import type { Person } from "@/lib/people/person";
import type { ThemeChoice } from "@/lib/theme/theme";
import { THEME_LABELS, useTheme } from "@/lib/theme/use-theme";
import { signOutAction } from "./actions";
import { SearchDialog } from "./search-dialog";
import { Shortcuts } from "./shortcuts";

export type NavBoard = { name: string; href: string; icon: string | null; open: number };

const ROW =
  "flex h-9 items-center gap-[10px] rounded-lg px-[10px] text-[14px] font-semibold text-ink hover:bg-sidebar-hover aria-[current=page]:bg-accent-soft aria-[current=page]:text-accent-hover";

/**
 * Finding your way around: on a wide screen a light sidebar (search, Home, Calendar, your boards,
 * List, you, and the focus timer); on a phone a top bar with the page's name and search, a bar of
 * five tabs at the bottom, and the focus timer as a pill above it.
 */
export function WorkspaceNav({ boards, person }: { boards: NavBoard[]; person: Person }) {
  const pathname = usePathname();
  const [searching, setSearching] = useState(false);
  const current = boards.find((board) => board.href === pathname);
  const phoneTitle = current ? current.name : pathname === "/" ? "Today" : pathname === "/boards" ? "Boards" : pathname === "/calendar" ? "Calendar" : pathname === "/list" ? "List" : pathname === "/share" ? "Add to CommonBoard" : "CommonBoard";

  return (
    <>
      <SearchDialog open={searching} onOpenChange={setSearching} />
      <Shortcuts onSearch={() => setSearching(true)} />
      <FocusPill />

      {/* Wide screens: the sidebar. */}
      <nav
        aria-label="Workspace"
        className="sticky top-0 hidden h-screen w-[248px] shrink-0 flex-col gap-4 border-r border-sidebar-line bg-sidebar px-3 py-[14px] md:flex"
      >
        <Link href="/" className="flex items-center gap-[10px] rounded-lg px-[6px] py-1">
          <LogoMark />
          <span className="text-[15px] font-bold tracking-[-0.01em]">CommonBoard</span>
        </Link>

        <button
          type="button"
          onClick={() => setSearching(true)}
          className="flex h-9 items-center gap-2 rounded-[10px] border border-line bg-surface px-[10px] text-left text-[13px] text-ink-muted hover:border-card-line-hover"
        >
          <Search size={16} aria-hidden="true" />
          <span className="flex-1">Search</span>
          <kbd className="rounded-md border border-line px-[5px] font-sans text-[11px] leading-[18px] font-semibold text-ink-faint">
            ⌘K
          </kbd>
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
          <span className="px-[10px] pb-1 text-[12px] font-semibold text-ink-faint">Boards</span>
          {boards.length === 0 && <p className="px-[10px] py-1 text-[13px] text-ink-faint">No boards yet</p>}
          {boards.map((board) => (
            <Link
              key={board.href}
              href={board.href}
              aria-current={board.href === pathname ? "page" : undefined}
              className={ROW}
            >
              <BoardIcon icon={board.icon} />
              <span className="min-w-0 flex-1 truncate">{board.name}</span>
              {board.open > 0 && (
                <span className="text-[12px] font-semibold text-ink-faint tabular-nums" aria-label={`${board.open} open`}>
                  {board.open}
                </span>
              )}
            </Link>
          ))}
          <Link
            href="/boards/new"
            aria-current={pathname === "/boards/new" ? "page" : undefined}
            className={`${ROW} font-medium text-ink-muted`}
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

      {/* Phones: the top bar. */}
      <header className="sticky top-0 z-30 flex h-14 items-center gap-[10px] border-b border-sidebar-line bg-sidebar pr-1 pl-4 md:hidden">
        {current ? (
          <BoardIcon icon={current.icon} />
        ) : (
          <LogoMark size={24} />
        )}
        <span className="min-w-0 flex-1 truncate text-[17px] font-bold tracking-[-0.01em]">{phoneTitle}</span>
        <button
          type="button"
          onClick={() => setSearching(true)}
          aria-label="Search"
          className="flex size-11 items-center justify-center rounded-[10px] text-ink-soft hover:bg-sidebar-hover"
        >
          <Search size={20} aria-hidden="true" />
        </button>
      </header>

      {/* Phones: the tab bar. */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 grid h-16 grid-cols-5 border-t border-sidebar-line bg-sidebar pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <TabLink href="/" label="Home" current={pathname === "/"}>
          <Home size={22} strokeWidth={1.8} aria-hidden="true" />
        </TabLink>
        <TabLink href="/calendar" label="Calendar" current={pathname === "/calendar"}>
          <CalendarDays size={22} strokeWidth={1.8} aria-hidden="true" />
        </TabLink>
        <TabLink href="/list" label="List" current={pathname === "/list"}>
          <List size={22} strokeWidth={1.8} aria-hidden="true" />
        </TabLink>
        <TabLink href="/boards" label="Boards" current={pathname === "/boards" || pathname.startsWith("/b/")}>
          <LayoutGrid size={22} strokeWidth={1.8} aria-hidden="true" />
        </TabLink>
        <TabLink href="/you" label="You" current={pathname === "/you"}>
          <span
            aria-hidden="true"
            className="flex size-[22px] items-center justify-center rounded-full bg-accent-soft text-[11px] font-bold text-accent-hover"
          >
            {person.initial}
          </span>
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
      className="flex flex-col items-center justify-center gap-[2px] text-[11px] font-semibold text-ink-muted aria-[current=page]:text-accent-hover"
    >
      {children}
      {label}
    </Link>
  );
}

export function BoardIcon({ icon, size = 15 }: { icon: string | null; size?: number }) {
  return icon ? (
    <span aria-hidden="true" className="w-5 flex-none text-center leading-none" style={{ fontSize: size }}>
      {icon}
    </span>
  ) : (
    <span aria-hidden="true" className="flex w-5 flex-none justify-center">
      <span className="size-[10px] rounded-[3px] bg-[#8B95F5]" />
    </span>
  );
}

function AccountMenu({ person }: { person: Person }) {
  return (
    <Menu.Root>
      <Menu.Trigger className="flex h-11 w-full items-center gap-[10px] rounded-[10px] px-2 text-left hover:bg-sidebar-hover data-[popup-open]:bg-sidebar-hover">
        <span
          aria-hidden="true"
          className="flex size-7 flex-none items-center justify-center rounded-full bg-accent-soft text-[12px] font-bold text-accent-hover"
        >
          {person.initial}
        </span>
        <span className="min-w-0 flex-1 truncate text-[14px] font-semibold" title={person.email}>
          {person.name ?? person.email}
        </span>
        <MoreHorizontal size={16} className="text-ink-faint" aria-hidden="true" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner side="top" align="start" sideOffset={8} className="z-50 outline-none">
          <Menu.Popup className={`${MENU_POPUP} w-[224px]`}>
            <div className="mb-1 border-b border-line-soft px-[10px] pt-2 pb-[10px]">
              <div className="truncate text-[13px] font-semibold">{person.name ?? "You"}</div>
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
