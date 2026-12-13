import type {
  BuiltInSupermarketKey,
  CustomStore,
  CustomStoreColorKey,
  SupermarketAisle,
  SupermarketKey,
} from './types';

export interface StoreConfig {
  key: SupermarketKey;
  name: string;
  shortName: string;
  accentHex: string;
  pillActiveClass: string;
  linkClass: string;
  supportsBulkPaste?: boolean;
  isCustom?: boolean;
  hasSearchUrl?: boolean;
  bulkShopUrl?: string;
  bulkShopNote?: string;
  getSearchUrl: (query: string) => string;
}

export const CUSTOM_STORE_COLORS: Record<
  CustomStoreColorKey,
  { label: string; accentHex: string; pillActiveClass: string; linkClass: string }
> = {
  forest: {
    label: 'Forest Green',
    accentHex: '#2D6A4F',
    pillActiveClass: 'bg-[#2D6A4F] text-white border-[#2D6A4F]',
    linkClass: 'text-[#2D6A4F] bg-[#2D6A4F]/10 hover:bg-[#2D6A4F]/18 border-[#2D6A4F]/25',
  },
  terracotta: {
    label: 'Terracotta',
    accentHex: '#C2410C',
    pillActiveClass: 'bg-[#C2410C] text-white border-[#C2410C]',
    linkClass: 'text-[#C2410C] bg-[#C2410C]/10 hover:bg-[#C2410C]/18 border-[#C2410C]/25',
  },
  teal: {
    label: 'Deep Teal',
    accentHex: '#0F766E',
    pillActiveClass: 'bg-[#0F766E] text-white border-[#0F766E]',
    linkClass: 'text-[#0F766E] bg-[#0F766E]/10 hover:bg-[#0F766E]/18 border-[#0F766E]/25',
  },
  plum: {
    label: 'Berry Plum',
    accentHex: '#7E22CE',
    pillActiveClass: 'bg-[#7E22CE] text-white border-[#7E22CE]',
    linkClass: 'text-[#7E22CE] bg-[#7E22CE]/10 hover:bg-[#7E22CE]/18 border-[#7E22CE]/25',
  },
  navy: {
    label: 'Slate Navy',
    accentHex: '#1D4ED8',
    pillActiveClass: 'bg-[#1D4ED8] text-white border-[#1D4ED8]',
    linkClass: 'text-[#1D4ED8] bg-[#1D4ED8]/10 hover:bg-[#1D4ED8]/18 border-[#1D4ED8]/25',
  },
  ochre: {
    label: 'Warm Ochre',
    accentHex: '#B45309',
    pillActiveClass: 'bg-[#B45309] text-white border-[#B45309]',
    linkClass: 'text-[#B45309] bg-[#B45309]/10 hover:bg-[#B45309]/18 border-[#B45309]/25',
  },
};

export interface CustomStorePreset {
  name: string;
  searchUrlTemplate: string;
  websiteUrl: string;
  colorKey: CustomStoreColorKey;
}

export const CUSTOM_STORE_PRESETS: CustomStorePreset[] = [
  {
    name: 'Waitrose',
    searchUrlTemplate: 'https://www.waitrose.com/ecom/shop/search?searchTerm={query}',
    websiteUrl: 'https://www.waitrose.com/ecom/shop/browse/groceries',
    colorKey: 'forest',
  },
  {
    name: 'Morrisons',
    searchUrlTemplate: 'https://groceries.morrisons.com/search?q={query}',
    websiteUrl: 'https://groceries.morrisons.com/',
    colorKey: 'ochre',
  },
  {
    name: 'Iceland',
    searchUrlTemplate: 'https://www.iceland.co.uk/search?q={query}',
    websiteUrl: 'https://www.iceland.co.uk/',
    colorKey: 'terracotta',
  },
  {
    name: 'Co-op',
    searchUrlTemplate: 'https://shop.coop.co.uk/search?q={query}',
    websiteUrl: 'https://shop.coop.co.uk/',
    colorKey: 'teal',
  },
  {
    name: 'Amazon Fresh',
    searchUrlTemplate: 'https://www.amazon.co.uk/s?k={query}&i=amazonfresh',
    websiteUrl: 'https://www.amazon.co.uk/alm/storefront?almBrandId=QW1hem9uIEZyZXNo',
    colorKey: 'navy',
  },
  {
    name: 'Local Market',
    searchUrlTemplate: '',
    websiteUrl: '',
    colorKey: 'plum',
  },
];

export const STORES: Record<BuiltInSupermarketKey, StoreConfig> = {
  tesco: {
    key: 'tesco',
    name: 'Tesco',
    shortName: 'Tesco',
    accentHex: '#00539F',
    pillActiveClass: 'bg-[#00539F] text-white border-[#00539F]',
    linkClass: 'text-[#00539F] bg-[#00539F]/8 hover:bg-[#00539F]/15 border-[#00539F]/20',
    hasSearchUrl: true,
    bulkShopUrl: 'https://www.tesco.com/groceries/en-GB/',
    bulkShopNote: 'Use Guided Rapid Shop to cycle items inside one single Tesco tab.',
    getSearchUrl: (q) => `https://www.tesco.com/groceries/en-GB/search?query=${encodeURIComponent(q)}`,
  },
  sainsburys: {
    key: 'sainsburys',
    name: "Sainsbury's",
    shortName: "Sainsbury's",
    accentHex: '#D95D00',
    pillActiveClass: 'bg-[#D95D00] text-white border-[#D95D00]',
    linkClass: 'text-[#B84E00] bg-[#D95D00]/10 hover:bg-[#D95D00]/18 border-[#D95D00]/25',
    hasSearchUrl: true,
    bulkShopUrl: 'https://www.sainsburys.co.uk/gol-ui/groceries',
    bulkShopNote: "Use Guided Rapid Shop to add every item inside one single Sainsbury's tab.",
    getSearchUrl: (q) => `https://www.sainsburys.co.uk/gol-ui/SearchResults/${encodeURIComponent(q)}`,
  },
  ocado: {
    key: 'ocado',
    name: 'Ocado',
    shortName: 'Ocado',
    accentHex: '#5E2750',
    pillActiveClass: 'bg-[#5E2750] text-white border-[#5E2750]',
    linkClass: 'text-[#5E2750] bg-[#5E2750]/10 hover:bg-[#5E2750]/18 border-[#5E2750]/25',
    hasSearchUrl: true,
    supportsBulkPaste: true,
    bulkShopUrl: 'https://www.ocado.com/webshop/quickShop.do',
    bulkShopNote: 'Ocado Quick Shop lets you paste the entire ingredient list at once and add all items on one page!',
    getSearchUrl: (q) => `https://www.ocado.com/search?entry=${encodeURIComponent(q)}`,
  },
  asda: {
    key: 'asda',
    name: 'Asda',
    shortName: 'Asda',
    accentHex: '#4F8A10',
    pillActiveClass: 'bg-[#4F8A10] text-white border-[#4F8A10]',
    linkClass: 'text-[#3F6F0D] bg-[#4F8A10]/10 hover:bg-[#4F8A10]/18 border-[#4F8A10]/25',
    hasSearchUrl: true,
    bulkShopUrl: 'https://groceries.asda.com/',
    bulkShopNote: 'Use Guided Rapid Shop to cycle through every item in one Asda tab.',
    getSearchUrl: (q) => `https://groceries.asda.com/search/${encodeURIComponent(q)}`,
  },
  aldi: {
    key: 'aldi',
    name: 'Aldi',
    shortName: 'Aldi',
    accentHex: '#00205B',
    pillActiveClass: 'bg-[#00205B] text-white border-[#00205B]',
    linkClass: 'text-[#00205B] bg-[#00205B]/8 hover:bg-[#00205B]/15 border-[#00205B]/20',
    hasSearchUrl: true,
    bulkShopUrl: 'https://groceries.aldi.co.uk/',
    bulkShopNote: 'Use Guided Rapid Shop to browse and tick off your Aldi list.',
    getSearchUrl: (q) => `https://groceries.aldi.co.uk/en-GB/Search?keywords=${encodeURIComponent(q)}`,
  },
  lidl: {
    key: 'lidl',
    name: 'Lidl',
    shortName: 'Lidl',
    accentHex: '#0050AA',
    pillActiveClass: 'bg-[#0050AA] text-white border-[#0050AA]',
    linkClass: 'text-[#0050AA] bg-[#0050AA]/8 hover:bg-[#0050AA]/15 border-[#0050AA]/20',
    hasSearchUrl: true,
    bulkShopUrl: 'https://www.lidl.co.uk/',
    bulkShopNote: 'Copy the bulk list for in-store shopping at Lidl.',
    getSearchUrl: (q) => `https://www.lidl.co.uk/q/search?q=${encodeURIComponent(q)}`,
  },
};

export const STORE_LIST: StoreConfig[] = Object.values(STORES);

export function normalizeStoreUrlInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return '';
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    // Allow {query} placeholder inside URL validation by substituting a safe token
    const probe = withScheme.replace(/\{query\}/gi, 'chicken');
    const parsed = new URL(probe);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return withScheme;
  } catch {
    return '';
  }
}

export function buildCustomSearchUrl(templateOrUrl: string, query: string): string {
  const clean = normalizeStoreUrlInput(templateOrUrl);
  if (!clean) return '';

  const encoded = encodeURIComponent(query);
  if (/\{query\}/i.test(clean)) {
    return clean.replace(/\{query\}/gi, encoded);
  }

  // If user pasted a search URL ending in '=' or containing a search query param, append directly
  if (/[?&][^=]+=$/.test(clean) || /\/search\/?$/i.test(clean)) {
    return `${clean}${encoded}`;
  }

  // Otherwise user pasted a shop website/domain — run a site-scoped search on that shop
  try {
    const parsed = new URL(clean);
    return `https://www.google.com/search?q=${encodeURIComponent(`site:${parsed.hostname} ${query}`)}`;
  } catch {
    return '';
  }
}

export function deriveWebsiteOrigin(templateOrUrl: string): string {
  const clean = normalizeStoreUrlInput(templateOrUrl);
  if (!clean) return '';
  try {
    const parsed = new URL(clean.replace(/\{query\}/gi, ''));
    return parsed.origin;
  } catch {
    return '';
  }
}

export function buildCustomStoreConfig(custom: CustomStore): StoreConfig {
  const palette = CUSTOM_STORE_COLORS[custom.colorKey] || CUSTOM_STORE_COLORS.forest;
  const searchSource = custom.searchUrlTemplate || custom.websiteUrl || '';
  const normalizedSearch = normalizeStoreUrlInput(searchSource);
  const website = normalizeStoreUrlInput(custom.websiteUrl) || deriveWebsiteOrigin(normalizedSearch);
  const shortName = custom.name.length > 14 ? `${custom.name.slice(0, 13)}…` : custom.name;

  return {
    key: custom.id,
    name: custom.name,
    shortName,
    accentHex: palette.accentHex,
    pillActiveClass: palette.pillActiveClass,
    linkClass: palette.linkClass,
    isCustom: true,
    hasSearchUrl: Boolean(normalizedSearch),
    bulkShopUrl: website || undefined,
    bulkShopNote: normalizedSearch
      ? `Search and tick off every ingredient at ${custom.name}.`
      : `Use this list in-store at ${custom.name}, or copy it to WhatsApp.`,
    getSearchUrl: (q) => (normalizedSearch ? buildCustomSearchUrl(normalizedSearch, q) : ''),
  };
}

export function getAllStores(customStores: CustomStore[] = []): StoreConfig[] {
  return [...STORE_LIST, ...customStores.map(buildCustomStoreConfig)];
}

export function resolveStore(key: string, customStores: CustomStore[] = []): StoreConfig {
  if (key in STORES) {
    return STORES[key as BuiltInSupermarketKey];
  }
  const found = customStores.find((s) => s.id === key);
  if (found) {
    return buildCustomStoreConfig(found);
  }
  return STORES.tesco;
}

export function createCustomStoreId(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
  return `custom_${slug || 'shop'}_${Math.random().toString(36).slice(2, 6)}`;
}

export const AISLE_ORDER: SupermarketAisle[] = [
  'Fresh Produce',
  'Meat & Poultry',
  'Fish & Seafood',
  'Dairy & Chilled',
  'Bakery',
  'Pantry & World Food',
  'Food Cupboard',
  'Frozen',
];
