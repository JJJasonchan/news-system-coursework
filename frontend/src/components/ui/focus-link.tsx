import Link, { type LinkProps } from "next/link";
import type { AnchorHTMLAttributes } from "react";

type FocusLinkProps = LinkProps &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, keyof LinkProps>;

export function FocusLink({ className, ...props }: FocusLinkProps) {
  return (
    <Link
      className={["focus-link", className].filter(Boolean).join(" ")}
      {...props}
    />
  );
}
