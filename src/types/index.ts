// ─── Product ─────────────────────────────────────────────────────────────────
export interface ProductVariationAttribute {
  name: string;
  value: string;
}

export interface ProductVariation {
  id: number;
  attributes: ProductVariationAttribute[];
  price: number;
  regularPrice?: number;
  salePrice?: number;
  image?: string;
  images?: string[];
  inStock: boolean;
  stockQuantity?: number | null;
  sku?: string;
  isPurchasable?: boolean;
}

export interface ProductAttributeOption {
  value: string;
  label: string;
}

export interface ProductSelectableAttribute {
  id?: number;
  name: string;
  label: string;
  taxonomy?: string;
  options: ProductAttributeOption[];
}

export interface Product {
  id: number;
  name: string;
  price: number;
  originalPrice?: number;
  image: string;
  images?: string[];
  rating: number;
  reviewCount: number;
  badge?: string;
  badgeType?: 'sale' | 'new' | 'trending' | 'hot' | 'limited' | 'top-rated' | 'best-seller' | 'pre-order';
  category: string;
  attributes?: { label: string; options: string[] }[];
  variationAttributes?: ProductSelectableAttribute[];
  variations?: ProductVariation[];
  type?: 'simple' | 'variable' | 'grouped' | 'external' | string;
  categoryId?: number;
  categoryIds?: number[];
  brand?: string;
  description?: string;
  highlights?: string[];
  specs?: { label: string; value: string }[];
  inStock?: boolean;
  stockQuantity?: number | null;
  isPreOrder?: boolean;
  colors?: string[];
  sizes?: string[];
  sku?: string;
  currencyCode?: string;
  currencyMinorUnit?: number;
}

// ─── Cart ─────────────────────────────────────────────────────────────────────
export interface CartItem {
  product: Product;
  quantity: number;
  selectedColor?: string;
  selectedSize?: string;
  variationId?: number;
  selectedAttributes?: Record<string, string>;
  variationLabel?: string;
  variationPrice?: number;
  variationImage?: string;
  variationSku?: string;
  maxQuantity?: number | null;
}

// ─── Wishlist ─────────────────────────────────────────────────────────────────
export type WishlistItem = Product;

// ─── Filters ──────────────────────────────────────────────────────────────────
export interface CategoryOption {
  id?: number;
  name: string;
  slug?: string;
  image?: string;
  count?: number;
}

export interface ShopFilters {
  category: string;
  brands: string[];
  minPrice: number;
  maxPrice: number;
  minRating: number;
  sortBy: 'relevance' | 'price-asc' | 'price-desc' | 'newest' | 'popular' | 'rating';
}

// ─── Order ─────────────────────────────────────────────────────────────────────
export interface Order {
  id: string;
  date: string;
  status: 'Payment Pending' | 'Processing' | 'On Hold' | 'Completed' | 'Failed' | 'Cancelled' | 'Refunded' | 'Unknown' | 'processing' | 'shipped' | 'delivered' | 'cancelled';
  total: number;
  items: CartItem[];
}

// ─── User ─────────────────────────────────────────────────────────────────────
export interface User {
  id?: number;
  name: string;
  email: string;
  avatar?: string;
}
