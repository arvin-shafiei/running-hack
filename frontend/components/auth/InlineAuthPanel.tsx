"use client";

/**
 * A compact, embeddable register/sign-in form.
 *
 * Exists so that no screen has to bounce an anonymous visitor away to
 * /onboarding and lose their place. Drop it into any gated surface (create a
 * lobby, the wallet) and the user signs in *in situ*, keeping whatever they
 * had already filled in. `onDone` fires after the session is live.
 *
 * The full-page /onboarding screen keeps its own richer layout; this is the
 * minimum-field version for inline use. Both call the same `useSession()`
 * register/login, so the token lands in localStorage identically.
 */

import { useRef, useState, type FormEvent } from "react";
import { ApiError } from "@/lib/api";
import { useSession } from "@/lib/auth";
import type { User } from "@/lib/types";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { MIN_PASSWORD_LENGTH } from "@/components/auth/passwordStrength";

type Mode = "register" | "login";
type FieldKey = "email" | "name" | "password";
type FieldErrors = Partial<Record<FieldKey, string>>;

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export interface InlineAuthPanelProps {
  /** Label for the submit button in register mode. */
  submitLabel?: string;
  /** Called once the session is authenticated. */
  onDone?: (user: User) => void;
}

export function InlineAuthPanel({
  submitLabel = "Create account",
  onDone,
}: InlineAuthPanelProps) {
  const { register, login } = useSession();

  const [mode, setMode] = useState<Mode>("register");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const emailRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const clearError = (key: FieldKey) => {
    setFieldErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));
    if (formError) setFormError(null);
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    // This panel is rendered *inside* a host <form> on some screens, so the
    // submit must never bubble up and trigger the host's own handler.
    e.stopPropagation();
    setFormError(null);

    const errs: FieldErrors = {};
    const trimmedEmail = email.trim();
    if (!trimmedEmail) errs.email = "Enter your email to continue";
    else if (!isValidEmail(trimmedEmail)) errs.email = "Enter a valid email address";
    if (mode === "register" && !displayName.trim())
      errs.name = "Pick a display name others will see";
    if (!password) errs.password = "Enter a password";
    else if (mode === "register" && password.length < MIN_PASSWORD_LENGTH)
      errs.password = `Use at least ${MIN_PASSWORD_LENGTH} characters`;

    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      const order: FieldKey[] = ["email", "name", "password"];
      const first = order.find((k) => errs[k]);
      if (first === "email") emailRef.current?.focus();
      else if (first === "name") nameRef.current?.focus();
      else passwordRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const user =
        mode === "register"
          ? await register({
              email: trimmedEmail,
              displayName: displayName.trim(),
              password,
            })
          : await login({ email: trimmedEmail, password });
      onDone?.(user);
    } catch (err) {
      if (err instanceof ApiError) {
        if (mode === "register" && err.isConflict) {
          setMode("login");
          setFormError("That email is already registered — signing you in instead.");
          passwordRef.current?.focus();
        } else if (mode === "login" && err.isUnauthorized) {
          setFormError("Email or password is incorrect.");
          passwordRef.current?.focus();
        } else if (err.code === "network_error") {
          setFormError("Couldn't reach the server. Check the API is running.");
        } else {
          setFormError(err.message);
        }
      } else {
        setFormError("Something went wrong. Please try again.");
      }
      setSubmitting(false);
    }
  };

  return (
    // A <div> with an onSubmit-bearing inner form would be invalid when nested,
    // so this renders as a plain block and submits via the button's onClick.
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-1 rounded-lg border border-line bg-surface-2 p-1">
        {(["register", "login"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => {
              setMode(m);
              setFieldErrors({});
              setFormError(null);
            }}
            aria-pressed={mode === m}
            className={
              "rounded-md px-3 py-1.5 text-sm font-medium transition-colors " +
              (mode === m
                ? "bg-surface text-ink-strong shadow-sm"
                : "text-ink-muted hover:text-ink")
            }
          >
            {m === "register" ? "Create account" : "Sign in"}
          </button>
        ))}
      </div>

      <Field label="Email" required error={fieldErrors.email}>
        <Input
          ref={emailRef}
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            clearError("email");
          }}
          invalid={Boolean(fieldErrors.email)}
        />
      </Field>

      {mode === "register" && (
        <Field label="Display name" required error={fieldErrors.name}>
          <Input
            ref={nameRef}
            name="displayName"
            autoComplete="nickname"
            placeholder="e.g. Priya N."
            value={displayName}
            onChange={(e) => {
              setDisplayName(e.target.value);
              clearError("name");
            }}
            invalid={Boolean(fieldErrors.name)}
          />
        </Field>
      )}

      <Field label="Password" required error={fieldErrors.password}>
        <PasswordInput
          ref={passwordRef}
          name="password"
          autoComplete={mode === "register" ? "new-password" : "current-password"}
          placeholder={
            mode === "register" ? "At least 8 characters" : "Your password"
          }
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            clearError("password");
          }}
          invalid={Boolean(fieldErrors.password)}
        />
      </Field>

      {formError && (
        <div
          role="alert"
          className="rounded-lg border border-danger/40 bg-danger-soft px-3.5 py-2.5 text-sm text-danger-text"
        >
          {formError}
        </div>
      )}

      <Button
        type="button"
        size="lg"
        fullWidth
        loading={submitting}
        onClick={onSubmit}
      >
        {mode === "register" ? submitLabel : "Sign in"}
      </Button>
    </div>
  );
}
