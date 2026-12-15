import React from 'react';
import {
  Banknote,
  Check,
  CreditCard,
  QrCode,
  X,
} from 'lucide-react';
import {Language, TRANSLATIONS} from '../i18n/translations';
import {
  CashChangeOption,
  PaymentSelection,
} from '../types/taxi';

interface PaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  selection: PaymentSelection;
  onSelect: (next: PaymentSelection) => void;
  lang: Language;
}

const CHANGE_IDS: CashChangeOption[] = ['exact', '500', '1000', '2000'];

export const PaymentModal: React.FC<PaymentModalProps> = ({
  isOpen,
  onClose,
  selection,
  onSelect,
  lang,
}) => {
  if (!isOpen) return null;

  const t = TRANSLATIONS[lang].paymentModal;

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
              {/* Card paid to the driver (terminal / transfer) */}
              <button
                type="button"
                onClick={() => {
                  onSelect({type: 'card'});
                  onClose();
                }}
                className={`flex w-full items-center justify-between rounded-2xl border px-3.5 py-2.5 text-left transition-colors min-h-[60px] ${
                  selection.type === 'card'
                    ? 'border-[#19191C] bg-[#FFFBEB]'
                    : 'border-black/10 bg-white hover:bg-[#F7F7F8]'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F4F4F6] text-[#19191C]">
                    <CreditCard className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-[#19191C]">
                      {t.cardTitle}
                    </div>
                    <div className="text-xs text-[#76767A]">
                      {t.cardSubtitle}
                    </div>
                  </div>
                </div>
                {selection.type === 'card' && (
                  <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#19191C] text-[#FCE000]">
                    <Check className="h-4 w-4" />
                  </div>
                )}
              </button>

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
