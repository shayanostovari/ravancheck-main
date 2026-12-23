import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";
import { getRouter } from "@/router";

// Match routes without running loaders or rendering: loaders may need a server or
// network the test run lacks, and jsdom never loads the stylesheets React waits on.
describe("App routing", () => {
  it("does not prefetch protected loaders from public navigation intent", () => {
    expect(getRouter().options.defaultPreload).toBe(false);
  });

  it("matches a page for / instead of falling back to not found", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    const matches = router.matchRoutes("/");

    expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
  });
  it("keeps the private dashboard separate from the public home", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    expect(router.matchRoutes("/dashboard").at(-1)?.routeId).toBe("/dashboard/");
    expect(router.matchRoutes("/").at(-1)?.routeId).toBe("/");
  });
  it("matches every Phase 4 subscription and transaction route", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    expect(router.matchRoutes("/dashboard/subscription").at(-1)?.routeId).toBe(
      "/dashboard/subscription/",
    );
    expect(router.matchRoutes("/dashboard/subscription/plans").at(-1)?.routeId).toBe(
      "/dashboard/subscription/plans",
    );
    expect(router.matchRoutes("/dashboard/payment/result").at(-1)?.routeId).toBe(
      "/dashboard/payment/result",
    );
    expect(router.matchRoutes("/dashboard/transactions").at(-1)?.routeId).toBe(
      "/dashboard/transactions/",
    );
  });
});
