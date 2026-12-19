import type { McpToolDescriptor } from '@repo/shared-types';
import { Button } from '@repo/ui';
import type { RefObject } from 'react';
import { SlashCommandMenu, useSlashCommand } from '@/features/slash-command';

export interface ChatComposerProps {
  input: string;
  onInputChange: (value: string) => void;
  inputRef: RefObject<HTMLInputElement | null>;
  authenticated: boolean;
  streaming: boolean;
  roleLabel: string;
  tools: readonly McpToolDescriptor[];
  onSubmit: () => void;
}

export function ChatComposer({
  input,
  onInputChange,
  inputRef,
  authenticated,
  streaming,
  roleLabel,
  tools,
  onSubmit,
}: ChatComposerProps) {
  const handleSelectTool = (tool: McpToolDescriptor) => {
    onInputChange(tool.template);
    inputRef.current?.focus();
  };

  const slash = useSlashCommand({
    enabled: authenticated,
    input,
    tools,
    onSelectTool: handleSelectTool,
    onClearInput: () => onInputChange(''),
  });

  return (
    <div className="tds-fab-composer-wrap">
      {slash.isOpen ? (
        <SlashCommandMenu
          roleLabel={roleLabel}
          totalToolsCount={tools.length}
          tools={slash.filteredTools}
          activeIndex={slash.activeIndex}
          onSelect={handleSelectTool}
        />
      ) : null}

      <form
        className="tds-fab-composer"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        <input
          ref={inputRef}
          className="tds-fab-input"
          type="text"
          value={input}
          disabled={!authenticated || streaming}
          placeholder={
            authenticated ? '/ 도구 보기 또는 자연어로 질문하기' : '로그인 후 사용 가능합니다'
          }
          onChange={(event) => onInputChange(event.target.value)}
          onKeyDown={slash.handleKeyDown}
        />
        <Button type="submit" size="md" disabled={!authenticated || streaming || !input.trim()}>
          전송
        </Button>
      </form>
    </div>
  );
}
