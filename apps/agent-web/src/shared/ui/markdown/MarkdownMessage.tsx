import { Fragment, useMemo } from 'react';
import { type MarkdownBlock, parseMarkdownBlocks } from './parseBlocks';
import { renderInlineMarkdown } from './renderInline';

function renderBlock(block: MarkdownBlock, key: number) {
  switch (block.kind) {
    case 'code':
      return (
        <pre key={key}>
          <code>{block.code}</code>
        </pre>
      );
    case 'hr':
      return <hr key={key} />;
    case 'heading':
      return block.level === 3 ? (
        <h3 key={key}>{renderInlineMarkdown(block.text)}</h3>
      ) : (
        <h4 key={key}>{renderInlineMarkdown(block.text)}</h4>
      );
    case 'blockquote':
      return (
        <blockquote key={key}>
          {block.lines.map((line, idx) => (
            <Fragment key={idx}>
              {idx > 0 ? <br /> : null}
              {renderInlineMarkdown(line)}
            </Fragment>
          ))}
        </blockquote>
      );
    case 'table':
      return (
        <table key={key}>
          <thead>
            <tr>
              {block.headers.map((header, idx) => (
                <th key={idx}>{renderInlineMarkdown(header)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {block.rows.map((row, rowIdx) => (
              <tr key={rowIdx}>
                {row.map((cell, cellIdx) => (
                  <td key={cellIdx}>{renderInlineMarkdown(cell)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
    case 'ul':
      return (
        <ul key={key}>
          {block.items.map((item, idx) => (
            <li key={idx}>{renderInlineMarkdown(item)}</li>
          ))}
        </ul>
      );
    case 'ol':
      return (
        <ol key={key}>
          {block.items.map((item, idx) => (
            <li key={idx}>{renderInlineMarkdown(item)}</li>
          ))}
        </ol>
      );
    case 'paragraph':
      return (
        <p key={key}>
          {block.lines.map((line, idx) => (
            <Fragment key={idx}>
              {idx > 0 ? <br /> : null}
              {renderInlineMarkdown(line)}
            </Fragment>
          ))}
        </p>
      );
  }
}

export function MarkdownMessage({ content }: { content: string }) {
  const blocks = useMemo(() => parseMarkdownBlocks(content), [content]);
  return <div className="tds-md">{blocks.map(renderBlock)}</div>;
}
