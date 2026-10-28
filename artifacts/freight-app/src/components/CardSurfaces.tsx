import type { ComponentProps } from 'react';
import {
  Frame as AskoloFrame,
  FramePanel as AskoloFramePanel,
} from '@workspace/askolo-design-system/components/reui/frame';

const CARD_SURFACE_CLASS = 'freight-card-surface';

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
