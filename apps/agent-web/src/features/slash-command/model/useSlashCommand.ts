import type { McpToolDescriptor } from '@repo/shared-types';
import { type KeyboardEvent, useEffect, useMemo, useState } from 'react';

export interface UseSlashCommandOptions {
  enabled: boolean;
  input: string;
  tools: readonly McpToolDescriptor[];
  onSelectTool: (tool: McpToolDescriptor) => void;
  onClearInput: () => void;
}

export function useSlashCommand({
  enabled,
  input,
  tools,
  onSelectTool,
  onClearInput,
}: UseSlashCommandOptions) {
  const [activeIndex, setActiveIndex] = useState(0);

  const isOpen = useMemo(() => {
    if (!enabled) return false;
    return input.startsWith('/') && !input.includes(' ');
  }, [enabled, input]);

  const filteredTools = useMemo(() => {
    if (!isOpen) return [];
    const prefix = input.slice(1).toLowerCase();
    return tools.filter(
      (tool) =>
        tool.name.toLowerCase().includes(prefix) ||
        tool.slashCommand.toLowerCase().includes(prefix),
    );
  }, [isOpen, input, tools]);

  useEffect(() => {
    setActiveIndex(0);
  }, [filteredTools.length, input]);

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen || filteredTools.length === 0) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % filteredTools.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((prev) => (prev - 1 + filteredTools.length) % filteredTools.length);
    } else if (event.key === 'Tab' || event.key === 'Enter') {
      event.preventDefault();
      const picked = filteredTools[activeIndex];
      if (picked) {
        onSelectTool(picked);
      }
    } else if (event.key === 'Escape') {
      onClearInput();
    }
  };

  return {
    isOpen,
    filteredTools,
    activeIndex,
    handleKeyDown,
  };
}
