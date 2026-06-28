import React, { useState } from 'react';

type ToolType = 'bash' | 'read' | 'write' | 'edit' | 'search' | 'task' | 'mcp';
type ToolStatus = 'running' | 'success' | 'error' | 'pending' | 'skipped';

interface ToolBlockProps {
  tool: ToolType;
  summary: string;
  output?: string;
  status?: ToolStatus;
  defaultExpanded?: boolean;
}

const statusSymbols: Record<ToolStatus, string> = {
  running: '⟳',
  success: '✓',
  error: '✗',
  pending: '?',
  skipped: '—',
};

export const ToolBlock: React.FC<ToolBlockProps> = ({
  tool,
  summary,
  output = '',
  status = 'success',
  defaultExpanded = false,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const hasBody = output.length > 0;
  const isRunning = status === 'running';

  return (
    <div className={`tool-block tool-block--${tool}`}>
      <div className="tool-header" onClick={() => setExpanded(!expanded)}>
        <span className="tool-header__diamond">◆</span>
        <span className="tool-header__label">
          {tool.charAt(0).toUpperCase() + tool.slice(1)}
        </span>
        <span className="tool-header__sep">·</span>
        <span className="tool-header__summary">{summary}</span>
        <span className="tool-header__actions">
          {hasBody && (
            <span className="tool-header__toggle">
              {expanded ? '[−]' : '[+]'}
            </span>
          )}
          <span className={`tool-header__status tool-header__status--${isRunning ? 'running' : status}`}>
            {isRunning ? '' : statusSymbols[status]}
          </span>
        </span>
      </div>
      {expanded && hasBody && <div className="tool-body">{output}</div>}
    </div>
  );
};

export function createToolBlockFromData(
  tool: ToolType,
  params: Record<string, unknown>,
  status: ToolStatus = 'success',
  output = ''
): React.ReactElement {
  let summary = '';
  switch (tool) {
    case 'bash':
      summary = (params.command as string) || '';
      break;
    case 'read':
      summary = (params.file_path as string) || '';
      break;
    case 'write':
      summary = (params.file_path as string) || '';
      break;
    case 'edit':
      summary = (params.file_path as string) || '';
      break;
    case 'search':
      summary = (params.query as string) || '';
      break;
    default:
      summary = JSON.stringify(params).slice(0, 60) + '…';
  }

  return <ToolBlock tool={tool} summary={summary} status={status} output={output} />;
}
