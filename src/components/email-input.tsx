import { useState, type InputHTMLAttributes } from "react";
import { emailSuggestions } from "@/lib/email-suggest";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> & {
  value: string;
  onValueChange: (value: string) => void;
};

/** Email box that, once "@" is typed, offers gmail.com, yahoo.com, outlook.com… as one-tap chips underneath. */
export function EmailInput({ value, onValueChange, onFocus, onBlur, ...rest }: Props) {
  const [focused, setFocused] = useState(false);
  const suggestions = focused ? emailSuggestions(value) : [];
  return (
    <>
      <input
        {...rest}
        type="email"
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
        onFocus={(e) => { setFocused(true); onFocus?.(e); }}
        onBlur={(e) => { setFocused(false); onBlur?.(e); }}
      />
      {suggestions.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Email suggestions">
          {suggestions.map((s) => (
            <button
              key={s}
              type="button"
              // Keep focus in the box so the chip click lands before blur hides the list.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onValueChange(s)}
              className="rounded-full border border-border bg-muted px-3 py-1 text-xs font-medium text-foreground hover:border-primary hover:bg-accent"
            >
              {s}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
