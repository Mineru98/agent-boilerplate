import type {
  AgentStreamEvent,
  AskUserQuestionPayload,
  ChatMessageDto,
  ChatThreadDto,
  JwtClaims,
  McpToolDescriptor,
} from '@repo/shared-types';
import { Badge, Button, EmptyState } from '@repo/ui';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AskUserCard } from './AskUserCard';
import { MarkdownMessage } from './markdown';

export interface WidgetConfig {
  authEndpoint: string;
  agentApi: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  toolBadge?: { label: string; error?: boolean };
  blocked?: boolean;
  askQuestion?: AskUserQuestionPayload;
  askStatus?: 'pending' | 'confirmed' | 'cancelled';
  askSummary?: string;
}

declare global {
  interface Window {
    __ERP_AUTH_TOKEN__?: string | null;
  }
}

const MUTATING_TOOLS = new Set([
  'create_order',
  'update_order_status',
  'create_item',
  'update_item_stock',
]);

function readInitialToken(): string | null {
  if (typeof window === 'undefined') return null;
  if (typeof window.__ERP_AUTH_TOKEN__ === 'string' && window.__ERP_AUTH_TOKEN__) {
    return window.__ERP_AUTH_TOKEN__;
  }
  try {
    return window.sessionStorage.getItem('erp_jwt');
  } catch {
    return null;
  }
}

function parseSseFrames(chunk: string): AgentStreamEvent[] {
  const events: AgentStreamEvent[] = [];
  const blocks = chunk.split('\n\n');
  for (const block of blocks) {
    const dataLine = block.split('\n').find((line) => line.startsWith('data:'));
    if (!dataLine) continue;
    try {
      events.push(JSON.parse(dataLine.slice(5).trim()) as AgentStreamEvent);
    } catch {
      // Ignore incomplete frame
    }
  }
  return events;
}

function toUiMessage(dto: ChatMessageDto): ChatMessage {
  return {
    id: dto.id,
    role: dto.role,
    content: dto.content,
    blocked: dto.blocked,
    toolBadge: dto.blocked
      ? { label: '삭제 정책 차단', error: true }
      : dto.tool_name
        ? {
            label: dto.tool_ok === false ? `/${dto.tool_name} 오류` : `/${dto.tool_name} 완료`,
            error: dto.tool_ok === false,
          }
        : undefined,
  };
}

function formatShortTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
}

export function FabWidget({ config }: { config: WidgetConfig }) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<'chat' | 'history'>('chat');
  const [token, setToken] = useState<string | null>(() => readInitialToken());
  const [claims, setClaims] = useState<JwtClaims | null>(null);
  const [tools, setTools] = useState<McpToolDescriptor[]>([]);

  const [threads, setThreads] = useState<ChatThreadDto[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [historyQuery, setHistoryQuery] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const [input, setInput] = useState('');
  const [activeSlashIdx, setActiveSlashIdx] = useState(0);
  const [streaming, setStreaming] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const fetchThreads = useCallback(
    async (activeToken: string): Promise<ChatThreadDto[]> => {
      const res = await fetch(`${config.agentApi}/agent/threads`, {
        headers: { Authorization: `Bearer ${activeToken}` },
      });
      if (!res.ok) return [];
      const body = (await res.json()) as { ok: boolean; data?: ChatThreadDto[] };
      const list = body.data ?? [];
      setThreads(list);
      return list;
    },
    [config.agentApi],
  );

  const loadThreadMessages = useCallback(
    async (activeToken: string, threadId: string) => {
      const res = await fetch(
        `${config.agentApi}/agent/threads/${encodeURIComponent(threadId)}/messages`,
        {
          headers: { Authorization: `Bearer ${activeToken}` },
        },
      );
      if (!res.ok) {
        setMessages([]);
        return;
      }
      const body = (await res.json()) as { ok: boolean; data?: ChatMessageDto[] };
      setMessages((body.data ?? []).map(toUiMessage));
    },
    [config.agentApi],
  );

  const syncAuthAndTools = useCallback(
    async (nextToken: string | null) => {
      if (!nextToken) {
        setClaims(null);
        setTools([]);
        setThreads([]);
        setActiveThreadId(null);
        setMessages([]);
        return;
      }

      try {
        const [meRes, toolsRes, threadList] = await Promise.all([
          fetch(`${config.authEndpoint}/auth/me`, {
            headers: { Authorization: `Bearer ${nextToken}` },
          }),
          fetch(`${config.agentApi}/mcp/tools`, {
            headers: { Authorization: `Bearer ${nextToken}` },
          }),
          fetchThreads(nextToken),
        ]);

        if (meRes.ok) {
          const meJson = (await meRes.json()) as { claims?: JwtClaims };
          setClaims(meJson.claims ?? null);
        } else {
          setClaims(null);
        }

        if (toolsRes.ok) {
          const toolsJson = (await toolsRes.json()) as {
            ok: boolean;
            data?: { tools: McpToolDescriptor[] };
          };
          setTools(toolsJson.data?.tools ?? []);
        } else {
          setTools([]);
        }

        if (threadList[0]) {
          setActiveThreadId(threadList[0].id);
          await loadThreadMessages(nextToken, threadList[0].id);
        } else {
          setActiveThreadId(null);
          setMessages([]);
        }
      } catch {
        setTools([]);
      }
    },
    [config.agentApi, config.authEndpoint, fetchThreads, loadThreadMessages],
  );

  useEffect(() => {
    void syncAuthAndTools(token);
  }, [token, syncAuthAndTools]);

  useEffect(() => {
    const onCustomAuth = (event: Event) => {
      const custom = event as CustomEvent<{ token?: string | null }>;
      setToken(custom.detail?.token ?? null);
    };

    const onWindowMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as { type?: string; token?: string | null } | null;
      if (data?.type === 'auth:changed') {
        setToken(data.token ?? null);
      }
    };

    window.addEventListener('auth:changed', onCustomAuth);
    window.addEventListener('message', onWindowMessage);
    return () => {
      window.removeEventListener('auth:changed', onCustomAuth);
      window.removeEventListener('message', onWindowMessage);
    };
  }, []);

  useEffect(() => {
    if (listRef.current && view === 'chat') {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, open, view]);

  const startNewChat = async () => {
    if (!token || streaming) return;
    try {
      const res = await fetch(`${config.agentApi}/agent/threads`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ title: '새 채팅' }),
      });
      if (res.ok) {
        const body = (await res.json()) as { ok: boolean; data?: ChatThreadDto };
        if (body.data) {
          setThreads((prev) => [body.data!, ...prev]);
          setActiveThreadId(body.data.id);
        }
      } else {
        setActiveThreadId(null);
      }
    } catch {
      setActiveThreadId(null);
    }
    setMessages([]);
    setView('chat');
    setInput('');
    window.setTimeout(() => inputRef.current?.focus(), 20);
  };

  const selectThread = async (threadId: string) => {
    if (!token || streaming) return;
    setActiveThreadId(threadId);
    setView('chat');
    await loadThreadMessages(token, threadId);
  };

  const commitRename = async (threadId: string) => {
    const nextTitle = renameDraft.trim();
    if (!token || !nextTitle) {
      setRenamingId(null);
      return;
    }
    const res = await fetch(`${config.agentApi}/agent/threads/${encodeURIComponent(threadId)}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ title: nextTitle }),
    });
    if (res.ok) {
      setThreads((prev) =>
        prev.map((t) => (t.id === threadId ? { ...t, title: nextTitle } : t)),
      );
    }
    setRenamingId(null);
  };

  const removeThread = async (threadId: string) => {
    if (!token || streaming) return;
    const res = await fetch(`${config.agentApi}/agent/threads/${encodeURIComponent(threadId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return;

    const remaining = threads.filter((t) => t.id !== threadId);
    setThreads(remaining);
    if (activeThreadId === threadId) {
      if (remaining[0]) {
        setActiveThreadId(remaining[0].id);
        await loadThreadMessages(token, remaining[0].id);
      } else {
        setActiveThreadId(null);
        setMessages([]);
      }
    }
  };

  const slashMenuOpen = useMemo(() => {
    if (!token || view !== 'chat') return false;
    return input.startsWith('/') && !input.includes(' ');
  }, [input, token, view]);

  const filteredTools = useMemo(() => {
    if (!slashMenuOpen) return [];
    const prefix = input.slice(1).toLowerCase();
    return tools.filter(
      (tool) =>
        tool.name.toLowerCase().includes(prefix) ||
        tool.slashCommand.toLowerCase().includes(prefix),
    );
  }, [slashMenuOpen, input, tools]);

  const filteredThreads = useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(
      (t) =>
        t.title.toLowerCase().includes(q) || t.last_message.toLowerCase().includes(q),
    );
  }, [threads, historyQuery]);

  useEffect(() => {
    setActiveSlashIdx(0);
  }, [filteredTools.length, input]);

  const selectSlashTool = (tool: McpToolDescriptor) => {
    setInput(tool.template);
    inputRef.current?.focus();
  };

  const runStreamRequest = async (opts: {
    displayUserText: string;
    confirmedTool?: { name: string; args: Record<string, unknown> };
  }) => {
    if (!token || streaming) return;

    setView('chat');
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: opts.displayUserText,
    };
    const assistantId = `a-${Date.now() + 1}`;
    const assistantMsg: ChatMessage = { id: assistantId, role: 'assistant', content: '' };

    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    setStreaming(true);

    let mutatedErp = false;
    let resolvedThreadId = activeThreadId;

    try {
      const res = await fetch(`${config.agentApi}/agent/stream`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: opts.displayUserText,
          thread_id: activeThreadId ?? undefined,
          confirmed_tool: opts.confirmedTool,
        }),
      });

      if (!res.ok || !res.body) {
        const errBody = await res.text();
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? { ...m, content: `요청에 실패했습니다 (${res.status}): ${errBody}` }
              : m,
          ),
        );
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lastSep = buffer.lastIndexOf('\n\n');
        if (lastSep === -1) continue;
        const completePart = buffer.slice(0, lastSep + 2);
        buffer = buffer.slice(lastSep + 2);

        for (const event of parseSseFrames(completePart)) {
          if (event.kind === 'meta') {
            resolvedThreadId = event.threadId;
            setActiveThreadId(event.threadId);
          } else if (event.kind === 'ask_user') {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? { ...m, askQuestion: event.question, askStatus: 'pending' }
                  : m,
              ),
            );
          } else if (event.kind === 'tool_start') {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? { ...m, toolBadge: { label: `/${event.tool} 실행 중...` } }
                  : m,
              ),
            );
          } else if (event.kind === 'tool_result') {
            if (event.ok && MUTATING_TOOLS.has(event.tool)) {
              mutatedErp = true;
            }
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      toolBadge: {
                        label: event.ok ? `/${event.tool} 완료` : `/${event.tool} 차단됨`,
                        error: !event.ok,
                      },
                    }
                  : m,
              ),
            );
          } else if (event.kind === 'token') {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, content: m.content + event.content } : m,
              ),
            );
          } else if (event.kind === 'done') {
            resolvedThreadId = event.threadId;
            setActiveThreadId(event.threadId);
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      content: m.content || event.finalResponse,
                      blocked: event.blocked,
                      toolBadge: event.blocked
                        ? { label: '삭제 정책 차단', error: true }
                        : m.toolBadge,
                    }
                  : m,
              ),
            );
          } else if (event.kind === 'error') {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, content: `오류: ${event.message}` } : m,
              ),
            );
          }
        }
      }

      if (resolvedThreadId) {
        await fetchThreads(token);
      }

      if (mutatedErp) {
        window.dispatchEvent(new CustomEvent('erp:data-changed'));
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '네트워크 오류가 발생했습니다.';
      setMessages((prev) =>
        prev.map((m) => (m.id === assistantId ? { ...m, content: msg } : m)),
      );
    } finally {
      setStreaming(false);
    }
  };

  const sendMessage = async () => {
    const text = input.trim();
    if (!text || !token || streaming) return;
    setInput('');
    await runStreamRequest({ displayUserText: text });
  };

  const handleAskConfirm = async (
    messageId: string,
    toolName: string,
    args: Record<string, unknown>,
    summaryText: string,
  ) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId ? { ...m, askStatus: 'confirmed', askSummary: summaryText } : m,
      ),
    );
    await runStreamRequest({
      displayUserText: summaryText,
      confirmedTool: { name: toolName, args },
    });
  };

  const handleAskCancel = (messageId: string) => {
    setMessages((prev) => [
      ...prev.map((m) => (m.id === messageId ? { ...m, askStatus: 'cancelled' as const } : m)),
      {
        id: `a-cancel-${Date.now()}`,
        role: 'assistant',
        content: '요청을 취소했습니다. 아무 작업도 실행되지 않았습니다.',
      },
    ]);
  };

  return (
    <div className="tds-fab-root">
      {open ? (
        <section className="tds-fab-panel" aria-label="AI 어시스턴트">
          <header className="tds-fab-header">
            <div>
              <h2 className="tds-subtitle">AI 어시스턴트</h2>
              <div className="tds-fab-header__meta">
                {claims ? (
                  <>
                    <Badge tone="blue">{claims.tenant_id}</Badge>
                    <Badge tone={claims.role === 'admin' ? 'success' : 'neutral'}>
                      {claims.role}
                    </Badge>
                  </>
                ) : (
                  <Badge tone="warning">로그인 필요</Badge>
                )}
              </div>
            </div>
            <div className="tds-fab-header__actions">
              {token ? (
                <>
                  <button
                    type="button"
                    className={[
                      'tds-fab-icon-btn',
                      view === 'history' ? 'tds-fab-icon-btn--active' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    onClick={() => setView((v) => (v === 'history' ? 'chat' : 'history'))}
                  >
                    기록 ({threads.length})
                  </button>
                  <button
                    type="button"
                    className="tds-fab-icon-btn"
                    onClick={() => void startNewChat()}
                    disabled={streaming}
                  >
                    + 새 채팅
                  </button>
                </>
              ) : null}
              <button
                type="button"
                className="tds-fab-close"
                aria-label="챗봇 닫기"
                onClick={() => setOpen(false)}
              >
                ✕
              </button>
            </div>
          </header>

          {view === 'history' ? (
            <div className="tds-fab-history" data-testid="fab-history-panel">
              <div className="tds-fab-history__top">
                <input
                  type="search"
                  className="tds-fab-history__search"
                  placeholder="채팅 기록 검색"
                  value={historyQuery}
                  onChange={(e) => setHistoryQuery(e.target.value)}
                />
                <Button size="sm" onClick={() => void startNewChat()}>
                  + 새 채팅
                </Button>
              </div>

              {filteredThreads.length === 0 ? (
                <EmptyState
                  icon="0"
                  title="저장된 채팅 기록이 없습니다"
                  description="새 채팅을 시작하면 대화 맥락과 실행 내역이 계정별로 자동 저장됩니다."
                />
              ) : (
                filteredThreads.map((thread) => {
                  const isActive = thread.id === activeThreadId;
                  const isRenaming = renamingId === thread.id;
                  return (
                    <div
                      key={thread.id}
                      className={[
                        'tds-fab-thread',
                        isActive ? 'tds-fab-thread--active' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                    >
                      {isRenaming ? (
                        <div className="tds-fab-thread__rename">
                          <input
                            type="text"
                            className="tds-fab-history__search"
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') void commitRename(thread.id);
                              if (e.key === 'Escape') setRenamingId(null);
                            }}
                          />
                          <Button size="sm" onClick={() => void commitRename(thread.id)}>
                            저장
                          </Button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="tds-fab-thread__main"
                          onClick={() => void selectThread(thread.id)}
                        >
                          <span className="tds-fab-thread__title">{thread.title}</span>
                          <span className="tds-fab-thread__preview">
                            {thread.last_message || '대화 내용이 아직 없습니다.'}
                          </span>
                        </button>
                      )}

                      <div className="tds-fab-thread__footer">
                        <span className="tds-caption">
                          {thread.message_count}개 메시지 · {formatShortTime(thread.updated_at)}
                        </span>
                        <div className="tds-fab-thread__actions">
                          <button
                            type="button"
                            className="tds-fab-thread__action"
                            onClick={() => {
                              setRenamingId(thread.id);
                              setRenameDraft(thread.title);
                            }}
                          >
                            이름 변경
                          </button>
                          <button
                            type="button"
                            className="tds-fab-thread__action tds-fab-thread__action--danger"
                            onClick={() => void removeThread(thread.id)}
                          >
                            삭제
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          ) : (
            <>
              <div className="tds-fab-messages" ref={listRef}>
                {!token ? (
                  <EmptyState
                    icon="!"
                    title="로그인이 필요합니다"
                    description="회사 계정으로 로그인하면 권한에 맞는 AI 업무 명령과 대화 기록이 자동으로 연결됩니다."
                  />
                ) : messages.length === 0 ? (
                  <EmptyState
                    icon="✦"
                    title="무엇을 도와드릴까요?"
                    description="자연어로 업무를 질문하거나 입력창에 / 를 입력해 사용 가능한 MCP 도구 목록을 확인해 보세요."
                  />
                ) : (
                  messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={[
                        'tds-fab-msg',
                        msg.role === 'user' ? 'tds-fab-msg--user' : 'tds-fab-msg--assistant',
                        msg.blocked ? 'tds-fab-msg--blocked' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                    >
                      {msg.toolBadge ? (
                        <div>
                          <span
                            className={[
                              'tds-fab-tool-chip',
                              msg.toolBadge.error ? 'tds-fab-tool-chip--error' : '',
                            ]
                              .filter(Boolean)
                              .join(' ')}
                          >
                            {msg.toolBadge.label}
                          </span>
                        </div>
                      ) : null}

                      {msg.role === 'assistant' ? (
                        msg.content ? (
                          <MarkdownMessage content={msg.content} />
                        ) : (
                          <div>{streaming ? '응답을 생성하고 있어요...' : ''}</div>
                        )
                      ) : (
                        <div>{msg.content}</div>
                      )}

                      {msg.askQuestion ? (
                        <AskUserCard
                          question={msg.askQuestion}
                          status={msg.askStatus ?? 'pending'}
                          confirmedSummary={msg.askSummary}
                          disabled={streaming}
                          onConfirm={(args, summary) =>
                            void handleAskConfirm(
                              msg.id,
                              msg.askQuestion!.targetTool,
                              args,
                              summary,
                            )
                          }
                          onCancel={() => handleAskCancel(msg.id)}
                        />
                      ) : null}
                    </div>
                  ))
                )}
              </div>

              <div className="tds-fab-composer-wrap">
                {slashMenuOpen ? (
                  <div className="tds-fab-slash-menu" role="listbox" aria-label="허용된 슬래시 명령">
                    <div className="tds-fab-slash-menu__title">
                      실행 가능한 MCP 도구 ({claims?.role ?? '-'} · {tools.length}개)
                    </div>
                    {filteredTools.length > 0 ? (
                      filteredTools.map((tool, index) => (
                        <button
                          key={tool.name}
                          type="button"
                          role="option"
                          aria-selected={index === activeSlashIdx}
                          className={[
                            'tds-fab-slash-item',
                            index === activeSlashIdx ? 'tds-fab-slash-item--active' : '',
                          ]
                            .filter(Boolean)
                            .join(' ')}
                          onClick={() => selectSlashTool(tool)}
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
                ) : null}

                <form
                  className="tds-fab-composer"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void sendMessage();
                  }}
                >
                  <input
                    ref={inputRef}
                    className="tds-fab-input"
                    type="text"
                    value={input}
                    disabled={!token || streaming}
                    placeholder={
                      token ? '/ 도구 보기 또는 자연어로 질문하기' : '로그인 후 사용 가능합니다'
                    }
                    onChange={(event) => setInput(event.target.value)}
                    onKeyDown={(event) => {
                      if (!slashMenuOpen || filteredTools.length === 0) return;
                      if (event.key === 'ArrowDown') {
                        event.preventDefault();
                        setActiveSlashIdx((prev) => (prev + 1) % filteredTools.length);
                      } else if (event.key === 'ArrowUp') {
                        event.preventDefault();
                        setActiveSlashIdx(
                          (prev) => (prev - 1 + filteredTools.length) % filteredTools.length,
                        );
                      } else if (event.key === 'Tab' || event.key === 'Enter') {
                        event.preventDefault();
                        const picked = filteredTools[activeSlashIdx];
                        if (picked) {
                          selectSlashTool(picked);
                        }
                      } else if (event.key === 'Escape') {
                        setInput('');
                      }
                    }}
                  />
                  <Button type="submit" size="md" disabled={!token || streaming || !input.trim()}>
                    전송
                  </Button>
                </form>
              </div>
            </>
          )}
        </section>
      ) : null}

      <button
        type="button"
        className="tds-fab-trigger"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span>{open ? '어시스턴트 닫기' : 'AI 어시스턴트'}</span>
        {claims ? <Badge tone="neutral">{`${claims.role} · ${tools.length}`}</Badge> : null}
      </button>
    </div>
  );
}
