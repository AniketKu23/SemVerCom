import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { DiffInspectorClient, WhyItBreaksCard } from '../components/DiffInspectorClient';
import { PolicyBanners } from '../components/PolicyBanners';
import { GET as compareGet } from '../app/api/compare/route';
import { getShowcaseComparison } from '../modules/explorer/showcase';

afterEach(() => {
  cleanup();
});

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}));

describe('Phase 5 Explorer & Diff Inspector RTL + API tests', () => {
  it('renders @types/* and 0.x.y policy banners clearly', () => {
    render(<PolicyBanners isDefinitelyTyped={true} isZeroMajor={true} typesSiblingName="@types/foo" />);
    expect(screen.getByText(/DefinitelyTyped Advisory Policy/i)).toBeTruthy();
    expect(screen.getByText(/Pre-1\.0 Initial Development Policy/i)).toBeTruthy();
    expect(screen.getByText(/@types\/foo/i)).toBeTruthy();
  });

  it('escapes HTML/script payloads inertly inside finding explanations and repro snippets', () => {
    const xssPayload = '<script>alert(1)</script><img src=x onerror=alert(2)>';
    const { container } = render(
      <WhyItBreaksCard
        finding={{
          id: 'xss-test-1',
          entrypoint: '.',
          symbolName: 'evilFn',
          symbolKind: 'function',
          ruleCode: 'PARAM_TYPE_NARROWED',
          category: 'TYPE_BREAK',
          severity: 'HIGH',
          confidence: 'HIGH',
          requiredBump: 'MAJOR',
          beforeSignature: 'declare function evilFn(x: string): void;',
          afterSignature: 'declare function evilFn(x: never): void;',
          explanation: `Untrusted JSDoc note: ${xssPayload}`,
          reproSnippet: `// ${xssPayload}`,
        }}
      />,
    );

    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText(/Untrusted JSDoc note: <script>alert\(1\)<\/script>/i)).toBeTruthy();
  });

  it('filters Why-It-Breaks cards in DiffInspectorClient by category and collapses/expands card', () => {
    const comp = getShowcaseComparison('@tanstack/react-query', '5.51.0', '5.51.1')!;
    const qc = new QueryClient();
    render(
      <QueryClientProvider client={qc}>
        <DiffInspectorClient data={comp} />
      </QueryClientProvider>,
    );

    expect(screen.getByTestId('finding-card-PARAM_TYPE_NARROWED')).toBeTruthy();
    expect(screen.getByTestId('finding-card-ENGINES_NODE_BUMP')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'RUNTIME_SHIFT' }));
    expect(screen.queryByTestId('finding-card-PARAM_TYPE_NARROWED')).toBeNull();
    expect(screen.getByTestId('finding-card-ENGINES_NODE_BUMP')).toBeTruthy();
  });

  it('GET /api/compare rejects invalid package names with 400 and returns cached scoped pairs', async () => {
    const badRes = await compareGet(new NextRequest('http://localhost/api/compare?pkg=../evil'));
    expect(badRes.status).toBe(400);

    const okRes = await compareGet(
      new NextRequest('http://localhost/api/compare?pkg=%40tanstack%2Freact-query&from=5.51.0&to=5.51.1'),
    );
    expect(okRes.status).toBe(200);
    const body = (await okRes.json()) as { package: { name: string }; findings: unknown[] };
    expect(body.package.name).toBe('@tanstack/react-query');
    expect(body.findings.length).toBeGreaterThan(0);
  });
});
