"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { ApiError } from "@/lib/api";
import { useSession } from "@/lib/auth";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field, Input } from "@/components/ui/Field";
import { Money } from "@/components/ui/Money";
import { Avatar } from "@/components/ui/Avatar";
import { LogoMark } from "@/components/Logo";
import { PasswordInput } from "@/components/auth/PasswordInput";
import {
  MIN_PASSWORD_LENGTH,
  PasswordStrengthMeter,
} from "@/components/auth/passwordStrength";
import {
  IconArrowRight,
  IconCheck,
  IconShieldCheck,
  IconTrophy,
  IconUsers,
} from "@/components/ui/icons";

type Mode = "register" | "login";

type FieldKey = "email" | "name" | "password" | "confirm";
type FieldErrors = Partial<Record<FieldKey, string>>;

const PERKS = [
  { icon: <IconTrophy />, text: "Start or join a lobby and put a pot on the line" },
  { icon: <IconUsers />, text: "Race friends privately or match into public lobbies" },
  { icon: <IconShieldCheck />, text: "Every result verified before the pot pays out" },
];

/** Lightweight email shape check — the server is still the source of truth. */
function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export default function OnboardingPage() {
  const router = useRouter();
  const { status, user, register, login, signOut } = useSession();

  const [mode, setMode] = useState<Mode>("register");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  /** Set on a 401 login: red-flag both credential fields without per-field text. */
  const [credentialsInvalid, setCredentialsInvalid] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const emailRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const refs = {
    email: emailRef,
    name: nameRef,
    password: passwordRef,
    confirm: confirmRef,
  };

  // Already signed in — offer to continue.
  if (status === "authenticated" && user) {
    return (
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-16">
        <Card padding="lg" elevated className="text-center">
          <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full bg-success-soft text-success-text">
            <IconCheck className="h-6 w-6" />
          </span>
          <h1 className="mt-4 font-display text-xl font-bold text-ink-strong">
            You&apos;re all set
          </h1>
          <div className="mt-4 flex items-center justify-center gap-3 rounded-lg border border-line bg-surface-2 p-3">
            <Avatar name={user.displayName} src={user.avatarUrl} size="md" />
            <div className="text-left">
              <p className="text-sm font-medium text-ink">{user.displayName}</p>
              <p className="text-xs text-ink-subtle">
                Wallet{" "}
                <Money pence={user.walletPence} tone="pot" size="sm" /> · play money
              </p>
            </div>
          </div>
          <div className="mt-6 flex flex-col gap-2">
            <Button
              href="/lobbies"
              size="lg"
              fullWidth
              iconRight={<IconArrowRight />}
            >
              Go to lobbies
            </Button>
            <Button variant="ghost" size="sm" onClick={() => signOut()}>
              Sign out
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  /** Clear a single field's error plus the form-level error as the user types. */
  const clearError = (key: FieldKey) => {
    setFieldErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));
    if (formError) setFormError(null);
    if (credentialsInvalid) setCredentialsInvalid(false);
  };

  /** Validate the current mode; returns the errors and focuses the first one. */
  const validate = (): FieldErrors => {
    const next: FieldErrors = {};
    const trimmedEmail = email.trim();

    if (!trimmedEmail) next.email = "Enter your email to continue";
    else if (!isValidEmail(trimmedEmail))
      next.email = "Enter a valid email address";

    if (mode === "register") {
      if (!displayName.trim())
        next.name = "Pick a display name others will see";

      if (!password) next.password = "Create a password";
      else if (password.length < MIN_PASSWORD_LENGTH)
        next.password = `Use at least ${MIN_PASSWORD_LENGTH} characters`;

      if (!next.password) {
        if (!confirmPassword) next.confirm = "Re-enter your password to confirm";
        else if (confirmPassword !== password)
          next.confirm = "Passwords don't match";
      }
    } else {
      if (!password) next.password = "Enter your password";
    }

    return next;
  };

  const focusFirstError = (errors: FieldErrors) => {
    const order: FieldKey[] = ["email", "name", "password", "confirm"];
    const first = order.find((k) => errors[k]);
    if (first) refs[first].current?.focus();
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setCredentialsInvalid(false);

    const errors = validate();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      focusFirstError(errors);
      return;
    }

    setSubmitting(true);
    try {
      if (mode === "register") {
        await register({
          email: email.trim(),
          displayName: displayName.trim(),
          password,
        });
      } else {
        await login({ email: email.trim(), password });
      }
      router.push("/lobbies");
    } catch (err) {
      if (err instanceof ApiError) {
        if (mode === "register" && err.isConflict) {
          setFieldErrors((prev) => ({
            ...prev,
            email: "An account already uses this email",
          }));
          setFormError(
            "This email is already registered. Try signing in instead.",
          );
          emailRef.current?.focus();
        } else if (mode === "login" && err.isUnauthorized) {
          setCredentialsInvalid(true);
          setFormError("Email or password is incorrect.");
          passwordRef.current?.focus();
        } else if (err.code === "network_error") {
          setFormError(
            "Couldn't reach the server. Check that the API is running, then try again.",
          );
        } else {
          setFormError(err.message);
        }
      } else {
        setFormError("Something went wrong. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const switchMode = (next: Mode) => {
    if (next === mode) return;
    setMode(next);
    setPassword("");
    setConfirmPassword("");
    setFieldErrors({});
    setFormError(null);
    setCredentialsInvalid(false);
  };

  const emailInvalid = Boolean(fieldErrors.email) || credentialsInvalid;
  const passwordInvalid =
    Boolean(fieldErrors.password) || (mode === "login" && credentialsInvalid);

  return (
    <div className="mx-auto grid w-full max-w-5xl flex-1 items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-2 lg:gap-16 lg:py-20">
      {/* Left — the reason to sign up */}
      <div className="hidden flex-col lg:flex">
        <LogoMark className="h-11 w-11" />
        <h1 className="mt-6 text-balance font-display text-display-sm font-extrabold text-ink-strong">
          Claim your seat at the pot
        </h1>
        <p className="mt-4 max-w-md text-lg leading-relaxed text-ink-muted">
          Create an account to start lobbies, stake in, and settle challenges
          with your friends. It takes about ten seconds.
        </p>
        <ul className="mt-8 flex flex-col gap-4">
          {PERKS.map((perk) => (
            <li key={perk.text} className="flex items-start gap-3">
              <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand-text [&>svg]:h-[18px] [&>svg]:w-[18px]">
                {perk.icon}
              </span>
              <span className="text-sm leading-relaxed text-ink">{perk.text}</span>
            </li>
          ))}
        </ul>
        <div className="mt-8 inline-flex w-fit items-center gap-2 rounded-full border border-line bg-surface-2 px-3.5 py-1.5 text-sm text-ink-muted">
          <span>New wallets get</span>
          <Money pence={5000} compact tone="pot" weight="semibold" />
          <span>in play money</span>
        </div>
      </div>

      {/* Right — the form */}
      <div className="w-full">
        <Card padding="lg" elevated>
          <div className="lg:hidden">
            <LogoMark className="h-10 w-10" />
          </div>
          <h2 className="mt-4 font-display text-2xl font-bold text-ink-strong lg:mt-0">
            {mode === "register" ? "Create your account" : "Welcome back"}
          </h2>
          <p className="mt-1.5 text-sm text-ink-muted">
            {mode === "register"
              ? "Pick a display name and a password to get started."
              : "Sign in with your email and password."}
          </p>

          {/* Mode toggle */}
          <div className="mt-6 grid grid-cols-2 gap-1 rounded-lg border border-line bg-surface-2 p-1">
            {(["register", "login"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => switchMode(m)}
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

          <form onSubmit={onSubmit} className="mt-6 flex flex-col gap-4" noValidate>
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
                invalid={emailInvalid}
              />
            </Field>

            {mode === "register" && (
              <Field
                label="Display name"
                required
                hint="This is how you'll show up on leaderboards."
                error={fieldErrors.name}
              >
                <Input
                  ref={nameRef}
                  name="displayName"
                  type="text"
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

            <div>
              <Field label="Password" required error={fieldErrors.password}>
                <PasswordInput
                  ref={passwordRef}
                  name="password"
                  autoComplete={
                    mode === "register" ? "new-password" : "current-password"
                  }
                  placeholder={
                    mode === "register"
                      ? "At least 8 characters"
                      : "Your password"
                  }
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    clearError("password");
                  }}
                  invalid={passwordInvalid}
                />
              </Field>
              {mode === "register" && <PasswordStrengthMeter password={password} />}
            </div>

            {mode === "register" && (
              <Field
                label="Confirm password"
                required
                error={fieldErrors.confirm}
              >
                <PasswordInput
                  ref={confirmRef}
                  name="confirmPassword"
                  autoComplete="new-password"
                  placeholder="Re-enter your password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    clearError("confirm");
                  }}
                  invalid={Boolean(fieldErrors.confirm)}
                />
              </Field>
            )}

            {formError && (
              <div
                role="alert"
                className="rounded-lg border border-danger/40 bg-danger-soft px-3.5 py-2.5 text-sm text-danger-text"
              >
                {formError}
              </div>
            )}

            <Button type="submit" size="lg" fullWidth loading={submitting}>
              {mode === "register" ? "Create account" : "Sign in"}
            </Button>
          </form>

          <p className="mt-4 text-center text-sm text-ink-muted">
            {mode === "register" ? (
              <>
                Already have an account?{" "}
                <button
                  type="button"
                  onClick={() => switchMode("login")}
                  className="font-semibold text-brand-text underline-offset-2 hover:underline"
                >
                  Sign in
                </button>
              </>
            ) : (
              <>
                New here?{" "}
                <button
                  type="button"
                  onClick={() => switchMode("register")}
                  className="font-semibold text-brand-text underline-offset-2 hover:underline"
                >
                  Create an account
                </button>
              </>
            )}
          </p>

          <p className="mt-4 text-center text-xs leading-relaxed text-ink-subtle">
            By continuing you agree this is a play-money scaffold. No card, no
            real funds.
          </p>
        </Card>
      </div>
    </div>
  );
}
