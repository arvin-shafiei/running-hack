"use client";

import {
  createContext,
  forwardRef,
  useContext,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { cn } from "@/lib/utils";
import { IconChevronDown } from "./icons";

/* ------------------------------------------------------------ Field ctx -- */

interface FieldContextValue {
  id: string;
  describedBy?: string;
  invalid?: boolean;
  required?: boolean;
}
const FieldContext = createContext<FieldContextValue | null>(null);

/** Merge Field context into a control's own props (id/aria/required). */
function useFieldControl<T extends { id?: string; "aria-describedby"?: string }>(
  props: T,
  invalidProp?: boolean,
): T & {
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
  required?: boolean;
} {
  const ctx = useContext(FieldContext);
  return {
    ...props,
    id: props.id ?? ctx?.id,
    "aria-describedby": props["aria-describedby"] ?? ctx?.describedBy,
    "aria-invalid": invalidProp ?? ctx?.invalid ?? undefined,
    required: (props as { required?: boolean }).required ?? ctx?.required,
  };
}

/* --------------------------------------------------------------- Field --- */

export interface FieldProps {
  label?: ReactNode;
  /** Helper text shown under the control. */
  hint?: ReactNode;
  /** Error message; sets the invalid state on the wrapped control. */
  error?: ReactNode;
  required?: boolean;
  /** Explicit id; otherwise auto-generated and wired to the child control. */
  id?: string;
  className?: string;
  children: ReactNode;
}

/**
 * Field — labels a single form control and wires up `htmlFor`, `aria-describedby`
 * and the invalid state automatically. Wrap exactly one Input/Textarea/Select.
 */
export function Field({
  label,
  hint,
  error,
  required,
  id: idProp,
  className,
  children,
}: FieldProps) {
  const generatedId = useId();
  const id = idProp ?? generatedId;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy =
    [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ") ||
    undefined;

  return (
    <FieldContext.Provider
      value={{ id, describedBy, invalid: Boolean(error), required }}
    >
      <div className={cn("flex flex-col gap-1.5", className)}>
        {label && (
          <label
            htmlFor={id}
            className="flex items-center gap-1 text-sm font-medium text-ink"
          >
            {label}
            {required && (
              <span className="text-danger-text" aria-hidden>
                *
              </span>
            )}
          </label>
        )}
        {children}
        {error ? (
          <p id={errorId} className="text-xs text-danger-text" role="alert">
            {error}
          </p>
        ) : (
          hint && (
            <p id={hintId} className="text-xs text-ink-subtle">
              {hint}
            </p>
          )
        )}
      </div>
    </FieldContext.Provider>
  );
}

/* --------------------------------------------------------------- sizing -- */

export type ControlSize = "sm" | "md" | "lg";
const controlHeight: Record<ControlSize, string> = {
  sm: "h-9 text-[0.8125rem]",
  md: "h-11 text-sm",
  lg: "h-13 text-base",
};

const controlShell =
  "flex items-center rounded-lg border bg-surface-2 border-line-strong text-ink transition-[border-color,box-shadow] duration-150 focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 focus-within:ring-offset-canvas has-[input:disabled]:opacity-50 aria-[invalid=true]:border-danger aria-[invalid=true]:focus-within:ring-danger";

/* ---------------------------------------------------------------- Input -- */

export interface InputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "prefix" | "suffix"> {
  inputSize?: ControlSize;
  invalid?: boolean;
  /** Content shown inside the field, before the input (e.g. a "£"). */
  prefix?: ReactNode;
  /** Content shown inside the field, after the input. */
  suffix?: ReactNode;
  containerClassName?: string;
}

/**
 * Input — a styled text input. Use inside <Field> for labels/errors, or
 * standalone. Supports `prefix`/`suffix` adornments and an `invalid` state.
 */
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  {
    inputSize = "md",
    invalid,
    prefix,
    suffix,
    className,
    containerClassName,
    ...props
  },
  ref,
) {
  const merged = useFieldControl(props, invalid);
  return (
    <div
      className={cn(controlShell, controlHeight[inputSize], "px-3.5", containerClassName)}
      aria-invalid={merged["aria-invalid"] || undefined}
    >
      {prefix && (
        <span className="mr-2 shrink-0 text-ink-muted [&>svg]:h-4 [&>svg]:w-4">
          {prefix}
        </span>
      )}
      <input
        ref={ref}
        className={cn(
          "w-full bg-transparent text-ink outline-none placeholder:text-ink-subtle disabled:cursor-not-allowed",
          className,
        )}
        {...merged}
      />
      {suffix && (
        <span className="ml-2 shrink-0 text-ink-muted [&>svg]:h-4 [&>svg]:w-4">
          {suffix}
        </span>
      )}
    </div>
  );
});

/* ------------------------------------------------------------- Textarea -- */

export interface TextareaProps
  extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  function Textarea({ invalid, className, ...props }, ref) {
    const merged = useFieldControl(props, invalid);
    return (
      <textarea
        ref={ref}
        className={cn(
          "min-h-24 w-full rounded-lg border border-line-strong bg-surface-2 px-3.5 py-2.5 text-sm text-ink outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-ink-subtle focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-canvas disabled:opacity-50 aria-[invalid=true]:border-danger aria-[invalid=true]:focus:ring-danger",
          className,
        )}
        {...merged}
      />
    );
  },
);

/* --------------------------------------------------------------- Select -- */

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  inputSize?: ControlSize;
  invalid?: boolean;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { inputSize = "md", invalid, className, children, ...props },
  ref,
) {
  const merged = useFieldControl(props, invalid);
  return (
    <div className={cn(controlShell, controlHeight[inputSize], "relative pr-3.5 pl-3.5")}>
      <select
        ref={ref}
        className={cn(
          "w-full appearance-none bg-transparent pr-6 text-ink outline-none disabled:opacity-50 [&>option]:bg-surface [&>option]:text-ink",
          className,
        )}
        {...merged}
      >
        {children}
      </select>
      <IconChevronDown className="pointer-events-none absolute right-3 h-4 w-4 text-ink-muted" />
    </div>
  );
});
