import React, { useState, useCallback, useRef, useEffect } from 'react';
import { useWebSocket } from './hooks/useWebSocket';
import { ChatMessageList } from './components/ChatMessageList';
import { UsernameSetup } from './components/WelcomeCard';
import { InputArea } from './components/InputArea';
import { UserMemory } from './utils/userMemory';
import { FileContextBar } from './components/FileContextBar';
import type { ChatMessage, FileDiff } from '@/types';

function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function requestEditorState(): Promise<{
  activeFile: { name: string; code: string } | null;
  allFiles: { name: string; code: string }[];
  importedFiles: { name: string; code: string }[];
  allProjectFiles: { name: string; code: string }[];
} | undefined> {
  return new Promise((resolve) => {
    const handler = (event: MessageEvent) => {
      const data = event.data;
      if (data?.source === 'roboz-agent-content' && data?.action === 'editorState') {
        window.removeEventListener('message', handler);
        resolve({
          activeFile:     data.activeFile as { name: string; code: string } | null,
          allFiles:       (data.allOpenFiles as { name: string; code: string }[]) ?? [],
          importedFiles:  (data.importedFiles as { name: string; code: string }[]) ?? [],
          allProjectFiles: (data.allProjectFiles as { name: string; code: string }[]) ?? [],
        });
      }
    };
    window.addEventListener('message', handler);
    window.parent.postMessage(
      { source: 'roboz-agent-sidebar', action: 'getEditorState' },
      '*'
    );
    setTimeout(() => { window.removeEventListener('message', handler); resolve(undefined); }, 3000);
  });
}

function applyEditorCode(code: string): Promise<boolean> {
  return new Promise((resolve) => {
    const handler = (event: MessageEvent) => {
      const data = event.data;
      if (data?.source === 'roboz-agent-content' && data?.action === 'applyEditorCodeResult') {
        window.removeEventListener('message', handler);
        resolve(data.success as boolean);
      }
    };
    window.addEventListener('message', handler);
    window.parent.postMessage(
      { source: 'roboz-agent-sidebar', action: 'applyEditorCode', code },
      '*'
    );
    setTimeout(() => { window.removeEventListener('message', handler); resolve(false); }, 1000);
  });
}

const MEMORY = new UserMemory();

const INTERRUPT_STOPPED = '[interrupted — chat stopped]';
const INTERRUPT_NEW_MSG  = '[interrupted — new message sent]';

export const App: React.FC = () => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [diffs, setDiffs] = useState<FileDiff[] | null>(null);
  const [activeFile, setActiveFile] = useState<string>('no file');
  const [importedFiles, setImportedFiles] = useState<string[]>([]);

  // Username flow
  const [username, setUsername] = useState<string | null>(null);
  const [usernameLoading, setUsernameLoading] = useState(true);
  const [showWelcome, setShowWelcome] = useState(false);
  const [welcomeFading, setWelcomeFading] = useState(false);

  // Model info received from agent (used when agent answers "what model")
  const [_model, setModel] = useState('');

  // Streaming gate
  const isStreaming = useRef(false);

  // Cache of last known editor state — used immediately in handleSend before async returns
  const lastEditorRef = useRef<{
    activeFile: { name: string; code: string } | null;
    allFiles: { name: string; code: string }[];
    importedFiles: { name: string; code: string }[];
    allProjectFiles: { name: string; code: string }[];
  } | null>(null);

  // Load saved username on mount
  useEffect(() => {
    MEMORY.init().then((name) => {
      setUsername(name);
      setUsernameLoading(false);
      if (name) {
        setShowWelcome(true);
        setTimeout(() => {
          setWelcomeFading(true);
          setTimeout(() => { setShowWelcome(false); setWelcomeFading(false); }, 200);
        }, 2200);
      }
    });

    // Pre-warm the editor cache so the first prompt has context ready
    requestEditorState().then((fresh) => {
      if (fresh) {
        lastEditorRef.current = fresh;
        setActiveFile(fresh.activeFile?.name ?? 'no file open');
        setImportedFiles(fresh.importedFiles?.map((f) => f.name) ?? []);
      }
    });
  }, []);

  const handleMessage = useCallback((data: unknown) => {
    if (!data || typeof data !== 'object') return;
    const msg = data as Record<string, unknown>;

    if (msg.type === 'stream') {
      const sm = msg as { id: string; chunk: string; done: boolean; reasoning?: boolean };

      if (!isStreaming.current) {
        isStreaming.current = true;
        setMessages((prev) => [
          ...prev,
          {
            id: sm.id,
            role: 'assistant',
            content: sm.reasoning ? '' : sm.chunk,
            reasoning: sm.reasoning ? sm.chunk : '',
            timestamp: Date.now(),
            isStreaming: true,
          },
        ]);
      } else {
        setMessages((prev) => {
          const last = prev[prev.length - 1];
          if (!last || last.role !== 'assistant') return prev;
          if (sm.reasoning) {
            return [...prev.slice(0, -1), { ...last, reasoning: (last.reasoning || '') + sm.chunk }];
          }
          return [...prev.slice(0, -1), { ...last, content: last.content + sm.chunk }];
        });
      }

      if (sm.done) {
        isStreaming.current = false;
        setMessages((prev) => {
          const last = prev[prev.length - 1];
          if (!last || last.role !== 'assistant') return prev;
          return [...prev.slice(0, -1), { ...last, isStreaming: false }];
        });
      }
      return;
    }

    if (msg.type === 'error') {
      const errMsg = msg as { error: string };
      setMessages((prev) => [
        ...prev,
        { id: generateId(), role: 'system', content: errMsg.error, timestamp: Date.now() },
      ]);
    }

    if (msg.type === 'modelInfo') {
      const mi = msg as { model: string };
      setModel(mi.model || '');
    }
  }, []);

  const { status, send } = useWebSocket({ onMessage: handleMessage });

  // Sync WS status → React state
  const [wsStatus, setWsStatus] = useState<'connecting' | 'connected' | 'disconnected' | 'error'>(status);
  useEffect(() => { setWsStatus(status); }, [status]);

  // Ask agent for its model once connected
  useEffect(() => {
    if (wsStatus === 'connected') {
      send({ type: 'getModel' });
    }
  }, [wsStatus, send]);

  const interruptChat = useCallback(() => {
    // Guard: only respond when there's an active stream
    if (!isStreaming.current) return;

    // Synchronously halt the thinking animation before sending the network interrupt
    isStreaming.current = false;
    send({ type: 'interrupt' });
    setMessages((prev) => {
      // Remove any in-progress assistant streaming messages
      const cleaned = prev.filter((m) => m.isStreaming !== true);
      // Only append the interrupt notice once — if one already exists, skip
      const hasInterrupt = cleaned.some(
        (m) => m.role === 'system' && m.content === INTERRUPT_STOPPED
      );
      return hasInterrupt
        ? cleaned
        : [
            ...cleaned,
            {
              id: generateId(),
              role: 'system' as const,
              content: INTERRUPT_STOPPED,
              timestamp: Date.now(),
            },
          ];
    });
  }, [send]);

  const handleSend = useCallback(
    async (text: string) => {
      if (!text.trim()) return;

      if (showWelcome) {
        setWelcomeFading(true);
        setTimeout(() => { setShowWelcome(false); setWelcomeFading(false); }, 200);
      }

      if (isStreaming.current) {
        // Synchronously halt the thinking animation before sending anything
        isStreaming.current = false;
        send({ type: 'interrupt' });
        setMessages((prev) => {
          const cleaned = prev.filter((m) => m.isStreaming !== true);
          const hasInterrupt = cleaned.some(
            (m) => m.role === 'system' && (m.content === INTERRUPT_STOPPED || m.content === INTERRUPT_NEW_MSG)
          );
          return hasInterrupt
            ? cleaned
            : [
                ...cleaned,
                { id: generateId(), role: 'system' as const, content: INTERRUPT_NEW_MSG, timestamp: Date.now() },
              ];
        });
      }

      const id = generateId();
      setMessages((prev) => [
        ...prev,
        { id, role: 'user', content: text.trim(), timestamp: Date.now() },
      ]);

      // Block on a fresh editor-state read before sending — avoids shipping an empty
      // context (null active file, no open files) to the agent when the IDB call is
      // still in-flight. Timeout after 2 s so the sidebar never hangs indefinitely.
      const [fresh, _prev] = await Promise.all([
        requestEditorState(),
        Promise.resolve(lastEditorRef.current),
      ]);
      if (fresh) lastEditorRef.current = fresh;
      const editorState = lastEditorRef.current;

      if (editorState?.activeFile) {
        setActiveFile(editorState.activeFile.name);
        setImportedFiles(editorState.importedFiles?.map((f) => f.name) ?? []);
      } else if (!editorState) {
        setActiveFile('no file open');
        setImportedFiles([]);
      }

      send({
        type: 'prompt',
        id,
        content: text.trim(),
        context: {
          currentFile:     editorState?.activeFile?.name,
          openFiles:       editorState?.allFiles?.map((f) => f.name) ?? [],
          projectTree:     { name: '', path: '', type: 'directory' as const, children: [] },
          relevantFiles:   editorState?.importedFiles?.map((f) => f.name) ?? [],
          workspaceRoot:   '',
          onlineFiles:     editorState
            ? { allFiles: editorState.allFiles, importedFiles: editorState.importedFiles, allProjectFiles: editorState.allProjectFiles, activeFile: editorState.activeFile }
            : undefined,
          pybricksEditor:  undefined,
        },
      });
    },
    [send, showWelcome]
  );

  const handleClear = useCallback(() => setMessages([]), []);

  const addSystemMsg = useCallback((body: string) => {
    setMessages((prev) => [
      ...prev,
      { id: generateId(), role: 'system', content: body, timestamp: Date.now() },
    ]);
  }, []);

  /** Only /clear is handled locally — no server round-trip needed */
  const handleSlashCommand = useCallback(
    (cmd: string) => {
      if (cmd === '/clear') {
        // Clear all messages including user and assistant
        setMessages((current) => {
          if (current.length === 0) return current; // nothing to clear
          return []; // wipe everything
        });
        setActiveFile('no file');
        setImportedFiles([]);
        lastEditorRef.current = null;
        addSystemMsg('Conversation cleared.');
      }
    },
    [addSystemMsg]
  );

  const handleUsernameSubmit = useCallback(async (name: string) => {
    await MEMORY.setUsername(name);
    setUsername(name);
    setShowWelcome(true);
    setWelcomeFading(false);
    setTimeout(() => {
      setWelcomeFading(true);
      setTimeout(() => { setShowWelcome(false); setWelcomeFading(false); }, 200);
    }, 2200);
  }, []);

  const handleAcceptDiff = useCallback(
    async (index: number) => {
      if (!diffs) return;
      const diff = diffs[index];
      if (diff?.newContent) await applyEditorCode(diff.newContent);
      send({ type: 'applyDiffs', diffs: [diff] });
      setDiffs((prev) => {
        if (!prev) return prev;
        const next = prev.filter((_, i) => i !== index);
        return next.length > 0 ? next : null;
      });
    },
    [diffs, send]
  );

  const handleRejectDiff = useCallback((index: number) => {
    setDiffs((prev) => {
      if (!prev) return prev;
      const next = prev.filter((_, i) => i !== index);
      return next.length > 0 ? next : null;
    });
  }, []);

  if (usernameLoading) {
    return (
      <div className="claude-terminal">
        <div className="welcome-screen">
          <p className="welcome-title">Roboz Agent</p>
          <p className="welcome-hint">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="claude-terminal">
      {username == null ? (
        /* First-time: full-screen username setup */
        <>
          <div className="conversation-stream">
            <div className="conversation-content username-setup-content">
              <UsernameSetup onSubmit={handleUsernameSubmit} />
            </div>
          </div>
          <InputArea onSend={handleUsernameSubmit as (t: string) => void} onClear={handleClear} onInterrupt={() => {}} disabled={false} usernameSubmitting />
        </>
      ) : (
        /* Returning user: show welcome back if no messages, else chat */
        <div className="claude-terminal__body">
          <div className="claude-terminal__topbar">
            <span className="claude-terminal__title">Roboz Agent</span>
            <button
              className="claude-terminal__collapse-btn"
              onClick={() => {
                window.parent.postMessage({ source: 'roboz-agent-sidebar', action: 'collapse-sidebar' }, '*');
              }}
              title="Collapse sidebar"
              aria-label="Collapse sidebar"
            >
              <svg viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                <path d="M4 6l4 4 4-4" stroke="#D96060" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
              </svg>
            </button>
          </div>
          <ChatMessageList
            messages={messages}
            diffs={diffs}
            username={username}
            showWelcome={showWelcome}
            welcomeFadingOut={welcomeFading}
            onAcceptDiff={handleAcceptDiff}
            onRejectDiff={handleRejectDiff}
          />
          <FileContextBar activeFile={activeFile} importedFiles={importedFiles} />
          <InputArea onSend={handleSend} onClear={handleClear} onInterrupt={interruptChat} disabled={wsStatus === 'error'} onSlashCommand={handleSlashCommand} />
        </div>
      )}
    </div>
  );
};