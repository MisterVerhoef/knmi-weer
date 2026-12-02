import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
  SiteFooter,
  disclaimerText,
  footerMeasurementsText,
  footerRadarText,
  footerSourceText,
  footerLongRangeText,
  footerWarningsText,
} from "./SiteFooter";

describe("SiteFooter", () => {
  it("toont bronvermelding en disclaimer", () => {
    render(<SiteFooter />);
    const footer = screen.getByTestId("site-footer");
    expect(footer.textContent).toContain(footerSourceText);
    expect(footer.textContent).toContain(footerMeasurementsText);
    expect(footer.textContent).toContain(footerRadarText);
    expect(footer.textContent).toContain(footerWarningsText);
    expect(footer.textContent).toContain(footerLongRangeText);
    expect(screen.getByTestId("disclaimer").textContent).toContain(
      disclaimerText,
    );
  });
});