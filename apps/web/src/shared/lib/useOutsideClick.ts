import { useEffect } from 'react';

export function useOutsideClick(active: boolean, selector: string, onOutside: () => void): void {
  useEffect(() => {
    if (!active) return;

    const handleClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target?.closest(selector)) {
        onOutside();
      }
    };

    document.addEventListener('click', handleClick);
    return () => document.removeEventListener('click', handleClick);
  }, [active, selector, onOutside]);
}
