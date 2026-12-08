"use client";

import { Dialog } from "@base-ui/react/dialog";
import { Command } from "cmdk";
import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { COLUMN_TYPES } from "@/lib/boards/column-types";
import { type SearchEntry, searchIndexAction } from "./actions";

/**
 * Search across boards and cards, opened from the search button or with ⌘K (Ctrl+K). Everything
 * the person can open is read once each time it opens and filtered as they type.
 */
export function SearchDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  const [entries, setEntries] = useState<SearchEntry[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [, startTransition] = useTransition();

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        onOpenChange(!open);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (!open) return;
    let stale = false;
    searchIndexAction().then(
      (found) => {
        if (!stale) {
          setEntries(found);
          setFailed(false);
        }
      },
      () => !stale && setFailed(true),
    );
    return () => {
      stale = true;
    };
  }, [open]);

  function go(href: string) {
    onOpenChange(false);
    startTransition(() => router.push(href));
  }

  return (
    <Dialog.Root open={open} onOpenChange={(next) => onOpenChange(next)}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-ink/25 transition-opacity duration-150 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0 motion-reduce:transition-none" />
        <Dialog.Popup className="fixed top-3 left-1/2 z-50 w-[calc(100%-24px)] max-w-[560px] -translate-x-1/2 overflow-hidden rounded-2xl bg-surface shadow-[0_24px_64px_rgba(16,24,40,0.24)] outline-none md:top-[120px]">
          <Dialog.Title className="sr-only">Search</Dialog.Title>
          <Command label="Search cards and boards" loop>
            <div className="flex items-center gap-[10px] border-b border-line-soft px-4">
              <Search size={18} className="flex-none text-ink-faint" aria-hidden="true" />
              <Command.Input
                autoFocus
                placeholder="Search cards and boards…"
                className="h-[52px] min-w-0 flex-1 border-0 bg-transparent text-[16px] outline-none placeholder:text-ink-faint focus-visible:shadow-none"
              />
              <kbd className="hidden rounded-md border border-line px-[5px] font-sans text-[11px] leading-[18px] font-semibold text-ink-faint md:block">
                Esc
              </kbd>
            </div>
            <Command.List className="max-h-[min(360px,60vh)] overflow-y-auto p-[6px]">
              {failed && <p className="px-[10px] py-4 text-ink-muted">Couldn&rsquo;t load your boards. Close this and try again.</p>}
              {!failed && entries === null && <Command.Loading>
                <p className="px-[10px] py-4 text-ink-muted">Loading…</p>
              </Command.Loading>}
              <Command.Empty className="px-[10px] py-4 text-ink-muted">Nothing matches.</Command.Empty>
              {entries?.map((entry, index) => (
                <Command.Item
                  key={`${entry.kind}-${index}`}
                  value={`${entry.label} ${entry.where} ${index}`}
                  onSelect={() => go(entry.href)}
                  className="flex min-h-11 cursor-pointer items-center gap-[10px] rounded-[10px] px-[10px] py-2 data-[selected=true]:bg-soft"
                >
                  {entry.kind === "board" ? (
                    <span aria-hidden="true" className="w-4 flex-none text-center text-[14px]">
                      {entry.icon ?? "▦"}
                    </span>
                  ) : (
                    <span
                      aria-hidden="true"
                      className="mx-1 size-2 flex-none rounded-full"
                      style={{ background: entry.columnType ? COLUMN_TYPES[entry.columnType].accent : undefined }}
                    />
                  )}
                  <span className="min-w-0 flex-1 truncate text-[14px] font-medium">{entry.label}</span>
                  <span className="flex-none text-[12px] text-ink-faint">{entry.where}</span>
                </Command.Item>
              ))}
            </Command.List>
          </Command>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
