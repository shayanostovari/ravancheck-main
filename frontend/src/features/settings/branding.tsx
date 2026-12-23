import { useRef, useState, type DragEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ImagePlus, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { acceptFile } from "@/lib/files";
import { ContentImage } from "@/features/content/media";
import { ListSkeleton } from "@/features/workspace/ui";
import { accountApi, accountQueries } from "@/services/account-api";
import type { PersonalBranding } from "@/types/account";
import { AccountError } from "./profile";
import { FormNotice, UnsavedChangesGuard, UploadProgressBar, useObjectUrl } from "./shared";

export function BrandingSettings() {
  const query = useQuery(accountQueries.branding());
  if (query.isPending) return <ListSkeleton rows={4} />;
  if (query.isError) return <AccountError error={query.error} onRetry={() => query.refetch()} />;
  return <LogoManager key={query.dataUpdatedAt} initial={query.data} />;
}

function LogoManager({ initial }: { initial: PersonalBranding }) {
  const [branding, setBranding] = useState(initial);
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const preview = useObjectUrl(file);
  const { capabilities, upload } = branding;
  const upload$ = useMutation({
    mutationFn: async (f: File) => (await accountApi()).uploadLogo(f, setProgress),
    onSuccess: (data) => {
      setBranding(data);
      setFile(null);
      setProgress(null);
      setMessage("لوگوی اختصاصی ذخیره شد.");
    },
    onError: () => setProgress(null),
  });
  const remove$ = useMutation({
    mutationFn: async () => (await accountApi()).removeLogo(),
    onSuccess: (data) => {
      setBranding(data);
      setMessage("لوگوی اختصاصی حذف شد.");
    },
  });
  const pick = (f: File | undefined) => {
    if (!f || !capabilities.canUpload) return;
    // Applies to the picker and to drag-and-drop, which ignores the input's accept hint.
    if (!acceptFile(f, branding.upload)) return;
    setMessage(null);
    upload$.reset();
    setFile(f);
  };
  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    pick(event.dataTransfer.files[0]);
  };
  const shown = preview ? { url: preview, alt: "پیش‌نمایش لوگوی انتخاب‌شده" } : branding.logo;
  const error = upload$.error ?? remove$.error;
  return (
    <div className="grid gap-5">
      <UnsavedChangesGuard when={!!file && !upload$.isPending} />
      <section className="ws-card set-card" aria-labelledby="logo-title">
        <div className="set-section-title">
          <ImagePlus className="size-5 text-primary" />
          <div>
            <h2 id="logo-title">لوگوی گزارش‌های شما</h2>
            {branding.guidance && <p>{branding.guidance}</p>}
          </div>
        </div>
        {!capabilities.canUpload && <FormNotice tone="error">اجازه تغییر لوگو برای حساب شما فراهم نشده است.</FormNotice>}
        <div className="set-logo-grid">
          <div className="set-logo-preview" aria-label="لوگوی فعلی">
            <ContentImage
              media={shown}
              eager
              fallback={
                <span className="grid justify-items-center gap-2 text-muted-foreground text-xs">
                  <ImagePlus className="size-7" />
                  لوگویی ثبت نشده است
                </span>
              }
            />
          </div>
          <div
            className={`set-dropzone ${dragging ? "set-dropzone-active" : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              if (capabilities.canUpload) setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
          >
            <Upload className="size-6 text-primary" />
            <p>فایل لوگو را اینجا رها کنید یا از دستگاه انتخاب کنید.</p>
            <input
              ref={input}
              type="file"
              className="sr-only"
              accept={upload.accept ?? undefined}
              aria-label="انتخاب فایل لوگو"
              onChange={(e) => {
                pick(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <Button type="button" variant="outline" size="sm" disabled={!capabilities.canUpload} onClick={() => input.current?.click()}>
              {branding.logo || file ? "جایگزینی لوگو" : "انتخاب فایل"}
            </Button>
            {upload.restrictions.length > 0 && (
              <ul className="set-requirements" aria-label="شرایط فایل">
                {upload.restrictions.map((r, i) => <li key={i}>{r}</li>)}
              </ul>
            )}
          </div>
        </div>
        {file && <p className="text-xs text-muted-foreground">فایل انتخاب‌شده: <bdi>{file.name}</bdi> · این پیش‌نمایش موقت است و هنوز ذخیره نشده است.</p>}
        <UploadProgressBar value={progress} />
        {error && <FormNotice tone="error">{error instanceof Error ? error.message : "ارسال لوگو ممکن نشد."}</FormNotice>}
        {message && <FormNotice tone="success">{message}</FormNotice>}
        <div className="set-actions">
          {branding.logo && !file ? (
            <Button type="button" variant="ghost" disabled={!capabilities.canRemove || remove$.isPending} onClick={() => remove$.mutate()}>
              <Trash2 />
              {remove$.isPending ? "در حال حذف…" : "حذف لوگو"}
            </Button>
          ) : file ? (
            <Button type="button" variant="ghost" onClick={() => setFile(null)}>لغو انتخاب</Button>
          ) : (
            <span>&nbsp;</span>
          )}
          <Button type="button" disabled={!file || upload$.isPending} onClick={() => file && upload$.mutate(file)}>
            {upload$.isPending ? "در حال ارسال…" : "ذخیره لوگو"}
          </Button>
        </div>
      </section>
      <section className="ws-card set-card" aria-labelledby="layout-preview-title">
        <h2 id="layout-preview-title" className="text-sm font-semibold">پیش‌نمایش جانمایی (نمونه، نه فایل PDF)</h2>
        <p className="text-xs text-muted-foreground leading-6">
          این طرح فقط محل احتمالی لوگو را نشان می‌دهد. فایل PDF و جانمایی نهایی را سرویس روانچک تولید و تعیین می‌کند.
        </p>
        <div className="set-report-mock" aria-hidden="true">
          <div className="set-report-head">
            <span className="set-report-logo">
              <ContentImage media={shown} fallback={<ImagePlus className="size-4" />} />
            </span>
            <span className="set-report-line w-32" />
          </div>
          <span className="set-report-line w-full" />
          <span className="set-report-line w-4/5" />
          <span className="set-report-line w-3/5" />
        </div>
      </section>
    </div>
  );
}
