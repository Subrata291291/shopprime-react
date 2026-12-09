import axios from 'axios';
import config, { clearAuthToken, isMockMode, isStoreConfigured, isWpConfigured, setAuthToken } from '../config';
import type { Product, ShopFilters } from '../types';
import { mockUser, mockOrders, mockWishlist, mockAddresses, mockPayments } from '../data/mock';
import { getOrFetchCached, buildCatalogCacheKey, CATALOG_CACHE_TTL, isRateLimitError, getRetryAfterMs } from './catalogCache';

const wpApi = axios.create({
  baseURL: config.wpUrl ? `${config.wpUrl}/wp-json` : '',
  timeout: 15000,
});

const headlessApi = axios.create({
  baseURL: config.wpUrl ? `${config.wpUrl}/wp-json/zyra/v1` : '',
  timeout: 15000,
});

const storeApi = axios.create({
  baseURL: '/zyra-api',
  timeout: 15000,
});

wpApi.interceptors.request.use((req) => {
  if (config.jwtToken) {
    req.headers.Authorization = `Bearer ${config.jwtToken}`;
  }
  return req;
});

headlessApi.interceptors.request.use((req) => {
  if (config.jwtToken) {
    req.headers.Authorization = `Bearer ${config.jwtToken}`;
  }
  return req;
});

export const isConfirmedAuthFailure = (err: any): boolean => {
  const status = err?.response?.status;
  if (status !== 401) return false;
  const code = String(err?.response?.data?.code || '');
  const url = String(err?.config?.url || '');
  // Only treat explicit session/auth failures as session-invalidating.
  return code === 'zyra_auth_required'
    || url.includes('/auth/me')
    || url.includes('/auth/logout');
};

const handleAuthError = (err: any) => {
  if (isConfirmedAuthFailure(err)) {
    clearAuthToken();
    window.dispatchEvent(new CustomEvent('Zyraluxe:auth-expired'));
  }
  if (import.meta.env.DEV && isWpConfigured()) {
    console.warn('[WP API]', err?.response?.status, err?.config?.url);
  }
  return Promise.reject(err);
};

wpApi.interceptors.response.use((res) => res, handleAuthError);
headlessApi.interceptors.response.use((res) => res, handleAuthError);

export function wpProductToProduct(wp: any): Product {
  const isStoreProduct = Boolean(wp.prices);
  const minorUnit = Number(wp.prices?.currency_minor_unit ?? 2);
  const divisor = 10 ** (Number.isFinite(minorUnit) ? minorUnit : 2);
  const fromStorePrice = (value: unknown): string | undefined => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? String(parsed / divisor) : undefined;
  };

  if (isStoreProduct) {
    wp = {
      ...wp,
      price: fromStorePrice(wp.prices.price) ?? '0',
      regular_price: fromStorePrice(wp.prices.regular_price),
      stock_status: wp.is_in_stock ? 'instock' : wp.is_on_backorder ? 'onbackorder' : 'outofstock',
      rating_count: wp.review_count,
      attributes: Array.isArray(wp.attributes)
        ? wp.attributes.map((attribute: any) => ({
            name: attribute.name,
            options: Array.isArray(attribute.terms)
              ? attribute.terms.map((term: any) => term.name)
              : [],
          }))
        : [],
    };
  }

  const meta = wp.meta_data?.reduce((acc: any, m: any) => {
    acc[m.key] = m.value;
    return acc;
  }, {}) || {};

  const parseNumber = (value: unknown): number => {
    const parsed = typeof value === 'number' ? value : parseFloat(String(value ?? ''));
    return Number.isFinite(parsed) ? parsed : 0;
  };

  const decodeHtmlEntities = (text: string): string => {
    return text
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#8211;/g, '-')
      .replace(/&#8217;/g, "'")
      .replace(/&#8216;/g, "'")
      .replace(/&#8212;/g, '—')
      .replace(/&#160;/g, ' ')
      .replace(/&#x27;/g, "'")
      .replace(/&#39;/g, "'");
  };

  const stripHtml = (value: string): string => {
    return decodeHtmlEntities(value.replace(/<[^>]+>/g, '').trim());
  };

  const normalizeText = (value: unknown): string => {
    if (value === null || value === undefined) return '';
    return stripHtml(String(value));
  };

  const sanitizeHtml = (value: string): string => {
    if (!value) return '';
    const withNewlines = value
      .replace(/<\s*\/\s*(div|li|p|br|span|tr|td|h[1-6])\s*>/gi, '\n')
      .replace(/<\s*(div|li|p|br|span|tr|td|h[1-6])(?:\s+[^>]*)?>/gi, ' ');
    const withoutTags = withNewlines.replace(/<[^>]+>/g, ' ');
    return decodeHtmlEntities(withoutTags).replace(/\s+/g, ' ').trim();
  };

  const parseJsonArray = (value: unknown): string[] | undefined => {
    if (!value) return undefined;
    if (Array.isArray(value)) {
      const items = value
        .map((item) => normalizeText(item))
        .filter(Boolean);
      return items.length ? items : undefined;
    }
    if (typeof value === 'string') {
      const normalized = sanitizeHtml(value);
      if (!normalized) return undefined;
      try {
        const parsed = JSON.parse(normalized);
        if (Array.isArray(parsed)) {
          const items = parsed
            .map((item) => normalizeText(item))
            .filter(Boolean);
          return items.length ? items : undefined;
        }
      } catch {
        const lines = normalized
          .split(/\n+/)
          .map((item) => item.trim())
          .filter(Boolean);
        return lines.length ? lines : undefined;
      }
    }
    return undefined;
  };

  const parseSpecs = (value: unknown): { label: string; value: string }[] | undefined => {
    if (!value) return undefined;
    if (Array.isArray(value)) {
      return value
        .filter((item): item is Record<string, unknown> => item && typeof item === 'object')
        .map((item) => ({
          label: normalizeText(item.label || item.name || ''),
          value: normalizeText(item.value || item.option || ''),
        }))
        .filter((item) => item.label && item.value);
    }
    if (typeof value === 'string') {
      const normalized = sanitizeHtml(value);
      if (!normalized) return undefined;
      try {
        const parsed = JSON.parse(normalized);
        if (Array.isArray(parsed)) {
          return parsed
            .filter((item): item is Record<string, unknown> => item && typeof item === 'object')
            .map((item) => ({
              label: normalizeText(item.label || item.name || ''),
              value: normalizeText(item.value || item.option || ''),
            }))
            .filter((item) => item.label && item.value);
        }
      } catch {
        const lines = normalized
          .split(/\n+/)
          .map((line) => line.trim())
          .filter(Boolean);
        if (lines.length) {
          return lines
            .map((line) => {
              const separator = line.includes(':') ? ':' : line.includes('–') ? '–' : '-';
              const [label, ...rest] = line.split(separator);
              return {
                label: normalizeText(label),
                value: normalizeText(rest.join(separator)) || 'Yes',
              };
            })
            .filter((item) => item.label && item.value);
        }
      }
    }
    return undefined;
  };

  const parseOptionLabel = (opt: any): string => {
    if (opt && typeof opt === 'object') return normalizeText(opt.name ?? opt.value ?? opt.label ?? opt.slug ?? '');
    return normalizeText(opt);
  };

  const parsedAttributes = Array.isArray(wp.attributes)
    ? wp.attributes
        .filter((attr: any) => (attr.name || attr.label) && (Array.isArray(attr.options) && attr.options.length || Array.isArray(attr.terms) && attr.terms.length))
        .map((attr: any) => {
          const rawOptions = Array.isArray(attr.terms) && attr.terms.length ? attr.terms : (Array.isArray(attr.options) ? attr.options : []);
          return {
            label: normalizeText(attr.label || attr.name),
            options: rawOptions.map((option: unknown) => parseOptionLabel(option)).filter(Boolean),
          };
        })
        .filter((attr: any) => attr.label && attr.options.length)
    : [];

  const variationAttributes = Array.isArray(wp.attributes)
    ? wp.attributes
        .filter((attr: any) => (attr.variation === true || attr.has_variations === true || wp.type === 'variable') && (Array.isArray(attr.options) && attr.options.length || Array.isArray(attr.terms) && attr.terms.length))
        .map((attr: any) => {
          const rawOptions = Array.isArray(attr.terms) && attr.terms.length ? attr.terms : (Array.isArray(attr.options) ? attr.options : []);
          const options = rawOptions
            .map((option: any) => {
              const label = parseOptionLabel(option);
              const value = typeof option === 'object' && option ? String(option.slug ?? option.name ?? option.value ?? label) : String(option ?? label);
              return { value, label: label || value };
            })
            .filter((o: any) => o.label);
          const name = String(attr.taxonomy || attr.name || attr.label || '').trim();
          return {
            id: typeof attr.id === 'number' ? attr.id : undefined,
            name,
            label: normalizeText(attr.label || attr.name),
            taxonomy: attr.taxonomy ? String(attr.taxonomy) : undefined,
            options,
          };
        })
        .filter((attr: any) => attr.label && attr.options.length)
    : [];

  const attributeSpecs = parsedAttributes.map((attr: { label: string; options: string[] }) => ({
    label: attr.label,
    value: attr.options.join(', '),
  }));

  const highlights = parseJsonArray(meta.highlights || meta.highlight || meta.product_highlights || wp.short_description);
  const specs = parseSpecs(meta.specs || meta.product_specs) || attributeSpecs;

  const categoryIds = Array.isArray(wp.categories)
    ? wp.categories.map((category: any) => Number(category.id)).filter((id: number) => Number.isFinite(id))
    : [];

  const variationData = Array.isArray(wp.variations)
    ? wp.variations.map((v: any) => {
        if (typeof v === 'number') return { id: v, attributes: [], price: 0, inStock: true };
        const vIsStore = !!v?.prices;
        const vMinor = vIsStore ? Math.pow(10, Number(v?.prices?.currency_minor_unit ?? 2)) : 1;
        const pick = (...vals: any[]) => vals.find((x) => x !== '' && x !== undefined && x !== null);
        const vPriceRaw = vIsStore
          ? (pick(v?.prices?.price, v?.prices?.sale_price, v?.prices?.regular_price) ?? 0)
          : (pick(v?.price, v?.sale_price, v?.regular_price) ?? 0);
        const vRegularRaw = vIsStore ? (pick(v?.prices?.regular_price) ?? 0) : (pick(v?.regular_price) ?? 0);
        const vSaleRaw = vIsStore ? (pick(v?.prices?.sale_price) ?? 0) : (pick(v?.sale_price) ?? 0);
        const attrs = Array.isArray(v?.attributes)
          ? v.attributes.map((a: any) => ({
              name: String(a?.name ?? a?.attribute ?? a?.id ?? '').trim(),
              value: String(a?.value ?? a?.option ?? '').trim(),
            })).filter((a: any) => a.name && a.value)
          : [];
        const toMoney = (val: any) => (val === '' || val === undefined || val === null ? undefined : Number(val) / vMinor);
        const regularPrice = toMoney(vRegularRaw);
        const salePrice = toMoney(vSaleRaw);
        let price = toMoney(vPriceRaw);
        if (!(typeof price === 'number' && Number.isFinite(price) && price > 0)) {
          price = (typeof salePrice === 'number' && salePrice > 0 ? salePrice : (typeof regularPrice === 'number' && regularPrice > 0 ? regularPrice : (typeof price === 'number' && Number.isFinite(price) ? price : 0)));
        }
        return {
          id: Number(v?.id),
          attributes: attrs,
          price: price ?? 0,
          regularPrice,
          salePrice,
          image: v?.image?.src || v?.images?.[0]?.src || undefined,
          images: Array.isArray(v?.images) ? v.images.map((i: any) => i?.src).filter(Boolean) : (v?.image?.src ? [v.image.src] : undefined),
          inStock: v?.is_in_stock !== undefined ? !!v.is_in_stock : (v?.stock_status ? v.stock_status === 'instock' || v.stock_status === 'onbackorder' : true),
          stockQuantity: typeof v?.stock_quantity === 'number' ? v.stock_quantity : (v?.stock_quantity === null ? null : undefined),
          sku: v?.sku ? String(v.sku) : undefined,
          isPurchasable: v?.is_purchasable !== undefined ? !!v.is_purchasable : undefined,
        };
      }).filter((v: any) => Number.isFinite(v.id) && v.id > 0)
    : undefined;

  return {
    id: wp.id,
    name: wp.name || 'Untitled product',
    price: parseNumber(wp.price),
    originalPrice: wp.regular_price ? parseNumber(wp.regular_price) : undefined,
    image: wp.images?.[0]?.src || '',
    images: wp.images?.map((i: any) => i.src) || [],
    rating: parseNumber(wp.average_rating),
    reviewCount: parseNumber(wp.rating_count),
    badge: meta.badge || '',
    badgeType: meta.badge_type as any || undefined,
    category: wp.categories?.[0]?.name || 'General',
    categoryId: categoryIds[0],
    categoryIds,
    brand: meta.brand || wp.brands?.[0]?.name || '',
    description: wp.short_description?.replace(/<[^>]+>/g, '') || '',
    inStock: wp.is_in_stock !== undefined ? !!wp.is_in_stock : (wp.stock_status === 'instock'),
    stockQuantity: typeof wp.stock_quantity === 'number' ? wp.stock_quantity : (wp.stock_quantity === null ? null : undefined),
    isPreOrder: wp.stock_status === 'onbackorder',
    colors: parseJsonArray(meta.colors),
    sizes: parseJsonArray(meta.sizes),
    sku: wp.sku || undefined,
    currencyCode: isStoreProduct ? (wp.prices?.currency_code || 'INR') : undefined,
    currencyMinorUnit: isStoreProduct ? minorUnit : undefined,
    highlights,
    specs,
    attributes: parsedAttributes,
    variationAttributes: variationAttributes.length ? variationAttributes : undefined,
    variations: variationData && variationData.length ? variationData : undefined,
    type: wp.type || undefined,
  };
}

export type OrderDisplayStatus =
  | 'Payment Pending'
  | 'Processing'
  | 'On Hold'
  | 'Completed'
  | 'Failed'
  | 'Cancelled'
  | 'Refunded'
  | 'Unknown';

export function mapStatus(status: string): OrderDisplayStatus {
  switch (status) {
    case 'pending':
      return 'Payment Pending';
    case 'processing':
      return 'Processing';
    case 'on-hold':
      return 'On Hold';
    case 'completed':
      return 'Completed';
    case 'failed':
      return 'Failed';
    case 'cancelled':
      return 'Cancelled';
    case 'refunded':
      return 'Refunded';
    default:
      return 'Unknown';
  }
}

export function canPayOrder(rawStatus?: string): boolean {
  return rawStatus === 'pending';
}

export const normalizeAddressEntry = (entry: any, index = 0) => ({
  id: entry?.id ?? index + 1,
  name: entry?.name || `${entry?.first_name || ''} ${entry?.last_name || ''}`.trim() || 'Customer',
  tags: [
    entry?.is_default_shipping ? 'Default' : null,
    entry?.label || (entry?.is_default_billing ? 'Billing' : 'Home'),
  ].filter(Boolean),
  line1: entry?.address_1 || entry?.line1 || '',
  line2: [entry?.address_2, entry?.city, entry?.state, entry?.postcode].filter(Boolean).join(', ') || entry?.line2 || '',
  country: entry?.country || '',
  phone: entry?.phone || '',
  email: entry?.email || '',
  city: entry?.city || '',
  state: entry?.state || '',
  postcode: entry?.postcode || '',
  address_1: entry?.address_1 || entry?.line1 || '',
  address_2: entry?.address_2 || entry?.line2_raw || '',
  is_default_billing: !!entry?.is_default_billing,
  is_default_shipping: !!entry?.is_default_shipping,
  label: entry?.label || 'Home',
  raw: entry,
});

const normalizeAddressList = (data: any): any[] => {
  const list = Array.isArray(data?.addresses) ? data.addresses : (Array.isArray(data) ? data : []);
  return list.map((entry: any, index: number) => normalizeAddressEntry(entry, index));
};

export const wpService = {
  // ─── Products ──────────────────────────────────────────────────────
  async getProducts(filters?: Partial<ShopFilters> & { page?: number; perPage?: number; search?: string; include?: number[]; categoryId?: number; slug?: string }): Promise<Product[]> {
    if (isMockMode()) return [];
    if (!isStoreConfigured()) return [];

    const params: any = { per_page: Math.min(100, Math.max(1, Number(filters?.perPage || 100))) };
    if (filters?.category && filters.category !== 'All') {
      // If numeric ID is passed as string/number, use it; otherwise pass as category slug/name.
      const cat = filters.category as any;
      if (typeof cat === 'number' || /^d+$/.test(String(cat))) params.category = String(cat);
      else params.category = String(cat);
    }
    if ((filters as any)?.categoryId) params.category = String((filters as any).categoryId);
    if ((filters as any)?.maxPrice !== undefined && (filters as any)?.maxPrice !== null && (filters as any)?.maxPrice !== '') params.max_price = (filters as any).maxPrice;
    if ((filters as any)?.minPrice !== undefined && (filters as any)?.minPrice !== null && (filters as any)?.minPrice !== 0) params.min_price = (filters as any).minPrice;
    if ((filters as any)?.minRating) params.min_rating = (filters as any).minRating;
    if ((filters as any)?.search) params.search = String((filters as any).search);
    if (Array.isArray((filters as any)?.include) && (filters as any).include.length > 0) params.include = (filters as any).include.join(',');
    if (filters?.sortBy) {
      const sortMap: Record<string, string> = {
        'price-asc': 'price', 'price-desc': 'price-desc',
        'popular': 'popularity', 'rating': 'rating',
        'newest': 'date', 'relevance': 'relevance',
      };
      params.orderby = sortMap[filters.sortBy] || 'relevance';
      if (filters.sortBy === 'price-asc') params.order = 'asc';
      if (filters.sortBy === 'price-desc') params.order = 'desc';
    }

    const requestedPage = (filters as any)?.page ? Math.max(1, Number((filters as any).page)) : undefined;
    const singlePageOnly = requestedPage !== undefined;
    const ttl = (filters as any)?.search ? CATALOG_CACHE_TTL.searchMs : CATALOG_CACHE_TTL.productListMs;
    const cacheKey = buildCatalogCacheKey('products', { ...params, page: requestedPage ?? 'all', mode: singlePageOnly ? 'page' : 'all' });

    const fetchProducts = async () => {
      const allProducts: any[] = [];
      let page = requestedPage ?? 1;

      while (true) {
        try {
          const { data } = await storeApi.get('/products', { params: { ...params, page } });
          if (!Array.isArray(data) || data.length === 0) break;

          allProducts.push(...data);
          if (singlePageOnly) break;
          if (data.length < params.per_page) break;
          page += 1;
        } catch (error) {
          if (isRateLimitError(error)) {
            const retryAfter = getRetryAfterMs(error);
            (error as any).__retryAfterMs = retryAfter;
          }
          throw error;
        }
      }

      return allProducts.map(wpProductToProduct);
    };

    try {
      const result = await getOrFetchCached<Product[]>(cacheKey, ttl, fetchProducts, { allowStaleOnError: true });
      return result.data;
    } catch {
      // Last fallback: return stale/empty safely handled by callers.
      return [];
    }
  },

  async getProduct(id: number): Promise<Product | null> {
    if (isMockMode()) return null;
    if (!isStoreConfigured()) return null;
    const key = buildCatalogCacheKey('product', { id });
    try {
      const result = await getOrFetchCached<Product | null>(key, CATALOG_CACHE_TTL.productDetailMs, async () => {
        const { data } = await storeApi.get(`/products/${id}`);
        const product = wpProductToProduct(data);
        if (product && product.type === 'variable') {
          try {
            const variations = await this.getProductVariations(id);
            if (variations.length > 0) product.variations = variations;
          } catch {
            // keep product without expanded variations
          }
        }
        return product;
      }, { allowStaleOnError: true });
      return result.data;
    } catch {
      return null;
    }
  },

  async getProductVariations(id: number): Promise<import('../types').ProductVariation[]> {
    if (isMockMode()) return [];
    if (!isStoreConfigured()) return [];
    const key = buildCatalogCacheKey('product-variations', { id, per_page: 100 });
    try {
      const result = await getOrFetchCached<import('../types').ProductVariation[]>(key, CATALOG_CACHE_TTL.productVariationsMs, async () => {
        const { data } = await storeApi.get(`/products/${id}/variations`, { params: { per_page: 100 } });
        const list = Array.isArray(data) ? data : [];
        return list.map((v: any) => {
          const vIsStore = !!v?.prices;
          const vMinor = vIsStore ? Math.pow(10, Number(v?.prices?.currency_minor_unit ?? 2)) : 1;
          const pick = (...vals: any[]) => vals.find((x) => x !== '' && x !== undefined && x !== null);
          const vPriceRaw = vIsStore
            ? (pick(v?.prices?.price, v?.prices?.sale_price, v?.prices?.regular_price) ?? 0)
            : (pick(v?.price, v?.sale_price, v?.regular_price) ?? 0);
          const vRegularRaw = vIsStore ? (pick(v?.prices?.regular_price) ?? 0) : (pick(v?.regular_price) ?? 0);
          const vSaleRaw = vIsStore ? (pick(v?.prices?.sale_price) ?? 0) : (pick(v?.sale_price) ?? 0);
          const attrs = Array.isArray(v?.attributes)
            ? v.attributes.map((a: any) => ({
                name: String(a?.name ?? a?.attribute ?? a?.id ?? '').trim(),
                value: String(a?.value ?? a?.option ?? '').trim(),
              })).filter((a: any) => a.name && a.value)
            : [];
          const toMoney = (val: any) => (val === '' || val === undefined || val === null ? undefined : Number(val) / vMinor);
          const regularPrice = toMoney(vRegularRaw);
          const salePrice = toMoney(vSaleRaw);
          let price = toMoney(vPriceRaw);
          if (!(typeof price === 'number' && Number.isFinite(price) && price > 0)) {
            price = (typeof salePrice === 'number' && salePrice > 0 ? salePrice : (typeof regularPrice === 'number' && regularPrice > 0 ? regularPrice : (typeof price === 'number' && Number.isFinite(price) ? price : 0)));
          }
          return {
            id: Number(v?.id),
            attributes: attrs,
            price: price ?? 0,
            regularPrice,
            salePrice,
            image: v?.image?.src || v?.images?.[0]?.src || undefined,
            images: Array.isArray(v?.images) ? v.images.map((i: any) => i?.src).filter(Boolean) : (v?.image?.src ? [v.image.src] : undefined),
            inStock: v?.is_in_stock !== undefined ? !!v.is_in_stock : (v?.stock_status ? v.stock_status === 'instock' || v.stock_status === 'onbackorder' : true),
            stockQuantity: typeof v?.stock_quantity === 'number' ? v.stock_quantity : (v?.stock_quantity === null ? null : undefined),
            sku: v?.sku ? String(v.sku) : undefined,
            isPurchasable: v?.is_purchasable !== undefined ? !!v.is_purchasable : undefined,
          };
        }).filter((v: any) => Number.isFinite(v.id) && v.id > 0);
      }, { allowStaleOnError: true });
      return result.data;
    } catch {
      return [];
    }
  },

  async getRelatedProducts(id: number, limit = 5): Promise<Product[]> {
    if (isMockMode()) return [];
    if (!isStoreConfigured()) return [];
    const key = buildCatalogCacheKey('related-products', { id, limit });
    try {
      const result = await getOrFetchCached<Product[]>(key, CATALOG_CACHE_TTL.productListMs, async () => {
        const { data } = await storeApi.get('/products', { params: { related: id, per_page: limit } });
        return (Array.isArray(data) ? data : []).map(wpProductToProduct);
      }, { allowStaleOnError: true });
      return result.data;
    } catch {
      return [];
    }
  },

  async getCategories(): Promise<import('../types').CategoryOption[]> {
    if (isMockMode()) return [];
    if (!isStoreConfigured()) return [];
    const key = buildCatalogCacheKey('categories', { per_page: 100 });
    try {
      const result = await getOrFetchCached<import('../types').CategoryOption[]>(key, CATALOG_CACHE_TTL.categoriesMs, async () => {
        const { data } = await storeApi.get('/products/categories', { params: { per_page: 100 } });
        return (Array.isArray(data) ? data : [])
          .map((c: any) => ({
            id: typeof c?.id === 'number' ? c.id : undefined,
            name: String(c?.name || '').trim(),
            slug: c?.slug ? String(c.slug) : undefined,
            image: c?.image?.src ? String(c.image.src) : (c?.image?.thumbnail ? String(c.image.thumbnail) : undefined),
            count: typeof c?.count === 'number' ? c.count : undefined,
          }))
          .filter((c: any) => Boolean(c.name));
      }, { allowStaleOnError: true });
      return result.data;
    } catch {
      return [];
    }
  },

  async getBrands(): Promise<string[]> {
    return [];
  },

  // ─── Orders ─────────────────────────────────────────────────────────
  mapWpOrder(o: any): any {
    const created = o?.date_created ? new Date(o.date_created) : null;
    const modified = o?.date_modified ? new Date(o.date_modified) : null;
    const status = mapStatus(String(o?.status || 'pending'));
    const total = Number.parseFloat(String(o?.total ?? '0'));
    const tax = Number.parseFloat(String(o?.total_tax ?? '0'));
    const shippingTotal = Number.parseFloat(String(o?.shipping_total ?? '0'));
    const currency = String(o?.currency || 'INR');
    const hasShipping = o?.shipping_total !== undefined && o?.shipping_total !== null && o?.shipping_total !== '';
    const hasTax = o?.total_tax !== undefined && o?.total_tax !== null && o?.total_tax !== '';
    const hasTotal = o?.total !== undefined && o?.total !== null && o?.total !== '';
    return {
      id: o?.number ? `#${o.number}` : String(o?.id ?? ''),
      orderId: o?.id,
      number: o?.number,
      date: created && !Number.isNaN(created.getTime())
        ? created.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
        : '',
      total: hasTotal && Number.isFinite(total) ? total : 0,
      shipping: hasShipping && Number.isFinite(shippingTotal) ? shippingTotal : undefined,
      tax: hasTax && Number.isFinite(tax) ? tax : undefined,
      currency,
      status,
      rawStatus: String(o?.status || ''),
      paymentUrl: o?.payment_url || '',
      paymentToken: o?.payment_token || '',
      paymentMethod: String(o?.payment_method || ''),
      paymentMethodTitle: String(o?.payment_method_title || ''),
      transactionId: String(o?.transaction_id || ''),
      datePaid: o?.date_paid ? String(o.date_paid) : '',
      items: Array.isArray(o?.line_items) ? o.line_items.map((li: any) => {
        const img = li?.image;
        const image =
          typeof img === 'string'
            ? img
            : (img && typeof img === 'object' ? (img.src || img.thumbnail || img.url || '') : '');
        return {
          id: li.product_id,
          name: li.name,
          image: image || '',
          qty: Number(li.quantity) || 0,
          variant: li.meta_data?.find((m: any) => m.key === 'Color')?.value || li.meta_data?.find((m: any) => m.key === 'Size')?.value || '',
          price: Number.parseFloat(String(li.price ?? '0')),
          lineTotal: li.total !== undefined ? Number.parseFloat(String(li.total)) : undefined,
        };
      }) : [],
      // No synthetic tracking timeline is fabricated from guessed facility events.
      activity: [],
      lastSeenPlace: '',
      lastSeenTime: modified && !Number.isNaN(modified.getTime()) ? modified.toLocaleString() : '',
    };
  },

  async getOrders(): Promise<any[]> {
    if (isMockMode()) return mockOrders;
    if (!isWpConfigured()) return [];
    const { data } = await headlessApi.get('/orders');
    const orders = Array.isArray(data) ? data : [];
    return orders.map((o: any) => this.mapWpOrder(o));
  },

  async getOrder(orderId: string): Promise<any> {
    if (isMockMode()) {
      return mockOrders.find((o) => o.id === orderId) || null;
    }
    if (!isWpConfigured()) return null;
    const id = orderId.replace('#', '');
    const { data } = await headlessApi.get(`/orders/${id}`);
    return this.mapWpOrder(data);
  },

  async createOrder(orderData: any): Promise<any> {
    if (isMockMode()) {
      return { id: `SP-${Math.floor(100000 + Math.random() * 900000)}`, ...orderData };
    }
    if (!isWpConfigured()) {
      throw new Error('Zyraluxe order API is not configured.');
    }

    const fullName = String(orderData.shippingAddress?.name || 'Guest User').trim().split(/\s+/);
    const address = orderData.shippingAddress || {};
    const billing = {
      first_name: fullName[0] || 'Guest',
      last_name: fullName.slice(1).join(' ') || 'User',
      email: String(orderData.email || 'guest@example.com'),
      phone: String(orderData.phone || ''),
      address_1: String(address.address || ''),
      city: String(address.city || ''),
      country: String(address.countryCode || address.country || 'IN'),
      state: String(address.state || ''),
      postcode: String(address.postcode || ''),
    };
    const { data } = await headlessApi.post('/orders', {
      billing,
      shipping: billing,
      payment_method: 'razorpay',
      payment_method_title: orderData.paymentMethod || 'Pending payment',
      storefront_url: window.location.origin,
      coupon_code: orderData.couponCode || orderData.coupon_code || '',
      items: orderData.items?.map((item: any) => ({
        product_id: item.product?.id ?? item.product_id ?? item.id,
        quantity: item.quantity ?? item.qty ?? 1,
        selectedColor: item.selectedColor,
        selectedSize: item.selectedSize,
        variation_id: item.variationId ?? item.variation_id,
        variationId: item.variationId ?? item.variation_id,
        selectedAttributes: item.selectedAttributes ?? item.variation ?? item.attributes,
        variation: item.selectedAttributes ?? item.variation ?? item.attributes,
        variationLabel: item.variationLabel,
        variationPrice: item.variationPrice,
      })) || [],
    });
    return {
      id: data.number ? `#${data.number}` : data.id,
      paymentOrderId: data.id,
      paymentToken: data.payment_token || '',
      paymentUrl: data.payment_url || '',
      guestOrderToken: data.guest_order_token || '',
      ...orderData,
    };
  },

  async validateCoupon(payload: { couponCode: string; items: any[]; email?: string }): Promise<any> {
    if (isMockMode()) return null;
    if (!isWpConfigured()) throw new Error('Zyraluxe coupon API is not configured.');
    const { data } = await headlessApi.post('/coupon/validate', {
      coupon_code: payload.couponCode,
      code: payload.couponCode,
      email: payload.email,
      items: (payload.items || []).map((item: any) => ({
        product_id: item.product?.id ?? item.product_id ?? item.id,
        quantity: item.quantity ?? item.qty ?? 1,
        selectedColor: item.selectedColor,
        selectedSize: item.selectedSize,
        variation_id: item.variationId ?? item.variation_id,
        variationId: item.variationId ?? item.variation_id,
        selectedAttributes: item.selectedAttributes ?? item.variation ?? item.attributes,
        variation: item.selectedAttributes ?? item.variation ?? item.attributes,
      })),
    });
    return data;
  },

  async createRazorpayOrder(orderId: number, paymentToken?: string): Promise<any> {
    const body: any = { order_id: orderId };
    if (paymentToken) body.payment_token = paymentToken;
    const { data } = await headlessApi.post('/payments/razorpay/order', body);
    return data;
  },

  async verifyRazorpayPayment(orderId: number, paymentToken: string | undefined, payment: any): Promise<any> {
    const body: any = {
      order_id: orderId,
      razorpay_order_id: payment.razorpay_order_id,
      razorpay_payment_id: payment.razorpay_payment_id,
      razorpay_signature: payment.razorpay_signature,
    };
    if (paymentToken) body.payment_token = paymentToken;
    const { data } = await headlessApi.post('/payments/razorpay/verify', body);
    return data;
  },

  // ─── Auth / Customer ────────────────────────────────────────────────
  async register(username: string, email: string, password: string): Promise<{ token: string; user: any } | null> {
    if (isMockMode()) {
      return { token: 'mock-token', user: { ...mockUser, name: username, email } };
    }
    if (!isWpConfigured()) {
      throw new Error('Zyraluxe authentication API is not configured.');
    }
    const { data } = await headlessApi.post('/auth/register', { username, email, password });
    setAuthToken(data.token || '');
    return data;
  },

  async login(username: string, password: string): Promise<{ token: string; user: any } | null> {
    if (isMockMode()) {
      return { token: 'mock-token', user: mockUser };
    }
    if (!isWpConfigured()) {
      throw new Error('Zyraluxe authentication API is not configured.');
    }
    const { data } = await headlessApi.post('/auth/login', { username, password });
    setAuthToken(data.token || '');
    return data;
  },

  async logout(): Promise<void> {
    if (isMockMode()) {
      clearAuthToken();
      return;
    }
    if (!isWpConfigured()) {
      clearAuthToken();
      return;
    }
    try {
      await headlessApi.post('/auth/logout');
    } finally {
      clearAuthToken();
    }
  },

  async updateProfile(name: string): Promise<{ token?: string; user: any } | null> {
    if (isMockMode()) {
      return { token: 'mock-token', user: { ...mockUser, name } };
    }
    if (!isWpConfigured()) {
      throw new Error('Zyraluxe authentication API is not configured.');
    }
    const { data } = await headlessApi.put('/customer/profile', { name });
    return data || null;
  },

  async forgotPassword(email: string): Promise<{ success: boolean; message: string }> {
    if (!isWpConfigured()) {
      throw new Error('WordPress API is not configured.');
    }
    const { data } = await headlessApi.post('/auth/forgot-password', { email });
    return {
      success: !!data?.success,
      message: data?.message || 'If the account exists, a password reset email has been sent.',
    };
  },

  async resetPassword(key: string, login: string, password: string, confirmPassword: string): Promise<{ success: boolean; message: string }> {
    if (!isWpConfigured()) {
      throw new Error('WordPress API is not configured.');
    }
    const { data } = await headlessApi.post('/auth/reset-password', {
      key,
      login,
      password,
      confirm_password: confirmPassword,
    });
    return {
      success: !!data?.success,
      message: data?.message || 'Password has been reset successfully. You can now sign in.',
    };
  },

  async changePassword(currentPassword: string, newPassword: string, confirmPassword: string): Promise<{ token?: string; user: any } | null> {
    if (isMockMode()) {
      return { token: 'mock-token', user: mockUser };
    }
    if (!isWpConfigured()) {
      throw new Error('Zyraluxe authentication API is not configured.');
    }
    const { data } = await headlessApi.post('/customer/password', {
      current_password: currentPassword,
      new_password: newPassword,
      confirm_password: confirmPassword,
    });
    return data || null;
  },

  async getCurrentUser(): Promise<any> {
    if (isMockMode()) {
      return mockUser;
    }
    if (!isWpConfigured()) {
      throw new Error('Zyraluxe authentication API is not configured.');
    }
    const { data } = await headlessApi.get('/auth/me');
    return data.user;
  },

  async getGuestOrder(orderId: string, accessToken: string): Promise<any> {
    if (isMockMode()) return null;
    if (!isWpConfigured()) return null;
    const id = Number(String(orderId).replace(/[^0-9]/g, ''));
    if (!Number.isFinite(id) || id <= 0 || !accessToken) return null;
    const { data } = await headlessApi.post('/orders/guest', {
      order_id: id,
      access_token: accessToken,
    });
    return this.mapWpOrder(data);
  },

  async lookupGuestOrder(orderId: string, billingEmail: string): Promise<any> {
    if (isMockMode()) return null;
    if (!isWpConfigured()) return null;
    const id = Number(String(orderId).replace(/[^0-9]/g, ''));
    const email = String(billingEmail || '').trim();
    if (!Number.isFinite(id) || id <= 0 || !email) return null;
    const { data } = await headlessApi.post('/orders/lookup', {
      order_id: id,
      billing_email: email,
    });
    return this.mapWpOrder(data);
  },

  // ─── Customer Data ──────────────────────────────────────────────────

  async getAddresses(): Promise<any[]> {
    if (isMockMode()) {
      return normalizeAddressList(mockAddresses);
    }
    if (!isWpConfigured()) {
      return [];
    }
    try {
      const { data } = await headlessApi.get('/customer/addresses');
      const list = Array.isArray(data?.addresses) ? data.addresses : [];
      if (list.length > 0) return list.map((entry: any, index: number) => normalizeAddressEntry(entry, index));
    } catch {
      // fall back to legacy single-address endpoint
    }

    try {
      const { data } = await headlessApi.get('/customer/address');
      const customer = data.billing || {};
      const shipping = data.shipping || {};
      if (shipping?.address_1) {
        return [normalizeAddressEntry({ ...shipping, phone: shipping.phone || customer.phone || '', email: shipping.email || customer.email || '', is_default_shipping: true, is_default_billing: true, label: 'Home' }, 0)];
      }
      return [];
    } catch {
      return [];
    }
  },

  async createAddress(payload: any): Promise<any[]> {
    if (isMockMode()) return normalizeAddressList(mockAddresses);
    const { data } = await headlessApi.post('/customer/addresses', payload);
    return normalizeAddressList(data);
  },

  async updateAddress(id: string | number, payload: any): Promise<any[]> {
    if (isMockMode()) return normalizeAddressList(mockAddresses);
    const { data } = await headlessApi.put(`/customer/addresses/${encodeURIComponent(String(id))}`, payload);
    return normalizeAddressList(data);
  },

  async deleteAddress(id: string | number, replacementId?: string | number): Promise<any[]> {
    if (isMockMode()) return normalizeAddressList(mockAddresses);
    const config = replacementId ? { data: { replacement_id: String(replacementId) } } : undefined;
    const { data } = await headlessApi.delete(`/customer/addresses/${encodeURIComponent(String(id))}`, config);
    return normalizeAddressList(data);
  },

  async setDefaultAddress(id: string | number, type: 'billing' | 'shipping' | 'both' = 'shipping'): Promise<any[]> {
    if (isMockMode()) return normalizeAddressList(mockAddresses);
    const { data } = await headlessApi.post(`/customer/addresses/${encodeURIComponent(String(id))}/default`, { type });
    return normalizeAddressList(data);
  },

  async getPayments(): Promise<any[]> {
    if (isMockMode()) {
      return mockPayments;
    }
    if (!isWpConfigured()) {
      return [];
    }
    return [];
  },

  async getWishlist(): Promise<any[]> {
    if (isMockMode()) {
      return mockWishlist;
    }
    if (!isWpConfigured()) {
      return [];
    }
    return [];
  },
};

