import type { NextConfig } from 'next';

/**
 * The site is built as static files (`out/`) for S3 and CloudFront. The /api routes run on
 * AWS Lambda; in development they are forwarded to the local API (`npm run dev` starts both).
 * Security headers and old `.html` addresses are handled by CloudFront (see infra/).
 */
const dev = process.env.NODE_ENV === 'development';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  ...(dev
    ? {
        async rewrites() {
          return [{ source: '/api/:path*', destination: `http://localhost:${process.env.API_PORT || 3999}/api/:path*` }];
        },
      }
    : { output: 'export' as const, images: { unoptimized: true } }),
};

export default nextConfig;
