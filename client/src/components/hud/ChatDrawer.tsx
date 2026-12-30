import { useEffect, useRef, useState } from 'react';
import type { ChatMessage } from '@raja-rani/shared';
import { MessageCircle, Send, X } from 'lucide-react';
import { audioManager } from '../../services/audioManager.ts';

interface ChatDrawerProps {
  open: boolean;
  messages: ChatMessage[];
  localPlayerId: string | null;
  onClose: () => void;
  onSend: (text: string) => void;
}

const QUICK_PHRASES = ['நான் இல்ல!', 'Thirudan!', 'Sus 👀', 'Haha 😂'] as const;

export function ChatDrawer({
  open,
  messages,
  localPlayerId,
  onClose,
  onSend,
}: ChatDrawerProps) {
  const [draft, setDraft] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [open, messages.length]);

  if (!open) return null;

  const submit = (text: string) => {
    const cleaned = text.trim();
    if (!cleaned) return;
    audioManager.playTap();
    onSend(cleaned);
    setDraft('');
  };

  return (
    <div className="pointer-events-auto fixed inset-x-3 bottom-3 z-40 mx-auto flex max-h-[52vh] w-auto max-w-md flex-col overflow-hidden rounded-3xl border border-amber-400/30 bg-[#1a0f08]/95 shadow-2xl backdrop-blur-xl sm:inset-x-auto sm:left-4 sm:bottom-4 sm:w-80">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
        <span className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-wider text-amber-200">
          <MessageCircle className="h-4 w-4 text-amber-400" />
          Table Chat
        </span>
        <button
          type="button"
          onClick={() => {
            audioManager.playTap();
            onClose();
          }}
          className="rounded-full bg-white/10 p-1 text-amber-100 hover:bg-white/20"
          aria-label="Close Chat"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Message List */}
      <div className="flex-1 space-y-2 overflow-y-auto px-3 py-2.5">
        {messages.length === 0 ? (
          <p className="py-6 text-center text-[11px] font-semibold text-amber-100/45">
            No messages yet — say hi or bluff!
          </p>
        ) : (
          messages.map((msg) => {
            const isMine = msg.playerId === localPlayerId;
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
              >
                {!isMine && (
                  <div className="mb-0.5 flex items-center gap-1.5 px-1 text-[10px] font-bold text-amber-200/75">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: msg.senderColor }}
                    />
                    <span>{msg.senderName}</span>
                  </div>
                )}
                <div
                  className={`max-w-[85%] break-words rounded-2xl px-3 py-1.5 text-xs font-medium ${
                    isMine
                      ? 'rounded-tr-sm bg-amber-500 font-semibold text-stone-950'
                      : 'rounded-tl-sm border border-white/10 bg-white/[0.08] text-amber-50'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      {/* Quick Chips */}
      <div className="flex gap-1.5 overflow-x-auto border-t border-white/[0.07] px-3 py-1.5">
        {QUICK_PHRASES.map((phrase) => (
          <button
            key={phrase}
            type="button"
            onClick={() => submit(phrase)}
            className="shrink-0 rounded-full border border-amber-300/25 bg-amber-500/15 px-2.5 py-1 text-[10px] font-bold text-amber-200 hover:bg-amber-500/25"
          >
            {phrase}
          </button>
        ))}
      </div>

      {/* Input Row */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(draft);
        }}
        className="flex items-center gap-2 border-t border-white/10 bg-black/35 p-2.5"
      >
        <input
          type="text"
          maxLength={160}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Type a message..."
          className="flex-1 rounded-xl border border-white/15 bg-black/50 px-3 py-2 text-xs text-amber-50 placeholder:text-amber-100/35 focus:border-amber-400 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-stone-950 shadow transition hover:bg-amber-400 disabled:opacity-40"
          aria-label="Send message"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
