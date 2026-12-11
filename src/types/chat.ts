
export type ChatRole = "user" | "assistant";

export interface ConversationTurn {
  role: ChatRole;
  content: string;
}

export interface CatalogProduct {
  woo_product_id: number;
  name: string;
  slug: string;
  product_type: string;
  sku: string | null;

  price: number | null;
  regular_price: number | null;
  sale_price: number | null;

  stock_status: string | null;
  stock_quantity: number | null;

  description: string;
  short_description: string;

  categories: string[];
  images: string[];
  permalink: string | null;

  variations: Array<{
    woo_variation_id: number;
    woo_product_id: number;
    sku: string | null;
    price: number | null;
    regular_price: number | null;
    sale_price: number | null;
    stock_status: string | null;
    stock_quantity: number | null;
    attributes: unknown;
    image: unknown;
  }>;

  price_min: number | null;
  price_max: number | null;
  display_price: number | null;
  has_available_variations: boolean;
}

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  products?: CatalogProduct[];
}

export interface ChatRequest {
  message: string;
  history: ConversationTurn[];
}

export interface ChatResponse {
  success: boolean;
  question: string;
  answer: string;
  products: CatalogProduct[];
  product_count: number;
  resolved_query?: string | null;
}
