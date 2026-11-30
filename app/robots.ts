import type { MetadataRoute } from "next";
import { absoluteUrl, SITE_URL } from "@/lib/site";

/** Everything but /admin and /d/ (private document links, also noindex) is public. Naver (Yeti) and Daum (Daumoa) are named so their crawlers get an explicit allow. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: ["/admin", "/d/"] },
      {
        userAgent: ["Yeti", "Daumoa", "Bingbot", "Googlebot"],
        allow: "/",
        disallow: ["/admin", "/d/"],
      },
    ],
    sitemap: absoluteUrl("/sitemap.xml"),
    host: SITE_URL,
  };
}
