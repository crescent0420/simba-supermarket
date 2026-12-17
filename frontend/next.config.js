/** @type {import('next').NextConfig} */

// The NestJS API (../backend). In the browser every call goes to /api/v1/... on this site,
// and Next.js forwards it there, so there is no CORS and the API address is never hard-coded.
const BACKEND_URL = process.env.BACKEND_URL ?? 'http://localhost:3001';

const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async rewrites() {
    return [{ source: '/api/v1/:path*', destination: `${BACKEND_URL}/api/v1/:path*` }];
  },
  images: {
    // Product photos from the original Simba product data.
    remotePatterns: [{ protocol: 'https', hostname: 'res.cloudinary.com', pathname: '/eskalate/**' }],
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
