"use client";

import { useActionState, useState } from "react";
import { TemplateColumns } from "@/components/template-columns";
import { BOARD_TEMPLATES } from "@/lib/boards/templates";
import { type FirstRunState, startFirstBoardAction } from "./actions";

/**
 * A first visit: the name to be called by, then a starting point. Picking a starting point
 * makes the board straight away and opens it.
 */
export function FirstRun({ defaultName }: { defaultName: string }) {
  const [state, formAction, pending] = useActionState<FirstRunState, FormData>(startFirstBoardAction, {
    name: defaultName,
    reason: null,
  });
  const [picked, setPicked] = useState<string | null>(null);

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

      <div className="grid gap-3 md:grid-cols-2">
        {BOARD_TEMPLATES.map((template) => (
          <button
            key={template.id}
            type="submit"
            name="template"
            value={template.id}
            disabled={pending}
            onClick={() => setPicked(template.id)}
            className="flex flex-col gap-[10px] rounded-2xl border border-line bg-surface p-4 text-left transition-[border-color,box-shadow] duration-150 hover:border-accent hover:shadow-[0_4px_14px_rgba(67,83,217,0.12)] disabled:cursor-default disabled:hover:border-line disabled:hover:shadow-none motion-reduce:transition-none"
          >
            <span className="flex items-center gap-[10px] text-[16px] font-semibold">
              <span aria-hidden="true" className="text-[20px]">
                {template.icon}
              </span>
              {pending && picked === template.id ? "Making your board…" : template.name}
            </span>
            <span className="text-[14px] leading-5 text-ink-muted">{template.blurb}</span>
            <TemplateColumns columns={template.columns} />
          </button>
        ))}
      </div>
    </form>
  );
}
