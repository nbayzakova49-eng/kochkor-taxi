import React from 'react';
import {Clock, RotateCcw, Star, Trash2, X} from 'lucide-react';
import {
  formatDistance,
  formatSom,
  getLocaleCode,
  Language,
  TRANSLATIONS,
} from '../i18n/translations';
import {RideRecord} from '../types/taxi';

interface RideHistoryDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  rides: RideRecord[];
  onRepeatRide: (ride: RideRecord) => void;
  onDeleteRide: (rideId: string) => void;
  onClearHistory: () => void;
  lang: Language;
}

export const RideHistoryDrawer: React.FC<RideHistoryDrawerProps> = ({
  isOpen,
  onClose,
  rides,
  onRepeatRide,
  onDeleteRide,
  onClearHistory,
  lang,
}) => {
  if (!isOpen) return null;

  const t = TRANSLATIONS[lang].historyDrawer;
  const locale = getLocaleCode(lang);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-end bg-black/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={t.title}
    >
      <div className="flex h-[85dvh] sm:h-full w-full sm:max-w-md flex-col rounded-t-3xl sm:rounded-none bg-white shadow-2xl">
        <div className="mx-auto mt-3 h-1.5 w-10 rounded-full bg-black/15 sm:hidden" />

        <div className="flex items-center justify-between border-b border-black/8 px-5 py-4">
          <h2 className="text-lg font-bold text-[#19191C]">{t.title}</h2>
          <div className="flex items-center gap-1">
          {rides.length > 0 && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm(t.clearAllConfirm)) onClearHistory();
              }}
              className="rounded-xl px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors"
            >
              {t.clearAllBtn}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label={t.closeAria}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-[#76767A] hover:bg-black/5 hover:text-[#19191C] transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F7F7F8]">
          {rides.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center px-6">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-black/5 text-[#76767A]">
                <Clock className="h-6 w-6" />
              </div>
              <div className="text-base font-semibold text-[#19191C]">
                {t.emptyTitle}
              </div>
              <p className="mt-1 text-sm text-[#76767A]">{t.emptyBody}</p>
            </div>
          ) : (
            rides.map((ride) => {
              const dateStr = new Date(ride.createdAt).toLocaleString(locale, {
                day: 'numeric',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
              });
              const tariffLabel =
                TRANSLATIONS[lang].tariffs[ride.tariffId]?.name ??
                ride.tariffName;
              return (
                <div
                  key={ride.id}
                  className="rounded-2xl border border-black/8 bg-white p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="text-xs text-[#76767A] tabular-nums">
                      {dateStr} · {tariffLabel} ·{' '}
                      {formatDistance(ride.distanceMeters, lang)}
                    </div>
                    <div className="text-base font-bold text-[#19191C] tabular-nums whitespace-nowrap">
                      {formatSom(ride.totalPrice + ride.tipAmount, lang)}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2.5 text-sm">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#FCE000] ring-2 ring-[#19191C]" />
                      <span className="truncate font-medium text-[#19191C]">
                        {ride.pickupLabel}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 text-sm">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#19191C]" />
                      <span className="truncate font-medium text-[#19191C]">
                        {ride.destinationLabel}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-black/6">
                    <div className="flex items-center gap-2 text-xs text-[#76767A]">
                      <span>{ride.paymentSummary}</span>
                      {ride.ratingGiven && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-0.5 font-semibold text-[#19191C] tabular-nums">
                            <Star className="h-3.5 w-3.5 fill-[#FCE000] text-[#FCE000]" />
                            {ride.ratingGiven}
                          </span>
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onDeleteRide(ride.id)}
                      aria-label={t.deleteAria}
                      title={t.deleteAria}
                      className="flex h-8 w-8 items-center justify-center rounded-xl text-[#76767A] hover:bg-red-50 hover:text-red-600 transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onRepeatRide(ride);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#F4F4F6] px-3 py-2 text-xs font-semibold text-[#19191C] hover:bg-[#FCE000] transition-colors whitespace-nowrap"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      {t.repeatBtn}
                    </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
