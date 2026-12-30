import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: { rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } } },
  poweredByHeader: false,
  // Native and file-loading packages must stay outside the bundle.
  serverExternalPackages: ["sharp", "@napi-rs/canvas", "pdfjs-dist"],
  // Files read at runtime have to be shipped with the serverless functions.
  outputFileTracingIncludes: {
    "/**": ["public/fonts/print/**"],
    "/api/uploads": ["node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs", "node_modules/pdfjs-dist/standard_fonts/**", "node_modules/pdfjs-dist/cmaps/**", "node_modules/@napi-rs/canvas*/**"],
  },
  async headers() {
    return [
      { source: "/fonts/print/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      { source: "/:path*", headers: [
        { key: "X-Content-Type-Options", value: "nosniff" }, { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" }, { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
      ] },
    ];
  },
};

export default nextConfig;
