"use client";

import { useActionState, useState } from "react";
import { BoardMark } from "@/components/board-mark";
import { TemplateColumns } from "@/components/template-columns";
import { BOARD_TEMPLATES, type BoardTemplate } from "@/lib/boards/templates";
import { type FirstRunState, startFirstBoardAction } from "./actions";

/**
 * A first visit: the name to be called by, then a recommended starting point. More templates stay
 * available without making a new user choose between every option at once.
 */
export function FirstRun({ defaultName }: { defaultName: string }) {
  const [state, formAction, pending] = useActionState<FirstRunState, FormData>(startFirstBoardAction, {
    name: defaultName,
    reason: null,
  });
  const [picked, setPicked] = useState<string | null>(null);
  const recommended = BOARD_TEMPLATES.find((template) => template.id === "todos") ?? BOARD_TEMPLATES[0];
  const others = BOARD_TEMPLATES.filter((template) => template.id !== recommended.id);

  return (
    <form action={formAction} className="flex flex-col gap-7">
      <div className="flex max-w-[360px] flex-col gap-[6px]">
        <label htmlFor="your-name" className="text-[13px] font-medium">
          What should we call you?
        </label>
        <input
          id="your-name"
          name="name"
          defaultValue={state.name}
          placeholder="Your first name"
          autoComplete="given-name"
          maxLength={40}
          aria-invalid={state.reason ? true : undefined}
          aria-describedby={state.reason ? "your-name-error" : undefined}
          className="h-11 rounded-[10px] border border-field-line bg-surface px-3 text-[16px] placeholder:text-ink-faint md:text-[15px]"
        />
        {state.reason && (
          <p id="your-name-error" role="alert" className="text-[13px] font-medium text-danger">
            {state.reason}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-3">
        <TemplateChoice
          template={recommended}
          pending={pending}
          picked={picked}
          onPick={setPicked}
        />
        <details className="rounded-2xl border border-line bg-surface/60 p-4">
          <summary className="cursor-pointer text-[14px] font-semibold text-ink-soft">
            More starting points
          </summary>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {others.map((template) => (
              <TemplateChoice
                key={template.id}
                template={template}
                pending={pending}
                picked={picked}
                onPick={setPicked}
              />
            ))}
          </div>
        </details>
      </div>
    </form>
  );
}

function TemplateChoice({
  template,
  pending,
  picked,
  onPick,
}: {
  template: BoardTemplate;
  pending: boolean;
  picked: string | null;
  onPick: (id: string) => void;
}) {
  return (
    <button
      type="submit"
      name="template"
      value={template.id}
      disabled={pending}
      onClick={() => onPick(template.id)}
      className="flex flex-col gap-[10px] rounded-2xl border border-line bg-surface p-4 text-left transition-[border-color,box-shadow] duration-150 hover:border-accent hover:shadow-[0_4px_14px_rgba(67,83,217,0.12)] disabled:cursor-default disabled:hover:border-line disabled:hover:shadow-none motion-reduce:transition-none"
    >
      <span className="flex items-center gap-[10px] text-[16px] font-semibold">
        <BoardMark icon={template.icon} scale={2} />
        {pending && picked === template.id ? "Making your board…" : template.name}
      </span>
      <span className="text-[14px] leading-5 text-ink-muted">{template.blurb}</span>
      <TemplateColumns template={template} />
    </button>
  );
}
