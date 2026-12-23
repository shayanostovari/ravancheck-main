import { publicHead } from "@/lib/page-head";

export function dashboardHead(title: string, description: string) {
  return {
    meta: [
      ...publicHead(title, description).meta,
      { name: "robots", content: "noindex, nofollow, noarchive" },
    ],
  };
}
