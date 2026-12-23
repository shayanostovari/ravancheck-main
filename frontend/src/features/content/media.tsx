import { useState, type ReactNode } from "react";
import type { MediaAsset } from "@/types/content";

/** Backend image with neutral fallback for missing or failed media. Never external services. */
export function ContentImage({
  media,
  fallback,
  eager,
  className,
}: {
  media: MediaAsset | null;
  fallback: ReactNode;
  eager?: boolean;
  className?: string;
}) {
  // Remember which URL failed so a replaced image gets a fresh attempt.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  if (!media || failedUrl === media.url) return <>{fallback}</>;
  return (
    <img
      src={media.url}
      alt={media.alt}
      width={media.width ?? undefined}
      height={media.height ?? undefined}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      className={className}
      onError={() => setFailedUrl(media.url)}
    />
  );
}
