import React, {useState} from 'react';
import {
  Banknote,
  Check,
  CreditCard,
  Plus,
  QrCode,
  Trash2,
  X,
} from 'lucide-react';
import {Language, TRANSLATIONS} from '../i18n/translations';
import {
  CashChangeOption,
  PaymentSelection,
  SavedCard,
} from '../types/taxi';

interface PaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  selection: PaymentSelection;
  onSelect: (next: PaymentSelection) => void;
  savedCards: SavedCard[];
  onAddCard: (card: SavedCard) => void;
  onDeleteCard: (cardId: string) => void;
  lang: Language;
  /** Hide bank cards (real orders accept only cash and QR for now). */
  hideCards?: boolean;
  /** Short note shown instead of the cards when they are hidden. */
  cardsUnavailableNote?: string;
}

const CHANGE_IDS: CashChangeOption[] = ['exact', '500', '1000', '2000'];

export const PaymentModal: React.FC<PaymentModalProps> = ({
  isOpen,
  onClose,
  selection,
  onSelect,
  savedCards,
  onAddCard,
  onDeleteCard,
  lang,
  hideCards = false,
  cardsUnavailableNote,
}) => {
  const [showAddCard, setShowAddCard] = useState(false);
  const [cardNumber, setCardNumber] = useState('');
  const [expiry, setExpiry] = useState('');
  const [cvc, setCvc] = useState('');
  const [formErrorKey, setFormErrorKey] = useState<
    'errCardNumber' | 'errExpiry' | 'errCvc' | null
  >(null);

  if (!isOpen) return null;

  const t = TRANSLATIONS[lang].paymentModal;

  const formatCardNumber = (val: string) => {
    const digits = val.replace(/\D/g, '').slice(0, 16);
    return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
  };

  const formatExpiry = (val: string) => {
    const digits = val.replace(/\D/g, '').slice(0, 4);
    if (digits.length >= 3) {
      return `${digits.slice(0, 2)}/${digits.slice(2)}`;
    }
    return digits;
  };

  const handleSaveCard = (e: React.FormEvent) => {
    e.preventDefault();
    const digits = cardNumber.replace(/\s/g, '');
    if (digits.length < 16) {
      setFormErrorKey('errCardNumber');
      return;
    }
    if (!/^\d{2}\/\d{2}$/.test(expiry)) {
      setFormErrorKey('errExpiry');
      return;
    }
    if (cvc.length < 3) {
      setFormErrorKey('errCvc');
      return;
    }

    const firstDigit = digits[0];
    const brand: SavedCard['brand'] =
      firstDigit === '9'
        ? 'Элкарт'
        : firstDigit === '5'
          ? 'Mastercard'
          : 'Visa';

    const newCard: SavedCard = {
      id: `card_${Date.now()}`,
      brand,
      last4: digits.slice(-4),
      expiry,
    };

    onAddCard(newCard);
    onSelect({type: 'card', cardId: newCard.id});
    setCardNumber('');
    setExpiry('');
    setCvc('');
    setFormErrorKey(null);
    setShowAddCard(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t.title}
    >
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl overflow-hidden max-h-[88dvh] flex flex-col">
        <div className="mx-auto mt-3 h-1.5 w-10 rounded-full bg-black/15 sm:hidden" />

        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-black/8">
          <h2 className="text-lg font-bold text-[#19191C]">{t.title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.closeAria}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-[#76767A] hover:bg-black/5 hover:text-[#19191C] transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-5">
          {/* Cashless section */}
          <div>
            <div className="mb-2.5 text-xs font-semibold text-[#76767A]">
              {t.cashlessSection}
            </div>
            <div className="space-y-2">
              {hideCards && cardsUnavailableNote && (
                <p className="rounded-2xl bg-[#F7F7F8] px-3.5 py-2.5 text-xs text-[#76767A]">
                  {cardsUnavailableNote}
                </p>
              )}
              {!hideCards && savedCards.map((card) => {
                const isSelected =
                  selection.type === 'card' && selection.cardId === card.id;
                return (
                  <div
                    key={card.id}
                    className={`flex items-center justify-between rounded-2xl border px-3.5 py-2.5 transition-colors ${
                      isSelected
                        ? 'border-[#19191C] bg-[#FFFBEB]'
                        : 'border-black/10 bg-white hover:bg-[#F7F7F8]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelect({type: 'card', cardId: card.id});
                        onClose();
                      }}
                      className="flex flex-1 items-center gap-3 text-left min-h-[44px]"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F4F4F6] text-[#19191C]">
                        <CreditCard className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#19191C]">
                          {card.brand} •••• {card.last4}
                        </div>
                        <div className="text-xs text-[#76767A] tabular-nums">
                          {t.autoDebitPrefix} {card.expiry}
                        </div>
                      </div>
                    </button>
                    <div className="flex items-center gap-1">
                      {savedCards.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onDeleteCard(card.id)}
                          aria-label={`${t.deleteCardAriaPrefix} ${card.last4}`}
                          className="flex h-10 w-10 items-center justify-center rounded-xl text-[#76767A] hover:bg-red-50 hover:text-red-600 transition-colors"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                      {isSelected && (
                        <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#19191C] text-[#FCE000]">
                          <Check className="h-4 w-4" />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* QR option (MBank / Elsom) */}
              <button
                type="button"
                onClick={() => {
                  onSelect({type: 'qr'});
                  onClose();
                }}
                className={`flex w-full items-center justify-between rounded-2xl border px-3.5 py-2.5 text-left transition-colors min-h-[60px] ${
                  selection.type === 'qr'
                    ? 'border-[#19191C] bg-[#FFFBEB]'
                    : 'border-black/10 bg-white hover:bg-[#F7F7F8]'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F4F4F6] text-[#19191C]">
                    <QrCode className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-[#19191C]">
                      {t.qrTitle}
                    </div>
                    <div className="text-xs text-[#76767A]">
                      {t.qrSubtitle}
                    </div>
                  </div>
                </div>
                {selection.type === 'qr' && (
                  <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#19191C] text-[#FCE000]">
                    <Check className="h-4 w-4" />
                  </div>
                )}
              </button>

              {/* Add Card Button or Form */}
              {hideCards ? null : !showAddCard ? (
                <button
                  type="button"
                  onClick={() => setShowAddCard(true)}
                  className="flex w-full items-center gap-3 rounded-2xl border border-dashed border-black/20 px-4 py-3 text-sm font-semibold text-[#19191C] hover:bg-[#F7F7F8] transition-colors min-h-[48px]"
                >
                  <Plus className="h-4 w-4" />
                  {t.addCardBtn}
                </button>
              ) : (
                <form
                  onSubmit={handleSaveCard}
                  className="rounded-2xl border border-black/15 bg-[#F7F7F8] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-[#19191C]">
                      {t.newCardTitle}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setShowAddCard(false);
                        setFormErrorKey(null);
                      }}
                      className="text-xs font-semibold text-[#76767A] hover:text-[#19191C]"
                    >
                      {t.cancel}
                    </button>
                  </div>

                  <input
                    type="text"
                    inputMode="numeric"
                    value={cardNumber}
                    onChange={(e) =>
                      setCardNumber(formatCardNumber(e.target.value))
                    }
                    placeholder="0000 0000 0000 0000"
                    className="w-full rounded-xl border border-black/10 bg-white px-3 py-2.5 text-sm font-mono-plate text-[#19191C] focus:border-[#19191C] focus:outline-none"
                  />

                  <div className="grid grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={expiry}
                      onChange={(e) => setExpiry(formatExpiry(e.target.value))}
                      placeholder={t.expiryPlaceholder}
                      className="w-full rounded-xl border border-black/10 bg-white px-3 py-2.5 text-sm font-mono-plate text-[#19191C] focus:border-[#19191C] focus:outline-none"
                    />
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={3}
                      value={cvc}
                      onChange={(e) =>
                        setCvc(e.target.value.replace(/\D/g, '').slice(0, 3))
                      }
                      placeholder="CVC"
                      className="w-full rounded-xl border border-black/10 bg-white px-3 py-2.5 text-sm font-mono-plate text-[#19191C] focus:border-[#19191C] focus:outline-none"
                    />
                  </div>

                  {formErrorKey && (
                    <div className="text-xs font-medium text-red-600">
                      {t[formErrorKey]}
                    </div>
                  )}

                  <button
                    type="submit"
                    className="w-full rounded-xl bg-[#19191C] py-2.5 text-sm font-semibold text-white hover:bg-black transition-colors min-h-[44px]"
                  >
                    {t.saveCardBtn}
                  </button>
                </form>
              )}
            </div>
          </div>

          {/* Cash section */}
          <div>
            <div className="mb-2.5 text-xs font-semibold text-[#76767A]">
              {t.cashSection}
            </div>
            <div
              className={`rounded-2xl border p-3.5 transition-colors ${
                selection.type === 'cash'
                  ? 'border-[#19191C] bg-[#FFFBEB]'
                  : 'border-black/10 bg-white'
              }`}
            >
              <button
                type="button"
                onClick={() =>
                  onSelect({
                    type: 'cash',
                    cashChange: selection.cashChange ?? 'exact',
                  })
                }
                className="flex w-full items-center justify-between text-left min-h-[44px]"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FCE000]/30 text-[#19191C]">
                    <Banknote className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-[#19191C]">
                      {t.cashDriverTitle}
                    </div>
                    <div className="text-xs text-[#76767A]">
                      {t.cashDriverSubtitle}
                    </div>
                  </div>
                </div>
                {selection.type === 'cash' && (
                  <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#19191C] text-[#FCE000]">
                    <Check className="h-4 w-4" />
                  </div>
                )}
              </button>

              {selection.type === 'cash' && (
                <div className="mt-3 pt-3 border-t border-black/8">
                  <div className="mb-2 text-xs font-medium text-[#76767A]">
                    {t.prepareChange}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {CHANGE_IDS.map((optId) => {
                      const active =
                        (selection.cashChange ?? 'exact') === optId;
                      return (
                        <button
                          key={optId}
                          type="button"
                          onClick={() => {
                            onSelect({type: 'cash', cashChange: optId});
                          }}
                          className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-[#19191C] text-white'
                              : 'bg-white text-[#19191C] border border-black/10 hover:bg-black/5'
                          }`}
                        >
                          {t.changeOptions[optId]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="border-t border-black/8 p-4 bg-white">
          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-xl bg-[#FCE000] py-3 text-sm font-bold text-[#19191C] hover:bg-[#F2D600] active:scale-[0.99] transition-all min-h-[48px]"
          >
            {t.doneBtn}
          </button>
        </div>
      </div>
    </div>
  );
};
