import { useRef } from "react";
import { Paperclip, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { acceptFile } from "@/lib/files";
import { fileSize } from "@/features/workspace/ui";
import type { SupportConfiguration } from "@/types/support";

/** Local attachment selection only; files are sent to Django on submit and never stored here. */
export function AttachmentPicker({
  files,
  onChange,
  config,
  disabled,
}: {
  files: File[];
  onChange: (files: File[]) => void;
  config: SupportConfiguration["attachments"];
  disabled?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const full = config.maxFiles !== null && files.length >= config.maxFiles;
  return (
    <div className="grid gap-2">
      <input
        ref={input}
        type="file"
        multiple
        className="sr-only"
        accept={config.accept ?? undefined}
        aria-label="انتخاب پیوست"
        onChange={(e) => {
          const picked = Array.from(e.target.files ?? []).filter((file) => acceptFile(file, config));
          const next = [...files, ...picked];
          onChange(config.maxFiles === null ? next : next.slice(0, config.maxFiles));
          e.target.value = "";
        }}
      />
      <div>
        <Button type="button" variant="outline" size="sm" disabled={disabled || full} onClick={() => input.current?.click()}>
          <Paperclip />
          افزودن پیوست
        </Button>
      </div>
      {config.restrictions.length > 0 && (
        <ul className="set-requirements">
          {config.restrictions.map((r, i) => <li key={i}>{r}</li>)}
        </ul>
      )}
      {files.length > 0 && (
        <ul className="sup-files" aria-label="پیوست‌های انتخاب‌شده">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`}>
              <bdi className="min-w-0 truncate">{f.name}</bdi>
              <small>{fileSize(f.size)}</small>
              <Button type="button" variant="ghost" size="icon" className="size-7" aria-label={`حذف ${f.name}`} onClick={() => onChange(files.filter((_, j) => j !== i))}>
                <X />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
