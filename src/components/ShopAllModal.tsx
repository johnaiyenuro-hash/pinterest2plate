'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Download,
  ExternalLink,
  ShoppingCart,
  SkipForward,
  Sparkles,
  X,
} from 'lucide-react';
import type { StoreConfig } from '@/lib/stores';
import type { ConsolidatedItem } from '@/lib/types';

interface ShopAllModalProps {
  open: boolean;
  store: StoreConfig;
  items: ConsolidatedItem[];
  checkedKeys: Set<string>;
  extensionReady: boolean;
  onToggleChecked: (key: string) => void;
  onStartExtensionAutoFill: () => void;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export function ShopAllModal({
  open,
  store,
  items,
  checkedKeys,
  extensionReady,
  onToggleChecked,
  onStartExtensionAutoFill,
  onClose,
  onNotify,
}: ShopAllModalProps) {
  const hasSearchLinks = store.hasSearchUrl !== false;
  const [tab, setTab] = useState<'queue' | 'bulk'>(store.supportsBulkPaste ? 'bulk' : 'queue');
  const [cursor, setCursor] = useState(0);

  useEffect(() => {
    if (open) {
      setTab(store.supportsBulkPaste ? 'bulk' : 'queue');
      setCursor(0);
    }
  }, [open, store.key, store.supportsBulkPaste]);

  const remainingItems = useMemo(
    () => items.filter((i) => !checkedKeys.has(i.key)),
    [items, checkedKeys],
  );

  if (!open) return null;

  const doneCount = items.length - remainingItems.length;
  const pct = items.length > 0 ? Math.round((doneCount / items.length) * 100) : 100;
  const currentItem = remainingItems[Math.min(cursor, Math.max(0, remainingItems.length - 1))];

  const bulkPlainList = remainingItems
    .map((item) => item.ukSearchQuery)
    .join('\n');

  const bulkWithQuantities = remainingItems
    .map((item) => `${item.name} — ${item.combinedQty}`)
    .join('\n');

  const openInSingleReusableTab = (query: string) => {
    const url = store.getSearchUrl(query);
    if (!url) return;
    // Reusing one named tab ("p2p_supermarket_tab") prevents spawning 20 separate tabs!
    window.open(url, 'p2p_supermarket_tab');
  };

  const handleOpenAndTickCurrent = () => {
    if (!currentItem) return;
    if (hasSearchLinks) {
      openInSingleReusableTab(currentItem.ukSearchQuery);
    }
    onToggleChecked(currentItem.key);
    setCursor(0);
  };

  const handleCopyBulk = async (withQty: boolean) => {
    const content = withQty ? bulkWithQuantities : bulkPlainList;
    if (!content) return;
    try {
      await navigator.clipboard.writeText(content);
      onNotify(
        withQty
          ? `Copied ${remainingItems.length} items with quantities`
          : `Copied ${remainingItems.length} search terms for ${store.name}`,
      );
    } catch {
      onNotify('Could not access clipboard');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Shop all items in ${store.name}`}
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-[#1C1917]/60 p-0 sm:p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border border-[#E8E1D7] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab handle */}
        <div className="flex justify-center pt-2.5 pb-0.5 sm:hidden bg-[#FCFBF8]">
          <span className="h-1 w-10 rounded-full bg-[#DED5C8]" />
        </div>

        {/* Header */}
        <div className="flex items-start justify-between border-b border-[#EFE8DF] bg-[#FCFBF8] px-5 sm:px-6 py-4 sm:py-5">
          <div className="min-w-0 pr-2">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#2D6A4F]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#2D6A4F]">
              <ShoppingCart className="h-3 w-3" />
              Shop at {store.name}
            </div>
            <h2 className="mt-1.5 font-serif text-lg sm:text-xl font-semibold text-[#1C1917] truncate">
              {hasSearchLinks ? `Add Everything to ${store.name}` : `${store.name} Shopping Mode`}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Shop All modal"
            className="shrink-0 rounded-xl p-2 text-[#8A8177] hover:bg-[#FAF7F2] hover:text-[#1C1917]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="px-5 sm:px-6 pt-4">
          <div className="grid grid-cols-2 rounded-2xl border border-[#E8E1D7] bg-[#FAF7F2] p-1">
            <button
              type="button"
              onClick={() => setTab('queue')}
              className={`rounded-xl py-2 text-xs font-bold transition-all ${
                tab === 'queue'
                  ? 'bg-white text-[#1C1917] shadow-sm'
                  : 'text-[#6B645C] hover:text-[#1C1917]'
              }`}
            >
              {hasSearchLinks ? `One by One (${remainingItems.length})` : `Tick Off (${remainingItems.length})`}
            </button>
            <button
              type="button"
              onClick={() => setTab('bulk')}
              className={`rounded-xl py-2 text-xs font-bold transition-all ${
                tab === 'bulk'
                  ? 'bg-white text-[#1C1917] shadow-sm'
                  : 'text-[#6B645C] hover:text-[#1C1917]'
              }`}
            >
              Copy Full List
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="thin-scroll flex-1 overflow-y-auto px-5 sm:px-6 py-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4 sm:space-y-5">
          {/* Chrome Extension 1-Click Auto-Fill Banner (Desktop only — Chrome extensions aren't available on mobile browsers) */}
          {remainingItems.length > 0 && ['tesco', 'sainsburys', 'ocado', 'asda'].includes(store.key) && (
            <div className="hidden sm:flex items-center justify-between gap-3 rounded-2xl border border-[#2D6A4F]/25 bg-[#F5F8F4] p-3.5 text-xs">
              <div className="min-w-0">
                <p className="font-bold text-[#1C1917]">
                  {extensionReady
                    ? `1-Click Auto-Fill Ready (${store.name})`
                    : 'Want automatic 1-click trolley filling?'}
                </p>
                <p className="mt-0.5 text-[11px] text-[#575049]">
                  {extensionReady
                    ? `Extension connected — automatically adds all ${remainingItems.length} items inside ${store.name}.`
                    : 'Download our free Chrome extension to automatically add items to Tesco, Sainsbury’s, Ocado, or Asda.'}
                </p>
              </div>
              {extensionReady ? (
                <button
                  type="button"
                  onClick={() => {
                    onStartExtensionAutoFill();
                    onClose();
                  }}
                  className="shrink-0 rounded-xl bg-[#2D6A4F] px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#23543E]"
                >
                  Auto-Fill Trolley
                </button>
              ) : (
                <a
                  href="/downloads/pin2plate-extension.zip"
                  download="pin2plate-extension.zip"
                  className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-[#1C1917] px-3 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#D93B22]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download
                </a>
              )}
            </div>
          )}

          {/* Progress */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-[#575049]">Basket Progress</span>
              <span className="text-[#2D6A4F] tabular-nums">
                {doneCount} of {items.length} added ({pct}%)
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#EFE8DF]">
              <div
                className="h-full rounded-full bg-[#2D6A4F] transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>

          {remainingItems.length === 0 ? (
            <div className="rounded-2xl border border-[#D3E3D9] bg-[#F5F8F4] p-7 text-center space-y-2">
              <CheckCircle2 className="mx-auto h-10 w-10 text-[#2D6A4F]" />
              <h3 className="font-serif text-lg font-semibold text-[#1C1917]">
                All {items.length} ingredients ticked off!
              </h3>
              <p className="text-xs text-[#575049]">
                {hasSearchLinks
                  ? `Head to your ${store.name} trolley to review and check out.`
                  : `You have everything on your ${store.name} list.`}
              </p>
              {store.bulkShopUrl && (
                <a
                  href={store.bulkShopUrl}
                  target="p2p_supermarket_tab"
                  rel="noopener noreferrer"
                  className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-[#2D6A4F] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#23543E]"
                >
                  Open {store.name}
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          ) : tab === 'queue' && currentItem ? (
            <div className="space-y-4">
              <p className="text-xs text-[#6B645C] leading-relaxed">
                {hasSearchLinks ? (
                  <>
                    Opens each item inside <strong>one single reusable {store.name} tab</strong> so you can add it and tap Next without juggling 20 tabs.
                  </>
                ) : (
                  <>
                    Walk the aisles at <strong>{store.name}</strong> and tick each ingredient off one by one.
                  </>
                )}
              </p>

              {/* Current Item Spotlight Card */}
              <div className="rounded-2xl border-2 border-[#1C1917]/10 bg-[#FCFBF8] p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#8A8177]">
                  <span>{currentItem.aisle}</span>
                  <span className="tabular-nums">{remainingItems.length} left</span>
                </div>

                <div>
                  <h3 className="font-serif text-xl sm:text-2xl font-semibold text-[#1C1917]">
                    {currentItem.name}
                  </h3>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-[#D93B22]/10 px-2.5 py-1 text-xs font-bold text-[#D93B22] tabular-nums">
                      Need: {currentItem.combinedQty}
                    </span>
                    <span className="text-xs text-[#6B645C]">
                      For {currentItem.fromRecipes.join(', ')}
                    </span>
                  </div>
                </div>

                <div className="pt-2 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleOpenAndTickCurrent}
                    className={`flex-1 inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs font-bold shadow-sm transition-all ${store.pillActiveClass}`}
                  >
                    <span>
                      {hasSearchLinks ? `Open in ${store.shortName} & Tick` : 'Got It — Next Item'}
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setCursor((c) => (c + 1) % remainingItems.length)}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#DED5C8] bg-white px-3.5 py-3 text-xs font-bold text-[#575049] hover:bg-[#FAF7F2]"
                    title="Skip to next item"
                  >
                    <SkipForward className="h-3.5 w-3.5" />
                    Skip
                  </button>
                </div>
              </div>

              {/* Up Next Preview */}
              {remainingItems.length > 1 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#8A8177]">
                    Up Next
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {remainingItems.slice(1, 7).map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() =>
                          hasSearchLinks
                            ? openInSingleReusableTab(item.ukSearchQuery)
                            : onToggleChecked(item.key)
                        }
                        className="inline-flex items-center gap-1 rounded-full border border-[#E8E1D7] bg-white px-2.5 py-1 text-[11px] font-medium text-[#575049] hover:border-[#D93B22]"
                      >
                        <span>{item.name}</span>
                        <span className="text-[#A89E91]">({item.combinedQty})</span>
                      </button>
                    ))}
                    {remainingItems.length > 7 && (
                      <span className="px-2 py-1 text-[11px] text-[#8A8177]">
                        +{remainingItems.length - 7} more
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-start gap-2.5 rounded-2xl border border-[#E8E1D7] bg-[#FAF7F2] p-3.5 text-xs text-[#443E38]">
                <Sparkles className="h-4 w-4 shrink-0 text-[#D93B22] mt-0.5" />
                <p>
                  {store.supportsBulkPaste
                    ? store.bulkShopNote
                    : store.bulkShopNote ||
                      'Copy this clean ingredient list to paste into notes, WhatsApp, or your shop app.'}
                </p>
              </div>

              <textarea
                readOnly
                rows={7}
                value={hasSearchLinks ? bulkPlainList : bulkWithQuantities}
                className="w-full rounded-2xl border border-[#DED5C8] bg-[#FCFBF8] p-3.5 font-mono text-base sm:text-xs leading-relaxed text-[#1C1917] focus:outline-none"
              />

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopyBulk(false)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1C1917] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#332E2A]"
                >
                  <ClipboardCopy className="h-3.5 w-3.5" />
                  Copy Bulk Search List
                </button>

                <button
                  type="button"
                  onClick={() => handleCopyBulk(true)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#DED5C8] bg-white px-3.5 py-2.5 text-xs font-bold text-[#443E38] hover:bg-[#FAF7F2]"
                >
                  <Check className="h-3.5 w-3.5" />
                  With Quantities
                </button>
              </div>

              {store.bulkShopUrl && (
                <a
                  href={store.bulkShopUrl}
                  target="p2p_supermarket_tab"
                  rel="noopener noreferrer"
                  className={`w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold shadow-sm ${store.pillActiveClass}`}
                >
                  <span>
                    {store.supportsBulkPaste
                      ? `Open ${store.name} Quick Shop (Paste & Add All)`
                      : `Open ${store.name}`}
                  </span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
