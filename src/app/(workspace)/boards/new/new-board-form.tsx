"use client";

import { useActionState, useState } from "react";
import { TemplateColumns } from "@/components/template-columns";
import { BOARD_ICONS, BOARD_TEMPLATES, boardTemplate } from "@/lib/boards/templates";
import { createBoardAction, type NewBoardState } from "./actions";

/**
 * Making a board: pick what it's for (each choice is a set of columns), then its name and icon,
 * which follow the choice until the person types or picks their own.
 */
export function NewBoardForm({ compact = false }: { compact?: boolean }) {
  const first = BOARD_TEMPLATES[0];
  const [state, formAction, pending] = useActionState<NewBoardState, FormData>(createBoardAction, {
    name: first.name,
    templateId: first.id,
    icon: first.icon,
    invites: [],
    reason: null,
  });
  const [templateId, setTemplateId] = useState(state.templateId);
  const [name, setName] = useState(state.name);
  const [icon, setIcon] = useState(state.icon);
  const [named, setNamed] = useState(false);
  const [iconPicked, setIconPicked] = useState(false);
  const [withOthers, setWithOthers] = useState(state.invites.length > 0);
  const [invites, setInvites] = useState(state.invites);
  const [draft, setDraft] = useState("");

  /** Turns what's typed into an email chip; true when there was one. */
  function keepDraft(): boolean {
    const typed = draft.trim().replace(/[,;]+$/, "");
    if (!typed) return false;
    if (!invites.includes(typed)) setInvites([...invites, typed]);
    setDraft("");
    return true;
  }

  function pick(id: string) {
    const template = boardTemplate(id)!;
    setTemplateId(id);
    if (!named) setName(template.name);
    if (!iconPicked) setIcon(template.icon);
  }

  return (
    <form action={formAction} className="flex flex-col gap-6">
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 text-[15px] font-semibold">What is it for?</legend>
        <div className={`grid gap-3 ${compact ? "" : "md:grid-cols-2"}`}>
          {BOARD_TEMPLATES.map((template) => {
            const selected = template.id === templateId;
            return (
              <label
                key={template.id}
                className={`flex cursor-pointer flex-col gap-[10px] rounded-2xl border bg-surface p-4 transition-[border-color,box-shadow] duration-150 motion-reduce:transition-none has-[input:focus-visible]:shadow-[0_0_0_3px_var(--color-accent-ring)] ${selected ? "border-accent shadow-[0_0_0_3px_var(--color-accent-glow)]" : "border-line hover:border-card-line-hover"}`}
              >
                <input
                  type="radio"
                  name="template"
                  value={template.id}
                  checked={selected}
                  onChange={() => pick(template.id)}
                  className="sr-only"
                />
                <span className="flex items-center gap-[10px] text-[16px] font-semibold">
                  <span aria-hidden="true" className="text-[20px]">
                    {template.icon}
                  </span>
                  {template.name}
                </span>
                <span className="text-[14px] leading-5 text-ink-muted">{template.blurb}</span>
                <TemplateColumns columns={template.columns} />
              </label>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 text-[15px] font-semibold">Who&rsquo;s on it?</legend>
        <div className={`grid gap-3 ${compact ? "" : "md:grid-cols-2"}`}>
          {([
            [false, "Just me", "Only you see it. You can share it later."],
            [true, "Me and others", "Add people by email. They see this board and nothing else of yours."],
          ] as const).map(([others, title, line]) => (
            <label
              key={title}
              className={`flex cursor-pointer flex-col gap-1 rounded-2xl border bg-surface p-4 transition-[border-color,box-shadow] duration-150 motion-reduce:transition-none has-[input:focus-visible]:shadow-[0_0_0_3px_var(--color-accent-ring)] ${withOthers === others ? "border-accent shadow-[0_0_0_3px_var(--color-accent-glow)]" : "border-line hover:border-card-line-hover"}`}
            >
              <input
                type="radio"
                name="who"
                value={others ? "others" : "me"}
                checked={withOthers === others}
                onChange={() => setWithOthers(others)}
                className="sr-only"
              />
              <span className="text-[16px] font-semibold">{title}</span>
              <span className="text-[14px] leading-5 text-ink-muted">{line}</span>
            </label>
          ))}
        </div>
        {withOthers && (
          <div className={`flex flex-col gap-2 rounded-2xl border border-line bg-surface p-3 ${compact ? "" : "md:max-w-[784px] md:flex-row md:items-start"}`}>
            <div className="flex min-h-11 flex-1 flex-wrap items-center gap-[6px] rounded-[10px] border border-field-line px-2 py-1 has-[input:focus-visible]:border-accent has-[input:focus-visible]:shadow-[0_0_0_3px_var(--color-accent-ring)]">
              {invites.map((email) => (
                <span key={email} className="flex items-center gap-1 rounded-full bg-accent-soft py-[3px] pr-1 pl-[10px] text-[13px] text-accent-ink">
                  {email}
                  <input type="hidden" name="invite" value={email} />
                  <button
                    type="button"
                    aria-label={`Don't invite ${email}`}
                    onClick={() => setInvites(invites.filter((one) => one !== email))}
                    className="flex size-6 items-center justify-center rounded-full hover:bg-surface"
                  >
                    <span aria-hidden="true">×</span>
                  </button>
                </span>
              ))}
              <label htmlFor="invite-email" className="sr-only">
                Add an email
              </label>
              {/* What's typed but not yet a chip still goes when the form is sent. */}
              {draft.trim() && <input type="hidden" name="invite" value={draft.trim()} />}
              <input
                id="invite-email"
                type="email"
                autoComplete="off"
                placeholder={invites.length ? "Add another" : "Add an email, then Enter"}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === "," || event.key === " ") {
                    if (keepDraft()) event.preventDefault();
                    else if (event.key === "Enter") event.preventDefault();
                  } else if (event.key === "Backspace" && !draft && invites.length) {
                    setInvites(invites.slice(0, -1));
                  }
                }}
                onBlur={keepDraft}
                className="h-9 min-w-[180px] flex-1 bg-transparent px-1 text-[16px] outline-none md:text-[15px]"
              />
            </div>
            <select
              name="inviteRole"
              aria-label="What they can do"
              defaultValue="editor"
              className="h-11 rounded-[10px] border border-field-line bg-surface px-3 text-[16px] md:text-[15px]"
            >
              <option value="editor">Can edit</option>
              <option value="viewer">Can view</option>
            </select>
          </div>
        )}
      </fieldset>

      <div className="flex flex-col gap-[6px]">
        <label htmlFor="board-name" className="text-[13px] font-medium">
          Name
        </label>
        <input
          id="board-name"
          name="name"
          required
          maxLength={80}
          autoComplete="off"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setNamed(true);
          }}
          aria-invalid={state.reason ? true : undefined}
          aria-describedby={state.reason ? "board-name-error" : undefined}
          className="h-11 max-w-[420px] rounded-[10px] border border-field-line bg-surface px-3 text-[16px] md:text-[15px]"
        />
        {state.reason && (
          <p id="board-name-error" role="alert" className="text-[13px] font-medium text-danger">
            {state.reason}
          </p>
        )}
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-[13px] font-medium">Icon</legend>
        <div className="flex flex-wrap gap-[6px]">
          {BOARD_ICONS.map((choice) => (
            <label
              key={choice}
              className={`flex size-11 cursor-pointer items-center justify-center rounded-[10px] border text-[20px] has-[input:focus-visible]:shadow-[0_0_0_3px_var(--color-accent-ring)] ${choice === icon ? "border-accent bg-accent-soft" : "border-line bg-surface hover:border-card-line-hover"}`}
            >
              <input
                type="radio"
                name="icon"
                value={choice}
                checked={choice === icon}
                onChange={() => {
                  setIcon(choice);
                  setIconPicked(true);
                }}
                className="sr-only"
              />
              <span aria-hidden="true">{choice}</span>
              <span className="sr-only">{choice}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <button
        type="submit"
        disabled={pending}
        className="flex h-11 items-center justify-center self-start rounded-[10px] bg-accent px-5 text-[15px] font-medium text-on-accent hover:bg-accent-hover disabled:opacity-70"
      >
        {pending
          ? "Making your board…"
          : withOthers && invites.length > 0
            ? `Create and invite ${invites.length}`
            : "Create board"}
      </button>
    </form>
  );
}
