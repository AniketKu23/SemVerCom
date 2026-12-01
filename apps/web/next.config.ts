import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@semvercop/shared', '@semvercop/db', '@semvercop/npm-client'],
};

export default nextConfig;
