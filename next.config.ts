import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // cacheComponents는 끈다. 켜면 지난 화면이 숨겨진 채 DOM에 남아 채점용 표지(result 등)가 겹칠 수 있다.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
