import React, {useState} from 'react';
import {Send, X} from 'lucide-react';
import {Language, TRANSLATIONS} from '../i18n/translations';
import {ChatMessage, DriverInfo} from '../types/taxi';

interface DriverChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  driver: DriverInfo | null;
  messages: ChatMessage[];
  onSendMessage: (text: string) => void;
  lang: Language;
}

export const DriverChatModal: React.FC<DriverChatModalProps> = ({
  isOpen,
  onClose,
  driver,
  messages,
  onSendMessage,
  lang,
}) => {
  const [draft, setDraft] = useState('');

  if (!isOpen || !driver) return null;

  const t = TRANSLATIONS[lang].driverChat;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean) return;
    onSendMessage(clean);
    setDraft('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t.ariaLabel}
    >
      <div className="flex w-full max-w-md flex-col rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl overflow-hidden h-[75dvh] sm:h-[540px]">
        <div className="flex items-center justify-between border-b border-black/8 px-5 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={driver.avatarUrl}
              alt={driver.name}
              referrerPolicy="no-referrer"
              className="h-10 w-10 rounded-full object-cover bg-[#F4F4F6]"
            />
            <div className="min-w-0">
              <div className="truncate text-sm font-bold text-[#19191C]">
                {driver.name}
              </div>
              <div className="truncate text-xs text-[#76767A]">
                {driver.carColor} {driver.carModel} · {driver.plateNumber}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t.closeAria}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-[#76767A] hover:bg-black/5 hover:text-[#19191C] transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F7F7F8]">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${
                msg.sender === 'user' ? 'items-end' : 'items-start'
              }`}
            >
              <div
                className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-sm ${
                  msg.sender === 'user'
                    ? 'bg-[#19191C] text-white rounded-br-sm'
                    : 'bg-white text-[#19191C] border border-black/8 rounded-bl-sm'
                }`}
              >
                {msg.text}
              </div>
              <span className="mt-1 px-1 text-[11px] text-[#76767A] tabular-nums">
                {msg.time}
              </span>
            </div>
          ))}
        </div>

        {/* Quick phrases */}
        <div className="border-t border-black/8 bg-white px-4 pt-2.5 pb-1.5">
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {t.quickReplies.map((phrase) => (
              <button
                key={phrase}
                type="button"
                onClick={() => onSendMessage(phrase)}
                className="shrink-0 whitespace-nowrap rounded-lg bg-[#F4F4F6] px-3 py-1.5 text-xs font-medium text-[#19191C] hover:bg-[#FCE000] transition-colors"
              >
                {phrase}
              </button>
            ))}
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 bg-white px-4 pb-4 pt-2"
        >
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={t.inputPlaceholder}
            className="flex-1 rounded-xl border border-black/10 bg-[#F4F4F6] px-3.5 py-2.5 text-sm text-[#19191C] placeholder:text-[#76767A] focus:border-[#19191C] focus:bg-white focus:outline-none min-h-[44px]"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            aria-label={t.sendAria}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FCE000] text-[#19191C] hover:bg-[#F2D600] disabled:opacity-40 transition-colors"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
