import { AlertCircle, Inbox, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
export function ContentLoading() {
  return (
    <div className="page-width section-space" aria-label="در حال دریافت اطلاعات" role="status">
      <Skeleton className="h-10 w-56 mb-8" />
      <div className="assessment-grid">
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-80 w-full" />
        ))}
      </div>
    </div>
  );
}
export function ContentError({ error, retry }: { error: Error; retry: () => void }) {
  return (
    <div className="page-width status-block" role="alert">
      <AlertCircle />
      <h2 className="text-xl mb-3">اطلاعات در دسترس نیست</h2>
      <p className="text-muted-foreground text-sm mb-6">{error.message}</p>
      <Button variant="soft" size="comfortable" onClick={retry}>
        <RefreshCw />
        تلاش دوباره
      </Button>
    </div>
  );
}
export function ContentEmpty({
  title = "آزمونی یافت نشد",
  text = "جست‌وجو یا دسته‌بندی دیگری را انتخاب کنید.",
}: {
  title?: string;
  text?: string;
}) {
  return (
    <div className="status-block">
      <Inbox />
      <h2 className="text-lg mb-2">{title}</h2>
      <p className="text-sm text-muted-foreground">{text}</p>
    </div>
  );
}
