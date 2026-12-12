import React, {useEffect, useRef, useState} from 'react';
import {
  Bot,
  MessageCircleQuestion,
  RotateCcw,
  Send,
  Trash2,
  X,
} from 'lucide-react';

export type ChatbotLanguage = 'ky' | 'ru' | 'en';

export interface ChatbotTripContext {
  pickupLabel?: string;
  destinationLabel?: string | null;
  tariffName?: string;
  estimatedPriceSom?: number;
  paymentSummary?: string;
  ridePhase?: string;
}

interface ChatEntry {
  id: string;
  role: 'user' | 'model';
  text: string;
}

interface SupportChatbotProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  language: ChatbotLanguage;
  onLanguageChange: (lang: ChatbotLanguage) => void;
  tripContext: ChatbotTripContext;
}

interface LocalizedCopy {
  shortCode: string;
  langLabel: string;
  launcherLabel: string;
  title: string;
  subtitle: string;
  welcome: string;
  placeholder: string;
  thinking: string;
  retry: string;
  clearChat: string;
  closeLabel: string;
  genericError: string;
  starters: string[];
}

const COPY: Record<ChatbotLanguage, LocalizedCopy> = {
  ky: {
    shortCode: 'Кыр',
    langLabel: 'Кыргызча',
    launcherLabel: 'Жардам · Чат-бот',
    title: '«В путь» колдоо боту',
    subtitle: 'Кочкор району · Кыр / Рус / Eng',
    welcome:
      'Саламатсызбы! Мен Кочкор району боюнча такси кызматынын жардамчысымын. Тарифтер, сом менен баалар, накталай же карта/QR төлөм боюнча суроолоруңузга жооп берем.',
    placeholder: 'Сурооңузду кыргызча жазыңыз...',
    thinking: 'Жооп даярдалууда...',
    retry: 'Кайра аракет кылуу',
    clearChat: 'Тазалоо',
    closeLabel: 'Чатты жабуу',
    genericError: 'Байланыш катасы кетти. Кайра аракет кылып көрүңүз.',
    starters: [
      'Тарифтер канча сомдон башталат?',
      'Элкарт же MBank QR менен төлөсө болобу?',
      'Кочкордон Сары-Булакка такси кантип чакырам?',
    ],
  },
  ru: {
    shortCode: 'Рус',
    langLabel: 'Русский',
    launcherLabel: 'Чат-бот · KG/RU/EN',
    title: 'Помощник «В путь»',
    subtitle: 'Кочкорский район · Кыр / Рус / Eng',
    welcome:
      'Здравствуйте! Я онлайн-помощник сервиса такси по Кочкорскому району. Подскажу тарифы в сомах, способы оплаты (наличные, Элкарт, Visa, QR MBank) и правила заказа.',
    placeholder: 'Задайте вопрос на русском...',
    thinking: 'Печатает ответ...',
    retry: 'Повторить',
    clearChat: 'Очистить',
    closeLabel: 'Закрыть чат',
    genericError: 'Не удалось получить ответ. Проверьте соединение и повторите.',
    starters: [
      'Сколько стоят тарифы в сомах?',
      'Можно ли оплатить по QR MBank или картой Элкарт?',
      'Как выбрать точку на карте Кочкорского района?',
    ],
  },
  en: {
    shortCode: 'Eng',
    langLabel: 'English',
    launcherLabel: 'Support · KG/RU/EN',
    title: '«V Put» Support Bot',
    subtitle: 'Kochkor District · KY / RU / EN',
    welcome:
      'Hello! I am the support assistant for our Kochkor District taxi service. Ask me about fares in Kyrgyzstani Som (KGS), cash or card/QR payments, or how to book a ride.',
    placeholder: 'Ask a question in English...',
    thinking: 'Thinking...',
    retry: 'Retry',
    clearChat: 'Clear',
    closeLabel: 'Close chat',
    genericError: 'Failed to get a response. Please try again.',
    starters: [
      'What are the taxi tariffs in KGS?',
      'Can I pay with Visa, Elkart, or MBank QR?',
      'How do I pick an address on the Kochkor map?',
    ],
  },
};

const LANGUAGES: ChatbotLanguage[] = ['ky', 'ru', 'en'];

export const SupportChatbot: React.FC<SupportChatbotProps> = ({
  isOpen,
  onOpenChange,
  language,
  onLanguageChange,
  tripContext,
}) => {
  const [messages, setMessages] = useState<ChatEntry[]>([
    {
      id: 'welcome',
      role: 'model',
      text: COPY[language].welcome,
    },
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastFailedMessages, setLastFailedMessages] = useState<
    ChatEntry[] | null
  >(null);

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const copy = COPY[language];

  useEffect(() => {
    if (isOpen) {
      listEndRef.current?.scrollIntoView({behavior: 'smooth'});
      const timer = window.setTimeout(() => {
        inputRef.current?.focus();
      }, 120);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen, messages.length, isLoading]);

  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === 'welcome') {
        return [{id: 'welcome', role: 'model', text: COPY[language].welcome}];
      }
      return prev;
    });
  }, [language]);

  const handleLanguageChange = (nextLang: ChatbotLanguage) => {
    onLanguageChange(nextLang);
    setErrorMessage(null);
  };

  const handleResetChat = () => {
    if (isLoading) return;
    setErrorMessage(null);
    setLastFailedMessages(null);
    setMessages([
      {
        id: 'welcome',
        role: 'model',
        text: copy.welcome,
      },
    ]);
  };

  const sendConversation = async (conversation: ChatEntry[]) => {
    setIsLoading(true);
    setErrorMessage(null);
    setLastFailedMessages(null);

    try {
      // Exclude the initial static greeting if it's the first entry so history begins cleanly with user turns
      const apiMessages = conversation
        .filter((m) => m.id !== 'welcome')
        .map((m) => ({role: m.role, text: m.text}));

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          language,
          messages: apiMessages,
          tripContext,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        reply?: string;
        error?: string;
      };

      if (!res.ok || !data.reply) {
        throw new Error(data.error || copy.genericError);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `m_${Date.now()}`,
          role: 'model',
          text: data.reply!,
        },
      ]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : copy.genericError;
      setErrorMessage(msg);
      setLastFailedMessages(conversation);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendText = (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || isLoading) return;

    const userEntry: ChatEntry = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: trimmed,
    };

    const nextConversation = [...messages, userEntry];
    setMessages(nextConversation);
    setInput('');
    void sendConversation(nextConversation);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleSendText(input);
  };

  const handleRetry = () => {
    if (!lastFailedMessages || isLoading) return;
    void sendConversation(lastFailedMessages);
  };

  const hasUserTurns = messages.some((m) => m.role === 'user');

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40 flex flex-col items-end gap-3">
      {isOpen && (
        <section
          aria-label={copy.title}
          className="flex w-[calc(100vw-2rem)] sm:w-[400px] h-[520px] max-h-[calc(100vh-6rem)] flex-col overflow-hidden rounded-3xl border border-black/12 bg-white shadow-2xl"
        >
          {/* Header */}
          <div className="border-b border-black/8 bg-[#19191C] px-4 py-3.5 text-white">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FCE000] text-[#19191C]">
                  <Bot className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="truncate font-display text-sm font-bold text-white">
                    {copy.title}
                  </div>
                  <div className="truncate text-[11px] text-white/65">
                    {copy.subtitle}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {hasUserTurns && (
                  <button
                    type="button"
                    onClick={handleResetChat}
                    disabled={isLoading}
                    title={copy.clearChat}
                    aria-label={copy.clearChat}
                    className="flex h-9 w-9 items-center justify-center rounded-xl text-white/70 hover:bg-white/10 hover:text-white disabled:opacity-40 transition-colors"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onOpenChange(false)}
                  aria-label={copy.closeLabel}
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-white/75 hover:bg-white/10 hover:text-white transition-colors"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Trilingual Switcher: Kyrgyz / Russian / English */}
            <div
              role="group"
              aria-label="Language selector"
              className="mt-3 grid grid-cols-3 gap-1 rounded-xl bg-white/10 p-1"
            >
              {LANGUAGES.map((lang) => {
                const active = lang === language;
                return (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => handleLanguageChange(lang)}
                    className={`rounded-lg py-1.5 px-2 text-xs font-bold transition-colors min-h-[32px] ${
                      active
                        ? 'bg-[#FCE000] text-[#19191C]'
                        : 'text-white/80 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    {COPY[lang].langLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto bg-[#F7F7F8] p-4 space-y-3">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                      isUser
                        ? 'bg-[#19191C] text-white rounded-br-sm'
                        : 'bg-white text-[#19191C] border border-black/8 shadow-2xs rounded-bl-sm'
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              );
            })}

            {!hasUserTurns && !isLoading && (
              <div className="pt-1 space-y-1.5">
                {copy.starters.map((starter) => (
                  <button
                    key={starter}
                    type="button"
                    onClick={() => handleSendText(starter)}
                    className="block w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-left text-xs font-semibold text-[#19191C] hover:bg-[#FFFBEB] hover:border-[#19191C]/35 transition-colors"
                  >
                    {starter}
                  </button>
                ))}
              </div>
            )}

            {isLoading && (
              <div className="flex justify-start">
                <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-sm border border-black/8 bg-white px-3.5 py-2.5 text-xs font-medium text-[#76767A]">
                  <span className="h-3.5 w-3.5 rounded-full border-2 border-[#FCE000] border-t-[#19191C] animate-spin" />
                  <span>{copy.thinking}</span>
                </div>
              </div>
            )}

            {errorMessage && (
              <div className="rounded-2xl border border-red-200 bg-red-50 p-3 text-xs text-red-800 space-y-2">
                <div>{errorMessage}</div>
                {lastFailedMessages && (
                  <button
                    type="button"
                    onClick={handleRetry}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-red-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-800 transition-colors"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {copy.retry}
                  </button>
                )}
              </div>
            )}

            <div ref={listEndRef} />
          </div>

          {/* Input Bar */}
          <form
            onSubmit={handleSubmit}
            className="border-t border-black/8 bg-white p-3 flex items-center gap-2"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              disabled={isLoading}
              onChange={(e) => setInput(e.target.value)}
              placeholder={copy.placeholder}
              className="flex-1 rounded-xl bg-[#F4F4F6] px-3.5 py-2.5 text-sm text-[#19191C] placeholder:text-[#76767A] outline-none focus:ring-2 focus:ring-[#19191C]/20 disabled:opacity-60 min-h-[44px]"
            />
            <button
              type="submit"
              disabled={!input.trim() || isLoading}
              aria-label="Send message"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FCE000] text-[#19191C] hover:bg-[#F2D600] disabled:bg-[#E5E5E8] disabled:text-[#8E8E93] transition-colors"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </section>
      )}

      {/* Floating Launcher Button */}
      <button
        type="button"
        onClick={() => onOpenChange(!isOpen)}
        aria-expanded={isOpen}
        aria-label={copy.launcherLabel}
        className={`inline-flex items-center gap-2.5 rounded-2xl px-4 py-3 text-sm font-bold shadow-lg transition-all min-h-[48px] border ${
          isOpen
            ? 'bg-[#19191C] text-white border-black/15 hover:bg-black'
            : 'bg-[#FCE000] text-[#19191C] border-black/15 hover:bg-[#F2D600]'
        }`}
      >
        {isOpen ? (
          <X className="h-5 w-5" />
        ) : (
          <MessageCircleQuestion className="h-5 w-5" />
        )}
        <span>{copy.launcherLabel}</span>
      </button>
    </div>
  );
};
