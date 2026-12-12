"use client";

import { FormEvent, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { InlineError } from "@/components/ui/inline-error";
import { ToastRegion } from "@/components/ui/toast-region";
import type { ApiEnvelope, UserInfo, ValidationIssue } from "@/lib/api/contracts";
import { safeReturnTo } from "@/lib/auth/safe-return";
import { issuesToFieldErrors } from "@/lib/validation/field-errors";

type ProfileField = "nickname" | "avatar" | "email" | "gender" | "bio" | "phone";
type ProfileValues = Record<ProfileField, string | number | null>;

const fields: ProfileField[] = [
  "nickname",
  "avatar",
  "email",
  "gender",
  "bio",
  "phone",
];

export function ProfileForm({ user }: { user: UserInfo }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [snapshot, setSnapshot] = useState(() => userValues(user));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [failureStatus, setFailureStatus] = useState<number | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = formValues(new FormData(form));
    const changes = changedValues(snapshot, values);
    setErrors({});
    setFailureStatus(null);

    if (Object.keys(changes).length === 0) {
      setMessage("资料没有变化");
      return;
    }

    setSubmitting(true);
    setMessage("");

    try {
      const response = await fetch("/api/users/info", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(changes),
      });
      const result = (await response.json()) as ApiEnvelope<unknown>;

      if (response.status === 401) {
        const returnTo = safeReturnTo("/account/profile");
        router.replace(`/login?returnTo=${encodeURIComponent(returnTo)}`);
        return;
      }

      if (!response.ok || result.code >= 400) {
        const issues = validationIssues(result.data);
        if (response.status === 422 && issues.length > 0) {
          const fieldErrors = issuesToFieldErrors(issues);
          setErrors(fieldErrors);
          if (focusFirstInvalidField(form, fieldErrors)) return;
          setMessage(result.message || "资料数据不符合要求");
          return;
        }
        if (response.status === 500 || response.status === 503) {
          setFailureStatus(response.status);
          return;
        }
        setMessage(result.message || "资料保存失败，请稍后重试");
        return;
      }

      const updatedUser = isUserInfo(result.data) ? result.data : null;
      setSnapshot(updatedUser ? userValues(updatedUser) : values);
      setMessage(result.message || "资料保存成功");
    } catch {
      setFailureStatus(503);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="account-form" onSubmit={handleSubmit} noValidate ref={formRef}>
      <ProfileInput label="用户名" name="username" defaultValue={user.username} disabled />
      <ProfileInput label="昵称" name="nickname" defaultValue={snapshot.nickname} maxLength={50} error={errors.nickname} />
      <ProfileInput label="头像地址" name="avatar" defaultValue={snapshot.avatar} maxLength={500} error={errors.avatar} />
      <ProfileInput label="邮箱" name="email" type="email" defaultValue={snapshot.email} error={errors.email} />

      <div className="account-field">
        <label htmlFor="profile-gender">性别</label>
        <select
          id="profile-gender"
          name="gender"
          defaultValue={String(snapshot.gender ?? "")}
          aria-invalid={errors.gender ? "true" : undefined}
          aria-describedby={errors.gender ? "profile-gender-error" : undefined}
        >
          <option value="">未设置</option>
          <option value="0">未知</option>
          <option value="1">男</option>
          <option value="2">女</option>
        </select>
        <FieldError field="gender" message={errors.gender} />
      </div>

      <div className="account-field account-field--wide">
        <label htmlFor="profile-bio">个人简介</label>
        <textarea
          id="profile-bio"
          name="bio"
          defaultValue={String(snapshot.bio ?? "")}
          maxLength={255}
          rows={5}
          aria-invalid={errors.bio ? "true" : undefined}
          aria-describedby={errors.bio ? "profile-bio-error" : undefined}
        />
        <FieldError field="bio" message={errors.bio} />
      </div>

      <ProfileInput label="手机号" name="phone" defaultValue={snapshot.phone} maxLength={20} error={errors.phone} />

      <ToastRegion className="account-message" message={message} />
      {failureStatus ? (
        <InlineError
          status={failureStatus}
          disabled={submitting}
          onAction={() => formRef.current?.requestSubmit()}
        />
      ) : null}
      <button className="account-submit" type="submit" disabled={submitting}>
        {submitting ? "保存中…" : "保存资料"}
      </button>
    </form>
  );
}

function ProfileInput({
  label,
  name,
  defaultValue,
  error,
  ...props
}: {
  label: string;
  name: string;
  defaultValue: string | number | null;
  error?: string;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "defaultValue" | "name">) {
  const id = `profile-${name}`;
  return (
    <div className="account-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        name={name}
        defaultValue={String(defaultValue ?? "")}
        aria-invalid={error ? "true" : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        {...props}
      />
      <FieldError field={name} message={error} />
    </div>
  );
}

function FieldError({ field, message }: { field: string; message?: string }) {
  return message ? (
    <p id={`profile-${field}-error`} className="account-field-error">
      {message}
    </p>
  ) : null;
}

function userValues(user: UserInfo): ProfileValues {
  return {
    nickname: user.nickname ?? null,
    avatar: user.avatar ?? null,
    email: user.email ?? null,
    gender: user.gender ?? null,
    bio: user.bio ?? null,
    phone: user.phone ?? null,
  };
}

function formValues(form: FormData): ProfileValues {
  return {
    nickname: nullableString(form.get("nickname")),
    avatar: nullableString(form.get("avatar")),
    email: nullableString(form.get("email")),
    gender: nullableGender(form.get("gender")),
    bio: nullableString(form.get("bio")),
    phone: nullableString(form.get("phone")),
  };
}

function nullableString(value: FormDataEntryValue | null): string | null {
  const normalized = typeof value === "string" ? value.trim() : "";
  return normalized || null;
}

function nullableGender(value: FormDataEntryValue | null): number | null {
  return typeof value === "string" && value !== "" ? Number(value) : null;
}

function changedValues(snapshot: ProfileValues, values: ProfileValues) {
  return fields.reduce<Partial<ProfileValues>>((changes, field) => {
    if (values[field] !== snapshot[field]) changes[field] = values[field] as never;
    return changes;
  }, {});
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
  const field = fields.find((name) => errors[name]);
  const control = field ? form.elements.namedItem(field) : null;
  if (!(control instanceof HTMLElement)) return false;
  control.focus();
  return true;
}

function isUserInfo(value: unknown): value is UserInfo {
  if (typeof value !== "object" || value === null) return false;
  const user = value as Record<string, unknown>;
  return typeof user.id === "number" && typeof user.username === "string";
}
