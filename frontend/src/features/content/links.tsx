import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import type { Destination } from "@/types/content";
import { resolveDestination } from "@/features/content/adapter";

/** Renders a CMS destination only when it resolves to an approved route or safe URL. */
export function ContentLink({
  destination,
  children,
  className,
  onClick,
}: {
  destination: Destination;
  children: ReactNode;
  className?: string;
  onClick?: () => void;
}) {
  const safe = resolveDestination(destination);
  if (!safe) return null;
  if (safe.kind === "route")
    return (
      <Link to={safe.to} className={className} onClick={onClick} activeOptions={{ exact: true }}>
        {children}
      </Link>
    );
  const external = safe.href.startsWith("https:");
  return (
    <a
      href={safe.href}
      className={className}
      onClick={onClick}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
    >
      {children}
    </a>
  );
}
