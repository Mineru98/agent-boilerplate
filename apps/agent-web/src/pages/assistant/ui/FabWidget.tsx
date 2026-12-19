import type { WidgetConfig } from '@/shared/config';
import { ChatHistoryPanel } from '@/widgets/chat-history';
import { ChatComposer, ChatMessageList } from '@/widgets/chat-view';
import { FabHeader, FabTriggerButton } from '@/widgets/fab-shell';
import { useAssistantController } from '../model/useAssistantController';

export function FabWidget({ config }: { config: WidgetConfig }) {
  const ctrl = useAssistantController(config);
  const authenticated = Boolean(ctrl.token);

  return (
    <div className="tds-fab-root">
      {ctrl.open ? (
        <section className="tds-fab-panel" aria-label="AI 어시스턴트">
          <FabHeader
            claims={ctrl.claims}
            authenticated={authenticated}
            view={ctrl.view}
            threadCount={ctrl.threadState.threads.length}
            streaming={ctrl.streaming}
            onToggleHistory={() => ctrl.setView((v) => (v === 'history' ? 'chat' : 'history'))}
            onNewChat={() => void ctrl.startNewChat()}
            onClose={() => ctrl.setOpen(false)}
          />

          {ctrl.view === 'history' ? (
            <ChatHistoryPanel
              threads={ctrl.threadState.filteredThreads}
              activeThreadId={ctrl.threadState.activeThreadId}
              searchQuery={ctrl.threadState.historyQuery}
              onSearchChange={ctrl.threadState.setHistoryQuery}
              renamingId={ctrl.threadState.renamingId}
              renameDraft={ctrl.threadState.renameDraft}
              onRenameDraftChange={ctrl.threadState.setRenameDraft}
              onNewChat={() => void ctrl.startNewChat()}
              onSelectThread={(threadId) => void ctrl.selectThread(threadId)}
              onStartRename={ctrl.threadState.startRename}
              onCommitRename={(threadId) => void ctrl.threadState.commitRename(threadId)}
              onCancelRename={ctrl.threadState.cancelRename}
              onDeleteThread={(threadId) => void ctrl.deleteThread(threadId)}
            />
          ) : (
            <>
              <ChatMessageList
                authenticated={authenticated}
                messages={ctrl.messages}
                streaming={ctrl.streaming}
                visible={ctrl.open && ctrl.view === 'chat'}
                onConfirmAskUser={(messageId, toolName, args, summary) =>
                  void ctrl.confirmAskUser(messageId, toolName, args, summary)
                }
                onCancelAskUser={ctrl.cancelAskUser}
                onA2uiAction={(messageId, action) => void ctrl.dispatchA2uiAction(messageId, action)}
              />

              <ChatComposer
                input={ctrl.input}
                onInputChange={ctrl.setInput}
                inputRef={ctrl.inputRef}
                authenticated={authenticated}
                streaming={ctrl.streaming}
                roleLabel={ctrl.claims?.role ?? '-'}
                tools={ctrl.tools}
                onSubmit={() => void ctrl.sendMessage()}
              />
            </>
          )}
        </section>
      ) : null}

      <FabTriggerButton
        open={ctrl.open}
        claims={ctrl.claims}
        toolsCount={ctrl.tools.length}
        onToggle={() => ctrl.setOpen((prev) => !prev)}
      />
    </div>
  );
}
