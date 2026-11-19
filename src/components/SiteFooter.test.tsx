import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
  SiteFooter,
  disclaimerText,
  footerMeasurementsText,
  footerSourceText,
} from "./SiteFooter";

describe("SiteFooter", () => {
  it("toont bronvermelding en disclaimer", () => {
    render(<SiteFooter />);
    const footer = screen.getByTestId("site-footer");
    expect(footer.textContent).toContain(footerSourceText);
    expect(footer.textContent).toContain(footerMeasurementsText);
    expect(screen.getByTestId("disclaimer").textContent).toContain(
      disclaimerText,
    );
  });
});