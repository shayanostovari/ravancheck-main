import {
  Check,
  ClipboardList,
  FileText,
  HeartHandshake,
  LayoutGrid,
  Link2,
  Lock,
  ShieldCheck,
  Sparkles,
  Users,
  type LucideIcon,
} from "lucide-react";

// Approved icon registry: CMS content refers to icons by key only.
export const CONTENT_ICONS: Record<string, LucideIcon> = {
  check: Check,
  clipboard: ClipboardList,
  file: FileText,
  handshake: HeartHandshake,
  grid: LayoutGrid,
  link: Link2,
  lock: Lock,
  shield: ShieldCheck,
  sparkles: Sparkles,
  users: Users,
};
export function contentIcon(key: string | null | undefined): LucideIcon {
  return (key && CONTENT_ICONS[key]) || Sparkles;
}
