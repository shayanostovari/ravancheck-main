import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/clinic/settings/")({
  beforeLoad: () => {
    throw redirect({ to: "/clinic/settings/profile", replace: true });
  },
});
