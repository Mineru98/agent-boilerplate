import { Badge, Button } from '@repo/ui';
import type { CardPosition, SpotlightStep } from '../model/types';

export interface SpotlightCardProps {
  step: SpotlightStep;
  stepIndex: number;
  totalSteps: number;
  position: CardPosition;
  onSkip: () => void;
  onPrev: () => void;
  onNext: () => void;
}

export function SpotlightCard({
  step,
  stepIndex,
  totalSteps,
  position,
  onSkip,
  onPrev,
  onNext,
}: SpotlightCardProps) {
  const isLast = stepIndex === totalSteps - 1;

  return (
    <div className="spotlight-card" style={{ top: position.top, left: position.left }}>
      <div className="spotlight-card__top">
        <Badge tone="blue">{`${stepIndex + 1} / ${totalSteps}`}</Badge>
        <button type="button" className="spotlight-skip-link" onClick={onSkip}>
          건너뛰기
        </button>
      </div>

      <h3 className="spotlight-card__title">{step.title}</h3>
      <p className="spotlight-card__desc">{step.description}</p>

      <div className="spotlight-card__footer">
        <div className="spotlight-dots">
          {Array.from({ length: totalSteps }, (_, idx) => (
            <span
              key={idx}
              className={`spotlight-dot ${idx === stepIndex ? 'is-active' : ''}`}
            />
          ))}
        </div>
        <div className="spotlight-card__actions">
          {stepIndex > 0 ? (
            <Button size="sm" variant="ghost" onClick={onPrev}>
              이전
            </Button>
          ) : null}
          <Button size="sm" onClick={onNext}>
            {isLast ? '시작하기' : '다음'}
          </Button>
        </div>
      </div>
    </div>
  );
}
