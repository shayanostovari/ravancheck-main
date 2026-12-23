import type { ReactNode } from "react";
import { Crumbs, PageHeading } from "@/features/workspace/ui";
import { useAppScope } from "@/features/shell/scope";
import { AccountScenarioSwitch, SettingsNav } from "./shared";

export function SettingsShell({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  const { Gate, home, account } = useAppScope();
  return (
    <Gate label="تنظیمات حساب">
      <Crumbs items={[home, { label: "تنظیمات" }, { label: title }]} />
      <PageHeading eyebrow="تنظیمات حساب" title={title} description={description} actions={account.scenarioSwitch ? <AccountScenarioSwitch /> : undefined} />
      <SettingsNav />
      <div className="set-body">{children}</div>
    </Gate>
  );
}
