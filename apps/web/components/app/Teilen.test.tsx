import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Teilen } from "./Teilen";

describe("Teilen", () => {
  it("offers a link when the report is not shared", () => {
    const html = renderToStaticMarkup(<Teilen scanId="a" geteilt={false} />);
    expect(html).toContain("Link zum Teilen erzeugen");
    expect(html).not.toContain("Teilen beenden");
  });

  it("offers a new link and ending the share when it is shared, without showing a link", () => {
    const html = renderToStaticMarkup(<Teilen scanId="a" geteilt={true} />);
    expect(html).toContain("Neuen Link erzeugen");
    expect(html).toContain("Teilen beenden");
    expect(html).not.toContain("/bericht/");
  });

  it("names the end of the link and offers 90 days by default (SEC-10)", () => {
    const html = renderToStaticMarkup(<Teilen scanId="a" geteilt={true} bis="2027-01-15T10:00:00Z" />);
    expect(html).toContain("Der Link gilt bis 15. Januar 2027.");
    expect(html).toMatch(/<option value="90" selected="">90 Tage<\/option>/);
    expect(renderToStaticMarkup(<Teilen scanId="a" geteilt={true} />)).toContain("bis du das Teilen beendest");
  });
});
