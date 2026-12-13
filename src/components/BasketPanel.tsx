'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Plus,
  Printer,
  ShoppingBasket,
  ShoppingCart,
  Sparkles,
  X,
} from 'lucide-react';
import { consolidateBasket } from '@/lib/consolidate';
import { getAllStores, resolveStore } from '@/lib/stores';
import type { ConsolidatedItem, CustomStore, Recipe, SupermarketKey } from '@/lib/types';
import { CustomShopModal } from './CustomShopModal';
import { ShopAllModal } from './ShopAllModal';

interface BasketPanelProps {
  recipes: Recipe[];
  selectedIds: string[];
  servingsOverride: Record<string, number>;
  currentStore: SupermarketKey;
  customStores: CustomStore[];
  hidePantry: boolean;
  checkedKeys: Set<string>;
  extensionReady: boolean;
  inMobileSheet?: boolean;
  onSelectStore: (store: SupermarketKey) => void;
  onAddCustomStore: (store: CustomStore) => void;
  onDeleteCustomStore: (id: string) => void;
  onToggleHidePantry: (hide: boolean) => void;
  onToggleItemChecked: (key: string) => void;
  onRemoveRecipe: (id: string) => void;
  onOpenPlan: (recipe: Recipe) => void;
  onNotify: (message: string) => void;
}

export function BasketPanel({
  recipes,
  selectedIds,
  servingsOverride,
  currentStore,
  customStores,
  hidePantry,
  checkedKeys,
  extensionReady,
  inMobileSheet = false,
  onSelectStore,
  onAddCustomStore,
  onDeleteCustomStore,
  onToggleHidePantry,
  onToggleItemChecked,
  onRemoveRecipe,
  onOpenPlan,
  onNotify,
}: BasketPanelProps) {
  const [shopAllOpen, setShopAllOpen] = useState(false);
  const [customShopModalOpen, setCustomShopModalOpen] = useState(false);

  const allStores = useMemo(() => getAllStores(customStores), [customStores]);
  const storeConfig = useMemo(
    () => resolveStore(currentStore, customStores),
    [currentStore, customStores],
  );
  const hasSearchLinks = storeConfig.hasSearchUrl !== false;

  const selectedRecipes = useMemo(() => {
    const idSet = new Set(selectedIds);
    return recipes.filter((r) => idSet.has(r.id) && r.status === 'ready');
  }, [recipes, selectedIds]);

  const basket = useMemo(
    () => consolidateBasket(recipes, selectedIds, servingsOverride),
    [recipes, selectedIds, servingsOverride],
  );

  const visibleAisles = useMemo(() => {
    const entries: Array<[string, ConsolidatedItem[]]> = [];
    for (const [aisle, items] of Object.entries(basket.aisles)) {
      const filtered = items.filter((item) => {
        const isPantryOrHave = item.isPantry || checkedKeys.has(item.key);
        return !(hidePantry && isPantryOrHave);
      });
      if (filtered.length > 0) entries.push([aisle, filtered]);
    }
    return entries;
  }, [basket, hidePantry, checkedKeys]);

  const flatVisibleItems = useMemo(
    () => visibleAisles.flatMap(([, items]) => items),
    [visibleAisles],
  );

  const remainingToBuyCount = useMemo(
    () => flatVisibleItems.filter((item) => !checkedKeys.has(item.key)).length,
    [flatVisibleItems, checkedKeys],
  );

  // Keep the Pin2Plate (P2P) Chrome Extension synced with the live consolidated basket
  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.postMessage(
      {
        type: 'P2P_WEBAPP_SYNC_BASKET',
        payload: {
          store: currentStore,
          mealsCount: selectedRecipes.length,
          meals: selectedRecipes.map((r) => r.title),
          items: flatVisibleItems.map((item) => ({
            key: item.key,
            name: item.name,
            ukSearchQuery: item.ukSearchQuery,
            combinedQty: item.combinedQty,
            aisle: item.aisle,
            checked: checkedKeys.has(item.key),
          })),
        },
      },
      '*',
    );
  }, [currentStore, selectedRecipes, flatVisibleItems, checkedKeys, extensionReady]);

  const handleStartExtensionAutoFill = () => {
    window.postMessage(
      {
        type: 'P2P_WEBAPP_START_SHOPPING',
        payload: { store: currentStore, autoAdd: true },
      },
      '*',
    );
    onNotify(`Opening ${storeConfig.name} with Trolley Assistant...`);
  };

  const handleCopyWhatsApp = async () => {
    if (selectedRecipes.length === 0) return;

    let text = `*Pin2Plate (P2P) Weekly Shop*\n`;
    text += `Store: *${storeConfig.name}*\n`;
    text += `Meals: ${selectedRecipes.map((r) => r.title).join(', ')}\n\n`;

    for (const [aisle, items] of visibleAisles) {
      const needed = items.filter((i) => !checkedKeys.has(i.key));
      if (needed.length === 0) continue;
      text += `*${aisle.toUpperCase()}*\n`;
      for (const item of needed) {
        const link = hasSearchLinks ? storeConfig.getSearchUrl(item.ukSearchQuery) : '';
        text += link
          ? `- [ ] ${item.name} (${item.combinedQty})\n  ${link}\n`
          : `- [ ] ${item.name} (${item.combinedQty})\n`;
      }
      text += `\n`;
    }

    try {
      await navigator.clipboard.writeText(text.trim());
      onNotify(`Copied ${storeConfig.name} checklist for WhatsApp`);
    } catch {
      onNotify('Could not access clipboard — try Print List instead.');
    }
  };

  return (
    <>
      <div
        className={
          inMobileSheet
            ? 'flex flex-col bg-white'
            : 'flex flex-col overflow-hidden rounded-3xl border border-[#E8E1D7] bg-white shadow-[0_14px_40px_-20px_rgba(28,25,23,0.16)]'
        }
      >
        {/* Header */}
        <div className={`border-b border-[#EFE8DF] bg-[#FCFBF8] ${inMobileSheet ? 'px-4 py-3.5' : 'p-5'}`}>
          {!inMobileSheet && (
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#D93B22]/10 text-[#D93B22]">
                  <ShoppingBasket className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-serif text-lg font-semibold text-[#1C1917] leading-tight">
                    Shopping List
                  </h2>
                  <p className="text-xs text-[#6B645C]">
                    {selectedRecipes.length === 0
                      ? 'Tap dishes on the left to start'
                      : `${selectedRecipes.length} meal${selectedRecipes.length === 1 ? '' : 's'} · ${remainingToBuyCount} to buy`}
                  </p>
                </div>
              </div>

              {basket.totalIngredients > 0 && (
                <span className="rounded-full bg-[#1C1917] px-3 py-1 text-xs font-bold text-white tabular-nums">
                  {remainingToBuyCount} needed
                </span>
              )}
            </div>
          )}

          {/* Selected Meal Chips */}
          {selectedRecipes.length > 0 && (
            <div className={`${inMobileSheet ? '' : 'mt-3.5'} flex flex-wrap gap-1.5`}>
              {selectedRecipes.map((r) => {
                const sv = servingsOverride[r.id] ?? r.servings;
                return (
                  <div
                    key={r.id}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#E8E1D7] bg-white pl-1.5 pr-2 py-1 text-[11px] font-semibold text-[#1C1917]"
                  >
                    {r.imageUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={r.imageUrl} alt="" className="h-4 w-4 rounded-full object-cover" />
                    )}
                    <button
                      type="button"
                      onClick={() => onOpenPlan(r)}
                      className="max-w-[135px] truncate hover:text-[#D93B22]"
                      title={`Open ${r.title}`}
                    >
                      {r.title}
                    </button>
                    {sv !== r.servings && (
                      <span className="rounded bg-[#FAF7F2] px-1 text-[10px] text-[#6B645C] tabular-nums">
                        {sv}p
                      </span>
                    )}
                    <button
                      type="button"
                      aria-label={`Remove ${r.title}`}
                      onClick={() => onRemoveRecipe(r.id)}
                      className="rounded-full p-0.5 text-[#8A8177] hover:bg-[#FAF7F2] hover:text-[#D93B22]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Supermarket Switcher (Built-in + User Custom Shops) */}
          <div className={selectedRecipes.length > 0 || !inMobileSheet ? 'mt-3.5' : ''}>
            <div className="mb-1.5 flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider text-[#8A8177]">
              <span>Shop</span>
              <div className="flex items-center gap-2">
                {storeConfig.supportsBulkPaste && (
                  <span className="text-[#5E2750] normal-case font-semibold">Bulk paste</span>
                )}
                <button
                  type="button"
                  onClick={() => setCustomShopModalOpen(true)}
                  className="inline-flex items-center gap-0.5 rounded-full border border-[#D93B22]/30 bg-[#D93B22]/8 px-2 py-0.5 text-[10px] font-bold normal-case text-[#D93B22] hover:bg-[#D93B22] hover:text-white transition-colors"
                >
                  <Plus className="h-2.5 w-2.5" />
                  <span>{customStores.length > 0 ? 'Add / Manage' : 'Add Shop'}</span>
                </button>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {allStores.map((store) => {
                const active = store.key === storeConfig.key;
                return (
                  <button
                    key={store.key}
                    type="button"
                    onClick={() => onSelectStore(store.key)}
                    title={store.name}
                    className={`min-h-[38px] truncate rounded-xl border px-2 py-2 text-[11px] font-bold transition-all ${
                      active
                        ? `${store.pillActiveClass} shadow-sm`
                        : 'border-[#E8E1D7] bg-white text-[#575049] hover:border-[#CFC3B4] hover:text-[#1C1917]'
                    }`}
                  >
                    {store.shortName}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Top Quick Actions (Always Visible Above the Ingredient List) */}
        <div
          className={`no-print border-b border-[#EFE8DF] bg-[#FCFBF8] ${
            inMobileSheet ? 'px-4 py-3' : 'px-5 py-3'
          } space-y-2`}
        >
          <button
            type="button"
            disabled={selectedRecipes.length === 0 || flatVisibleItems.length === 0}
            onClick={() => setShopAllOpen(true)}
            className={`w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold shadow-sm transition-all disabled:opacity-40 disabled:cursor-not-allowed ${storeConfig.pillActiveClass}`}
          >
            <ShoppingCart className="h-4 w-4 shrink-0" />
            <span className="truncate">
              {hasSearchLinks
                ? `Shop All (${remainingToBuyCount}) in ${storeConfig.name}`
                : `Tick Off (${remainingToBuyCount}) at ${storeConfig.name}`}
            </span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={selectedRecipes.length === 0}
              onClick={handleCopyWhatsApp}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#1C1917] px-3.5 py-2.5 text-xs font-bold text-white transition-all hover:bg-[#332E2A] disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>Share / WhatsApp</span>
            </button>

            <button
              type="button"
              disabled={selectedRecipes.length === 0}
              onClick={() => window.print()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#DED5C8] bg-white px-3.5 py-2.5 text-xs font-bold text-[#443E38] transition-colors hover:bg-[#FAF7F2] disabled:opacity-40 disabled:cursor-not-allowed"
              title="Print shopping list"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print</span>
            </button>
          </div>
        </div>

        {/* Pantry Filter Bar */}
        <div
          className={`flex items-center justify-between border-b border-[#EFE8DF] bg-[#F5F8F4] ${
            inMobileSheet ? 'px-4 py-2.5' : 'px-5 py-2.5'
          } text-xs`}
        >
          <label className="flex cursor-pointer items-center gap-2 font-medium text-[#2D6A4F] select-none">
            <input
              type="checkbox"
              checked={hidePantry}
              onChange={(e) => onToggleHidePantry(e.target.checked)}
              className="h-4 w-4 rounded border-[#2D6A4F]/40 accent-[#2D6A4F]"
            />
            <span>Hide basics I have (oil, salt, flour)</span>
          </label>
          <span className="shrink-0 font-semibold text-[#2D6A4F]/80 tabular-nums">
            {basket.pantryCount} basics
          </span>
        </div>

        {/* Aisle List (single scroll on mobile sheet; bounded scroll inside sticky desktop sidebar) */}
        <div
          className={
            inMobileSheet
              ? 'px-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-5'
              : 'thin-scroll max-h-[520px] overflow-y-auto p-5 space-y-5'
          }
        >
          {selectedRecipes.length === 0 ? (
            <div className="py-12 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FAF7F2] text-[#A89E91]">
                <Sparkles className="h-6 w-6" />
              </div>
              <p className="font-serif text-base font-semibold text-[#1C1917]">
                Your list is empty
              </p>
              <p className="mt-1 text-xs text-[#6B645C] max-w-[220px] mx-auto">
                Tap a few meals and we&apos;ll combine every ingredient by aisle.
              </p>
            </div>
          ) : visibleAisles.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#6B645C]">
              Every item is checked off or hidden as a pantry staple.
            </div>
          ) : (
            visibleAisles.map(([aisle, items]) => (
              <div key={aisle} className="space-y-2">
                <div className="flex items-center justify-between border-b border-[#F1EAE0] pb-1.5">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#6B645C]">
                    {aisle}
                  </h3>
                  <span className="text-[11px] font-semibold text-[#A89E91] tabular-nums">
                    {items.length}
                  </span>
                </div>

                <ul className="space-y-1.5">
                  {items.map((item) => {
                    const checked = checkedKeys.has(item.key);
                    const searchUrl = hasSearchLinks ? storeConfig.getSearchUrl(item.ukSearchQuery) : '';
                    return (
                      <li
                        key={item.key}
                        className={`flex items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 transition-all ${
                          checked
                            ? 'border-[#EFE8DF] bg-[#FAF7F2]/70 opacity-60'
                            : 'border-[#EFE8DF] bg-white hover:border-[#D9CEBE]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onToggleItemChecked(item.key)}
                          className="flex items-start gap-2.5 min-w-0 flex-1 text-left"
                        >
                          <span
                            aria-hidden="true"
                            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                              checked
                                ? 'border-[#2D6A4F] bg-[#2D6A4F] text-white'
                                : 'border-[#CFC3B4] bg-white'
                            }`}
                          >
                            {checked && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                          </span>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`text-[13px] font-semibold leading-tight ${
                                  checked ? 'line-through text-[#8A8177]' : 'text-[#1C1917]'
                                }`}
                              >
                                {item.name}
                              </span>
                              <span className="rounded-md bg-[#FAF7F2] px-1.5 py-0.5 text-[11px] font-bold text-[#443E38] tabular-nums">
                                {item.combinedQty}
                              </span>
                              {item.isPantry && (
                                <span className="rounded-md bg-[#EBF3EC] px-1.5 py-0.5 text-[10px] font-semibold text-[#2D6A4F]">
                                  Pantry
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 truncate text-[11px] text-[#8A8177]">
                              {item.fromRecipes.join(' · ')}
                            </p>
                          </div>
                        </button>

                        {searchUrl && (
                          <a
                            href={searchUrl}
                            target="p2p_supermarket_tab"
                            rel="noopener noreferrer"
                            className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${storeConfig.linkClass}`}
                            title={`Search "${item.ukSearchQuery}" on ${storeConfig.name}`}
                          >
                            <span className="max-w-[72px] truncate">{storeConfig.shortName}</span>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))
          )}
        </div>
      </div>

      <ShopAllModal
        open={shopAllOpen}
        store={storeConfig}
        items={flatVisibleItems}
        checkedKeys={checkedKeys}
        extensionReady={extensionReady}
        onToggleChecked={onToggleItemChecked}
        onStartExtensionAutoFill={handleStartExtensionAutoFill}
        onClose={() => setShopAllOpen(false)}
        onNotify={onNotify}
      />

      <CustomShopModal
        open={customShopModalOpen}
        customStores={customStores}
        onAddStore={onAddCustomStore}
        onDeleteStore={onDeleteCustomStore}
        onClose={() => setCustomShopModalOpen(false)}
      />
    </>
  );
}
