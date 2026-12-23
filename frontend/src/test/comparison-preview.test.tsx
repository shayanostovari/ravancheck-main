import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ComparisonPreviewNotice } from "@/features/results/comparison-preview-notice";

describe("comparison preview notice", () => {
  it("labels synthetic comparison data in preview mode", () => {
    render(<ComparisonPreviewNotice preview />);
    expect(screen.getByText("داده‌های نمودار و جدول، نمونه نمایشی هستند")).toBeInTheDocument();
  });

  it("does not label real comparison data as a demo", () => {
    render(<ComparisonPreviewNotice preview={false} />);
    expect(screen.queryByText("داده‌های نمودار و جدول، نمونه نمایشی هستند")).toBeNull();
  });
});
