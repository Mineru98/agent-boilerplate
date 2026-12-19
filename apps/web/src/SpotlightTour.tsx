import { Badge, Button } from '@repo/ui';
import { useEffect, useState } from 'react';

export interface SpotlightStep {
  selector: string;
  title: string;
  description: string;
}

interface SpotlightTourProps {
  open: boolean;
  steps: readonly SpotlightStep[];
  onFinish: (skipped: boolean) => void;
}

interface BoxRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export function SpotlightTour({ open, steps, onFinish }: SpotlightTourProps) {
  const [stepIdx, setStepIdx] = useState(0);
  const [holeRect, setHoleRect] = useState<BoxRect | null>(null);
  const [cardPos, setCardPos] = useState<{ top: number; left: number }>({ top: 96, left: 24 });

  useEffect(() => {
    if (open) {
      setStepIdx(0);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const current = steps[stepIdx];
    if (!current) return;

    const resolveTargetElement = (): Element | null => {
      const raw = document.querySelector(current.selector);
      if (!raw) return null;
      if (raw.shadowRoot) {
        const inner = raw.shadowRoot.querySelector('.tds-fab-trigger');
        if (inner) return inner;
      }
      return raw;
    };

    const updatePosition = () => {
      const target = resolveTargetElement();
      if (!target) {
        setHoleRect(null);
        return;
      }

      const rect = target.getBoundingClientRect();
      const pad = 8;
      const top = Math.max(8, rect.top - pad);
      const left = Math.max(8, rect.left - pad);
      const width = Math.min(window.innerWidth - 16, rect.width + pad * 2);
      const height = rect.height + pad * 2;
      setHoleRect({ top, left, width, height });

      const cardWidth = Math.min(340, window.innerWidth - 24);
      const estimatedHeight = 196;
      const margin = 14;

      let cardTop = top + height + margin;
      if (cardTop + estimatedHeight > window.innerHeight - 12) {
        cardTop = Math.max(12, top - estimatedHeight - margin);
      }

      const cardLeft = Math.max(12, Math.min(left, window.innerWidth - cardWidth - 12));
      setCardPos({ top: cardTop, left: cardLeft });
    };

    const target = resolveTargetElement();
    target?.scrollIntoView({ behavior: 'smooth', block: 'center' });

    const raf = window.requestAnimationFrame(updatePosition);
    const timer = window.setTimeout(updatePosition, 240);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onFinish(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, stepIdx, steps, onFinish]);

  if (!open) return null;
  const current = steps[stepIdx];
  if (!current) return null;

  const isLast = stepIdx === steps.length - 1;

  return (
    <div className="spotlight-layer" role="dialog" aria-modal="true" aria-label="처음 사용자 가이드">
      {holeRect ? (
        <div
          className="spotlight-hole"
          style={{
            top: holeRect.top,
            left: holeRect.left,
            width: holeRect.width,
            height: holeRect.height,
          }}
        />
      ) : null}

      <div className="spotlight-card" style={{ top: cardPos.top, left: cardPos.left }}>
        <div className="spotlight-card__top">
          <Badge tone="blue">{`${stepIdx + 1} / ${steps.length}`}</Badge>
          <button
            type="button"
            className="spotlight-skip-link"
            onClick={() => onFinish(true)}
          >
            건너뛰기
          </button>
        </div>

        <h3 className="spotlight-card__title">{current.title}</h3>
        <p className="spotlight-card__desc">{current.description}</p>

        <div className="spotlight-card__footer">
          <div className="spotlight-dots">
            {steps.map((_, idx) => (
              <span
                key={idx}
                className={`spotlight-dot ${idx === stepIdx ? 'is-active' : ''}`}
              />
            ))}
          </div>
          <div className="spotlight-card__actions">
            {stepIdx > 0 ? (
              <Button size="sm" variant="ghost" onClick={() => setStepIdx((i) => i - 1)}>
                이전
              </Button>
            ) : null}
            <Button
              size="sm"
              onClick={() => {
                if (isLast) {
                  onFinish(false);
                } else {
                  setStepIdx((i) => i + 1);
                }
              }}
            >
              {isLast ? '시작하기' : '다음'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
