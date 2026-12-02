"use client";

import { useState } from "react";
import { cx } from "@/lib/cx";
import { Field, controlClass } from "./form";

/** Type a value and press Enter (or comma) to add it as a tag. */
export function TagInput({
  label,
  value,
  onChange,
  error,
  hint,
  required,
  placeholder,
}: {
  label: string;
  value: string[];
  onChange: (tags: string[]) => void;
  error?: string;
  hint?: string;
  required?: boolean;
  placeholder?: string;
}) {
  const [draft, setDraft] = useState("");

  function commit(raw: string) {
    const parts = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!parts.length) return;
    onChange([...new Set([...value, ...parts])]);
    setDraft("");
  }

  return (
    <Field label={label} error={error} hint={hint ?? "Type a skill and press Enter"} required={required}>
      {(id) => (
        <div>
          <input
            id={id}
            value={draft}
            placeholder={placeholder}
            aria-invalid={!!error}
            onChange={(e) => (e.target.value.includes(",") ? commit(e.target.value) : setDraft(e.target.value))}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                commit(draft);
              } else if (e.key === "Backspace" && !draft && value.length) {
                onChange(value.slice(0, -1));
              }
            }}
            onBlur={() => commit(draft)}
            className={cx(controlClass, error && "border-danger")}
          />
          {value.length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-1.5" aria-label={`${label} added`}>
              {value.map((tag) => (
                <li
                  key={tag}
                  className="inline-flex items-center gap-1 rounded-full bg-brand-soft py-0.5 pl-2.5 pr-1 text-xs text-brand"
                >
                  {tag}
                  <button
                    type="button"
                    aria-label={`Remove ${tag}`}
                    onClick={() => onChange(value.filter((t) => t !== tag))}
                    className="grid size-4 place-items-center rounded-full hover:bg-brand/20"
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Field>
  );
}
