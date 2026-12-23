import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { type ReactNode } from "react";

import appCss from "../styles.css?url";
import { Button } from "@/components/ui/button";
import { PublicLayout } from "@/components/layouts/public-layout";
import { publicRobotsContent } from "@/config/site";

// Signed-in areas and the patient runner keep their own minimal not-found screen.
const PRIVATE_PREFIXES = ["/dashboard", "/clinic", "/assessment/"];

function NotFoundComponent() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const isPrivate = PRIVATE_PREFIXES.some((prefix) => pathname.startsWith(prefix));
  const message = (
    <div className="max-w-md text-center">
      <h1 className="text-7xl font-bold text-foreground">۴۰۴</h1>
      <h2 className="mt-4 text-xl font-semibold text-foreground">صفحه پیدا نشد</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        این صفحه وجود ندارد یا نشانی آن تغییر کرده است.
      </p>
      <div className="mt-6">
        <Button asChild variant="brand" size="comfortable">
          <Link to="/">بازگشت به خانه</Link>
        </Button>
      </div>
    </div>
  );
  if (isPrivate)
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        {message}
      </div>
    );
  // Unknown public addresses keep the shared header and footer.
  return (
    <PublicLayout>
      <div className="flex min-h-[60vh] items-center justify-center px-4 py-16">{message}</div>
    </PublicLayout>
  );
}

function ErrorComponent({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">صفحه بارگذاری نشد</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          مشکلی در نمایش صفحه پیش آمده است. دوباره تلاش کنید یا به خانه بازگردید.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button
            variant="brand"
            size="comfortable"
            onClick={() => {
              router.invalidate();
              reset();
            }}
          >
            تلاش دوباره
          </Button>
          <Button asChild variant="soft" size="comfortable">
            <Link to="/">بازگشت به خانه</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    // Replace these placeholders with the app's name and description when first building the app.
    // Each content route, / included, must still set its own head(). Never add og:image or
    // twitter:image here: every page without its own would inherit the root's preview image.
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "روانچک | ارزیابی روان‌شناختی" },
      {
        name: "description",
        content: "روانچک؛ همراه حرفه‌ای روان‌شناسان در ارزیابی و شناخت مراجعین.",
      },
      { name: "author", content: "روانچک" },
      { name: "robots", content: publicRobotsContent },
      { property: "og:title", content: "روانچک | ارزیابی روان‌شناختی" },
      {
        property: "og:description",
        content: "همراه حرفه‌ای روان‌شناسان در ارزیابی و شناخت مراجعین.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.png", type: "image/png" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Vazirmatn:wght@300;400;500;600;700;800&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <Outlet />
    </QueryClientProvider>
  );
}
