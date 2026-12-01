import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MotionConfig } from 'motion/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AnimatedCopyCommand,
  AstDependencyOrb3D,
  BorderBeam,
  LivePulseIndicator,
  MagneticButton,
  MorphingTabs,
  RadialScoreGauge,
  RollingMetric,
  ShimmerButton,
  SpotlightGridBackdrop,
  TiltPerspectiveCard,
} from '../components/fx';

afterEach(() => {
  cleanup();
});

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}));

describe('FX & 3D visual primitives', () => {
  it('renders AstDependencyOrb3D cleanly with SVG fallback when WebGL is unavailable and updates HUD on node click', () => {
    render(
      <MotionConfig reducedMotion="user">
        <AstDependencyOrb3D />
      </MotionConfig>,
    );

    expect(screen.getByText(/Interactive 3D AST Graph/i)).toBeTruthy();
    expect(screen.getByText(/RETURN_TYPE_WIDENED/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /commander/i }));
    expect(screen.getByText(/ENGINES_NODE_BUMP/)).toBeTruthy();
  });

  it('renders MorphingTabs and switches active tab cleanly', () => {
    const onChange = vi.fn();
    render(
      <MorphingTabs
        layoutId="test-tabs"
        ariaLabel="Sample tabs"
        roleMode="tablist"
        value="a"
        onChange={onChange}
        items={[
          { id: 'a', label: 'Alpha' },
          { id: 'b', label: 'Beta' },
        ]}
      />,
    );

    const betaTab = screen.getByRole('tab', { name: 'Beta' });
    fireEvent.click(betaTab);
    expect(onChange).toHaveBeenCalledWith('b');
  });

  it('renders RadialScoreGauge, RollingMetric, ShimmerButton, BorderBeam, AnimatedCopyCommand, and decorative primitives', () => {
    const onClick = vi.fn();
    const { container } = render(
      <div className="relative">
        <SpotlightGridBackdrop />
        <BorderBeam />
        <TiltPerspectiveCard>
          <RollingMetric value={84} />
          <RadialScoreGauge score="94.40" status="QUALIFIED" />
          <MagneticButton>
            <ShimmerButton onClick={onClick}>Run Check</ShimmerButton>
          </MagneticButton>
          <AnimatedCopyCommand command="npx @semvercop/cli check" />
          <LivePulseIndicator active={true} />
        </TiltPerspectiveCard>
      </div>,
    );

    expect(screen.getByLabelText('84')).toBeTruthy();
    expect(screen.getByText('94.4%')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Run Check/i }));
    expect(onClick).toHaveBeenCalledOnce();

    fireEvent.click(screen.getByRole('button', { name: /npx @semvercop\/cli check/i }));
    expect(screen.getByText('Copied')).toBeTruthy();

    expect(container.querySelector('[aria-hidden="true"]')).toBeTruthy();
  });
});
