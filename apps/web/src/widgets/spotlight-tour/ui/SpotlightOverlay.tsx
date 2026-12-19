import type { BoxRect } from '../model/types';

export interface SpotlightOverlayProps {
  holeRect: BoxRect | null;
}

export function SpotlightOverlay({ holeRect }: SpotlightOverlayProps) {
  if (!holeRect) return null;

  return (
    <div
      className="spotlight-hole"
      style={{
        top: holeRect.top,
        left: holeRect.left,
        width: holeRect.width,
        height: holeRect.height,
      }}
    />
  );
}
