import { describe, expect, it } from 'vitest';
import {
  analyzeVersionPair,
  resolvePackageSurfaceMeta,
  type RuleCode,
} from '../src/index.js';

interface GoldenFixture {
  id: string;
  pkgName?: string;
  fromVersion: string;
  toVersion: string;
  v1Pkg?: Record<string, unknown>;
  v2Pkg?: Record<string, unknown>;
  v1Files: Record<string, string>;
  v2Files: Record<string, string>;
  expectRule?: RuleCode;
  expectNoBreaking?: boolean;
  expectViolation?: boolean;
  expectShortCircuit?: boolean;
  expectMinSymbols?: number;
}

const GOLDEN_FIXTURES: GoldenFixture[] = [
  // --- 1..15: High-Severity Type & Manifest Rules ---
  {
    id: '01-removed-exported-function-in-patch',
    fromVersion: '1.0.0',
    toVersion: '1.0.1',
    v1Files: { 'index.d.ts': 'export declare function parse(): string;\nexport declare function ok(): number;' },
    v2Files: { 'index.d.ts': 'export declare function ok(): number;' },
    expectRule: 'REMOVED_EXPORT',
    expectViolation: true,
  },
  {
    id: '02-removed-exported-interface-in-minor',
    fromVersion: '1.2.0',
    toVersion: '1.3.0',
    v1Files: { 'index.d.ts': 'export interface Config { port: number; }' },
    v2Files: { 'index.d.ts': 'export interface Options { port: number; }' },
    expectRule: 'REMOVED_EXPORT',
    expectViolation: true,
  },
  {
    id: '03-removed-subpath-export-in-minor',
    fromVersion: '2.0.0',
    toVersion: '2.1.0',
    v1Pkg: {
      name: 'demo',
      version: '2.0.0',
      exports: { '.': { types: './index.d.ts' }, './client': { types: './client.d.ts' } },
    },
    v2Pkg: {
      name: 'demo',
      version: '2.1.0',
      exports: { '.': { types: './index.d.ts' } },
    },
    v1Files: { 'index.d.ts': 'export declare const a: 1;', 'client.d.ts': 'export declare const c: 1;' },
    v2Files: { 'index.d.ts': 'export declare const a: 1;' },
    expectRule: 'REMOVED_SUBPATH_EXPORT',
    expectViolation: true,
  },
  {
    id: '04-root-types-break-on-exports-migration',
    fromVersion: '1.0.0',
    toVersion: '1.1.0',
    v1Pkg: { name: 'demo', version: '1.0.0', types: 'index.d.ts' },
    v2Pkg: { name: 'demo', version: '1.1.0', exports: { './sub': { types: './sub.d.ts' } } },
    v1Files: { 'index.d.ts': 'export declare const a: 1;' },
    v2Files: { 'sub.d.ts': 'export declare const b: 2;' },
    expectRule: 'ROOT_TYPES_RESOLUTION_BREAK',
    expectViolation: true,
  },
  {
    id: '05-optional-param-made-required',
    fromVersion: '1.0.0',
    toVersion: '1.0.1',
    v1Files: { 'index.d.ts': 'export declare function connect(url: string, timeout?: number): void;' },
    v2Files: { 'index.d.ts': 'export declare function connect(url: string, timeout: number): void;' },
    expectRule: 'PARAM_REQUIRED',
    expectViolation: true,
  },
  {
    id: '06-new-required-trailing-param-added',
    fromVersion: '1.4.0',
    toVersion: '1.5.0',
    v1Files: { 'index.d.ts': 'export declare function init(name: string): void;' },
    v2Files: { 'index.d.ts': 'export declare function init(name: string, secret: string): void;' },
    expectRule: 'PARAM_REQUIRED',
    expectViolation: true,
  },
  {
    id: '07-param-type-narrowed-union',
    fromVersion: '1.0.0',
    toVersion: '1.0.1',
    v1Files: { 'index.d.ts': 'export declare function id(x: string | number): string;' },
    v2Files: { 'index.d.ts': 'export declare function id(x: string): string;' },
    expectRule: 'PARAM_TYPE_NARROWED',
    expectViolation: true,
  },
  {
    id: '08-param-type-narrowed-literal',
    fromVersion: '1.0.0',
    toVersion: '1.1.0',
    v1Files: { 'index.d.ts': 'export declare function setMode(mode: string): void;' },
    v2Files: { 'index.d.ts': 'export declare function setMode(mode: "fast" | "safe"): void;' },
    expectRule: 'PARAM_TYPE_NARROWED',
    expectViolation: true,
  },
  {
    id: '09-return-type-widened-nullable',
    fromVersion: '1.0.0',
    toVersion: '1.0.1',
    v1Files: { 'index.d.ts': 'export declare function getUser(): string;' },
    v2Files: { 'index.d.ts': 'export declare function getUser(): string | null;' },
    expectRule: 'RETURN_TYPE_WIDENED',
    expectViolation: true,
  },
  {
    id: '10-return-type-widened-union',
    fromVersion: '1.2.0',
    toVersion: '1.3.0',
    v1Files: { 'index.d.ts': 'export declare function count(): number;' },
    v2Files: { 'index.d.ts': 'export declare function count(): number | string;' },
    expectRule: 'RETURN_TYPE_WIDENED',
    expectViolation: true,
  },
  {
    id: '11-overload-removed',
    fromVersion: '1.0.0',
    toVersion: '1.1.0',
    v1Files: {
      'index.d.ts':
        'export declare function fmt(x: string): string;\nexport declare function fmt(x: number): string;',
    },
    v2Files: { 'index.d.ts': 'export declare function fmt(x: string): string;' },
    expectRule: 'OVERLOAD_REMOVED',
    expectViolation: true,
  },
  {
    id: '12-new-required-interface-property',
    fromVersion: '1.0.0',
    toVersion: '1.0.1',
    v1Files: { 'index.d.ts': 'export interface ClientOptions { baseUrl: string; }' },
    v2Files: { 'index.d.ts': 'export interface ClientOptions { baseUrl: string; apiKey: string; }' },
    expectRule: 'NEW_REQUIRED_INPUT_PROP',
    expectViolation: true,
  },
  {
    id: '13-optional-interface-prop-became-required',
    fromVersion: '2.1.0',
    toVersion: '2.2.0',
    v1Files: { 'index.d.ts': 'export interface AuthCfg { token?: string; }' },
    v2Files: { 'index.d.ts': 'export interface AuthCfg { token: string; }' },
    expectRule: 'NEW_REQUIRED_INPUT_PROP',
    expectViolation: true,
  },
  {
    id: '14-enum-member-removed',
    fromVersion: '1.0.0',
    toVersion: '1.0.1',
    v1Files: { 'index.d.ts': 'export declare enum Status { Ok = 0, Retry = 1, Fail = 2 }' },
    v2Files: { 'index.d.ts': 'export declare enum Status { Ok = 0, Fail = 2 }' },
    expectRule: 'ENUM_MEMBER_REMOVED',
    expectViolation: true,
  },
  {
    id: '15-enum-member-value-changed',
    fromVersion: '1.0.0',
    toVersion: '1.1.0',
    v1Files: { 'index.d.ts': 'export declare enum Role { User = 1, Admin = 2 }' },
    v2Files: { 'index.d.ts': 'export declare enum Role { User = 1, Admin = 99 }' },
    expectRule: 'ENUM_MEMBER_REMOVED',
    expectViolation: true,
  },

  // --- 16..23: Generics, Value Types, Manifest Policy & Patch Info ---
  {
    id: '16-required-generic-type-param-added',
    fromVersion: '1.0.0',
    toVersion: '1.1.0',
    v1Files: { 'index.d.ts': 'export interface Box<T> { value: T; }' },
    v2Files: { 'index.d.ts': 'export interface Box<T, E> { value: T; err: E; }' },
    expectRule: 'TYPE_PARAM_REQUIRED',
    expectViolation: true,
  },
  {
    id: '17-generic-constraint-added',
    fromVersion: '1.0.0',
    toVersion: '1.0.1',
    v1Files: { 'index.d.ts': 'export interface Store<T> { data: T; }' },
    v2Files: { 'index.d.ts': 'export interface Store<T extends object> { data: T; }' },
    expectRule: 'TYPE_PARAM_REQUIRED',
    expectViolation: true,
  },
  {
    id: '18-generic-constraint-tightened',
    fromVersion: '1.0.0',
    toVersion: '1.1.0',
    v1Files: { 'index.d.ts': 'export interface Wrapper<T extends string | number> { item: T; }' },
    v2Files: { 'index.d.ts': 'export interface Wrapper<T extends string> { item: T; }' },
    expectRule: 'TYPE_PARAM_REQUIRED',
    expectViolation: true,
  },
  {
    id: '19-exported-constant-value-incompatible',
    fromVersion: '1.0.0',
    toVersion: '1.0.1',
    v1Files: { 'index.d.ts': 'export declare const VERSION: number;' },
    v2Files: { 'index.d.ts': 'export declare const VERSION: string;' },
    expectRule: 'TYPE_INCOMPATIBLE',
    expectViolation: true,
  },
  {
    id: '20-interface-property-removed',
    fromVersion: '1.0.0',
    toVersion: '1.0.1',
    v1Files: { 'index.d.ts': 'export interface Result { ok: boolean; code: number; }' },
    v2Files: { 'index.d.ts': 'export interface Result { ok: boolean; }' },
    expectRule: 'TYPE_INCOMPATIBLE',
    expectViolation: true,
  },
  {
    id: '21-engines-node-bumped-in-minor',
    fromVersion: '1.0.0',
    toVersion: '1.1.0',
    v1Pkg: { name: 'demo', version: '1.0.0', types: 'index.d.ts', engines: { node: '>=18.0.0' } },
    v2Pkg: { name: 'demo', version: '1.1.0', types: 'index.d.ts', engines: { node: '>=20.0.0' } },
    v1Files: { 'index.d.ts': 'export declare const a: 1;' },
    v2Files: { 'index.d.ts': 'export declare const a: 1;' },
    expectRule: 'ENGINES_NODE_BUMP',
    expectViolation: false,
  },
  {
    id: '22-peer-dependency-major-bumped',
    fromVersion: '1.0.0',
    toVersion: '1.1.0',
    v1Pkg: { name: 'demo', version: '1.0.0', types: 'index.d.ts', peerDependencies: { react: '^18.0.0' } },
    v2Pkg: { name: 'demo', version: '1.1.0', types: 'index.d.ts', peerDependencies: { react: '^19.0.0' } },
    v1Files: { 'index.d.ts': 'export declare const a: 1;' },
    v2Files: { 'index.d.ts': 'export declare const a: 1;' },
    expectRule: 'PEER_DEP_MAJOR_BUMP',
    expectViolation: false,
  },
  {
    id: '23-new-export-in-patch-info-only',
    fromVersion: '1.0.0',
    toVersion: '1.0.1',
    v1Files: { 'index.d.ts': 'export declare const a: number;' },
    v2Files: { 'index.d.ts': 'export declare const a: number;\nexport declare const b: string;' },
    expectRule: 'ADDED_EXPORT_IN_PATCH',
    expectNoBreaking: true,
    expectViolation: false,
  },

  // --- 24..39: Non-False-Positive Variance, Refactoring & Short-Circuit Controls ---
  {
    id: '24-param-widened-is-safe',
    fromVersion: '1.0.0',
    toVersion: '1.0.1',
    v1Files: { 'index.d.ts': 'export declare function parse(x: string): void;' },
    v2Files: { 'index.d.ts': 'export declare function parse(x: string | number): void;' },
    expectNoBreaking: true,
    expectViolation: false,
  },
  {
    id: '25-return-type-narrowed-is-safe',
    fromVersion: '1.0.0',
    toVersion: '1.0.1',
    v1Files: { 'index.d.ts': 'export declare function getId(): string | undefined;' },
    v2Files: { 'index.d.ts': 'export declare function getId(): string;' },
    expectNoBreaking: true,
    expectViolation: false,
  },
  {
    id: '26-required-param-made-optional-is-safe',
    fromVersion: '1.0.0',
    toVersion: '1.1.0',
    v1Files: { 'index.d.ts': 'export declare function run(a: string, b: number): void;' },
    v2Files: { 'index.d.ts': 'export declare function run(a: string, b?: number): void;' },
    expectNoBreaking: true,
    expectViolation: false,
  },
  {
    id: '27-new-optional-param-added-is-safe',
    fromVersion: '1.0.0',
    toVersion: '1.1.0',
    v1Files: { 'index.d.ts': 'export declare function run(a: string): void;' },
    v2Files: { 'index.d.ts': 'export declare function run(a: string, opts?: { dry?: boolean }): void;' },
    expectNoBreaking: true,
    expectViolation: false,
  },
  {
    id: '28-new-overload-added-is-safe',
    fromVersion: '1.0.0',
    toVersion: '1.1.0',
    v1Files: { 'index.d.ts': 'export declare function fmt(x: string): string;' },
    v2Files: {
      'index.d.ts':
        'export declare function fmt(x: string): string;\nexport declare function fmt(x: number): string;',
    },
    expectNoBreaking: true,
    expectViolation: false,
  },
  {
    id: '29-union-member-reordered-is-safe',
    fromVersion: '1.0.0',
    toVersion: '1.0.1',
    v1Files: { 'index.d.ts': 'export declare function handle(v: string | number): number | boolean;' },
    v2Files: { 'index.d.ts': 'export declare function handle(v: number | string): boolean | number;' },
    expectNoBreaking: true,
    expectViolation: false,
  },
  {
    id: '30-inline-object-extracted-to-interface-is-safe',
    fromVersion: '1.0.0',
    toVersion: '1.0.1',
    v1Files: { 'index.d.ts': 'export declare function save(u: { id: string }): { ok: boolean };' },
    v2Files: {
      'index.d.ts':
        'interface UserRef { id: string; }\ninterface SaveRes { ok: boolean; }\nexport declare function save(u: UserRef): SaveRes;',
    },
    expectNoBreaking: true,
    expectViolation: false,
  },
  {
    id: '31-interface-to-type-alias-refactor-is-safe',
    fromVersion: '1.0.0',
    toVersion: '1.0.1',
    v1Files: { 'index.d.ts': 'export interface Item { id: string; count: number; }' },
    v2Files: { 'index.d.ts': 'export type Item = { id: string; count: number; };' },
    expectNoBreaking: true,
    expectViolation: false,
  },
  {
    id: '32-optional-interface-prop-added-in-minor-is-safe',
    fromVersion: '1.0.0',
    toVersion: '1.1.0',
    v1Files: { 'index.d.ts': 'export interface Opts { host: string; }' },
    v2Files: { 'index.d.ts': 'export interface Opts { host: string; port?: number; }' },
    expectNoBreaking: true,
    expectViolation: false,
  },
  {
    id: '33-optional-interface-prop-added-in-patch-info-only',
    fromVersion: '1.0.0',
    toVersion: '1.0.1',
    v1Files: { 'index.d.ts': 'export interface Opts { host: string; }' },
    v2Files: { 'index.d.ts': 'export interface Opts { host: string; port?: number; }' },
    expectRule: 'ADDED_EXPORT_IN_PATCH',
    expectNoBreaking: true,
    expectViolation: false,
  },
  {
    id: '34-internal-jsdoc-removed-is-ignored',
    fromVersion: '1.0.0',
    toVersion: '1.0.1',
    v1Files: {
      'index.d.ts':
        '/** @internal */\nexport declare function _secret(): void;\nexport declare function pub(): void;',
    },
    v2Files: { 'index.d.ts': 'export declare function pub(): void;' },
    expectNoBreaking: true,
    expectShortCircuit: true,
  },
  {
    id: '35-jsdoc-comment-only-change-short-circuits',
    fromVersion: '1.0.0',
    toVersion: '1.0.1',
    v1Files: { 'index.d.ts': '/** Old doc */\nexport declare function ping(): string;' },
    v2Files: { 'index.d.ts': '/** Updated doc with examples */\nexport declare function ping(): string;' },
    expectNoBreaking: true,
    expectShortCircuit: true,
  },
  {
    id: '36-deprecated-tag-addition-is-non-breaking',
    fromVersion: '1.0.0',
    toVersion: '1.1.0',
    v1Files: { 'index.d.ts': 'export declare function legacy(): void;' },
    v2Files: { 'index.d.ts': '/** @deprecated use modern() */\nexport declare function legacy(): void;' },
    expectNoBreaking: true,
    expectViolation: false,
  },
  {
    id: '37-enum-member-added-in-minor-is-safe',
    fromVersion: '1.0.0',
    toVersion: '1.1.0',
    v1Files: { 'index.d.ts': 'export declare enum Color { Red = "red" }' },
    v2Files: { 'index.d.ts': 'export declare enum Color { Red = "red", Blue = "blue" }' },
    expectNoBreaking: true,
    expectViolation: false,
  },
  {
    id: '38-reexport-split-across-files-is-safe',
    fromVersion: '1.0.0',
    toVersion: '1.0.1',
    v1Files: { 'index.d.ts': 'export declare function sum(a: number, b: number): number;' },
    v2Files: {
      'index.d.ts': 'export { sum } from "./math.js";',
      'math.d.ts': 'export declare function sum(a: number, b: number): number;',
    },
    expectNoBreaking: true,
    expectShortCircuit: true,
  },
  {
    id: '39-export-star-reexport-preserved',
    fromVersion: '1.0.0',
    toVersion: '1.0.1',
    v1Files: {
      'index.d.ts': 'export * from "./core.js";',
      'core.d.ts': 'export declare const k: string;',
    },
    v2Files: {
      'index.d.ts': 'export * from "./core.js";',
      'core.d.ts': 'export declare const k: string;',
    },
    expectNoBreaking: true,
    expectShortCircuit: true,
  },

  // --- 40..52: External Imports, Generics Guard, Policy Exemptions, Major & Exports Edge Cases ---
  {
    id: '40-external-peer-import-identity-preserved',
    fromVersion: '1.0.0',
    toVersion: '1.0.1',
    v1Files: { 'index.d.ts': 'import type { ReactNode } from "react";\nexport declare function render(el: ReactNode): string;' },
    v2Files: { 'index.d.ts': 'import type { ReactNode } from "react";\nexport declare function render(el: ReactNode): string;' },
    expectNoBreaking: true,
    expectShortCircuit: true,
  },
  {
    id: '41-external-peer-import-replaced-by-primitive-is-detected',
    fromVersion: '1.0.0',
    toVersion: '1.0.1',
    v1Files: { 'index.d.ts': 'import type { ReactNode } from "react";\nexport declare function render(el: ReactNode): void;' },
    v2Files: { 'index.d.ts': 'export declare function render(el: number): void;' },
    expectRule: 'PARAM_TYPE_NARROWED',
    expectViolation: true,
  },
  {
    id: '42-uninstantiated-generic-change-emits-unverified',
    fromVersion: '1.0.0',
    toVersion: '1.0.1',
    v1Files: { 'index.d.ts': 'export type Infer<T> = T extends { a: infer U } ? U : never;' },
    v2Files: { 'index.d.ts': 'export type Infer<T> = T extends { a: infer U; b?: string } ? U : never;' },
    expectRule: 'UNVERIFIED_COMPLEX_GENERIC',
    expectNoBreaking: true,
    expectViolation: false,
  },
  {
    id: '43-generic-default-added-is-safe-or-unverified',
    fromVersion: '1.0.0',
    toVersion: '1.1.0',
    v1Files: { 'index.d.ts': 'export interface Page<T> { items: T[]; }' },
    v2Files: { 'index.d.ts': 'export interface Page<T, M = Record<string, unknown>> { items: T[]; meta?: M; }' },
    expectRule: 'UNVERIFIED_COMPLEX_GENERIC',
    expectNoBreaking: true,
  },
  {
    id: '44-zero-major-minor-break-is-not-strict-violation',
    fromVersion: '0.4.0',
    toVersion: '0.5.0',
    v1Files: { 'index.d.ts': 'export declare function oldApi(): void;' },
    v2Files: { 'index.d.ts': 'export declare function newApi(): void;' },
    expectRule: 'REMOVED_EXPORT',
    expectViolation: false,
  },
  {
    id: '45-zero-major-patch-break-is-exempt-from-strict-violation-flag',
    fromVersion: '0.0.1',
    toVersion: '0.0.2',
    v1Files: { 'index.d.ts': 'export declare function oldApi(): void;' },
    v2Files: { 'index.d.ts': 'export declare function newApi(): void;' },
    expectRule: 'REMOVED_EXPORT',
    expectViolation: false,
  },
  {
    id: '46-definitely-typed-patch-break-exempt-from-violation',
    pkgName: '@types/demo-lib',
    fromVersion: '2.3.0',
    toVersion: '2.3.1',
    v1Files: { 'index.d.ts': 'export declare function parse(x: unknown): void;' },
    v2Files: { 'index.d.ts': 'export declare function parse(x: string): void;' },
    expectRule: 'PARAM_TYPE_NARROWED',
    expectViolation: false,
  },
  {
    id: '47-definitely-typed-ambient-declare-module-extracted',
    pkgName: '@types/node',
    fromVersion: '22.0.0',
    toVersion: '22.0.1',
    v1Files: {
      'index.d.ts': '/// <reference path="fs.d.ts" />',
      'fs.d.ts': 'declare module "node:fs" { export function readFileSync(path: string): string; }',
    },
    v2Files: {
      'index.d.ts': '/// <reference path="fs.d.ts" />',
      'fs.d.ts': 'declare module "node:fs" { export function readFileSync(path: number): string; }',
    },
    expectRule: 'PARAM_TYPE_NARROWED',
    expectViolation: false,
    expectMinSymbols: 1,
  },
  {
    id: '48-major-bump-with-removed-export-is-compliant',
    fromVersion: '1.9.0',
    toVersion: '2.0.0',
    v1Files: { 'index.d.ts': 'export declare function deprecatedFn(): void;\nexport declare const x: 1;' },
    v2Files: { 'index.d.ts': 'export declare const x: 1;' },
    expectRule: 'REMOVED_EXPORT',
    expectViolation: false,
  },
  {
    id: '49-exports-wildcard-subpaths-resolved',
    fromVersion: '1.0.0',
    toVersion: '1.0.1',
    v1Pkg: {
      name: 'demo',
      version: '1.0.0',
      exports: { '.': { types: './index.d.ts' }, './locales/*': { types: './locales/*.d.ts' } },
    },
    v2Pkg: {
      name: 'demo',
      version: '1.0.1',
      exports: { '.': { types: './index.d.ts' }, './locales/*': { types: './locales/*.d.ts' } },
    },
    v1Files: {
      'index.d.ts': 'export declare const main: 1;',
      'locales/en.d.ts': 'export declare const en: string;',
    },
    v2Files: {
      'index.d.ts': 'export declare const main: 1;',
      'locales/en.d.ts': 'export declare const en: number;',
    },
    expectRule: 'TYPE_INCOMPATIBLE',
    expectViolation: true,
  },
  {
    id: '50-types-versions-fallback-resolved',
    fromVersion: '1.0.0',
    toVersion: '1.0.1',
    v1Pkg: { name: 'demo', version: '1.0.0', typesVersions: { '*': { '*': ['dist/*.d.ts'] } } },
    v2Pkg: { name: 'demo', version: '1.0.1', typesVersions: { '*': { '*': ['dist/*.d.ts'] } } },
    v1Files: { 'dist/index.d.ts': 'export declare function a(): string;' },
    v2Files: { 'dist/index.d.ts': 'export declare function a(): string | undefined;' },
    expectRule: 'RETURN_TYPE_WIDENED',
    expectViolation: true,
  },
  {
    id: '51-rest-param-remains-compatible',
    fromVersion: '1.0.0',
    toVersion: '1.0.1',
    v1Files: { 'index.d.ts': 'export declare function log(msg: string): void;' },
    v2Files: { 'index.d.ts': 'export declare function log(msg: string, ...args: unknown[]): void;' },
    expectNoBreaking: true,
    expectViolation: false,
  },
  {
    id: '52-same-surface-with-d-mts-extension-works',
    fromVersion: '1.0.0',
    toVersion: '1.0.1',
    v1Pkg: { name: 'demo', version: '1.0.0', exports: { '.': { import: './index.mjs' } } },
    v2Pkg: { name: 'demo', version: '1.0.1', exports: { '.': { import: './index.mjs' } } },
    v1Files: { 'index.d.mts': 'export declare const esmOnly: boolean;' },
    v2Files: { 'index.d.mts': 'export declare const esmOnly: boolean;' },
    expectNoBreaking: true,
    expectShortCircuit: true,
  },
];

describe('@semvercop/ast-engine 52 golden AST & manifest fixtures', () => {
  for (const fx of GOLDEN_FIXTURES) {
    it(fx.id, () => {
      const pkgName = fx.pkgName ?? 'demo-pkg';
      const v1PkgRaw = JSON.stringify(
        fx.v1Pkg ?? { name: pkgName, version: fx.fromVersion, types: 'index.d.ts' },
      );
      const v2PkgRaw = JSON.stringify(
        fx.v2Pkg ?? { name: pkgName, version: fx.toVersion, types: 'index.d.ts' },
      );

      const res = analyzeVersionPair({
        pkgName,
        fromVersion: fx.fromVersion,
        toVersion: fx.toVersion,
        fromFiles: new Map(Object.entries(fx.v1Files)),
        toFiles: new Map(Object.entries(fx.v2Files)),
        fromPackageJsonRaw: v1PkgRaw,
        toPackageJsonRaw: v2PkgRaw,
      });

      if (fx.expectRule) {
        expect(res.findings.map((f) => f.ruleCode)).toContain(fx.expectRule);
      }
      if (fx.expectNoBreaking) {
        expect(res.counts.breaking).toBe(0);
      }
      if (fx.expectViolation !== undefined) {
        expect(res.semverViolation).toBe(fx.expectViolation);
      }
      if (fx.expectShortCircuit !== undefined) {
        expect(res.shortCircuitedByHash).toBe(fx.expectShortCircuit);
      }
      if (fx.expectMinSymbols !== undefined) {
        expect(res.toSurfaces[0]?.symbolCount ?? 0).toBeGreaterThanOrEqual(fx.expectMinSymbols);
      }
    });
  }

  it('produces byte-for-byte deterministic surfaceHash across repeated runs', () => {
    const files = new Map([['index.d.ts', 'export declare function fn(a: string): number;']]);
    const pkg = JSON.stringify({ name: 'det', version: '1.0.0', types: 'index.d.ts' });
    const r1 = analyzeVersionPair({
      pkgName: 'det',
      fromVersion: '1.0.0',
      toVersion: '1.0.1',
      fromFiles: files,
      toFiles: files,
      fromPackageJsonRaw: pkg,
      toPackageJsonRaw: pkg,
    });
    const r2 = analyzeVersionPair({
      pkgName: 'det',
      fromVersion: '1.0.0',
      toVersion: '1.0.1',
      fromFiles: files,
      toFiles: files,
      fromPackageJsonRaw: pkg,
      toPackageJsonRaw: pkg,
    });
    expect(r1.fromSurfaces[0]?.surfaceHash).toBe(r2.fromSurfaces[0]?.surfaceHash);
    expect(r1.fromSurfaces[0]?.compressedSurface.equals(r2.fromSurfaces[0]!.compressedSurface)).toBe(
      true,
    );
    expect(resolvePackageSurfaceMeta(pkg, files).entrypoints[0]?.subpath).toBe('.');
  });
});
