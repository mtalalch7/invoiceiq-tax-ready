import { useState } from "react";
import { ArrowBigUp, Check, Circle, Eye, EyeOff } from "lucide-react";
import { looksLikeCapsLock, passwordChecks } from "@/lib/password";

type Props = {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: "new-password" | "current-password";
  /** Show the live password rules (when choosing a new password). */
  showRules?: boolean;
};

const input = "w-full rounded-md border border-input bg-background px-3 py-2.5 pr-11 outline-hidden focus:ring-2 focus:ring-ring";

/** Password box with a show/hide eye, a Caps Lock warning and optional live rules. */
export function PasswordInput({ id, label, value, onChange, autoComplete, showRules }: Props) {
  const [show, setShow] = useState(false);
  const [caps, setCaps] = useState(false);
  const checkCaps = (e: React.KeyboardEvent<HTMLInputElement>) => setCaps(e.getModifierState("CapsLock"));
  // Phone keyboards don't report Caps Lock, so also warn when the last letters typed are all capitals.
  const [focused, setFocused] = useState(false);
  const capsGuess = focused && looksLikeCapsLock(value);
  const warn = caps || capsGuess;
  const described = [caps || (focused && looksLikeCapsLock(value)) ? `${id}-caps` : null, showRules ? `${id}-rules` : null].filter(Boolean).join(" ") || undefined;

  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium">{label}</label>
      <div className="relative mt-1">
        <input
          id={id} type={show ? "text" : "password"} autoComplete={autoComplete} className={input} value={value}
          onChange={(e) => onChange(e.target.value)} onKeyDown={checkCaps} onKeyUp={checkCaps} onFocus={() => setFocused(true)} onBlur={() => { setCaps(false); setFocused(false); }}
          autoCapitalize="none" autoCorrect="off" spellCheck={false}
          aria-describedby={described}
        />
        <button
          type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Hide password" : "Show password"} aria-pressed={show}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground hover:text-foreground"
        >
          {show ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
        </button>
      </div>
      {warn && (
        <p id={`${id}-caps`} role="status" className="mt-1.5 flex items-center gap-1.5 text-sm text-review">
          <ArrowBigUp className="h-4 w-4" aria-hidden /> {caps ? "Caps Lock is on" : "Capital letters are on"}
        </p>
      )}
      {showRules && (
        <ul id={`${id}-rules`} className="mt-2 space-y-1 text-sm">
          {passwordChecks(value).map((c) => (
            <li key={c.label} className={`flex items-center gap-1.5 ${c.ok ? "text-primary" : "text-muted-foreground"}`}>
              {c.ok ? <Check className="h-4 w-4" aria-hidden /> : <Circle className="h-3.5 w-3.5" aria-hidden />}
              {c.label}<span className="sr-only">{c.ok ? " (done)" : " (not yet)"}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
