export interface FlagshipCatalogItem {
  name: string;
  category: string;
  repo: string;
  baseMajor: number;
  baseMinor: number;
  hasViolationSample?: boolean;
}

export const FLAGSHIP_PACKAGES: FlagshipCatalogItem[] = [
  // Validation & Schema (10)
  { name: 'zod', category: 'Validation', repo: 'colinhacks/zod', baseMajor: 3, baseMinor: 23, hasViolationSample: true },
  { name: 'valibot', category: 'Validation', repo: 'fabian-hiller/valibot', baseMajor: 1, baseMinor: 0 },
  { name: 'yup', category: 'Validation', repo: 'jquense/yup', baseMajor: 1, baseMinor: 4 },
  { name: 'joi', category: 'Validation', repo: 'hapijs/joi', baseMajor: 17, baseMinor: 13 },
  { name: 'ajv', category: 'Validation', repo: 'ajv-validator/ajv', baseMajor: 8, baseMinor: 17 },
  { name: 'superstruct', category: 'Validation', repo: 'ianstormtaylor/superstruct', baseMajor: 2, baseMinor: 0 },
  { name: 'arktype', category: 'Validation', repo: 'arktypeio/arktype', baseMajor: 2, baseMinor: 0 },
  { name: 'typebox', category: 'Validation', repo: 'sinclairzx81/typebox', baseMajor: 0, baseMinor: 34 },
  { name: 'effect', category: 'Validation', repo: 'Effect-TS/effect', baseMajor: 3, baseMinor: 12 },
  { name: 'io-ts', category: 'Validation', repo: 'gcanti/io-ts', baseMajor: 2, baseMinor: 2 },

  // HTTP & API Frameworks (12)
  { name: 'axios', category: 'HTTP', repo: 'axios/axios', baseMajor: 1, baseMinor: 7, hasViolationSample: true },
  { name: 'ky', category: 'HTTP', repo: 'sindresorhus/ky', baseMajor: 1, baseMinor: 7 },
  { name: 'ofetch', category: 'HTTP', repo: 'unjs/ofetch', baseMajor: 1, baseMinor: 4 },
  { name: 'undici', category: 'HTTP', repo: 'nodejs/undici', baseMajor: 7, baseMinor: 2 },
  { name: 'got', category: 'HTTP', repo: 'sindresorhus/got', baseMajor: 14, baseMinor: 4 },
  { name: 'hono', category: 'HTTP', repo: 'honojs/hono', baseMajor: 4, baseMinor: 6 },
  { name: 'fastify', category: 'HTTP', repo: 'fastify/fastify', baseMajor: 5, baseMinor: 1 },
  { name: 'express', category: 'HTTP', repo: 'expressjs/express', baseMajor: 5, baseMinor: 0 },
  { name: 'koa', category: 'HTTP', repo: 'koajs/koa', baseMajor: 2, baseMinor: 15 },
  { name: '@trpc/server', category: 'HTTP', repo: 'trpc/trpc', baseMajor: 11, baseMinor: 0 },
  { name: '@trpc/client', category: 'HTTP', repo: 'trpc/trpc', baseMajor: 11, baseMinor: 0 },
  { name: 'supertest', category: 'HTTP', repo: 'ladjs/supertest', baseMajor: 7, baseMinor: 0 },

  // Data Fetching, UI & State (14)
  { name: '@tanstack/react-query', category: 'Data Fetching', repo: 'TanStack/query', baseMajor: 5, baseMinor: 51, hasViolationSample: true },
  { name: '@tanstack/react-table', category: 'UI', repo: 'TanStack/table', baseMajor: 8, baseMinor: 20 },
  { name: '@tanstack/react-router', category: 'UI', repo: 'TanStack/router', baseMajor: 1, baseMinor: 95 },
  { name: 'swr', category: 'Data Fetching', repo: 'vercel/swr', baseMajor: 2, baseMinor: 3 },
  { name: 'zustand', category: 'UI', repo: 'pmndrs/zustand', baseMajor: 5, baseMinor: 0 },
  { name: 'jotai', category: 'UI', repo: 'pmndrs/jotai', baseMajor: 2, baseMinor: 10 },
  { name: 'valtio', category: 'UI', repo: 'pmndrs/valtio', baseMajor: 2, baseMinor: 1 },
  { name: 'immer', category: 'UI', repo: 'immerjs/immer', baseMajor: 10, baseMinor: 1 },
  { name: 'xstate', category: 'UI', repo: 'statelyai/xstate', baseMajor: 5, baseMinor: 19 },
  { name: 'lucide-react', category: 'UI', repo: 'lucide-icons/lucide', baseMajor: 0, baseMinor: 475 },
  { name: 'clsx', category: 'UI', repo: 'lukeed/clsx', baseMajor: 2, baseMinor: 1 },
  { name: 'tailwind-merge', category: 'UI', repo: 'dcastil/tailwind-merge', baseMajor: 3, baseMinor: 0 },
  { name: 'framer-motion', category: 'UI', repo: 'motiondivision/motion', baseMajor: 11, baseMinor: 15 },
  { name: 'recharts', category: 'UI', repo: 'recharts/recharts', baseMajor: 2, baseMinor: 15 },

  // ORM, Database & Auth (12)
  { name: 'drizzle-orm', category: 'ORM', repo: 'drizzle-team/drizzle-orm', baseMajor: 0, baseMinor: 41 },
  { name: 'prisma', category: 'ORM', repo: 'prisma/prisma', baseMajor: 6, baseMinor: 2 },
  { name: 'kysely', category: 'ORM', repo: 'kysely-org/kysely', baseMajor: 0, baseMinor: 27 },
  { name: 'postgres', category: 'ORM', repo: 'porsager/postgres', baseMajor: 3, baseMinor: 4 },
  { name: 'pg', category: 'ORM', repo: 'brianc/node-postgres', baseMajor: 8, baseMinor: 13 },
  { name: 'ioredis', category: 'ORM', repo: 'redis/ioredis', baseMajor: 5, baseMinor: 4 },
  { name: '@upstash/redis', category: 'ORM', repo: 'upstash/redis-js', baseMajor: 1, baseMinor: 34 },
  { name: 'typeorm', category: 'ORM', repo: 'typeorm/typeorm', baseMajor: 0, baseMinor: 3 },
  { name: 'mongoose', category: 'ORM', repo: 'Automattic/mongoose', baseMajor: 8, baseMinor: 9 },
  { name: 'better-auth', category: 'Auth', repo: 'better-auth/better-auth', baseMajor: 1, baseMinor: 2 },
  { name: 'jose', category: 'Auth', repo: 'panva/jose', baseMajor: 5, baseMinor: 9 },
  { name: 'jsonwebtoken', category: 'Auth', repo: 'auth0/node-jsonwebtoken', baseMajor: 9, baseMinor: 0 },

  // Testing, Mocking & Build Tooling (14)
  { name: 'vitest', category: 'Testing', repo: 'vitest-dev/vitest', baseMajor: 3, baseMinor: 0 },
  { name: '@playwright/test', category: 'Testing', repo: 'microsoft/playwright', baseMajor: 1, baseMinor: 50 },
  { name: '@testing-library/react', category: 'Testing', repo: 'testing-library/react-testing-library', baseMajor: 16, baseMinor: 2 },
  { name: 'msw', category: 'Testing', repo: 'mswjs/msw', baseMajor: 2, baseMinor: 7 },
  { name: 'jest', category: 'Testing', repo: 'jestjs/jest', baseMajor: 29, baseMinor: 7 },
  { name: 'typescript', category: 'Tooling', repo: 'microsoft/TypeScript', baseMajor: 5, baseMinor: 7 },
  { name: 'esbuild', category: 'Tooling', repo: 'evanw/esbuild', baseMajor: 0, baseMinor: 25 },
  { name: 'vite', category: 'Tooling', repo: 'vitejs/vite', baseMajor: 6, baseMinor: 0 },
  { name: 'tsup', category: 'Tooling', repo: 'egoist/tsup', baseMajor: 8, baseMinor: 3 },
  { name: 'tsx', category: 'Tooling', repo: 'privatenumber/tsx', baseMajor: 4, baseMinor: 19 },
  { name: 'turbo', category: 'Tooling', repo: 'vercel/turborepo', baseMajor: 2, baseMinor: 4 },
  { name: 'eslint', category: 'Tooling', repo: 'eslint/eslint', baseMajor: 9, baseMinor: 20 },
  { name: 'prettier', category: 'Tooling', repo: 'prettier/prettier', baseMajor: 3, baseMinor: 4 },
  { name: 'rollup', category: 'Tooling', repo: 'rollup/rollup', baseMajor: 4, baseMinor: 31 },

  // CLI, Utilities & SDKs (12)
  { name: 'commander', category: 'CLI', repo: 'tj/commander.js', baseMajor: 14, baseMinor: 0 },
  { name: 'yargs', category: 'CLI', repo: 'yargs/yargs', baseMajor: 17, baseMinor: 7 },
  { name: 'chalk', category: 'CLI', repo: 'chalk/chalk', baseMajor: 5, baseMinor: 4 },
  { name: 'ora', category: 'CLI', repo: 'sindresorhus/ora', baseMajor: 8, baseMinor: 1 },
  { name: 'execa', category: 'CLI', repo: 'sindresorhus/execa', baseMajor: 9, baseMinor: 5 },
  { name: 'date-fns', category: 'Utilities', repo: 'date-fns/date-fns', baseMajor: 4, baseMinor: 1 },
  { name: 'dayjs', category: 'Utilities', repo: 'iamkun/dayjs', baseMajor: 1, baseMinor: 11 },
  { name: 'lodash-es', category: 'Utilities', repo: 'lodash/lodash', baseMajor: 4, baseMinor: 17 },
  { name: 'semver', category: 'Utilities', repo: 'npm/node-semver', baseMajor: 7, baseMinor: 6 },
  { name: 'yaml', category: 'Utilities', repo: 'eemeli/yaml', baseMajor: 2, baseMinor: 7 },
  { name: 'nanoid', category: 'Utilities', repo: 'ai/nanoid', baseMajor: 5, baseMinor: 0 },
  { name: 'p-limit', category: 'Utilities', repo: 'sindresorhus/p-limit', baseMajor: 6, baseMinor: 2 },

  // DefinitelyTyped (@types/*) Advisory Showcase (6 -> Total = 80 packages)
  { name: '@types/node', category: 'Types', repo: 'DefinitelyTyped/DefinitelyTyped', baseMajor: 22, baseMinor: 10, hasViolationSample: true },
  { name: '@types/react', category: 'Types', repo: 'DefinitelyTyped/DefinitelyTyped', baseMajor: 19, baseMinor: 0 },
  { name: '@types/react-dom', category: 'Types', repo: 'DefinitelyTyped/DefinitelyTyped', baseMajor: 19, baseMinor: 0 },
  { name: '@types/express', category: 'Types', repo: 'DefinitelyTyped/DefinitelyTyped', baseMajor: 5, baseMinor: 0 },
  { name: '@types/jest', category: 'Types', repo: 'DefinitelyTyped/DefinitelyTyped', baseMajor: 29, baseMinor: 5 },
  { name: '@types/pg', category: 'Types', repo: 'DefinitelyTyped/DefinitelyTyped', baseMajor: 8, baseMinor: 11 },
];
