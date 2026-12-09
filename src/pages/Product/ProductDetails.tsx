import { useState, useEffect, useRef, useMemo } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { api } from '../../services/api';
import ProductCard from '../../components/product/ProductCard';
import { useCart } from '../../context/CartContext';
import { useWishlist } from '../../context/WishlistContext';
import { formatProductPrice } from '../../utils/currency';
import Swiper from 'swiper/bundle';

/* Colour resolution: prefer explicit color values, then known names, then safe fallback. */
const COLOR_HEX: Record<string, string> = {
  black: '#111111', white: '#f5f5f5', red: '#d83a3a', blue: '#2f6fed', green: '#2fa76a', yellow: '#f2c94c',
  orange: '#f2994a', pink: '#e89ab5', purple: '#7b5bd6', violet: '#7b5bd6', brown: '#7a4a2f', beige: '#d8c3a5',
  grey: '#9aa0a6', gray: '#9aa0a6', silver: '#c9ccd1', gold: '#d4af37', navy: '#1b2a4a', maroon: '#7a1f2b',
  teal: '#2a9d8f', turquoise: '#40c4c4', cyan: '#44bcd8', magenta: '#c44dbb', olive: '#7d8b3a', cream: '#efe6d5',
  'off white': '#f3efe8', 'off-white': '#f3efe8', ivory: '#f6f0df', charcoal: '#3a3a3a', 'space gray': '#6b6f76',
  'space grey': '#6b6f76', midnight: '#1a1a2e', 'midnight black': '#121318', 'pearl white': '#f0eee9',
  'rose gold': '#d9a89a', 'storm blue': '#5b6578', 'light blue': '#8ecae6', 'dark blue': '#1f3f73',
  'light green': '#9ad59a', 'dark green': '#245c3a', 'sky blue': '#87ceeb', 'baby pink': '#f4bfd0',
  'hot pink': '#e85ca0', wine: '#6d1f35', burgundy: '#6d1f35', peach: '#f2b8a0', lavender: '#c7b8ea',
  mint: '#bfead6', aqua: '#7fdde3', copper: '#b87333', bronze: '#a97142', multicolor: '#999999', multi: '#999999',
};
const normalizeColorKey = (value: string) => String(value || '').trim().toLowerCase().replace(/[_\s]+/g, ' ').replace(/\s*-\s*/g, '-');
const isCssColor = (value: string) => /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value) || /^(rgb|hsl)a?\(/i.test(value);
const splitMultiColor = (value: string) => String(value || '').split(/\s*(?:\/|&|\+|\band\b|\bwith\b)\s*/i).map((p) => p.trim()).filter(Boolean);
const resolveSwatchBackground = (raw: string): string => {
  const value = String(raw || '').trim();
  if (!value) return 'linear-gradient(135deg, #d1d5db 0%, #7b8088 100%)';
  if (isCssColor(value)) return value;
  const parts = splitMultiColor(value);
  if (parts.length > 1) {
    const colors = parts.map((p) => {
      const key = normalizeColorKey(p);
      if (isCssColor(p)) return p;
      return COLOR_HEX[key] || COLOR_HEX[key.replace(/-/g, ' ')] || '';
    }).filter(Boolean);
    if (colors.length >= 2) return `linear-gradient(135deg, ${colors[0]} 0%, ${colors[0]} 50%, ${colors[1]} 50%, ${colors[1]} 100%)`;
  }
  const key = normalizeColorKey(value);
  return COLOR_HEX[key] || COLOR_HEX[key.replace(/-/g, ' ')] || 'linear-gradient(135deg, #d1d5db 0%, #7b8088 100%)';
};
const getSwatchColor = (color: string) => resolveSwatchBackground(color);



interface DetailPanelData {
  highlights: string[];
  specs: { label: string; value: string }[];
}

function getProductDetails(product: any): DetailPanelData {
  if (product.highlights && product.highlights.length && product.specs && product.specs.length) {
    return { highlights: product.highlights, specs: product.specs };
  }

  if (product.attributes && product.attributes.length) {
    return {
      highlights: product.highlights && product.highlights.length ? product.highlights : [],
      specs: product.attributes.map((attr: any) => ({
        label: attr.label ?? attr.name,
        value: Array.isArray(attr.options) ? attr.options.join(', ') : String(attr.options || ''),
      })),
    };
  }

  // Fallbacks based on category/name
  switch (product.category) {
    case 'Electronics':
      if (product.name.toLowerCase().includes('laptop')) {
        return {
          highlights: [
            'Supercharged by next-gen processing power',
            'Stunning high-resolution display with narrow bezels',
            'Ultra-quiet thermal system for peak efficiency',
            'All-day battery life with fast-charging support'
          ],
          specs: [
            { label: 'Processor', value: '8-Core CPU / 10-Core GPU' },
            { label: 'Memory', value: '16GB Unified RAM' },
            { label: 'Storage', value: '512GB NVMe SSD' },
            { label: 'Battery', value: 'Up to 18 hours' }
          ]
        };
      }
      if (product.name.toLowerCase().includes('tablet')) {
        return {
          highlights: [
            'Ultra-thin and lightweight aluminum chassis',
            'Vibrant edge-to-edge OLED display',
            'Supports active stylus and magnetic keyboard',
            'Powerful processor for seamless multitasking'
          ],
          specs: [
            { label: 'Display', value: '12.9" OLED 120Hz' },
            { label: 'Storage', value: '256GB High-Speed' },
            { label: 'Camera', value: '12MP Wide / 10MP Ultra-Wide' },
            { label: 'Battery', value: 'Up to 10 hours' }
          ]
        };
      }
      if (product.name.toLowerCase().includes('drone')) {
        return {
          highlights: [
            'Stunning 4K HDR camera with 3-axis gimbal stability',
            'Omnidirectional obstacle sensing for safety',
            'Extended flight range with HD video transmission',
            'Compact, folding design for easy portability'
          ],
          specs: [
            { label: 'Resolution', value: '4K HDR at 60fps' },
            { label: 'Flight Time', value: 'Up to 34 minutes' },
            { label: 'Range', value: '12 km Transmission' },
            { label: 'Weight', value: '249g Ultra-light' }
          ]
        };
      }
      return {
        highlights: [
          'Engineered for premium performance and durability',
          'Sleek modern design that complements any space',
          'Smart features with easy plug-and-play setup',
          'Energy-efficient operation with robust reliability'
        ],
        specs: [
          { label: 'Compatibility', value: 'Universal Sync' },
          { label: 'Power Input', value: 'USB-C / DC Charging' },
          { label: 'Material', value: 'Premium Grade Polycarbonate' },
          { label: 'Warranty', value: '2-Year Limited' }
        ]
      };
    case 'Gaming':
      return {
        highlights: [
          'Ultra-high refresh rate support for competitive play',
          'Advanced cooling technology for marathon sessions',
          'Customizable RGB lighting and programmable controls',
          'Zero-latency connection for split-second decisions'
        ],
        specs: [
          { label: 'Latency', value: 'Less than 1ms' },
          { label: 'Connectivity', value: 'Ultra-Fast Wireless / USB' },
          { label: 'Ergonomics', value: 'Pro-Grip Design' },
          { label: 'Compatibility', value: 'PC, Mac, and Consoles' }
        ]
      };
    case 'Audio':
      return {
        highlights: [
          'Adaptive ANC with transparent listening mode',
          'Up to 38 hours of battery life with quick charge',
          'Low-latency Bluetooth 5.3 for calls, games, and music',
          'Fold-flat design with soft-touch travel case'
        ],
        specs: [
          { label: 'Driver', value: '40mm Graphene' },
          { label: 'Battery', value: '38 hours' },
          { label: 'Weight', value: '254g' },
          { label: 'Connectivity', value: 'Bluetooth 5.3, USB-C' }
        ]
      };
    case 'Wearables':
      return {
        highlights: [
          'Continuous health tracking (heart rate, SpO2, sleep)',
          'Bright, always-on display with custom watch faces',
          'Waterproof design suitable for swimming and tracking',
          'Smart notifications and wireless sync capabilities'
        ],
        specs: [
          { label: 'Display', value: 'Always-On AMOLED' },
          { label: 'Waterproof', value: '5ATM (up to 50m)' },
          { label: 'Battery Life', value: 'Up to 7 days' },
          { label: 'Sensors', value: 'ECG, SpO2, Accelerometer' }
        ]
      };
    default:
      return {
        highlights: [
          'Premium materials chosen for style and durability',
          'Designed to enhance your day-to-day lifestyle',
          'Eco-friendly manufacturing processes and packaging',
          'Satisfaction guaranteed with hassle-free returns'
        ],
        specs: [
          { label: 'Material', value: 'Eco-Friendly & Sustainable' },
          { label: 'Dimensions', value: 'Standard Fit' },
          { label: 'Care', value: 'Easy Clean' },
          { label: 'Origin', value: 'Imported Premium' }
        ]
      };
  }
}

export default function ProductDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { addToCart } = useCart();
  const { toggleWishlist, isInWishlist } = useWishlist();

  const [product, setProduct] = useState<any>(null);
  const [loadingProduct, setLoadingProduct] = useState(true);
  const [relatedProducts, setRelatedProducts] = useState<any[]>([]);
  const imagesBase = useMemo(() => {
    if (!product) return [];
    return product.images?.length ? product.images : [product.image];
  }, [product]);

  const [selectedColor, setSelectedColor] = useState<string | undefined>(undefined);
  const [quantity, setQuantity] = useState(1);
  const [addedToCart, setAddedToCart] = useState(false);
  const [selectedAttributes, setSelectedAttributes] = useState<Record<string, string>>({});
  const [variationError, setVariationError] = useState('');
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [zoomStyle, setZoomStyle] = useState<{ origin: string; scale: number }>({ origin: 'center center', scale: 1 });

  useEffect(() => {
    const productId = Number(id);
    if (!productId) { setLoadingProduct(false); return; }
    api.getProduct(productId).then((p) => {
      setProduct(p);
      if (p?.colors?.[0]) setSelectedColor(p.colors[0]);
      setLoadingProduct(false);
    }).catch(() => setLoadingProduct(false));
  }, [id]);

  useEffect(() => {
    if (product) {
      api.getRelatedProducts(product.id, 5).then(setRelatedProducts).catch(() => {});
    }
  }, [product]);

  /* Swiper refs */
  const galleryRef = useRef<HTMLDivElement>(null);
  const thumbsRef = useRef<HTMLDivElement>(null);
  const relatedRef = useRef<HTMLDivElement>(null);
  
  const gallerySwiper = useRef<Swiper | null>(null);
  const thumbsSwiper = useRef<Swiper | null>(null);
  const relatedSwiper = useRef<Swiper | null>(null);


  // Sync selected color and quantity when product changes
  useEffect(() => {
    if (product) {
      setSelectedColor(product.colors?.[0]);
      setQuantity(1);
      setSelectedAttributes({});
      setVariationError('');
    }
  }, [product]);

  const isVariable = product?.type === 'variable';
  const variationAttributes = useMemo(() => {
    if (!product || !isVariable) return [];
    if (Array.isArray(product.variationAttributes) && product.variationAttributes.length > 0) return product.variationAttributes;
    // Fallback: derive from variations
    const map = new Map<string, { id?: number; name: string; label: string; taxonomy?: string; options: { value: string; label: string }[] }>();
    (product.variations || []).forEach((v: any) => {
      (v.attributes || []).forEach((a: any) => {
        const name = String(a.name || '').trim();
        if (!name) return;
        const key = name.toLowerCase();
        if (!map.has(key)) map.set(key, { name, label: name.replace(/^pa_/, '').replace(/[_-]+/g, ' ').replace(/\b\w/g, (m: string) => m.toUpperCase()), options: [] });
        const entry = map.get(key)!;
        const value = String(a.value || '').trim();
        if (value && !entry.options.some((o) => o.value.toLowerCase() === value.toLowerCase() || o.label.toLowerCase() === value.toLowerCase())) {
          entry.options.push({ value, label: value });
        }
      });
    });
    return Array.from(map.values());
  }, [product, isVariable]);

  const normalizeAttrName = (name: string) => String(name || '').toLowerCase().replace(/^attribute_/, '').replace(/^pa_/, '').replace(/[^a-z0-9]+/g, '');
  const normalizeAttrValue = (value: string) => String(value || '').trim().toLowerCase();

  const selectedVariation = useMemo(() => {
    if (!isVariable || !variationAttributes.length) return null;
    const allSelected = variationAttributes.every((attr: any) => !!selectedAttributes[attr.name]);
    if (!allSelected) return null;
    const variations = product?.variations || [];
    if (!variations.length) return null;
    const matches = (v: any, attrs: Record<string, string>) => {
      const vAttrs = Array.isArray(v.attributes) ? v.attributes : [];
      return variationAttributes.every((attr: any) => {
        const selected = attrs[attr.name] ?? attrs[attr.label];
        if (!selected) return false;
        const match = vAttrs.find((va: any) => {
          const vaName = normalizeAttrName(va.name);
          const attrName = normalizeAttrName(attr.name);
          const attrLabel = normalizeAttrName(attr.label);
          return vaName === attrName || vaName === attrLabel || vaName.endsWith(attrName) || attrName.endsWith(vaName);
        });
        if (!match) return false;
        return normalizeAttrValue(match.value) === normalizeAttrValue(selected);
      });
    };
    return variations.find((v: any) => matches(v, selectedAttributes)) || null;
  }, [isVariable, variationAttributes, selectedAttributes, product?.variations]);

  const previewVariation = useMemo(() => {
    if (!isVariable) return null;
    const variations = product?.variations || [];
    if (!variations.length) return null;
    if (selectedVariation) return selectedVariation;
    const selectedEntries = Object.entries(selectedAttributes).filter(([, v]) => !!v);
    if (selectedEntries.length === 0) return null;
    const matchesPartial = (v: any) => {
      const vAttrs = Array.isArray(v.attributes) ? v.attributes : [];
      return variationAttributes.every((attr: any) => {
        const selected = selectedAttributes[attr.name] ?? selectedAttributes[attr.label];
        if (!selected) return true;
        const match = vAttrs.find((va: any) => {
          const vaName = normalizeAttrName(va.name);
          const attrName = normalizeAttrName(attr.name);
          const attrLabel = normalizeAttrName(attr.label);
          return vaName === attrName || vaName === attrLabel || vaName.endsWith(attrName) || attrName.endsWith(vaName);
        });
        if (!match) return false;
        return normalizeAttrValue(match.value) === normalizeAttrValue(selected);
      });
    };
    return variations.find((v: any) => matchesPartial(v)) || null;
  }, [isVariable, selectedVariation, selectedAttributes, product?.variations, variationAttributes]);

  const allVariationAttributesSelected = isVariable ? (variationAttributes.length > 0 && variationAttributes.every((attr: any) => !!selectedAttributes[attr.name])) : true;

  const isOptionAvailable = (attrName: string, optionValue: string) => {
    if (!isVariable) return true;
    const variations = product?.variations || [];
    if (!variations.length) return true; // unknown; don't block
    const probe = { ...selectedAttributes, [attrName]: optionValue };
    return variations.some((v: any) => {
      const vAttrs = Array.isArray(v.attributes) ? v.attributes : [];
      const matchesSelected = Object.entries(probe).every(([name, value]) => {
        if (!value) return true;
        const match = vAttrs.find((va: any) => {
          const vaName = normalizeAttrName(va.name);
          const n = normalizeAttrName(name);
          return vaName === n || vaName.endsWith(n) || n.endsWith(vaName) || normalizeAttrName(variationAttributes.find((a: any) => a.name === name)?.label || '') === vaName;
        });
        if (!match) return false;
        return normalizeAttrValue(match.value) === normalizeAttrValue(value);
      });
      return matchesSelected && v.inStock !== false && v.isPurchasable !== false;
    });
  };

  const effectivePrice = selectedVariation?.price || product?.price || 0;
  const effectiveOriginalPrice = selectedVariation?.regularPrice && selectedVariation.salePrice && selectedVariation.regularPrice > selectedVariation.salePrice
    ? selectedVariation.regularPrice
    : (selectedVariation ? undefined : product?.originalPrice);
  const effectiveInStock = isVariable
    ? (selectedVariation ? (selectedVariation.inStock && selectedVariation.isPurchasable !== false) : false)
    : (product?.inStock ?? true);
  const effectiveStockQty = selectedVariation?.stockQuantity ?? product?.stockQuantity;
  const effectiveSku = selectedVariation?.sku || product?.sku;
  const maxQty = typeof effectiveStockQty === 'number' && effectiveStockQty > 0 ? effectiveStockQty : 99;
  useEffect(() => {
    if (quantity > maxQty) setQuantity(maxQty);
  }, [maxQty, quantity]);
  const images = useMemo(() => {
    const base = imagesBase.length ? imagesBase : (product?.image ? [product.image] : []);
    const vImg = previewVariation?.image || selectedVariation?.image;
    if (!vImg) return base;
    if (base.includes(vImg)) return [vImg, ...base.filter((img: string) => img !== vImg)];
    return [vImg, ...base];
  }, [imagesBase, product?.image, previewVariation?.image, selectedVariation?.image]);

  const openLightbox = (index = 0) => { setLightboxIndex(index); setLightboxOpen(true); };
  const closeLightbox = () => setLightboxOpen(false);
  const stepLightbox = (dir: 1 | -1) => setLightboxIndex((i) => {
    const len = images.length || 1;
    return (i + dir + len) % len;
  });

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxOpen(false);
      if (e.key === 'ArrowRight') setLightboxIndex((i) => (i + 1 + images.length) % images.length);
      if (e.key === 'ArrowLeft') setLightboxIndex((i) => (i - 1 + images.length) % images.length);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxOpen, images.length]);

  const handleZoomMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setZoomStyle({ origin: `${x}% ${y}%`, scale: 1.8 });
  };
  const handleZoomLeave = () => setZoomStyle({ origin: 'center center', scale: 1 });

  // Gallery Swiper Initialization — mirrors script.js exactly
  useEffect(() => {
    // Destroy any previous instances first
    gallerySwiper.current?.destroy(true, true);
    thumbsSwiper.current?.destroy(true, true);
    gallerySwiper.current = null;
    thumbsSwiper.current = null;

    if (!product || images.length < 2) return;

    const timer = setTimeout(() => {
      if (!thumbsRef.current || !galleryRef.current) return;

      // 1. Thumbs swiper first — exactly like script.js productThumbsSwiper
      const productThumbsSwiper = new Swiper(thumbsRef.current, {
        spaceBetween: 12,
        slidesPerView: 4,
        watchSlidesProgress: true,
        breakpoints: {
          0: { slidesPerView: 3.2 },
          576: { slidesPerView: 4 },
        },
      });
      thumbsSwiper.current = productThumbsSwiper;

      // 2. Main gallery swiper — exactly like script.js
      const mainGallery = new Swiper(galleryRef.current, {
        spaceBetween: 16,
        loop: true,
        observer: true,
        observeParents: true,
        resizeObserver: true,
        navigation: {
          nextEl: '.product-gallery-swiper .swiper-button-next',
          prevEl: '.product-gallery-swiper .swiper-button-prev',
        },
        thumbs: {
          swiper: productThumbsSwiper,
        },
      });
      gallerySwiper.current = mainGallery;
    }, 100);

    return () => {
      clearTimeout(timer);
      gallerySwiper.current?.destroy(true, true);
      thumbsSwiper.current?.destroy(true, true);
      gallerySwiper.current = null;
      thumbsSwiper.current = null;
    };
  }, [images, product]);

  // Related Products Swiper Initialization — mirrors script.js
  useEffect(() => {
    relatedSwiper.current?.destroy(true, true);
    relatedSwiper.current = null;

    if (!relatedRef.current) return;

    const timer = setTimeout(() => {
      const sw = new Swiper(relatedRef.current!, {
        spaceBetween: 0,
        navigation: {
          nextEl: '.product-related-swiper .swiper-button-next',
          prevEl: '.product-related-swiper .swiper-button-prev',
        },
        breakpoints: {
          0: { slidesPerView: 1.5 },
          576: { slidesPerView: 2 },
          768: { slidesPerView: 3 },
          1024: { slidesPerView: 4.1 },
        },
      });
      relatedSwiper.current = sw;
    }, 100);

    return () => {
      clearTimeout(timer);
      relatedSwiper.current?.destroy(true, true);
      relatedSwiper.current = null;
    };
  }, [product, id, relatedProducts.length]);

  if (loadingProduct) {
    return (
      <div className="container">
        <div className="empty-state empty-state-spacious">
          <i className="bi bi-box-seam" />
          <h3>Loading...</h3>
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="container">
        <div className="empty-state empty-state-spacious">
          <i className="bi bi-box-seam" />
          <h3>Product Not Found</h3>
          <p>The product you're looking for doesn't exist or has been removed.</p>
          <Link to="/shop" className="apply-filters-btn apply-filters-link">
            Back to Shop
          </Link>
        </div>
      </div>
    );
  }

  const inWishlist = isInWishlist(product.id);
  const discount = effectiveOriginalPrice
    ? Math.round(((effectiveOriginalPrice - effectivePrice) / effectiveOriginalPrice) * 100)
    : 0;

  const buildVariationLabel = () => {
    if (!isVariable) return undefined;
    const entries = variationAttributes.map((attr: any) => {
      const val = selectedAttributes[attr.name];
      return val ? `${attr.label}: ${val}` : null;
    }).filter(Boolean) as string[];
    return entries.length ? entries.join(', ') : undefined;
  };

  const getVariationPayload = () => {
    if (!isVariable) return undefined;
    if (!allVariationAttributesSelected) {
      setVariationError('Please select all product options before continuing.');
      return null;
    }
    if (!selectedVariation) {
      setVariationError('The selected option combination is unavailable. Please choose a different combination.');
      return null;
    }
    if (!selectedVariation.inStock || selectedVariation.isPurchasable === false) {
      setVariationError('This selected option is currently out of stock.');
      return null;
    }
    setVariationError('');
    return {
      variationId: selectedVariation.id,
      selectedAttributes,
      variationLabel: buildVariationLabel(),
      variationPrice: selectedVariation.price,
      variationImage: selectedVariation.image || product.image,
      variationSku: selectedVariation.sku,
      maxQuantity: typeof selectedVariation.stockQuantity === 'number' ? selectedVariation.stockQuantity : null,
      color: selectedAttributes['Color'] || selectedAttributes['color'] || selectedColor,
    };
  };

  const handleAddToCart = () => {
    if (isVariable) {
      const v = getVariationPayload();
      if (v === null || v === undefined) return;
      const resolvedPrice = (typeof v.variationPrice === 'number' && v.variationPrice > 0) ? v.variationPrice : (product.price || 0);
      addToCart({ ...product, price: resolvedPrice, image: v.variationImage || product.image, sku: v.variationSku || product.sku }, quantity, v.color, undefined, { ...v, variationPrice: resolvedPrice });
      setAddedToCart(true);
      setTimeout(() => setAddedToCart(false), 2500);
      return;
    }
    addToCart(product, quantity, selectedColor);
    setAddedToCart(true);
    setTimeout(() => setAddedToCart(false), 2500);
  };

  const handleBuyNow = () => {
    if (isVariable) {
      const v = getVariationPayload();
      if (v === null || v === undefined) return;
      const resolvedPrice = (typeof v.variationPrice === 'number' && v.variationPrice > 0) ? v.variationPrice : (product.price || 0);
      addToCart({ ...product, price: resolvedPrice, image: v.variationImage || product.image, sku: v.variationSku || product.sku }, quantity, v.color, undefined, { ...v, variationPrice: resolvedPrice });
      navigate('/checkout');
      return;
    }
    addToCart(product, quantity, selectedColor);
    navigate('/checkout');
  };

  /* Derive highlights & specs from product data */
  const { highlights, specs } = getProductDetails(product);

  return (
    <main className="container product-detail-page">
      {/* Breadcrumb */}
      <nav className="product-breadcrumb" aria-label="Breadcrumb">
        <Link to="/">Home</Link>
        <i className="bi bi-chevron-right" />
        <Link to={`/shop?category=${encodeURIComponent(product.category)}`}>{product.category}</Link>
        <i className="bi bi-chevron-right" />
        <span>{product.name}</span>
      </nav>

      {/* ── Main layout ───────────────────────────────────────── */}
      <section className="product-detail-layout">

        {/* Gallery */}
        <div className="product-gallery-wrap">
          {images.length > 1 ? (
            <>
              {/* Main swiper */}
              <div className="swiper product-gallery-swiper" ref={galleryRef}>
                <div className="swiper-wrapper">
                    {images.map((src: string, i: number) => (
                      <div key={i} className="swiper-slide">
                        <div
                          className="product-image-zoom-wrap"
                          onMouseMove={handleZoomMove}
                          onMouseLeave={handleZoomLeave}
                          onClick={() => openLightbox(i)}
                          role="button"
                          tabIndex={0}
                          aria-label={`Open image ${i + 1} in fullscreen viewer`}
                          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openLightbox(i); } }}
                        >
                          <img
                            src={src}
                            alt={`${product.name} view ${i + 1}`}
                            style={{ transform: `scale(${zoomStyle.scale})`, transformOrigin: zoomStyle.origin }}
                            loading={i === 0 ? 'eager' : 'lazy'}
                          />
                          <span className="product-zoom-hint" aria-hidden="true"><i className="bi bi-zoom-in"></i></span>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="swiper-button-prev" />
                  <div className="swiper-button-next" />
                </div>

                {/* Thumbnails swiper */}
                <div className="swiper product-thumbs-swiper" ref={thumbsRef}>
                  <div className="swiper-wrapper">
                    {images.map((src: string, i: number) => (
                    <div key={i} className="swiper-slide">
                      <img src={src} alt={`${product.name} thumbnail ${i + 1}`} loading="lazy" />
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : (
            /* Single image — no swiper needed */
            <div className="swiper product-gallery-swiper product-gallery-static">
              <div className="swiper-wrapper">
                <div className="swiper-slide">
                  <div
                    className="product-image-zoom-wrap"
                    onMouseMove={handleZoomMove}
                    onMouseLeave={handleZoomLeave}
                    onClick={() => openLightbox(0)}
                    role="button"
                    tabIndex={0}
                    aria-label="Open image in fullscreen viewer"
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openLightbox(0); } }}
                  >
                    <img src={images[0]} alt={product.name} style={{ transform: `scale(${zoomStyle.scale})`, transformOrigin: zoomStyle.origin }} loading="eager" />
                    <span className="product-zoom-hint" aria-hidden="true"><i className="bi bi-zoom-in"></i></span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ── Product info ───────────────────────────────────── */}
        <article className="product-detail-info">

          {/* Kicker / category label */}
          <span className="product-detail-kicker">
            {product.category}
          </span>

          <h1>{product.name}</h1>

          {/* Rating row */}
          <div className="product-rating-row">
            <div className="product-stars" aria-label={`Rated ${product.rating} out of 5 stars`}>
              {[1, 2, 3, 4, 5].map((i) => (
                <i
                  key={i}
                  className={
                    i <= Math.floor(product.rating)
                      ? 'bi bi-star-fill'
                      : i - 0.5 <= product.rating
                      ? 'bi bi-star-half'
                      : 'bi bi-star'
                  }
                />
              ))}
            </div>
            <a href="#reviews">{product.reviewCount.toLocaleString()} reviews</a>
          </div>

          {/* Summary */}
          {product.description && (
            <p className="product-detail-summary">{product.description}</p>
          )}

          {/* Price row */}
          <div className="product-price-row">
            <strong>{formatProductPrice(isVariable && !selectedVariation ? (product.price || 0) : effectivePrice, product)}</strong>
            {effectiveOriginalPrice ? (
              <span>{formatProductPrice(effectiveOriginalPrice, product)}</span>
            ) : null}
            {discount > 0 && <small>Save {discount}%</small>}
          </div>

          {isVariable && !selectedVariation && variationAttributes.length > 0 && (
            <p style={{ color: '#c0c7d2', fontSize: '1.25rem', marginTop: '-0.4rem' }}>Select options to see the final price and availability.</p>
          )}

          {/* Options */}
          <div className="product-options">

            {isVariable && variationAttributes.length > 0 ? (
              variationAttributes.map((attr: any) => {
                const selectedValue = selectedAttributes[attr.name] || '';
                const isColorLike = /color|colour/i.test(attr.label || attr.name);
                return (
                  <div className="product-option-group" key={attr.name || attr.label}>
                    <div className="product-option-head">
                      <span>{attr.label}</span>
                      <strong>{selectedValue || 'Select'}</strong>
                    </div>
                    {isColorLike ? (
                      <div className="color-swatches" aria-label={`Choose ${attr.label}`}>
                        {attr.options.map((opt: any) => {
                          const value = opt.value || opt.label;
                          const label = opt.label || opt.value;
                          const available = isOptionAvailable(attr.name, value);
                          const active = normalizeAttrValue(selectedValue) === normalizeAttrValue(value);
                          return (
                            <button
                              key={value}
                              type="button"
                              className={`color-swatch${active ? ' active' : ''}`}
                              style={{ '--swatch': getSwatchColor(label), opacity: available ? 1 : 0.35 } as React.CSSProperties}
                              data-color={label}
                              aria-label={available ? label : `${label} unavailable`}
                              aria-pressed={active}
                              title={available ? label : `${label} (Unavailable)`}
                              onClick={() => {
                                setSelectedAttributes((prev) => ({ ...prev, [attr.name]: value }));
                                setSelectedColor(label);
                                setVariationError('');
                              }}
                            />
                          );
                        })}
                      </div>
                    ) : (
                      <div className="color-swatches" aria-label={`Choose ${attr.label}`} style={{ flexWrap: 'wrap' }}>
                        {attr.options.map((opt: any) => {
                          const value = opt.value || opt.label;
                          const label = opt.label || opt.value;
                          const available = isOptionAvailable(attr.name, value);
                          const active = normalizeAttrValue(selectedValue) === normalizeAttrValue(value);
                          return (
                            <button
                              key={value}
                              type="button"
                              className={`btn ${active ? 'btn-primary' : 'btn-soft'}`}
                              style={{ minWidth: '4.4rem', padding: '0.7rem 1.2rem', opacity: available ? 1 : 0.45, borderStyle: available ? 'solid' : 'dashed' }}
                              aria-pressed={active}
                              aria-label={available ? label : `${label} unavailable`}
                              title={available ? label : `${label} (Unavailable)`}
                              onClick={() => {
                                setSelectedAttributes((prev) => ({ ...prev, [attr.name]: value }));
                                setVariationError('');
                              }}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            ) : (
              /* Color (simple product fallback) */
              product.colors && product.colors.length > 0 && (
                <div className="product-option-group">
                  <div className="product-option-head">
                    <span>Color</span>
                    <strong data-selected-color="">{selectedColor}</strong>
                  </div>
                  <div className="color-swatches" aria-label="Choose color">
                    {product.colors.map((color: string) => (
                      <button
                        key={color}
                        type="button"
                        className={`color-swatch${selectedColor === color ? ' active' : ''}`}
                        style={{ '--swatch': getSwatchColor(color) } as React.CSSProperties}
                        data-color={color}
                        aria-label={color}
                        aria-pressed={selectedColor === color}
                        onClick={() => setSelectedColor(color)}
                      />
                    ))}
                  </div>
                </div>
              )
            )}

            {variationError && <p style={{ color: '#ff9b9b', fontSize: '1.3rem', margin: 0 }}>{variationError}</p>}

            {/* Quantity */}
            <div className="product-option-group">
              <div className="product-option-head">
                <span>Quantity</span>
                <strong className={effectiveInStock ? 'stock-text in-stock' : 'stock-text out-of-stock'}>
                  {isVariable && !allVariationAttributesSelected
                    ? 'Select options'
                    : effectiveInStock
                      ? (typeof effectiveStockQty === 'number' ? `In stock (${effectiveStockQty})` : 'In stock')
                      : (product.isPreOrder ? 'Pre-order' : 'Out of stock')}
                </strong>
              </div>
              <div className="qty-stepper product-qty-stepper" data-qty-stepper="">
                <button
                  type="button"
                  data-qty-action="decrease"
                  aria-label="Decrease quantity"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                >
                  -
                </button>
                <span data-qty-value="">{quantity}</span>
                <button
                  type="button"
                  data-qty-action="increase"
                  aria-label="Increase quantity"
                  onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                >
                  +
                </button>
              </div>
              {effectiveSku ? <p style={{ color: '#98a2b3', fontSize: '1.2rem', marginTop: '0.8rem' }}>SKU: {effectiveSku}</p> : null}
            </div>

          </div>

          {/* Action buttons */}
          <div className="product-action-row">
            <button
              className={`add-to-cart-btn${product.isPreOrder ? ' pre-order' : ''}${(!effectiveInStock && !product.isPreOrder) || (isVariable && !allVariationAttributesSelected) ? ' disabled' : ''}`}
              onClick={handleAddToCart}
              disabled={(!effectiveInStock && !product.isPreOrder) || (isVariable && variationAttributes.length > 0 && !allVariationAttributesSelected)}
              type="button"
            >
              {addedToCart ? 'Added!' : product.isPreOrder ? 'Pre-Order' : (isVariable && !allVariationAttributesSelected ? 'Select Options' : 'Add to Cart')}
            </button>

            <button
              className="add-to-cart-btn"
              onClick={handleBuyNow}
              disabled={(!effectiveInStock && !product.isPreOrder) || (isVariable && variationAttributes.length > 0 && !allVariationAttributesSelected)}
              type="button"
            >
              Buy Now
            </button>

            <button
              className="product-wishlist-btn"
              type="button"
              aria-label={inWishlist ? 'Remove from wishlist' : 'Add to wishlist'}
              onClick={() => toggleWishlist(product)}
            >
              <i className={`bi ${inWishlist ? 'bi-heart-fill' : 'bi-heart'}`} />
            </button>
          </div>

        </article>
      </section>

      {/* ── Detail panels ─────────────────────────────────────── */}
      <section className="product-detail-panels">
        <article>
          <h2>Highlights</h2>
          <ul>
            {highlights.map((h, i) => <li key={i}>{h}</li>)}
          </ul>
        </article>
        <article>
          <h2>Specifications</h2>
          <div className="product-spec-list">
            {specs.map((s) => (
              <div key={s.label}>
                <span>{s.label}</span>
                <strong>{s.value}</strong>
              </div>
            ))}
          </div>
        </article>
      </section>

      {/* ── Related Products ──────────────────────────────────── */}
      {relatedProducts.length > 0 && (
        <section className="content-section pb-50" id="reviews">
          <div className="section-head">
            <div>
              <h2>You May Also Like</h2>
              <p>Pair it with these customer favorites</p>
            </div>
            <Link to="/shop">View All</Link>
          </div>

          {relatedProducts.length === 1 ? (
            <div className="related-single-product">
              <ProductCard product={relatedProducts[0]} />
            </div>
          ) : (
            <div className="swiper product-related-swiper" ref={relatedRef}>
              <div className="swiper-wrapper">
                {relatedProducts.map((item) => (
                  <div key={item.id} className="swiper-slide">
                    <ProductCard product={item} />
                  </div>
                ))}
              </div>
              <div className="swiper-button-prev" />
              <div className="swiper-button-next" />
            </div>
          )}
        </section>
      )}

      {lightboxOpen && images.length > 0 && (
        <div className="product-lightbox" role="dialog" aria-modal="true" aria-label="Product image viewer" onClick={closeLightbox}>
          <div className="product-lightbox-inner" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="product-lightbox-close" aria-label="Close image viewer" onClick={closeLightbox}>
              <i className="bi bi-x-lg"></i>
            </button>
            {images.length > 1 && (
              <button type="button" className="product-lightbox-nav prev" aria-label="Previous image" onClick={() => stepLightbox(-1)}>
                <i className="bi bi-chevron-left"></i>
              </button>
            )}
            <figure className="product-lightbox-figure">
              <img src={images[Math.min(lightboxIndex, images.length - 1)]} alt={`${product.name} image ${Math.min(lightboxIndex, images.length - 1) + 1}`} />
            </figure>
            {images.length > 1 && (
              <button type="button" className="product-lightbox-nav next" aria-label="Next image" onClick={() => stepLightbox(1)}>
                <i className="bi bi-chevron-right"></i>
              </button>
            )}
            <div className="product-lightbox-counter">{Math.min(lightboxIndex, images.length - 1) + 1} / {images.length}</div>
          </div>
        </div>
      )}
    </main>
  );
}
