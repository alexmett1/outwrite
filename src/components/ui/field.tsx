import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

const control =
  "rounded-md border border-border bg-surface px-2.5 text-sm text-fg placeholder:text-fg-subtle transition-colors hover:border-border-strong focus:border-accent focus:outline-none focus-visible:outline-none focus:ring-2 focus:ring-accent/20 aria-invalid:border-danger aria-invalid:focus:ring-danger/20 disabled:opacity-50";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(control, "h-8 w-full", className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cn(control, "min-h-24 w-full resize-y py-2 leading-relaxed", className)} {...props} />;
}

export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select className={cn(control, "h-8 cursor-pointer pr-7", className)} {...props} />;
}

interface ControlProps {
  id: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
}

/**
 * Label + control + hint/error, wired up for screen readers.
 * The child is a render function so the control receives the right aria props.
 */
export function Field({
  id,
  label,
  hint,
  error,
  required,
  counter,
  children,
}: {
  id: string;
  label: string;
  hint?: ReactNode;
  error?: string;
  required?: boolean;
  /** e.g. { value: text.length, max: 4000 } — shown once the field is 80% full. */
  counter?: { value: number; max: number };
  children: (props: ControlProps) => ReactNode;
}) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(" ") || undefined;
  const showCounter = counter && counter.value >= counter.max * 0.8;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-[13px] font-medium text-fg">
          {label}
          {required && <span className="text-fg-subtle"> (required)</span>}
        </label>
        {showCounter && (
          <span
            className={cn(
              "text-[12px] tabular-nums",
              counter.value > counter.max ? "text-danger" : "text-fg-subtle",
            )}
          >
            {counter.value.toLocaleString()} / {counter.max.toLocaleString()}
          </span>
        )}
      </div>
      {children({ id, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined })}
      {error && (
        <p id={errorId} className="text-[12px] text-danger">
          {error}
        </p>
      )}
      {hint && (
        <p id={hintId} className="text-[12px] text-fg-subtle">
          {hint}
        </p>
      )}
    </div>
  );
}
