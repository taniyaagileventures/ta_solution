"use client";

import { useId } from "react";
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { cx } from "@/lib/cx";

export const inputStyles =
  "h-10 w-full rounded-lg border border-border-strong bg-surface px-3 text-sm shadow-sm outline-none transition placeholder:text-muted/70 focus:border-brand focus:ring-2 focus:ring-brand/25 disabled:opacity-60";

export function Field({
  label,
  error,
  hint,
  required,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium text-ink">
        {label}
        {required && (
          <span className="ml-0.5 text-danger" aria-hidden>
            *
          </span>
        )}
      </label>
      {children(id)}
      {error ? (
        <p className="text-xs text-danger" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export function TextField({
  label,
  error,
  hint,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string; hint?: string }) {
  return (
    <Field label={label} error={error} hint={hint} required={rest.required}>
      {(id) => <input id={id} {...rest} aria-invalid={!!error} className={cx(inputStyles, error && "border-danger")} />}
    </Field>
  );
}

export function TextAreaField({
  label,
  error,
  hint,
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; error?: string; hint?: string }) {
  return (
    <Field label={label} error={error} hint={hint} required={rest.required}>
      {(id) => (
        <textarea
          id={id}
          rows={4}
          {...rest}
          aria-invalid={!!error}
          className={cx(inputStyles, "h-auto py-2", error && "border-danger")}
        />
      )}
    </Field>
  );
}

export function SelectField({
  label,
  error,
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string; error?: string }) {
  return (
    <Field label={label} error={error} required={rest.required}>
      {(id) => (
        <select id={id} {...rest} className={cx(inputStyles, "pr-8")}>
          {children}
        </select>
      )}
    </Field>
  );
}

export const controlClass = inputStyles;
