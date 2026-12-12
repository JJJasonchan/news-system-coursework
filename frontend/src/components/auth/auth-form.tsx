"use client";

import { Eye, EyeOff } from "lucide-react";
import { FormEvent, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { InlineError } from "@/components/ui/inline-error";
import { ToastRegion } from "@/components/ui/toast-region";
import { safeReturnTo } from "@/lib/auth/safe-return";

type AuthMode = "login" | "register";

type AuthFormProps = {
  mode: AuthMode;
  returnTo: string;
};

type AuthResponse = {
  code: number;
  message: string;
  data: unknown;
};

type ValidationIssue = {
  location: Array<string | number>;
  message: string;
};

type CredentialField = "username" | "password";

export function AuthForm({ mode, returnTo }: AuthFormProps) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [issues, setIssues] = useState<ValidationIssue[]>([]);
  const [failureStatus, setFailureStatus] = useState<number | null>(null);
  const isLogin = mode === "login";
  const actionLabel = isLogin ? "登录" : "注册";
  const usernameIssues = issues.filter(
    (issue) => issueField(issue) === "username",
  );
  const passwordIssues = issues.filter(
    (issue) => issueField(issue) === "password",
  );
  const formIssues = issues.filter((issue) => issueField(issue) === null);

  function continueAfterFailure() {
    if (isLogin) {
      formRef.current?.requestSubmit();
      return;
    }
    const destination = safeReturnTo(returnTo);
    router.push(`/login?returnTo=${encodeURIComponent(destination)}`);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setMessage("");
    setIssues([]);
    setFailureStatus(null);

    const formElement = event.currentTarget;
    const form = new FormData(formElement);

    try {
      const response = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          username: form.get("username"),
          password: form.get("password"),
        }),
      });
      const result = (await response.json()) as AuthResponse;

      if (!response.ok || result.code >= 400) {
        const validationIssues = Array.isArray(result.data)
          ? result.data.filter(isValidationIssue)
          : [];
        if (response.status === 422 && validationIssues.length > 0) {
          setMessage("");
          setIssues(validationIssues);
          focusFirstInvalidCredential(formElement, validationIssues);
        } else if (response.status === 500 || response.status === 503) {
          setFailureStatus(response.status);
        } else {
          setMessage(result.message || "请求失败，请稍后重试");
        }
        return;
      }

      setMessage(result.message || `${actionLabel}成功`);
      router.replace(safeReturnTo(returnTo));
    } catch {
      setFailureStatus(503);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="auth-form" onSubmit={handleSubmit} ref={formRef}>
      <div className="auth-field">
        <label htmlFor={`${mode}-username`}>用户名</label>
        <input
          id={`${mode}-username`}
          name="username"
          type="text"
          autoComplete="username"
          minLength={3}
          maxLength={50}
          pattern="[a-zA-Z0-9_]+"
          aria-invalid={usernameIssues.length > 0 || undefined}
          aria-describedby={
            usernameIssues.length > 0 ? `${mode}-username-errors` : undefined
          }
          required
        />
        {usernameIssues.length > 0 ? (
          <IssueList
            id={`${mode}-username-errors`}
            label="用户名错误"
            issues={usernameIssues}
          />
        ) : null}
      </div>

      <div className="auth-field">
        <label htmlFor={`${mode}-password`}>密码</label>
        <div className="password-field">
          <input
            id={`${mode}-password`}
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete={isLogin ? "current-password" : "new-password"}
            minLength={8}
            maxLength={128}
            aria-invalid={passwordIssues.length > 0 || undefined}
            aria-describedby={
              passwordIssues.length > 0
                ? `${mode}-password-errors`
                : undefined
            }
            required
          />
          <button
            className="password-toggle"
            type="button"
            aria-label={showPassword ? "隐藏密码" : "显示密码"}
            aria-pressed={showPassword}
            onClick={() => setShowPassword((visible) => !visible)}
          >
            {showPassword ? (
              <EyeOff aria-hidden="true" size={19} />
            ) : (
              <Eye aria-hidden="true" size={19} />
            )}
          </button>
        </div>
        {passwordIssues.length > 0 ? (
          <IssueList
            id={`${mode}-password-errors`}
            label="密码错误"
            issues={passwordIssues}
          />
        ) : null}
      </div>

      <ToastRegion className="auth-message" message={message} />

      {failureStatus ? (
        <InlineError
          status={failureStatus}
          disabled={submitting}
          actionLabel={isLogin ? undefined : "前往登录"}
          description={
            isLogin ? undefined : "注册结果可能已生效，请前往登录确认。"
          }
          onAction={continueAfterFailure}
        />
      ) : null}

      {formIssues.length > 0 ? (
        <IssueList label="表单错误" issues={formIssues} />
      ) : null}

      <button className="auth-submit" type="submit" disabled={submitting}>
        {submitting ? `${actionLabel}中…` : actionLabel}
      </button>
    </form>
  );
}

function focusFirstInvalidCredential(
  form: HTMLFormElement,
  issues: ValidationIssue[],
) {
  const field = (["username", "password"] as const).find((name) =>
    issues.some((issue) => issueField(issue) === name),
  );
  const control = field ? form.elements.namedItem(field) : null;
  if (control instanceof HTMLElement) control.focus();
}

function issueField(issue: ValidationIssue): CredentialField | null {
  const field = issue.location[issue.location.length - 1];
  return field === "username" || field === "password" ? field : null;
}

function isValidationIssue(value: unknown): value is ValidationIssue {
  if (typeof value !== "object" || value === null) return false;
  const issue = value as Record<string, unknown>;
  return Array.isArray(issue.location) && typeof issue.message === "string";
}

function IssueList({
  id,
  label,
  issues,
}: {
  id?: string;
  label: string;
  issues: ValidationIssue[];
}) {
  return (
    <ul
      id={id}
      className={id ? "auth-field-errors" : "auth-errors"}
      aria-label={label}
    >
      {issues.map((issue, index) => (
        <li key={`${issue.location.join("-")}-${index}`}>{issue.message}</li>
      ))}
    </ul>
  );
}
