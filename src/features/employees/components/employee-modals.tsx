"use client";

import { useState } from "react";
import { Alert, Button, Modal, SelectField, TextField } from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import { ROLE_KEYS, ROLE_LABELS } from "@/lib/types";
import type { Employee, RoleKey } from "@/lib/types";

type EmployeeForm = { full_name: string; email: string; role: RoleKey; job_title: string; department: string };
const EMPTY: EmployeeForm = { full_name: "", email: "", role: "employee", job_title: "", department: "" };

function RoleSelect({
  value,
  onChange,
  disabled,
}: {
  value: RoleKey;
  onChange: (r: RoleKey) => void;
  disabled?: boolean;
}) {
  return (
    <SelectField label="Role" value={value} disabled={disabled} onChange={(e) => onChange(e.target.value as RoleKey)}>
      {ROLE_KEYS.map((r) => (
        <option key={r} value={r}>
          {ROLE_LABELS[r]}
        </option>
      ))}
    </SelectField>
  );
}

export function AddEmployeeModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (email: string, password: string | null) => void;
}) {
  const [form, setForm] = useState<EmployeeForm>(EMPTY);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);

  const set = (k: keyof EmployeeForm) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setFieldErrors({});
    try {
      const res = await api.post<{ email: string; email_sent: boolean; temporary_password?: string }>(
        "/employees/",
        form,
      );
      // The password is only returned when the welcome email could not be delivered.
      onCreated(res.email, res.email_sent ? null : (res.temporary_password ?? null));
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(err.errors);
        if (!Object.keys(err.errors).length) setError(err.message);
      } else setError("Could not add employee.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open title="Add employee" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        {error && <Alert>{error}</Alert>}
        <TextField
          label="Full name"
          required
          value={form.full_name}
          onChange={set("full_name")}
          error={fieldErrors.full_name?.[0]}
        />
        <TextField
          label="Work email"
          type="email"
          required
          value={form.email}
          onChange={set("email")}
          error={fieldErrors.email?.[0]}
        />
        <RoleSelect value={form.role} onChange={(role) => setForm((f) => ({ ...f, role }))} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Job title" value={form.job_title} onChange={set("job_title")} />
          <TextField label="Department" value={form.department} onChange={set("department")} />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            Add employee
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function EditEmployeeModal({
  employee,
  isSelf,
  onClose,
  onSaved,
}: {
  employee: Employee;
  isSelf: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState(() => ({
    full_name: employee?.full_name ?? "",
    role: (employee?.role ?? "employee") as RoleKey,
    job_title: employee?.job_title ?? "",
    department: employee?.department ?? "",
  }));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api.patch(`/employees/${employee.id}/`, form);
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save changes.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open title="Edit employee" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        {error && <Alert>{error}</Alert>}
        <TextField
          label="Full name"
          required
          value={form.full_name}
          onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))}
        />
        <RoleSelect value={form.role} disabled={isSelf} onChange={(role) => setForm((f) => ({ ...f, role }))} />
        {isSelf && <p className="-mt-2 text-xs text-muted">You cannot change your own role.</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Job title"
            value={form.job_title}
            onChange={(e) => setForm((f) => ({ ...f, job_title: e.target.value }))}
          />
          <TextField
            label="Department"
            value={form.department}
            onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            Save changes
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/** Confirmation after an employee is added: the sign-in details are emailed, with a manual fallback. */
export function CredentialsModal({
  credentials,
  onClose,
}: {
  credentials: { email: string; password: string | null } | null;
  onClose: () => void;
}) {
  const { password } = credentials ?? {};
  return (
    <Modal open={!!credentials} title="Employee added" onClose={onClose}>
      {credentials && (
        <div className="space-y-4">
          {password ? (
            <>
              <p className="text-sm text-muted">
                We could not email {credentials.email}. Share these sign-in details with them directly. The temporary
                password is shown only once, and they will be asked to choose their own when they sign in.
              </p>
              <dl className="space-y-3 rounded-lg bg-surface-muted p-4 text-sm">
                <div>
                  <dt className="text-xs text-muted">Email</dt>
                  <dd className="font-medium">{credentials.email}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Temporary password</dt>
                  <dd className="font-mono font-medium">{password}</dd>
                </div>
              </dl>
            </>
          ) : (
            <p className="text-sm text-muted">
              We emailed {credentials.email} their sign-in email and a temporary password. They will be asked to choose
              their own password the first time they sign in.
            </p>
          )}
          <div className="flex justify-end gap-2">
            {password && (
              <Button variant="secondary" onClick={() => navigator.clipboard?.writeText(password).catch(() => {})}>
                Copy password
              </Button>
            )}
            <Button onClick={onClose}>Done</Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
