import { publicHead } from "@/lib/page-head";

/** Sign-in pages are reachable without an account but are kept out of search indexes. */
export function authHead(title: string, description: string) {
  return {
    meta: [...publicHead(title, description).meta, { name: "robots", content: "noindex, nofollow" }],
  };
}
