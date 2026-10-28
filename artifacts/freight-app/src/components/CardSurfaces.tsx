import type { ComponentProps } from 'react';
import {
  Frame as AskoloFrame,
  FramePanel as AskoloFramePanel,
} from '@workspace/askolo-design-system/components/reui/frame';

const CARD_SURFACE_CLASS =
  'shadow-md dark:shadow-[0_8px_20px_color-mix(in_oklab,var(--color-background)_78%,transparent)] motion-safe:transition-[transform,box-shadow] motion-safe:hover:-translate-y-0.5 motion-safe:hover:shadow-lg dark:motion-safe:hover:shadow-[0_12px_26px_color-mix(in_oklab,var(--color-background)_86%,transparent)] focus-within:shadow-lg dark:focus-within:shadow-[0_12px_26px_color-mix(in_oklab,var(--color-background)_86%,transparent)]';

export function CardFrame({
  className,
  ...props
}: ComponentProps<typeof AskoloFrame>) {
  return (
    <AskoloFrame
      {...props}
      variant="ghost"
      className={`${className ?? ''} bg-transparent`}
    />
  );
}

export function CardFramePanel({
  className,
  ...props
}: ComponentProps<typeof AskoloFramePanel>) {
  return (
    <AskoloFramePanel
      {...props}
      className={`${className ?? ''} ${CARD_SURFACE_CLASS}`}
    />
  );
}
