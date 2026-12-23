import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { createAuthConfig } from "@/config/auth";
import { createApiConfig } from "@/config/api";
import { createClinicConfig } from "@/config/clinic";
import { createDashboardConfig } from "@/config/dashboard";
import { previewEnabled } from "@/config/preview";
import { createRunnerConfig } from "@/config/runner";

describe("isolated preview mode", () => {
  it("never enables fixtures outside development, whatever the flags say", () => {
    expect(previewEnabled(false, "true", "true")).toBe(false);
    expect(createApiConfig(false, "true", "", "", "true").useMocks).toBe(false);
    expect(createDashboardConfig(false, "true", "", "", "true").preview).toBe(false);
    expect(createClinicConfig(false, "true", "true").preview).toBe(false);
    expect(createRunnerConfig(false, "true", "true").preview).toBe(false);
  });

  it("turns every area on with the single preview switch in development", () => {
    expect(createApiConfig(true, undefined, "", "", "true").useMocks).toBe(true);
    expect(createDashboardConfig(true, undefined, "", "", "true").preview).toBe(true);
    expect(createClinicConfig(true, undefined, "true").preview).toBe(true);
    expect(createRunnerConfig(true, undefined, "true").preview).toBe(true);
  });

  it("stays off when no flag is set", () => {
    expect(previewEnabled(true, undefined, undefined)).toBe(false);
    expect(previewEnabled(true, "", "false")).toBe(false);
  });

  it("lets an explicit area flag override the single switch", () => {
    expect(previewEnabled(true, "false", "true")).toBe(false);
    expect(previewEnabled(true, "true", "false")).toBe(true);
  });

  it("covers the sign-in area with the same rule", () => {
    expect(createAuthConfig(false, "true", "true").preview).toBe(false);
    expect(createAuthConfig(true, undefined, "true").preview).toBe(true);
  });

  // The bundler removes a fixture import only when the literal development check sits right
  // before it, so production builds contain no sample accounts, records, payments or tokens.
  it("loads fixtures only behind a literal development check, and never statically", () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) {
          if (!["mocks", "test"].includes(name)) walk(path);
        } else if (/\.tsx?$/.test(name)) files.push(path);
      }
    };
    walk("src");
    let dynamicImports = 0;
    for (const file of files) {
      const lines = readFileSync(file, "utf8").split("\n");
      lines.forEach((line, index) => {
        if (/^import (?!type\b).*@\/mocks\//.test(line)) throw new Error(`static fixture import in ${file}`);
        if (!line.includes('import("@/mocks/') || line.includes("typeof import(")) return;
        dynamicImports += 1;
        const guard = lines.slice(Math.max(0, index - 3), index + 1).join("\n");
        expect(guard, `${file}:${index + 1}`).toContain("import.meta.env.DEV");
      });
    }
    expect(dynamicImports).toBeGreaterThan(15);
  }, 30_000);
});
