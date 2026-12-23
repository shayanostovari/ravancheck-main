import { useState } from "react";
import { Image, Info, PlayCircle, TriangleAlert } from "lucide-react";
import type { RichTextBlock } from "@/types/content";
import { ContentImage } from "@/features/content/media";

// Approved video providers: the embed address is built here from a validated identifier, so CMS
// content can never point a frame at an arbitrary site.
const VIDEO_EMBED: Record<"aparat", (id: string) => string> = {
  aparat: (id) => `https://www.aparat.com/video/video/embed/videohash/${id}/vt/frame`,
};

function Video({ block }: { block: Extract<RichTextBlock, { type: "video" }> }) {
  // Nothing is requested from the video provider until the reader asks for it.
  const [open, setOpen] = useState(false);
  const title = block.title ?? "ویدیو";
  return (
    <figure className="rt-figure">
      <div className="rt-video">
        {open ? (
          <iframe
            src={VIDEO_EMBED[block.provider](block.videoId)}
            title={title}
            loading="lazy"
            referrerPolicy="no-referrer"
            sandbox="allow-scripts allow-same-origin allow-presentation"
            allow="fullscreen"
          />
        ) : (
          <button type="button" onClick={() => setOpen(true)}>
            <PlayCircle aria-hidden />
            <span>نمایش ویدیو</span>
            <small>با انتخاب این گزینه، ویدیو از سرویس آپارات بارگذاری می‌شود.</small>
          </button>
        )}
      </div>
      {block.title && <figcaption>{block.title}</figcaption>}
    </figure>
  );
}

/** Structured rich content rendered as plain React text nodes; HTML is never interpreted. */
export function RichText({ blocks, className }: { blocks: RichTextBlock[]; className?: string }) {
  return (
    <div className={`rich-text ${className ?? ""}`}>
      {blocks.map((block, i) => {
        switch (block.type) {
          case "heading": {
            const Tag = block.level === 3 ? "h3" : "h2";
            return (
              <Tag key={i} id={block.id} tabIndex={-1}>
                {block.text}
              </Tag>
            );
          }
          case "paragraph":
            return (
              <p key={i}>
                {block.segments.map((s, j) => {
                  const content = s.strong ? <strong>{s.text}</strong> : s.text;
                  if (!s.url) return <span key={j}>{content}</span>;
                  const web = s.url.startsWith("https:");
                  return (
                    <a
                      key={j}
                      href={s.url}
                      {...(web ? { target: "_blank", rel: "noopener noreferrer nofollow" } : {})}
                    >
                      {content}
                    </a>
                  );
                })}
              </p>
            );
          case "quote":
            return (
              <blockquote key={i}>
                <p>{block.text}</p>
                {block.cite && <cite>{block.cite}</cite>}
              </blockquote>
            );
          case "list": {
            const List = block.ordered ? "ol" : "ul";
            return (
              <List key={i}>
                {block.items.map((item, j) => (
                  <li key={j}>{item}</li>
                ))}
              </List>
            );
          }
          case "image":
            return (
              <figure key={i} className="rt-figure">
                <ContentImage
                  media={block.media}
                  className="rt-image"
                  fallback={
                    <div className="rt-image-missing" role="img" aria-label="تصویر در دسترس نیست">
                      <Image aria-hidden />
                      <span>تصویر در دسترس نیست</span>
                    </div>
                  }
                />
                {block.caption && <figcaption>{block.caption}</figcaption>}
              </figure>
            );
          case "table":
            return (
              <figure key={i} className="rt-figure">
                <div
                  className="rt-table"
                  tabIndex={0}
                  role="region"
                  aria-label={block.caption ?? "جدول"}
                >
                  <table>
                    {block.headers.length > 0 && (
                      <thead>
                        <tr>
                          {block.headers.map((h, j) => (
                            <th key={j} scope="col">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                    )}
                    <tbody>
                      {block.rows.map((row, j) => (
                        <tr key={j}>
                          {row.map((cell, k) => (
                            <td key={k}>{cell}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {block.caption && <figcaption>{block.caption}</figcaption>}
              </figure>
            );
          case "callout": {
            const Icon = block.tone === "warning" ? TriangleAlert : Info;
            return (
              <aside key={i} className={`rt-callout rt-callout-${block.tone}`} role="note">
                <Icon aria-hidden />
                <div>
                  {block.title && <strong>{block.title}</strong>}
                  <p>{block.text}</p>
                </div>
              </aside>
            );
          }
          case "video":
            return <Video key={i} block={block} />;
        }
      })}
    </div>
  );
}
