import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@semvercop/shared', '@semvercop/db', '@semvercop/npm-client', 'three'],
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains; preload' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          {
            key: 'Content-Security-Policy',
            value:
              "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self' https://registry.npmjs.org; frame-ancestors 'none';",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
