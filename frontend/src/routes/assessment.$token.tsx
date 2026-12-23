import { createFileRoute } from "@tanstack/react-router";
import { publicHead } from "@/lib/page-head";
import { RunnerLeaveGuard } from "@/features/runner/leave-guard";
import { AssessmentRunnerPage } from "@/features/runner/runner";

// Patient assessment stays client-only: SSR never calls Django with the token or includes
// assessment content. The private no-store/no-referrer response is enforced by server middleware.
export const Route = createFileRoute("/assessment/$token")({
  ssr: false,
  head: () => ({
    meta: [
      ...publicHead("پاسخ به آزمون", "صفحه پاسخ‌دهی به آزمون روانچک.").meta,
      { name: "robots", content: "noindex, nofollow, noarchive" },
      // The link is a credential: keep it out of referrers sent to any other origin.
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: AssessmentRoute,
});

function AssessmentRoute() {
  const { token } = Route.useParams();
  // Remounting per token guarantees a new link never inherits another attempt's answers.
  return <AssessmentRunnerPage key={token} token={token} leaveGuard={RunnerLeaveGuard} />;
}
