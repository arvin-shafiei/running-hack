/**
 * Password strength scoring + a small advisory meter for the sign-up form.
 *
 * Deliberately lightweight (hackathon-grade). The hard gate on submit is only
 * the length minimum (`MIN_PASSWORD_LENGTH`), enforced by the form and surfaced
 * through the <Field> error (which wires aria-describedby / role="alert"). This
 * meter is a supplementary, `aria-live` visual hint — never the sole signal.
 * Styling uses design-system semantic tokens (see frontend/DESIGN.md).
 */

/** Minimum characters required to submit a new password. */
export const MIN_PASSWORD_LENGTH = 8;

export type PasswordScore = 0 | 1 | 2 | 3 | 4;

export interface PasswordAssessment {
  /** 0 (empty) … 4 (strong). Drives how many meter bars fill. */
  score: PasswordScore;
  /** Short human label for the current score. */
  label: string;
  /** True once the password clears the length minimum and may be submitted. */
  isAcceptable: boolean;
}

/**
 * Score a candidate password. Length is the gate; character variety only nudges
 * the advisory meter above the minimum.
 */
export function scorePassword(password: string): PasswordAssessment {
  if (!password) {
    return { score: 0, label: "", isAcceptable: false };
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return { score: 1, label: "Too short", isAcceptable: false };
  }

  let bonus = 0;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) bonus += 1;
  if (/\d/.test(password)) bonus += 1;
  if (/[^A-Za-z0-9]/.test(password)) bonus += 1;
  if (password.length >= 12) bonus += 1;

  const score = Math.min(4, 1 + bonus) as PasswordScore;
  const labels = ["Weak", "Weak", "Fair", "Good", "Strong"];
  return { score, label: labels[score], isAcceptable: true };
}

const SEGMENTS = 4;

/** Filled-bar color per score band. */
const barTone: Record<PasswordScore, string> = {
  0: "bg-line",
  1: "bg-danger",
  2: "bg-pot",
  3: "bg-brand",
  4: "bg-success",
};

/** Label text color per score band. */
const labelTone: Record<PasswordScore, string> = {
  0: "text-ink-subtle",
  1: "text-danger-text",
  2: "text-pot-text",
  3: "text-brand-text",
  4: "text-success-text",
};

/**
 * A four-segment strength meter with a label. Purely visual — it mirrors
 * `scorePassword` and reports progress to assistive tech via `aria-live`.
 */
export function PasswordStrengthMeter({ password }: { password: string }) {
  const { score, label } = scorePassword(password);

  return (
    <div className="mt-2">
      <div className="flex items-center gap-1" aria-hidden="true">
        {Array.from({ length: SEGMENTS }, (_, i) => (
          <span
            key={i}
            className={
              "h-1 flex-1 rounded-full transition-colors duration-200 " +
              (i < score ? barTone[score] : "bg-line")
            }
          />
        ))}
      </div>
      <p
        className={"mt-1 text-xs " + (password ? labelTone[score] : "text-ink-subtle")}
        aria-live="polite"
      >
        {password ? `Password strength: ${label}` : "Use 8+ characters"}
      </p>
    </div>
  );
}
