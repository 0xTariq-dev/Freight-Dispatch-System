import { useEffect, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { AskoloTunnelConcept } from '../../components/hero-animation/AskoloTunnelConcept';
import { Button } from '../../components/ui/button';
import { useAskoloTheme } from '../../theme';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function useSystemReducedMotion() {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia(REDUCED_MOTION_QUERY).matches;
  });

  useEffect(() => {
    const mediaQuery = window.matchMedia(REDUCED_MOTION_QUERY);
    const updatePreference = () =>
      setPrefersReducedMotion(mediaQuery.matches);

    updatePreference();
    mediaQuery.addEventListener('change', updatePreference);
    return () =>
      mediaQuery.removeEventListener('change', updatePreference);
  }, []);

  return prefersReducedMotion;
}

export function AskoloTunnelDemo() {
  const {
    preferences: { mode },
  } = useAskoloTheme();
  const prefersReducedMotion = useSystemReducedMotion();
  const [paused, setPaused] = useState(false);

  const statusMessage = prefersReducedMotion
    ? 'Your system reduced-motion preference is enabled, so the animation stays still.'
    : paused
      ? 'Animation paused.'
      : 'Animation playing.';

  return (
    <div className="space-y-6">
      <section
        aria-labelledby="askolo-tunnel-preview-title"
        className="overflow-hidden rounded-xl border bg-card text-card-foreground shadow-sm"
      >
        <div className="flex flex-col gap-4 border-b p-4 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="space-y-1">
            <h2
              id="askolo-tunnel-preview-title"
              className="text-lg font-semibold tracking-tight"
            >
              Tunnel concept
            </h2>
            <p className="text-sm text-muted-foreground">
              A 2D canvas animation that follows the preview&apos;s appearance
              setting.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 w-full sm:w-auto"
            aria-controls="askolo-tunnel-canvas"
            aria-pressed={prefersReducedMotion ? undefined : paused}
            disabled={prefersReducedMotion}
            onClick={() => setPaused((current) => !current)}
          >
            {prefersReducedMotion ? null : paused ? (
              <Play aria-hidden="true" />
            ) : (
              <Pause aria-hidden="true" />
            )}
            {prefersReducedMotion
              ? 'Motion reduced by system'
              : paused
                ? 'Resume animation'
                : 'Pause animation'}
          </Button>
        </div>

        <div
          id="askolo-tunnel-canvas"
          className="relative min-h-64 bg-muted sm:aspect-video sm:min-h-0"
        >
          <AskoloTunnelConcept
            theme={mode}
            reducedMotion={prefersReducedMotion}
            paused={paused}
          />
        </div>

        <p role="status" className="border-t px-4 py-3 text-sm text-muted-foreground sm:px-6">
          {statusMessage}
        </p>
      </section>

      <section
        aria-label="Animation behavior"
        className="grid gap-4 sm:grid-cols-2"
      >
        <article className="rounded-xl border bg-card p-5 shadow-sm">
          <h3 className="font-semibold">Appearance</h3>
          <p className="mt-2 text-sm text-muted-foreground">
            The canvas switches between its light and dark treatments when you
            change the preview appearance control.
          </p>
        </article>
        <article className="rounded-xl border bg-card p-5 shadow-sm">
          <h3 className="font-semibold">Motion</h3>
          <p className="mt-2 text-sm text-muted-foreground">
            Playback respects your system reduced-motion preference. When that
            preference is off, use the button to pause or resume the animation.
          </p>
        </article>
      </section>
    </div>
  );
}