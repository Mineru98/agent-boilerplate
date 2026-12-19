import { useCallback, useEffect, useState } from 'react';
import type { SpotlightStep } from '../model/types';
import { useSpotlightPosition } from '../model/useSpotlightPosition';
import { SpotlightCard } from './SpotlightCard';
import { SpotlightOverlay } from './SpotlightOverlay';
import './spotlight-tour.css';

export interface SpotlightTourProps {
  open: boolean;
  steps: readonly SpotlightStep[];
  onFinish: (skipped: boolean) => void;
}

export function SpotlightTour({ open, steps, onFinish }: SpotlightTourProps) {
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    if (open) {
      setStepIdx(0);
    }
  }, [open]);

  const handleSkip = useCallback(() => onFinish(true), [onFinish]);
  const current = steps[stepIdx];
  const { holeRect, cardPos } = useSpotlightPosition(open, current, handleSkip);

  if (!open || !current) return null;

  const isLast = stepIdx === steps.length - 1;

  return (
    <div className="spotlight-layer" role="dialog" aria-modal="true" aria-label="처음 사용자 가이드">
      <SpotlightOverlay holeRect={holeRect} />
      <SpotlightCard
        step={current}
        stepIndex={stepIdx}
        totalSteps={steps.length}
        position={cardPos}
        onSkip={handleSkip}
        onPrev={() => setStepIdx((idx) => idx - 1)}
        onNext={() => {
          if (isLast) {
            onFinish(false);
          } else {
            setStepIdx((idx) => idx + 1);
          }
        }}
      />
    </div>
  );
}
