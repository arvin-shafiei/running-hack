"use client";

/**
 * PasswordInput — the shared design-system <Input> wired for passwords, with a
 * built-in show/hide toggle. It renders the real <Input>, so all Field wiring
 * (id, `aria-describedby`, `aria-invalid`, `required`) still flows through the
 * FieldContext automatically. The toggle is `type="button"` so it never submits
 * the form and is announced via `aria-pressed` + `aria-label`.
 */

import { forwardRef, useState } from "react";
import { Input, type InputProps } from "@/components/ui/Field";

export type PasswordInputProps = Omit<InputProps, "type" | "suffix" | "prefix">;

export const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(
  function PasswordInput(props, ref) {
    const [visible, setVisible] = useState(false);

    return (
      <Input
        ref={ref}
        type={visible ? "text" : "password"}
        suffix={
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-pressed={visible}
            aria-label={visible ? "Hide password" : "Show password"}
            className="rounded-sm px-1 text-xs font-semibold uppercase tracking-wide text-ink-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {visible ? "Hide" : "Show"}
          </button>
        }
        {...props}
      />
    );
  },
);
