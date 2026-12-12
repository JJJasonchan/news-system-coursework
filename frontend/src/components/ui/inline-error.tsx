import { userMessageForStatus } from "@/lib/api/user-message";

const actionLabels = {
  login: "重新登录",
  retry: "重试",
  refresh: "刷新",
  home: "返回首页",
} as const;

export function InlineError({
  status,
  onAction,
  disabled = false,
  actionLabel,
  description,
}: {
  status: number;
  onAction: () => void;
  disabled?: boolean;
  actionLabel?: string;
  description?: string;
}) {
  const message = userMessageForStatus(status);

  return (
    <div className="inline-error" role="alert">
      <p>{message.title}</p>
      {description ? <p>{description}</p> : null}
      <button type="button" onClick={onAction} disabled={disabled}>
        {actionLabel ?? actionLabels[message.action]}
      </button>
    </div>
  );
}
