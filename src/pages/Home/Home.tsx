import { useEffect, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import Swiper from 'swiper';
import { Autoplay } from 'swiper/modules';
import { api } from '../../services/api';
import ProductCard from '../../components/product/ProductCard';
import Section from '../../components/ui/Section';
import { useCart } from '../../context/CartContext';
import { formatProductPrice } from '../../utils/currency';
import heroBanner1 from '../../assets/banner-1.png';
import heroBanner2 from '../../assets/banner-2.png';
import heroBanner3 from '../../assets/banner-3.png';
import heroBanner4 from '../../assets/banner-4.png';
import heroBanner5 from '../../assets/banner-5.png';

const HERO_SLIDES = [
  {
    className: 'hero-card-a',
    eyebrow: 'New collection',
    title: 'Premium Mobile Back Covers for Every Style',
    copy: 'Protect your phone with stylish, durable back covers designed for everyday use and a perfect fit.',
    secondaryCta: 'Explore Styles',
    image: heroBanner1,
  },
  {
    className: 'hero-card-b',
    eyebrow: 'Built for protection',
    title: 'Style Your Phone. Protect What Matters.',
    copy: 'Discover sleek back covers and mobile essentials that combine grip, protection, and premium looks.',
    secondaryCta: 'Shop Now',
    image: heroBanner2,
  },
  {
    className: 'hero-card-a',
    eyebrow: 'Trending designs',
    title: 'Find the Perfect Case for Your Phone',
    copy: 'From minimal to bold designs, choose back covers that match your style and keep your device protected.',
    secondaryCta: 'Browse Collection',
    image: heroBanner3,
  },
  {
    className: 'hero-card-b',
    eyebrow: 'Everyday essentials',
    title: 'Durable Covers Made for Daily Use',
    copy: 'Shop reliable mobile back covers with a premium finish, comfortable grip, and dependable protection.',
    secondaryCta: 'Shop Covers',
    image: heroBanner4,
  },
  {
    className: 'hero-card-a',
    eyebrow: 'Premium picks',
    title: 'Give Your Room a Fresh New Look',
    copy: 'Explore premium back covers crafted for style, comfort, and everyday protection.',
    secondaryCta: 'Explore Now',
    image: heroBanner5,
  },
];

const DEFAULT_BRANDS = ['SONIQ', 'NOVA', 'ORBIT', 'ZENIX', 'LUMA', 'AXON', 'PULSE'];

type HomeCategory = { id?: number; name: string; slug?: string; image?: string; count?: number };

function CategoryImage({ name, image }: { name: string; image?: string }) {
  const [broken, setBroken] = useState(false);
  const src = (image || '').trim();
  if (src && !broken) {
    return <img src={src} alt={name} className="category-tile-image" loading="lazy" decoding="async" onError={() => setBroken(true)} />;
  }
  return <div className="category-tile-image-placeholder" aria-hidden="true" />;
}

export default function Home() {
  const { addToCart } = useCart();
  const [timeLeft, setTimeLeft] = useState('');
  const [newArrivals, setNewArrivals] = useState<any[]>([]);
  const [bestSellers, setBestSellers] = useState<any[]>([]);
  const [popularProducts, setPopularProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<HomeCategory[]>([]);
  const [dealsProducts, setDealsProducts] = useState<any[]>([]);
  const [brands, setBrands] = useState<string[]>([]);
  const [moreProducts, setMoreProducts] = useState<any[]>([]);

  const visibleBrands = brands.length > 0 ? brands : DEFAULT_BRANDS;

  useEffect(() => {
    const loadHomeProducts = async () => {
      try {
        const [newest, popular, rating, fetchedCategories] = await Promise.all([
          api.getProducts({ sortBy: 'newest', perPage: 24, page: 1 } as any),
          api.getProducts({ sortBy: 'popular', perPage: 24, page: 1 } as any),
          api.getProducts({ sortBy: 'rating', perPage: 24, page: 1 } as any),
          api.getCategories().catch(() => [] as HomeCategory[]),
        ]);

        const arrivalProducts = newest.slice(0, 8);
        setNewArrivals(arrivalProducts);

        const newArrivalIds = new Set(arrivalProducts.map((p: any) => p.id));
        const bestSellerProducts = popular.filter((p: any) => !newArrivalIds.has(p.id)).slice(0, 8);
        setBestSellers(bestSellerProducts);

        const bestSellerIds = new Set(bestSellerProducts.map((p: any) => p.id));
        setPopularProducts(rating.filter((p: any) => !newArrivalIds.has(p.id) && !bestSellerIds.has(p.id)).slice(0, 5));

        const allDeals = newest.filter((p: any) => p.originalPrice && p.originalPrice > p.price);
        setDealsProducts(allDeals.slice(0, 3));
        setMoreProducts(newest.filter((p: any) => !p.badgeType).slice(0, 2));
        const apiCats = (Array.isArray(fetchedCategories) ? fetchedCategories : [])
          .filter((c: any) => c && c.name)
          .map((c: any) => ({ id: typeof c.id === 'number' ? c.id : undefined, name: String(c.name), slug: c.slug ? String(c.slug) : undefined, image: c.image ? String(c.image) : undefined, count: typeof c.count === 'number' ? c.count : undefined }));
        if (apiCats.length > 0) {
          setCategories(apiCats.slice(0, 6));
        } else {
          const cats = [...new Set(newest.map((p: any) => p.category).filter(Boolean))] as string[];
          setCategories(cats.slice(0, 6).map((name) => ({ name })));
        }
        const brandsSet = [...new Set(newest.map((p: any) => p.brand).filter(Boolean))] as string[];
        setBrands(brandsSet);
      } catch {
        // silently ignore product load errors
      }
    };

    loadHomeProducts();
  }, []);

  const quickCategories: HomeCategory[] = categories.length > 0
    ? categories.slice(0, 6)
    : [
        { name: 'Earrings', slug: 'earrings' },
        { name: 'Necklace', slug: 'necklace' },
        { name: 'Pendants', slug: 'pendants' },
        { name: 'Bangles', slug: 'bangles' },
        { name: 'Bracelets', slug: 'bracelets' },
        { name: 'Rings', slug: 'rings' },
      ];

  // Refs for Swiper instances
  const heroRef = useRef<HTMLDivElement>(null);
  const arrivalsRef = useRef<HTMLDivElement>(null);
  const bestSellersRef = useRef<HTMLDivElement>(null);
  const brandsRef = useRef<HTMLDivElement>(null);
  const popularRef = useRef<HTMLDivElement>(null);

  // Dynamic countdown timer targeting end of the day (midnight)
  useEffect(() => {
    const calculateTimeLeft = () => {
      const now = new Date();
      const midnight = new Date();
      midnight.setHours(24, 0, 0, 0);
      const diff = midnight.getTime() - now.getTime();

      if (diff <= 0) {
        return '24h : 00m : 00s';
      }

      const hours = Math.floor(diff / (1000 * 60 * 60));
      const minutes = Math.floor((diff / (1000 * 60)) % 60);
      const seconds = Math.floor((diff / 1000) % 60);

      return `${String(hours).padStart(2, '0')}h : ${String(minutes).padStart(2, '0')}m : ${String(seconds).padStart(2, '0')}s`;
    };

    setTimeLeft(calculateTimeLeft());
    const interval = setInterval(() => {
      setTimeLeft(calculateTimeLeft());
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  // Swiper sliders initialization
  useEffect(() => {
    let heroSwiper: Swiper | null = null;
    let arrivalsSwiper: Swiper | null = null;
    let bestSellersSwiper: Swiper | null = null;
    let popularSwiper: Swiper | null = null;

    const timer = setTimeout(() => {
      if (heroRef.current) {
        heroSwiper = new Swiper(heroRef.current, {
          modules: [Autoplay],
          loop: false,
          autoplay: {
            delay: 4500,
            disableOnInteraction: false,
          },
        });
      }

      if (arrivalsRef.current) {
        arrivalsSwiper = new Swiper(arrivalsRef.current, {
          spaceBetween: 24,
          breakpoints: {
            0: { slidesPerView: 1.15 },
            576: { slidesPerView: 1.8 },
            768: { slidesPerView: 2.2 },
            1200: { slidesPerView: 4.5 },
          },
        });
      }

      if (bestSellersRef.current) {
        bestSellersSwiper = new Swiper(bestSellersRef.current, {
          spaceBetween: 24,
          breakpoints: {
            0: { slidesPerView: 1.2 },
            576: { slidesPerView: 2.1 },
            768: { slidesPerView: 3.1 },
            1200: { slidesPerView: 4.5 },
          },
        });
      }

      if (popularRef.current) {
        popularSwiper = new Swiper(popularRef.current, {
          spaceBetween: 24,
          breakpoints: {
            0: { slidesPerView: 1.2 },
            576: { slidesPerView: 2.2 },
            768: { slidesPerView: 3.2 },
            1200: { slidesPerView: 4.5 },
          },
        });
      }
    }, 50);

    return () => {
      clearTimeout(timer);
      heroSwiper?.destroy(true, true);
      arrivalsSwiper?.destroy(true, true);
      bestSellersSwiper?.destroy(true, true);
      popularSwiper?.destroy(true, true);
    };
  }, []);

  // Separate effect to reinitialize brand swiper when brands data changes
  useEffect(() => {
    if (visibleBrands.length > 0 && brandsRef.current) {
      // Destroy existing brand swiper if it exists
      const swiperInstance = (brandsRef.current as any).swiper;
      if (swiperInstance) {
        swiperInstance.destroy(true, true);
      }

      // Reinitialize brand swiper with loaded brands
      const timer = setTimeout(() => {
        new Swiper(brandsRef.current!, {
          modules: [Autoplay],
          loop: true,
          speed: 600,
          spaceBetween: 14,
          autoplay: {
            delay: 2200,
            disableOnInteraction: false,
          },
          breakpoints: {
            0: { slidesPerView: 2.5 },
            480: { slidesPerView: 3.5 },
            768: { slidesPerView: 5 },
            1024: { slidesPerView: 5.5 },
            1200: { slidesPerView: 6.5 },
          },
        });
      }, 50);

      return () => clearTimeout(timer);
    }
  }, [visibleBrands]);

  return (
    <main className="container">
      {/* Hero Section */}
      <section className="hero-section">
        <div className="swiper hero-swiper" ref={heroRef}>
          <div className="swiper-wrapper">
            {HERO_SLIDES.map((slide) => (
              <div className="swiper-slide" key={slide.title}>
                <article className={`hero-card ${slide.className}`}>
                  <img src={slide.image} alt="" className="hero-card-bg" aria-hidden="true" />
                  <div className="hero-card-overlay" aria-hidden="true"></div>
                  <div className="hero-content">
                    <span className="eyebrow">{slide.eyebrow}</span>
                    <h1>{slide.title}</h1>
                    <p className="mb-5 mt-4">{slide.copy}</p>
                    <div className="d-flex flex-wrap gap-3">
                      <Link className="btn btn-primary btn-shop" to="/shop">Shop Now</Link>
                      <Link className="btn btn-soft" to="/shop">{slide.secondaryCta}</Link>
                    </div>
                  </div>
                </article>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Quick Categories */}
      <section className="quick-categories m-50" id="quick-categories">
        <div className="row gy-4">
          {quickCategories.map((category) => {
            const categoryName = category.name || 'Category';
            return (
              <div className="col-4 col-md-2" key={String(category.id ?? category.slug ?? categoryName)}>
                <Link to={`/shop?category=${encodeURIComponent(categoryName)}`} className="text-decoration-none">
                  <div className="quick-pill quick-pill-image">
                    <div className="quick-pill-media">
                      <CategoryImage name={categoryName} image={category.image} />
                    </div>
                    <span>{categoryName}</span>
                  </div>
                </Link>
              </div>
            );
          })}
        </div>
      </section>

      {/* Deals of the Day */}
      <section className="content-section">
        <div className="section-head">
          <div className="deals-heading">
            <h2>Deals of the Day</h2>
            <div className="deal-timer" id="dealTimer" aria-label="Daily countdown">
              <i className="bi bi-clock"></i>
              <span id="dealTimerValue">{timeLeft}</span>
            </div>
          </div>
          <Link to="/shop">View All</Link>
        </div>
        <div className="deals-layout">
          {dealsProducts[0] && (() => {
            const deal = dealsProducts[0];
            const discount = deal.originalPrice ? Math.round((1 - deal.price / deal.originalPrice) * 100) : 0;
            return (
              <article className="deals-feature">
                <Link to={`/product/${deal.id}`} className="deals-feature-link">
                  <span className="tag tag-deal-main">{discount}% Off</span>
                  <img
                    src={deal.image}
                    alt={deal.name}
                    onError={(e) => { (e.target as HTMLImageElement).src = 'https://via.placeholder.com/600x400?text=Product+Image'; }}
                  />
                  <div className="deals-feature-copy">
                    <h3>{deal.name}</h3>
                    <p>{deal.description?.slice(0, 60) || ''}</p>
                    <div className="deals-feature-price">
                      <strong>{formatProductPrice(deal.price, deal)}</strong>
                      {deal.originalPrice && <span>{formatProductPrice(deal.originalPrice, deal)}</span>}
                    </div>
                  </div>
                </Link>
                <button className="deals-cart-btn" onClick={(e) => { e.preventDefault(); addToCart(deal, 1); }} aria-label="Add to cart">
                  <i className="bi bi-cart-plus"></i>
                </button>
              </article>
            );
          })()}
          <div className="deals-side">
            {dealsProducts.slice(1, 3).map((deal) => (
              <Link key={deal.id} to={`/product/${deal.id}`} className="deals-mini-card-link">
                <article className="deals-mini-card">
                  <img
                    src={deal.image}
                    alt={deal.name}
                    onError={(e) => { (e.target as HTMLImageElement).src = 'https://via.placeholder.com/400x400?text=Product+Image'; }}
                  />
                  <div className="deals-mini-copy">
                    <h3>{deal.name}</h3>
                    <div className="deals-mini-meta">
                      <strong>${deal.price.toFixed(2)}</strong>
                    </div>
                  </div>
                </article>
              </Link>
            ))}
            <article className="deals-bundle-card">
              <div className="deals-bundle-copy">
                <span className="bundle-tag">Bundle &amp; Save</span>
                <h3>Bundle &amp; Save</h3>
                <p>Pick complementary products for a discount</p>
                <Link to="/shop">Shop Bundles <i className="bi bi-arrow-right"></i></Link>
              </div>
              <img src="https://images.unsplash.com/photo-1511467687858-23d96c32e4ae?auto=format&fit=crop&w=900&q=80" alt="Bundle" />
            </article>
          </div>
        </div>
      </section>

      {/* New Arrivals */}
      <Section title="New Arrivals" subtitle="Just landed this week" linkTo="/shop" linkText="View All" className="m-50">
        <div className="swiper catalog-swiper new-arrivals-swiper" ref={arrivalsRef}>
          <div className="swiper-wrapper">
            {newArrivals.map(product => (
              <div key={product.id} className="swiper-slide">
                <ProductCard product={product} />
              </div>
            ))}
          </div>
        </div>
      </Section>

      {/* Best Sellers */}
      <Section title="Best Sellers" subtitle="Customer favorites across categories" linkTo="/shop" linkText="View All" className="m-50">
        <div className="swiper catalog-swiper best-sellers-swiper" ref={bestSellersRef}>
          <div className="swiper-wrapper">
            {bestSellers.map(product => (
              <div key={product.id} className="swiper-slide">
                <ProductCard product={product} />
              </div>
            ))}
          </div>
        </div>
      </Section>

      {/* Brands Showcase */}
      <Section title="Top Brands Showcase" subtitle="Brands powering the future" className="m-50">
        <div className="swiper brands-swiper" ref={brandsRef}>
          <div className="swiper-wrapper">
            {visibleBrands.map((brand) => (
              <div className="swiper-slide" key={brand}>
                <div className="brand-tile">{brand}</div>
              </div>
            ))}
          </div>
        </div>
      </Section>

      {/* More Products */}
      <Section title="More Products" subtitle="Design-forward tech for every room" className="m-50">
        <div className="row g-3">
          {(moreProducts.length > 0 ? moreProducts : []).map((item: any, idx: number) => (
            <div className={idx === 0 ? 'col-12 col-md-7' : 'col-12 col-md-5'} key={item.id || idx}>
              <Link to={`/product/${item.id}`} className="banner-card more-product-card more-product-card-link">
                <img
                  src={item.image}
                  alt={item.name}
                  onError={(e) => { (e.target as HTMLImageElement).src = 'https://via.placeholder.com/600x600?text=Product+Image'; }}
                />
                <div className="more-product-copy">
                  <div>
                    <h3>{item.name}</h3>
                    <p>{item.description?.slice(0, 60) || item.category || ''}</p>
                    <strong>${item.price.toFixed(2)}</strong>
                  </div>
                </div>
              </Link>
            </div>
          ))}
        </div>
      </Section>

      {/* Popular Products */}
      <Section title="Popular Products" linkTo="/shop" linkText="View All" className="pb-50">
        <div className="swiper popular-swiper" ref={popularRef}>
          <div className="swiper-wrapper">
            {popularProducts.map(product => (
              <div key={product.id} className="swiper-slide">
                <ProductCard product={product} />
              </div>
            ))}
          </div>
        </div>
      </Section>
    </main>
  );
}
