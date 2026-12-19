import type { McpToolDescriptor } from '@repo/shared-types';

export interface SlashCommandMenuProps {
  roleLabel: string;
  totalToolsCount: number;
  tools: readonly McpToolDescriptor[];
  activeIndex: number;
  onSelect: (tool: McpToolDescriptor) => void;
}

export function SlashCommandMenu({
  roleLabel,
  totalToolsCount,
  tools,
  activeIndex,
  onSelect,
}: SlashCommandMenuProps) {
  return (
    <div className="tds-fab-slash-menu" role="listbox" aria-label="허용된 슬래시 명령">
      <div className="tds-fab-slash-menu__title">
        실행 가능한 MCP 도구 ({roleLabel} · {totalToolsCount}개)
      </div>
      {tools.length > 0 ? (
        tools.map((tool, index) => (
          <button
            key={tool.name}
            type="button"
            role="option"
            aria-selected={index === activeIndex}
            className={[
              'tds-fab-slash-item',
              index === activeIndex ? 'tds-fab-slash-item--active' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            onClick={() => onSelect(tool)}
          >
            <span className="tds-fab-slash-item__cmd">{tool.slashCommand}</span>
            <span className="tds-fab-slash-item__desc">{tool.description}</span>
          </button>
        ))
      ) : (
        <div className="tds-caption" style={{ padding: '8px 10px' }}>
          일치하는 명령어가 없습니다.
        </div>
      )}
    </div>
  );
}
