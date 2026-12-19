import { useEffect, useState } from 'react';
import type { BoxRect, CardPosition, SpotlightStep } from './types';

function resolveTargetElement(selector: string): Element | null {
  const raw = document.querySelector(selector);
  if (!raw) return null;
  if (raw.shadowRoot) {
    const inner = raw.shadowRoot.querySelector('.tds-fab-trigger');
    if (inner) return inner;
  }
  return raw;
}

function computePlacement(target: Element): { holeRect: BoxRect; cardPos: CardPosition } {
  const rect = target.getBoundingClientRect();
  const pad = 8;
  const top = Math.max(8, rect.top - pad);
  const left = Math.max(8, rect.left - pad);
  const width = Math.min(window.innerWidth - 16, rect.width + pad * 2);
  const height = rect.height + pad * 2;

  const cardWidth = Math.min(340, window.innerWidth - 24);
  const estimatedHeight = 196;
  const margin = 14;

  let cardTop = top + height + margin;
  if (cardTop + estimatedHeight > window.innerHeight - 12) {
    cardTop = Math.max(12, top - estimatedHeight - margin);
  }
  const cardLeft = Math.max(12, Math.min(left, window.innerWidth - cardWidth - 12));

  return {
    holeRect: { top, left, width, height },
    cardPos: { top: cardTop, left: cardLeft },
  };
}

export function useSpotlightPosition(
  open: boolean,
  step: SpotlightStep | undefined,
  onEscape: () => void,
) {
  const [holeRect, setHoleRect] = useState<BoxRect | null>(null);
  const [cardPos, setCardPos] = useState<CardPosition>({ top: 96, left: 24 });

  useEffect(() => {
    if (!open || !step) return;

    const updatePosition = () => {
      const target = resolveTargetElement(step.selector);
      if (!target) {
        setHoleRect(null);
        return;
      }
      const next = computePlacement(target);
      setHoleRect(next.holeRect);
      setCardPos(next.cardPos);
    };

    const target = resolveTargetElement(step.selector);
    target?.scrollIntoView({ behavior: 'smooth', block: 'center' });

    const raf = window.requestAnimationFrame(updatePosition);
    const timer = window.setTimeout(updatePosition, 240);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onEscape();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, step, onEscape]);

  return { holeRect, cardPos };
}
