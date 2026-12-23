"use client";

import { Popover } from "@base-ui/react/popover";
import { ClipboardList, FileDown, FileUp, Printer, Users } from "lucide-react";
import Link from "next/link";
import { type FormEvent, useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { BottomSheet } from "@/components/bottom-sheet";
import { Face } from "@/components/face";
import { FIELD, RowSelect } from "@/components/drawer";
import { answered } from "@/lib/answered";
import type { BoardInvite, BoardPerson, BoardRole } from "@/server/sharing";
import {
  cancelInviteAction,
  dismissWelcomeAction,
  leaveBoardAction,
  removeFromBoardAction,
  resendInviteAction,
  setBoardRoleAction,
  shareBoardAction,
  type ShareResult,
} from "./share-actions";

/** Who is on a board, and what the signed-in person may do there. */
export type BoardSharing = {
  boardId: string;
  people: BoardPerson[];
  invites: BoardInvite[];
  myRole: "owner" | BoardRole;
  /** Who added the signed-in person, while they haven't dismissed the note saying so. */
  addedBy: string | null;
};

const SHEET_BUTTON =
  "flex h-11 items-center gap-2 rounded-[12px] bg-surface px-3 text-[14px] font-semibold text-ink shadow-[inset_0_0_0_1px_var(--color-line)] hover:bg-soft";

const ROLE_WORDS: Record<BoardRole, string> = { editor: "Can edit", viewer: "Can view" };

function label(person: { name: string | null; email: string }): string {
  return person.name ?? person.email;
}

/** Up to three faces, overlapping, with "+n" for the rest. */
export function Faces({ people, invites = [], size = 24 }: { people: BoardPerson[]; invites?: BoardInvite[]; size?: number }) {
  const all = [
    ...people.map((person) => ({ key: person.id, text: label(person), invited: false })),
    ...invites.map((invite) => ({ key: invite.email, text: invite.email, invited: true })),
  ];
  const shown = all.slice(0, 3);
  return (
    <span className="flex items-center pl-[6px]">
      {shown.map((one) => (
        <span key={one.key} className="-ml-[6px]">
          <Face id={one.key} label={one.text} invited={one.invited} size={size} />
        </span>
      ))}
      {all.length > shown.length && (
        <span className="ml-1 text-[12px] font-semibold text-ink-muted">+{all.length - shown.length}</span>
      )}
    </span>
  );
}

/**
 * The board header's Share button, with the faces of the people on the board when it's shared.
 * It opens the Share box: under the button on a wide screen, as a sheet from the bottom on a phone.
 */
export function ShareButton({
  sharing,
  boardName,
  path,
  asText,
}: {
  sharing: BoardSharing;
  boardName: string;
  /** The board's own link. */
  path: string;
  /** Where the board stands, in words, given its whole address. */
  asText: (link: string) => string;
}) {
  const [open, setOpen] = useState(false);
  const wide = useWide();
  const shared = sharing.people.length > 1 || sharing.invites.length > 0;
  const count = sharing.people.length + sharing.invites.length;
  const buttonClass =
    "flex h-11 flex-none items-center gap-2 rounded-[13px] bg-surface/70 px-3 text-[13px] font-semibold text-ink shadow-[inset_0_0_0_1px_var(--color-line)] hover:bg-surface md:pointer-fine:h-10 aria-expanded:bg-surface aria-expanded:shadow-[inset_0_0_0_1px_var(--color-accent),0_0_0_3px_var(--color-accent-glow)]";
  const inside = (
    <>
      {shared ? <Faces people={sharing.people} invites={sharing.invites} size={22} /> : <Users size={16} aria-hidden="true" />}
      <span className={`md:@max-[760px]:sr-only ${shared ? "max-md:sr-only" : ""}`}>Share</span>
    </>
  );
  const name = shared ? `Share, ${count} people` : "Share";

  if (!wide) {
    return (
      <>
        <button type="button" aria-label={name} aria-expanded={open} onClick={() => setOpen(true)} className={buttonClass}>
          {inside}
        </button>
        <BottomSheet open={open} onOpenChange={setOpen} title={`Share ${boardName}`}>
          <SharePanel sharing={sharing} path={path} asText={asText} />
        </BottomSheet>
      </>
    );
  }

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger aria-label={name} className={buttonClass}>
        {inside}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="end" sideOffset={8} className="z-40">
          <Popover.Popup className="w-[420px] max-w-[calc(100vw-32px)] origin-[var(--transform-origin)] rounded-2xl border border-line bg-surface p-[18px] text-ink shadow-[0_18px_50px_rgba(30,40,55,0.18)] outline-none transition-[opacity,scale] duration-150 data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0 motion-reduce:transition-none">
            <Popover.Title className="m-0 text-[17px] leading-6 font-semibold">Share {boardName}</Popover.Title>
            <SharePanel sharing={sharing} path={path} asText={asText} />
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** What the Share box holds: the invite form, the people on the board, the unused invites, and the board as a file. */
function SharePanel({ sharing, path, asText }: { sharing: BoardSharing; path: string; asText: (link: string) => string }) {
  const { boardId, people, invites, myRole } = sharing;
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<BoardRole>("editor");
  const [said, setSaid] = useState<{ reason: string | null; note: string | null }>({ reason: null, note: null });
  const [leaving, setLeaving] = useState(false);
  const [pending, startTransition] = useTransition();
  const canShare = myRole !== "viewer";

  function act(change: () => Promise<ShareResult>) {
    startTransition(async () => setSaid(await answered(change(), { note: null })));
  }

  async function copyAsText() {
    try {
      await navigator.clipboard.writeText(asText(`${window.location.origin}${path}`));
      toast("Copied. Paste it in a message or an email.");
    } catch {
      toast.error("Couldn't copy it. Try again.");
    }
  }

  function invite(event: FormEvent) {
    event.preventDefault();
    const address = email.trim();
    if (!address) return;
    startTransition(async () => {
      const result = await answered(shareBoardAction(boardId, address, role), { note: null });
      setSaid(result);
      if (!result.reason) setEmail("");
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="m-0 text-[13px] leading-5 text-ink-muted">
        People you add see this board and its cards. They don&rsquo;t see your other boards or your Home.
      </p>
      {canShare ? (
        <form onSubmit={invite} className="flex flex-col gap-2 sm:flex-row">
          <label htmlFor="share-email" className="sr-only">
            Email address
          </label>
          <input
            id="share-email"
            type="email"
            autoComplete="off"
            placeholder="Email address"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            aria-describedby={said.reason ? "share-said" : undefined}
            className={`${FIELD.input} h-11 sm:flex-1`}
          />
          <div className="flex gap-2">
            <RowSelect aria-label="What they can do" value={role} onChange={(event) => setRole(event.target.value as BoardRole)} className="flex-1 sm:w-[104px]">
              <option value="editor">Can edit</option>
              <option value="viewer">Can view</option>
            </RowSelect>
            <button
              type="submit"
              disabled={pending || !email.trim()}
              className="h-11 flex-none rounded-[12px] bg-accent px-4 text-[14px] font-semibold text-on-accent hover:bg-accent-hover disabled:opacity-50 md:pointer-fine:h-9"
            >
              Invite
            </button>
          </div>
        </form>
      ) : (
        <p className="m-0 text-[13px] font-medium text-ink-soft">You can view this board, so you can&rsquo;t add people to it.</p>
      )}
      {(said.reason || said.note) && (
        <p
          id="share-said"
          role={said.reason ? "alert" : "status"}
          className={`m-0 text-[13px] leading-5 font-medium ${said.reason ? "text-danger" : "text-ink-soft"}`}
        >
          {said.reason ?? said.note}
        </p>
      )}

      <ul aria-label="People on this board" className="m-0 flex list-none flex-col p-0">
        {people.map((person) => (
          <li key={person.id} className="flex min-h-12 items-center gap-[10px] border-t border-line-soft py-2">
            <Face id={person.id} label={label(person)} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-medium">
                {label(person)}
                {person.isMe && <span className="font-normal text-ink-muted"> (you)</span>}
              </span>
              {person.name && <span className="block truncate text-[12px] text-ink-muted">{person.email}</span>}
            </span>
            <PersonControl person={person} sharing={sharing} pending={pending} act={act} onLeave={() => setLeaving(true)} />
          </li>
        ))}
        {invites.map((one) => (
          <li key={one.email} className="flex min-h-12 items-center gap-[10px] border-t border-line-soft py-2">
            <Face id={one.email} label={one.email} invited />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-medium">{one.email}</span>
              <span className="block truncate text-[12px] text-ink-muted">
                Invited · {ROLE_WORDS[one.role]}
              </span>
            </span>
            {canShare && (
              <span className="flex flex-none gap-1">
                <button type="button" disabled={pending} onClick={() => act(() => resendInviteAction(boardId, one.email))} className={FIELD.ghost}>
                  Resend
                </button>
                <button type="button" disabled={pending} onClick={() => act(() => cancelInviteAction(boardId, one.email))} className={FIELD.ghost}>
                  Cancel
                </button>
              </span>
            )}
          </li>
        ))}
      </ul>
      {leaving && (
        <div className="flex flex-col gap-[10px] rounded-[14px] bg-danger-soft p-3">
          <p className="m-0 text-[13px] leading-[18px] text-ink">{LEAVE_QUESTION}</p>
          <LeaveOrStay pending={pending} onLeave={() => act(() => leaveBoardAction(boardId))} onStay={() => setLeaving(false)} />
        </div>
      )}
      <div className="flex flex-col items-start gap-2 border-t border-line pt-[14px]">
        {/* A plain link: the browser saves the file, and anyone signed out by now is asked to sign in. */}
        <div className="flex flex-wrap gap-2">
          <a href={`${path}/spreadsheet`} aria-label="Download as a spreadsheet" className={SHEET_BUTTON}>
            <FileDown size={16} aria-hidden="true" />
            Download
          </a>
          {canShare && (
            <Link href={`${path}/bring-in`} className={SHEET_BUTTON}>
              <FileUp size={16} aria-hidden="true" />
              Bring cards in
            </Link>
          )}
          <button type="button" onClick={copyAsText} className={SHEET_BUTTON}>
            <ClipboardList size={16} aria-hidden="true" />
            Copy as text
          </button>
          <button type="button" onClick={() => window.print()} className={SHEET_BUTTON}>
            <Printer size={16} aria-hidden="true" />
            Print
          </button>
        </div>
        <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[13px] leading-5 text-ink-muted">
          <li>
            <b className="font-semibold text-ink-soft">Download:</b> a spreadsheet of every card that isn&rsquo;t archived, without its
            comments, links and files.
          </li>
          {canShare && (
            <li>
              <b className="font-semibold text-ink-soft">Bring cards in:</b> from Excel or CSV. Dropping a file on the board or pasting
              cells works too.
            </li>
          )}
          <li>
            <b className="font-semibold text-ink-soft">Copy as text:</b> what was done this week, what is in hand and what is next, for
            a message.
          </li>
          <li>
            <b className="font-semibold text-ink-soft">Print:</b> the view you have open.
          </li>
        </ul>
      </div>
    </div>
  );
}

/** On a person's row: what they may do, and the controls the signed-in person has over that. */
function PersonControl({
  person,
  sharing,
  pending,
  act,
  onLeave,
}: {
  person: BoardPerson;
  sharing: BoardSharing;
  pending: boolean;
  act: (change: () => Promise<ShareResult>) => void;
  onLeave: () => void;
}) {
  const { boardId, myRole } = sharing;
  if (person.role === "owner") return <span className="flex-none text-[13px] text-ink-muted">Owner</span>;
  if (person.isMe) {
    return (
      <span className="flex flex-none items-center gap-1">
        <span className="text-[13px] text-ink-muted">{ROLE_WORDS[person.role]}</span>
        <button type="button" disabled={pending} onClick={onLeave} className={FIELD.ghost}>
          Leave
        </button>
      </span>
    );
  }
  if (myRole !== "owner") return <span className="flex-none text-[13px] text-ink-muted">{ROLE_WORDS[person.role]}</span>;
  return (
    <RowSelect
      aria-label={`What ${label(person)} can do`}
      value={person.role}
      disabled={pending}
      onChange={(event) => {
        const choice = event.target.value;
        if (choice === "remove") act(() => removeFromBoardAction(boardId, person.id));
        else act(() => setBoardRoleAction(boardId, person.id, choice as BoardRole));
      }}
      className="w-[118px] flex-none"
    >
      <option value="editor">Can edit</option>
      <option value="viewer">Can view</option>
      <option value="remove">Remove from board</option>
    </RowSelect>
  );
}

/** Leaving is asked about first, not undone after: once off the board, a person can't put themselves back. */
const LEAVE_QUESTION = "Leave this board? To come back, you’d need someone on it to invite you again.";

function LeaveOrStay({ pending, onLeave, onStay }: { pending: boolean; onLeave: () => void; onStay: () => void }) {
  return (
    <span className="flex flex-none items-center gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={onLeave}
        className="h-11 rounded-[12px] bg-danger px-3 text-[13px] font-semibold text-surface disabled:opacity-50 md:pointer-fine:h-9"
      >
        Leave board
      </button>
      <button type="button" autoFocus disabled={pending} onClick={onStay} className={FIELD.ghost}>
        Stay
      </button>
    </span>
  );
}

const STRIP =
  "mx-4 mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[14px] bg-accent-soft px-[14px] py-[10px] text-[14px] text-accent-ink md:mx-8 md:mt-6";

/**
 * Shown on a shared board until dismissed: who added the signed-in person and what they can do,
 * with a way to leave.
 */
export function WelcomeStrip({ sharing }: { sharing: BoardSharing }) {
  const [pending, startTransition] = useTransition();
  const [hidden, setHidden] = useState(false);
  const [leaving, setLeaving] = useState(false);
  if (!sharing.addedBy || hidden) return null;

  function leave() {
    startTransition(async () => {
      const { reason } = await answered(leaveBoardAction(sharing.boardId), { note: null });
      if (reason) toast.error(reason);
    });
  }

  if (leaving)
    return (
      <div className={STRIP}>
        <span className="min-w-0 flex-1">{LEAVE_QUESTION}</span>
        <LeaveOrStay pending={pending} onLeave={leave} onStay={() => setLeaving(false)} />
      </div>
    );
  const can = sharing.myRole === "viewer" ? "You can view its cards." : "You can add and move cards.";
  return (
    <div role="status" className={STRIP}>
      <span className="min-w-0 flex-1">
        <b className="font-semibold">{sharing.addedBy} added you to this board.</b> {can} It&rsquo;s in your Boards list now.
      </span>
      <span className="flex flex-none items-center gap-1">
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            setHidden(true);
            // Not worth interrupting anyone over: if it fails, the note is back on the next visit.
            startTransition(() => dismissWelcomeAction(sharing.boardId).catch(() => {}));
          }}
          className="h-11 rounded-[10px] bg-surface px-3 text-[13px] font-semibold text-ink shadow-[inset_0_0_0_1px_var(--color-line)] md:h-8"
        >
          Got it
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => setLeaving(true)}
          className={FIELD.ghost}
        >
          Leave board
        </button>
      </span>
    </div>
  );
}

/** Whether the screen is at least tablet-wide; false until mounted, so the first paint matches the server's. */
function useWide(): boolean {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 768px)");
    const follow = () => setWide(query.matches);
    follow();
    query.addEventListener("change", follow);
    return () => query.removeEventListener("change", follow);
  }, []);
  return wide;
}
