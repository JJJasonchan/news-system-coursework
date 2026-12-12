import { useId, type ReactNode } from "react";

export function EmptyState({
  title,
  description,
  eyebrow,
  children,
  compact = false,
  className = "",
  headingLevel = 2,
}: {
  title: string;
  description: string;
  eyebrow?: string;
  children?: ReactNode;
  compact?: boolean;
  className?: string;
  headingLevel?: 1 | 2;
}) {
  const headingId = useId();
  const Heading = headingLevel === 1 ? "h1" : "h2";
  const classes = [
    "empty-state",
    compact ? "empty-state--compact" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <section className={classes} aria-labelledby={headingId}>
      {eyebrow ? <p className="home-eyebrow">{eyebrow}</p> : null}
      <Heading id={headingId}>{title}</Heading>
      <p>{description}</p>
      {children}
    </section>
  );
}
