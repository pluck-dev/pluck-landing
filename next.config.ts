import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Server PDF (견적서·계약서): headless Chromium must stay a real node_modules package
  // so its brotli binary ships with the function instead of being bundled.
  serverExternalPackages: ["@sparticuz/chromium", "puppeteer-core"],
  // Vercel Hobby caps Image Optimization at 5,000 transformations / month. Every distinct
  // (image, width, format) is one transformation and expired cache entries count again, so:
  // one output format, fewer widths, and a 31-day cache (source images are content-hashed).
  images: {
    formats: ["image/webp"],
    deviceSizes: [640, 828, 1200, 1920],
    imageSizes: [64, 128, 256, 384],
    minimumCacheTTL: 2678400,
  },
  // 사업자등록증·통장 사본 upload (saveProviderFile): files ≤ 4MB (Vercel caps request bodies at
  // 4.5MB), so the Server Action body limit (1MB default) needs a little room above that.
  experimental: {
    serverActions: { bodySizeLimit: "4.5mb" },
  },
  // Per-project OG images render on demand and read the cover + font files from disk.
  outputFileTracingIncludes: {
    "/work/*/opengraph-image/*": [
      "./assets/fonts/**/*",
      "./public/brand/pluck-lockup.svg",
      "./public/work/*/cover.webp",
    ],
    "/d/*/pdf": ["./node_modules/@sparticuz/chromium/bin/**/*"],
    "/api/documents/*/pdf": ["./node_modules/@sparticuz/chromium/bin/**/*"],
  },
  // 젠더리빌(별도 Vercel 프로젝트, basePath=/baby)을 pluck.co.kr/baby 아래로 서비스
  async rewrites() {
    const zone = "https://gender-reveal-eta-wheat.vercel.app";
    return [
      { source: "/baby", destination: `${zone}/baby` },
      { source: "/baby/:path*", destination: `${zone}/baby/:path*` },
    ];
  },
  async headers() {
    return [
      {
        // Private document links: never indexed, cached or leaked through Referer.
        source: "/d/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Cache-Control", value: "private, no-store" },
        ],
      },
    ];
  },
};

export default nextConfig;
