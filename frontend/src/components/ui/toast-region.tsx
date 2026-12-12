export function ToastRegion({
  message,
  className = "",
}: {
  message: string;
  className?: string;
}) {
  if (!message) return null;

  return (
    <p
      className={["toast-region", className].filter(Boolean).join(" ")}
      role="status"
      aria-live="polite"
      aria-atomic="true"
    >
      {message}
    </p>
  );
}
