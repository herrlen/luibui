import { BASIS_URL, sitemapXml } from "@/lib/seo";
import { apiGet } from "@/lib/server-api";

// Only on luibui.com: the middleware maps app.luibui.com/sitemap.xml to /entwickler, where it does not exist.
// Addresses use the fixed origin (SEO-1), never the Host header.
export const dynamic = "force-dynamic";

export async function GET() {
  // Published packages (S4-4); if the register does not answer, the static pages still go out.
  const pakete = await apiGet<{ paket: string }[]>("/api/v1/register/pakete", false);
  const weitere = pakete.ok ? pakete.data.map((p) => `/pakete/${p.paket.split("/").map(encodeURIComponent).join("/")}`) : [];
  const xml = sitemapXml(BASIS_URL, weitere);
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
}
