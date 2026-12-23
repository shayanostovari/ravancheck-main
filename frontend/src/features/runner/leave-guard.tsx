import { useBlocker } from "@tanstack/react-router";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

/**
 * Warns before leaving with unsubmitted answers. In-app navigation gets a dialog the patient can
 * always dismiss by leaving; tab close or refresh uses the browser's own prompt, which browsers
 * may or may not show. It never traps the patient in the assessment.
 */
export function RunnerLeaveGuard({ when }: { when: boolean }) {
  const blocker = useBlocker({ shouldBlockFn: () => when, enableBeforeUnload: when, withResolver: true });
  const blocked = blocker.status === "blocked";
  return (
    <AlertDialog open={blocked} onOpenChange={(open) => !open && blocked && blocker.reset()}>
      <AlertDialogContent className="rn-dialog">
        <AlertDialogHeader className="text-right sm:text-right">
          <AlertDialogTitle>از آزمون خارج می‌شوید؟</AlertDialogTitle>
          <AlertDialogDescription>
            پاسخ‌های شما هنوز ثبت نشده‌اند و با خروج از این صفحه از بین می‌روند.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="rn-dialog-actions">
          <Button variant="outline" size="lg" onClick={() => blocked && blocker.proceed()}>
            خروج از آزمون
          </Button>
          <Button size="lg" onClick={() => blocked && blocker.reset()}>
            ماندن در آزمون
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
