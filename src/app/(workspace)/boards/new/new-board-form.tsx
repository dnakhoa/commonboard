"use client";

import { useActionState, useState } from "react";
import { COLUMN_TYPES } from "@/lib/boards/column-types";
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
    reason: null,
  });
  const [templateId, setTemplateId] = useState(state.templateId);
  const [name, setName] = useState(state.name);
  const [icon, setIcon] = useState(state.icon);
  const [named, setNamed] = useState(false);
  const [iconPicked, setIconPicked] = useState(false);

  function pick(id: string) {
    const template = boardTemplate(id)!;
    setTemplateId(id);
    if (!named) setName(template.name);
    if (!iconPicked) setIcon(template.icon);
  }

  return (
    <form action={formAction} className="flex flex-col gap-6">
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 text-[15px] font-bold">What is it for?</legend>
        <div className={`grid gap-3 ${compact ? "" : "md:grid-cols-2"}`}>
          {BOARD_TEMPLATES.map((template) => {
            const selected = template.id === templateId;
            return (
              <label
                key={template.id}
                className={`flex cursor-pointer flex-col gap-[10px] rounded-2xl border bg-surface p-4 transition-[border-color,box-shadow] duration-150 motion-reduce:transition-none ${selected ? "border-accent shadow-[0_0_0_3px_var(--color-accent-glow)]" : "border-line hover:border-card-line-hover"}`}
              >
                <input
                  type="radio"
                  name="template"
                  value={template.id}
                  checked={selected}
                  onChange={() => pick(template.id)}
                  className="sr-only"
                />
                <span className="flex items-center gap-[10px] text-[16px] font-bold">
                  <span aria-hidden="true" className="text-[20px]">
                    {template.icon}
                  </span>
                  {template.name}
                </span>
                <span className="text-[14px] leading-5 text-ink-muted">{template.blurb}</span>
                <span className="flex flex-wrap gap-[6px]">
                  {template.columns.map((column) => (
                    <span
                      key={column.name}
                      className="inline-flex h-6 items-center gap-[6px] rounded-full bg-soft px-2 text-[12px] font-semibold text-ink-soft"
                    >
                      <span
                        aria-hidden="true"
                        className="size-[6px] rounded-full"
                        style={{ background: COLUMN_TYPES[column.type].accent }}
                      />
                      {column.name}
                    </span>
                  ))}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="flex flex-col gap-[6px]">
        <label htmlFor="board-name" className="text-[13px] font-semibold">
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
          className="h-11 max-w-[420px] rounded-[10px] border border-field-line bg-surface px-3 text-[15px]"
        />
        {state.reason && (
          <p id="board-name-error" role="alert" className="text-[13px] font-semibold text-danger">
            {state.reason}
          </p>
        )}
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-[13px] font-semibold">Icon</legend>
        <div className="flex flex-wrap gap-[6px]">
          {BOARD_ICONS.map((choice) => (
            <label
              key={choice}
              className={`flex size-11 cursor-pointer items-center justify-center rounded-[10px] border text-[20px] ${choice === icon ? "border-accent bg-accent-soft" : "border-line bg-surface hover:border-card-line-hover"}`}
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
        className="flex h-11 items-center justify-center self-start rounded-[10px] bg-accent px-5 text-[15px] font-semibold text-white hover:bg-accent-hover disabled:opacity-70"
      >
        {pending ? "Making your board…" : "Create board"}
      </button>
    </form>
  );
}
