'use client';

import { useState } from 'react';
import { Check, Globe, Plus, Store, Trash2, X } from 'lucide-react';
import {
  CUSTOM_STORE_COLORS,
  CUSTOM_STORE_PRESETS,
  createCustomStoreId,
  normalizeStoreUrlInput,
  type CustomStorePreset,
} from '@/lib/stores';
import { CUSTOM_STORE_COLOR_KEYS, type CustomStore, type CustomStoreColorKey } from '@/lib/types';

interface CustomShopModalProps {
  open: boolean;
  customStores: CustomStore[];
  onAddStore: (store: CustomStore) => void;
  onDeleteStore: (id: string) => void;
  onClose: () => void;
}

export function CustomShopModal({
  open,
  customStores,
  onAddStore,
  onDeleteStore,
  onClose,
}: CustomShopModalProps) {
  const [name, setName] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [colorKey, setColorKey] = useState<CustomStoreColorKey>('forest');
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const trimmedUrl = urlInput.trim();
  const normalizedUrl = trimmedUrl ? normalizeStoreUrlInput(trimmedUrl) : '';
  const urlInvalid = Boolean(trimmedUrl) && !normalizedUrl;

  const applyPreset = (preset: CustomStorePreset) => {
    setName(preset.name);
    setUrlInput(preset.searchUrlTemplate || preset.websiteUrl || '');
    setColorKey(preset.colorKey);
    setError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Enter a shop name first.');
      return;
    }
    if (urlInvalid) {
      setError('Enter a valid website link (like waitrose.com) or leave it blank.');
      return;
    }

    const newStore: CustomStore = {
      id: createCustomStoreId(cleanName),
      name: cleanName,
      searchUrlTemplate: normalizedUrl,
      websiteUrl: normalizedUrl && !/\{query\}/i.test(normalizedUrl) ? normalizedUrl : '',
      colorKey,
    };

    onAddStore(newStore);
    setName('');
    setUrlInput('');
    setColorKey('forest');
    setError(null);
    onClose();
  };

  const existingNames = new Set(customStores.map((s) => s.name.toLowerCase()));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Add a custom shop"
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-[#1C1917]/60 p-0 sm:p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border border-[#E8E1D7] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab handle */}
        <div className="flex justify-center pt-2.5 pb-0.5 sm:hidden bg-[#FCFBF8]">
          <span className="h-1 w-10 rounded-full bg-[#DED5C8]" />
        </div>

        {/* Header */}
        <div className="flex items-start justify-between border-b border-[#EFE8DF] bg-[#FCFBF8] px-5 sm:px-6 py-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#D93B22]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#D93B22]">
              <Store className="h-3 w-3" />
              Custom Shop
            </div>
            <h2 className="mt-1 font-serif text-xl font-semibold text-[#1C1917]">
              Add Your Own Shop
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close add shop modal"
            className="rounded-xl p-2 text-[#8A8177] hover:bg-[#FAF7F2] hover:text-[#1C1917]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="thin-scroll flex-1 overflow-y-auto px-5 sm:px-6 py-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-5">
          {/* Quick Presets */}
          <div className="space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#8A8177]">
              Quick Fill Popular Shops
            </p>
            <div className="flex flex-wrap gap-1.5">
              {CUSTOM_STORE_PRESETS.map((preset) => {
                const alreadyAdded = existingNames.has(preset.name.toLowerCase());
                return (
                  <button
                    key={preset.name}
                    type="button"
                    disabled={alreadyAdded}
                    onClick={() => applyPreset(preset)}
                    className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      alreadyAdded
                        ? 'border-[#EFE8DF] bg-[#FAF7F2] text-[#A89E91] cursor-not-allowed'
                        : 'border-[#E8E1D7] bg-white text-[#443E38] hover:border-[#D93B22] hover:text-[#D93B22]'
                    }`}
                  >
                    {alreadyAdded ? <Check className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                    <span>{preset.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Shop Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="custom-shop-name" className="block text-xs font-bold text-[#443E38]">
                Shop Name <span className="text-[#D93B22]">*</span>
              </label>
              <input
                id="custom-shop-name"
                type="text"
                maxLength={40}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="e.g. Waitrose, Morrisons, Wing Yip, Local Butcher"
                className="w-full rounded-xl border border-[#DED5C8] bg-[#FCFBF8] px-3.5 py-2.5 text-base sm:text-sm text-[#1C1917] placeholder:text-[#A89E91] focus:border-[#D93B22] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="custom-shop-url" className="flex items-center justify-between text-xs font-bold text-[#443E38]">
                <span>Website or Search Link</span>
                <span className="font-normal text-[#8A8177]">Optional</span>
              </label>
              <div className="relative">
                <Globe className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A89E91]" />
                <input
                  id="custom-shop-url"
                  type="text"
                  inputMode="url"
                  value={urlInput}
                  onChange={(e) => {
                    setUrlInput(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="waitrose.com or https://shop.com/search?q={query}"
                  className="w-full rounded-xl border border-[#DED5C8] bg-[#FCFBF8] py-2.5 pl-9 pr-3.5 text-base sm:text-sm text-[#1C1917] placeholder:text-[#A89E91] focus:border-[#D93B22] focus:bg-white focus:outline-none"
                />
              </div>
              <p className="text-[11px] leading-relaxed text-[#6B645C]">
                {trimmedUrl ? (
                  urlInvalid ? (
                    <span className="font-semibold text-red-600">
                      That doesn&apos;t look like a valid web address yet.
                    </span>
                  ) : /\{query\}/i.test(normalizedUrl) ? (
                    <span className="font-semibold text-[#2D6A4F]">
                      Direct search links enabled — each ingredient will search inside this shop.
                    </span>
                  ) : (
                    <span className="font-semibold text-[#2D6A4F]">
                      Website linked — tapping an ingredient will search this shop&apos;s site automatically.
                    </span>
                  )
                ) : (
                  'Leave blank for local / in-person shops (great for checklists, WhatsApp & printing).'
                )}
              </p>
            </div>

            {/* Colour Swatch */}
            <div className="space-y-2">
              <p className="text-xs font-bold text-[#443E38]">Badge Colour</p>
              <div className="flex items-center gap-2.5">
                {CUSTOM_STORE_COLOR_KEYS.map((key) => {
                  const cfg = CUSTOM_STORE_COLORS[key];
                  const selected = colorKey === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setColorKey(key)}
                      aria-label={cfg.label}
                      title={cfg.label}
                      style={{ backgroundColor: cfg.accentHex }}
                      className={`flex h-8 w-8 items-center justify-center rounded-full text-white transition-transform ${
                        selected ? 'ring-2 ring-offset-2 ring-[#1C1917] scale-110' : 'opacity-80 hover:opacity-100'
                      }`}
                    >
                      {selected && <Check className="h-4 w-4 stroke-[3]" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {error && (
              <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                {error}
              </p>
            )}

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#D93B22] px-4 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#B82D17] active:scale-[0.99]"
            >
              <Plus className="h-4 w-4" />
              Save &amp; Use Shop
            </button>
          </form>

          {/* Manage Existing Custom Shops */}
          {customStores.length > 0 && (
            <div className="space-y-2 border-t border-[#EFE8DF] pt-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#8A8177]">
                Your Saved Custom Shops ({customStores.length})
              </p>
              <ul className="space-y-1.5">
                {customStores.map((store) => {
                  const color = CUSTOM_STORE_COLORS[store.colorKey] || CUSTOM_STORE_COLORS.forest;
                  return (
                    <li
                      key={store.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#EFE8DF] bg-[#FCFBF8] px-3 py-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="h-3 w-3 shrink-0 rounded-full"
                          style={{ backgroundColor: color.accentHex }}
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-[#1C1917]">{store.name}</p>
                          <p className="truncate text-[10px] text-[#8A8177]">
                            {store.searchUrlTemplate || store.websiteUrl || 'In-store checklist'}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteStore(store.id)}
                        aria-label={`Remove ${store.name}`}
                        className="rounded-lg p-1.5 text-[#8A8177] hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
