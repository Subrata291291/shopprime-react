import { useState, useMemo, useCallback, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../../services/api';
import ShopSidebar from '../../components/shop/ShopSidebar';
import Pagination from '../../components/shop/Pagination';
import ProductCard from '../../components/product/ProductCard';
import ProductSkeleton from '../../components/ui/ProductSkeleton';
import Breadcrumb from '../../components/ui/Breadcrumb';
import EmptyState from '../../components/ui/EmptyState';
import FilterChips from '../../components/ui/FilterChips';
import type { CategoryOption, Product, ShopFilters } from '../../types';
import { formatCurrency } from '../../utils/currency';

const PRODUCTS_PER_PAGE = 12;
const FALLBACK_MAX_FILTER_PRICE = 2000;

const DEFAULT_FILTERS: ShopFilters = {
  category: 'All',
  brands: [],
  minPrice: 0,
  maxPrice: FALLBACK_MAX_FILTER_PRICE,
  minRating: 0,
  sortBy: 'relevance',
};

const SORT_OPTIONS: { value: ShopFilters['sortBy']; label: string }[] = [
  { value: 'relevance', label: 'Relevance' },
  { value: 'price-asc', label: 'Price: Low to High' },
  { value: 'price-desc', label: 'Price: High to Low' },
  { value: 'newest', label: 'Newest' },
  { value: 'popular', label: 'Most Popular' },
  { value: 'rating', label: 'Best Rating' },
];

export default function Shop() {
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [searchParams] = useSearchParams();
  const queryCategory = searchParams.get('category')?.trim() || 'All';
  const [filters, setFilters] = useState<ShopFilters>({
    ...DEFAULT_FILTERS,
    category: queryCategory,
  });
  const [appliedFilters, setAppliedFilters] = useState<ShopFilters>({
    ...DEFAULT_FILTERS,
    category: queryCategory,
  });
  const [currentPage, setCurrentPage] = useState(1);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [searchTerm, setSearchTerm] = useState('');
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [brands, setBrands] = useState<string[]>([]);
  const [priceBounds, setPriceBounds] = useState({ min: 0, max: FALLBACK_MAX_FILTER_PRICE });

  useEffect(() => {
    setSearchTerm(searchParams.get('search')?.trim() ?? '');
  }, [searchParams]);

  useEffect(() => {
    const queryCategory = searchParams.get('category')?.trim() || 'All';
    setFilters((prev) => ({ ...prev, category: queryCategory }));
    setAppliedFilters((prev) => ({ ...prev, category: queryCategory }));
  }, [searchParams]);

  useEffect(() => {
    document.title = 'Shop - ShopPrime';

    const loadShopData = async () => {
      try {
        setLoading(true);
        setLoadError('');
        const [productsResult, categoriesResult, brandsResult] = await Promise.allSettled([
          api.getProducts(),
          api.getCategories(),
          api.getBrands(),
        ]);

        const productList = productsResult.status === 'fulfilled' ? (productsResult.value as Product[]) : [];
        if (productsResult.status === 'rejected') {
          setLoadError('Could not refresh products right now. Please try again.');
          setAllProducts((prev) => prev.length > 0 ? prev : []);
        } else {
          setAllProducts(productList);
          if (productList.length === 0) setLoadError('');
        }

        const categoryOptions = categoriesResult.status === 'fulfilled' ? (categoriesResult.value as CategoryOption[]) : [];
        const brandOptionsResolved = brandsResult.status === 'fulfilled' ? (brandsResult.value as string[]) : [];

        const derivedCategories: CategoryOption[] = categoryOptions.length > 0
          ? categoryOptions.filter((c) => Boolean(c?.name))
          : [...new Set(productList.map((product) => product.category).filter(Boolean))].map((name) => ({ name }));
        const derivedBrands = brandOptionsResolved.length > 0
          ? brandOptionsResolved.filter((brand): brand is string => Boolean(brand))
          : [...new Set(productList.map((product) => product.brand).filter((brand): brand is string => Boolean(brand)))];
        const prices = productList.map((product) => product.price).filter((p): p is number => typeof p === 'number' && Number.isFinite(p));
        const derivedMinPrice = prices.length > 0 ? Math.floor(Math.min(...prices)) : 0;
        const derivedMaxPrice = prices.length > 0 ? Math.ceil(Math.max(...prices)) : FALLBACK_MAX_FILTER_PRICE;

        setCategories(derivedCategories);
        setBrands(derivedBrands);
        setPriceBounds({ min: derivedMinPrice, max: derivedMaxPrice });

        setFilters((prev) => {
          const wasDefault = prev.maxPrice === FALLBACK_MAX_FILTER_PRICE && prev.minPrice === 0;
          return wasDefault ? { ...prev, minPrice: derivedMinPrice, maxPrice: derivedMaxPrice } : prev;
        });
        setAppliedFilters((prev) => {
          const wasDefault = prev.maxPrice === FALLBACK_MAX_FILTER_PRICE && prev.minPrice === 0;
          return wasDefault ? { ...prev, minPrice: derivedMinPrice, maxPrice: derivedMaxPrice } : prev;
        });
      } catch {
        setLoadError('Could not load products right now. Please try again.');
        setAllProducts((prev) => prev.length > 0 ? prev : []);
        setCategories((prev) => prev.length > 0 ? prev : []);
        setBrands((prev) => prev.length > 0 ? prev : []);
      } finally {
        setLoading(false);
      }
    };

    void loadShopData();
  }, []);

  const filteredProducts = useMemo(() => {
    let result = [...allProducts];

    if (appliedFilters.category !== 'All') {
      result = result.filter((p) => p.category === appliedFilters.category);
    }

    if (appliedFilters.brands.length > 0) {
      result = result.filter((p) => p.brand && appliedFilters.brands.includes(p.brand));
    }

    result = result.filter(
      (p) => p.price >= appliedFilters.minPrice && p.price <= appliedFilters.maxPrice
    );

    if (appliedFilters.minRating > 0) {
      result = result.filter((p) => p.rating >= appliedFilters.minRating);
    }

    if (searchTerm) {
      const normalizedSearch = searchTerm.toLowerCase();
      result = result.filter((p) =>
        p.name.toLowerCase().includes(normalizedSearch)
        || p.category.toLowerCase().includes(normalizedSearch)
        || (p.brand?.toLowerCase() ?? '').includes(normalizedSearch)
        || (p.description?.toLowerCase() ?? '').includes(normalizedSearch)
      );
    }

    switch (appliedFilters.sortBy) {
      case 'price-asc':
        result.sort((a, b) => a.price - b.price);
        break;
      case 'price-desc':
        result.sort((a, b) => b.price - a.price);
        break;
      case 'popular':
        result.sort((a, b) => b.reviewCount - a.reviewCount);
        break;
      case 'rating':
        result.sort((a, b) => b.rating - a.rating);
        break;
      default:
        break;
    }

    return result;
  }, [allProducts, appliedFilters]);

  const totalPages = Math.ceil(filteredProducts.length / PRODUCTS_PER_PAGE);
  const paginatedProducts = filteredProducts.slice(
    (currentPage - 1) * PRODUCTS_PER_PAGE,
    currentPage * PRODUCTS_PER_PAGE
  );

  const handleFilterChange = useCallback((updated: Partial<ShopFilters>) => {
    setFilters((prev) => ({ ...prev, ...updated }));
  }, []);

  const handleApplyFilters = useCallback(() => {
    setAppliedFilters(filters);
    setCurrentPage(1);
  }, [filters]);

  const handleReset = useCallback(() => {
    const reset = { ...DEFAULT_FILTERS, minPrice: priceBounds.min, maxPrice: priceBounds.max };
    setFilters(reset);
    setAppliedFilters(reset);
    setCurrentPage(1);
  }, [priceBounds]);

  const handleSortChange = useCallback((sortBy: ShopFilters['sortBy']) => {
    setAppliedFilters((prev) => {
      const updated = { ...prev, sortBy };
      setCurrentPage(1);
      return updated;
    });
  }, []);

  const removeFilter = useCallback((updated: Partial<ShopFilters>) => {
    setAppliedFilters((prev) => {
      const next = { ...prev, ...updated };
      setCurrentPage(1);
      return next;
    });
  }, []);

  const handlePageChange = useCallback((page: number) => {
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const categoryTitle = appliedFilters.category === 'All' ? 'All Products' : appliedFilters.category;
  const start = (currentPage - 1) * PRODUCTS_PER_PAGE + 1;
  const end = Math.min(currentPage * PRODUCTS_PER_PAGE, filteredProducts.length);
  const hasActiveFilters = appliedFilters.category !== 'All' ||
    appliedFilters.brands.length > 0 ||
    appliedFilters.minPrice > priceBounds.min ||
    appliedFilters.maxPrice < priceBounds.max ||
    appliedFilters.minRating > 0;
  const hasSearchTerm = Boolean(searchTerm);

  return (
    <>
      <div className="container">
        <div className="shop-page">
          <ShopSidebar
            filters={filters}
            categories={categories}
            brands={brands}
            priceMin={priceBounds.min}
            priceMax={priceBounds.max}
            onFilterChange={handleFilterChange}
            onApply={handleApplyFilters}
            onReset={handleReset}
          />

          <div className="shop-main">
            <div className="shop-header">
              <div>
                <Breadcrumb items={[
                  { label: 'Home', to: '/' },
                  { label: 'Shop', to: '/shop' },
                  ...(appliedFilters.category !== 'All' ? [{ label: appliedFilters.category }] : []),
                ]} />
                <div className="shop-title">
                  <h1>{categoryTitle}</h1>
                </div>
                <div className="shop-subtitle">
                  {loading
                    ? 'Loading products...'
                    : loadError && filteredProducts.length === 0
                    ? loadError
                    : filteredProducts.length === 0
                    ? 'No products found'
                    : `Showing ${start}-${end} of ${filteredProducts.length} products`}
                </div>
              </div>

              <div className="shop-header-actions">
                <div className="shop-search-summary">
                  {hasSearchTerm ? (
                    <span>
                      Showing results for <strong>"{searchTerm}"</strong>
                    </span>
                  ) : (
                    <span>Search products or filter by category, brand, and price.</span>
                  )}
                </div>

                <div className="view-toggle">
                  <button
                    onClick={() => setViewMode('grid')}
                    title="Grid view"
                    className={viewMode === 'grid' ? 'active' : ''}
                  >
                    <i className="bi bi-grid-3x3-gap" />
                  </button>
                  <button
                    onClick={() => setViewMode('list')}
                    title="List view"
                    className={viewMode === 'list' ? 'active' : ''}
                  >
                    <i className="bi bi-list-ul" />
                  </button>
                </div>

                <div className="sort-wrap">
                  <label htmlFor="shop-sort">Sort by:</label>
                  <select
                    id="shop-sort"
                    value={appliedFilters.sortBy}
                    onChange={(e) => handleSortChange(e.target.value as ShopFilters['sortBy'])}
                  >
                    {SORT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {hasActiveFilters && (
              <FilterChips chips={[
                ...(appliedFilters.category !== 'All' ? [{ label: appliedFilters.category, type: 'category' as const, onRemove: () => removeFilter({ category: 'All' }) }] : []),
                ...appliedFilters.brands.map((brand) => ({ label: brand, type: 'brand' as const, onRemove: () => removeFilter({ brands: appliedFilters.brands.filter((item) => item !== brand) }) })),
                ...((appliedFilters.minPrice > priceBounds.min || appliedFilters.maxPrice < priceBounds.max)
                  ? [{ label: `${formatCurrency(appliedFilters.minPrice, 'INR', 0)} - ${formatCurrency(appliedFilters.maxPrice, 'INR', 0)}`, type: 'price' as const, onRemove: () => removeFilter({ minPrice: priceBounds.min, maxPrice: priceBounds.max }) }]
                  : []),
                ...(appliedFilters.minRating > 0 ? [{ label: `${appliedFilters.minRating}★ & up`, type: 'rating' as const, onRemove: () => removeFilter({ minRating: 0 }) }] : []),
              ]}>
                <button className="clear-all-filters" onClick={handleReset}>Clear All</button>
              </FilterChips>
            )}

            {loading ? (
              <div className="products-grid">
                {Array.from({ length: PRODUCTS_PER_PAGE }).map((_, i) => (
                  <ProductSkeleton key={`sk-${i}`} />
                ))}
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="shop-empty-state">
                {loadError ? (
                  <>
                    <EmptyState
                      icon="bi-exclamation-triangle"
                      title="Could not load products"
                      description="The product list could not be refreshed right now. Cached products will be used when available. Please try again."
                      linkTo="/shop"
                      linkText="Browse Shop"
                    />
                    <button type="button" className="btn btn-primary mt-3" onClick={() => window.location.reload()}>Retry</button>
                  </>
                ) : (
                  <EmptyState
                    icon="bi-search"
                    title="No products found"
                    description="Try adjusting your filters or search terms."
                    linkTo="/shop"
                    linkText="Reset Filters"
                  />
                )}
              </div>
            ) : viewMode === 'grid' ? (
              <div className="products-grid">
                {paginatedProducts.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            ) : (
              <div className="products-list">
                {paginatedProducts.map((product) => (
                  <ProductCard key={product.id} product={product} listView />
                ))}
              </div>
            )}

            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={handlePageChange}
            />
          </div>
        </div>
      </div>
    </>
  );
}

