"use client";

import { FormEvent, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { InlineError } from "@/components/ui/inline-error";
import { ToastRegion } from "@/components/ui/toast-region";
import type { ApiEnvelope, ValidationIssue } from "@/lib/api/contracts";
import { safeReturnTo } from "@/lib/auth/safe-return";
import { issuesToFieldErrors } from "@/lib/validation/field-errors";

const passwordFields = ["oldPassword", "newPassword", "confirmPassword"] as const;

export function PasswordForm() {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [failureStatus, setFailureStatus] = useState<number | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const passwords = {
      oldPassword: String(data.get("oldPassword") ?? ""),
      newPassword: String(data.get("newPassword") ?? ""),
      confirmPassword: String(data.get("confirmPassword") ?? ""),
    };
    setErrors({});
    setMessage("");
    setFailureStatus(null);

    if (passwords.newPassword !== passwords.confirmPassword) {
      const mismatch = { confirmPassword: "两次输入的新密码不一致" };
      setErrors(mismatch);
      focusFirstInvalidField(form, mismatch);
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/users/password", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(passwords),
      });
      const result = (await response.json()) as ApiEnvelope<unknown>;

      if (response.status === 401) {
        const returnTo = safeReturnTo("/account/security");
        router.replace(`/login?returnTo=${encodeURIComponent(returnTo)}`);
        return;
      }

      if (!response.ok || result.code >= 400) {
        const issues = validationIssues(result.data);
        if (response.status === 422 && issues.length > 0) {
          const fieldErrors = issuesToFieldErrors(issues);
          setErrors(fieldErrors);
          if (focusFirstInvalidField(form, fieldErrors)) return;
          setMessage(result.message || "密码数据不符合要求");
          return;
        }
        if (response.status === 500 || response.status === 503) {
          setFailureStatus(response.status);
          return;
        }
        setMessage(result.message || "密码修改失败，请稍后重试");
        return;
      }

      router.replace("/login?passwordChanged=1");
    } catch {
      setFailureStatus(503);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="account-form account-form--security" onSubmit={handleSubmit} noValidate ref={formRef}>
      <PasswordInput label="旧密码" name="oldPassword" autoComplete="current-password" error={errors.oldPassword} />
      <PasswordInput label="新密码" name="newPassword" autoComplete="new-password" error={errors.newPassword} />
      <PasswordInput label="确认新密码" name="confirmPassword" autoComplete="new-password" error={errors.confirmPassword} />

      <ToastRegion className="account-message" message={message} />
      {failureStatus ? (
        <InlineError
          status={failureStatus}
          disabled={submitting}
          actionLabel="前往登录"
          description="密码修改结果可能已生效，请前往登录确认。"
          onAction={() => router.push("/login?passwordChanged=1")}
        />
      ) : null}
      <button className="account-submit" type="submit" disabled={submitting}>
        {submitting ? "修改中…" : "修改密码"}
      </button>
    </form>
  );
}

function PasswordInput({
  label,
  name,
  autoComplete,
  error,
}: {
  label: string;
  name: string;
  autoComplete: string;
  error?: string;
}) {
  const id = `password-${name}`;
  return (
    <div className="account-field account-field--wide">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        name={name}
        type="password"
        autoComplete={autoComplete}
        minLength={8}
        maxLength={128}
        required
        aria-invalid={error ? "true" : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      {error ? (
        <p id={`${id}-error`} className="account-field-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function validationIssues(data: unknown): ValidationIssue[] {
  return Array.isArray(data) ? data.filter(isValidationIssue) : [];
}

function isValidationIssue(value: unknown): value is ValidationIssue {
  if (typeof value !== "object" || value === null) return false;
  const issue = value as Record<string, unknown>;
  return (
    Array.isArray(issue.location) &&
    typeof issue.message === "string" &&
    typeof issue.type === "string"
  );
}

function focusFirstInvalidField(
  form: HTMLFormElement,
  errors: Record<string, string>,
): boolean {
  const field = passwordFields.find((name) => errors[name]);
  const control = field ? form.elements.namedItem(field) : null;
  if (!(control instanceof HTMLElement)) return false;
  control.focus();
  return true;
}
