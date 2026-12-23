import { useQuery } from "@tanstack/react-query";
import { getPublicContent } from "@/services/public-api";

export const publicContentQueryOptions = () => ({
    queryKey: ["public-content"],
    queryFn: ({ signal }: { signal: AbortSignal }) => getPublicContent(signal),
    staleTime: 300_000,
    retry: false,
  });

// Public route loaders prefetch the same query so the published content is in server HTML.
export function usePublicContent() {
  return useQuery(publicContentQueryOptions());
}
