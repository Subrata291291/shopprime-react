import { memo, useCallback } from 'react';
import { formatCurrency } from '../../utils/currency';
import type { CategoryOption, ShopFilters } from '../../types';

interface ShopSidebarProps {
  filters: ShopFilters;
  categories: CategoryOption[];
  brands: string[];
  priceMin: number;
  priceMax: number;
  onFilterChange: (updated: Partial<ShopFilters>) => void;
  onApply: () => void;
  onReset: () => void;
}

const CATEGORY_ICONS: Record<string, string> = {
  All: 'bi-grid',
  Electronics: 'bi-cpu',
  Gaming: 'bi-controller',
  Audio: 'bi-headphones',
  Wearables: 'bi-watch',
  Lifestyle: 'bi-bag',
  Accessories: 'bi-phone',
  Home: 'bi-house',
  Fashion: 'bi-handbag',
};

const getCategoryIcon = (name: string) => CATEGORY_ICONS[name] || 'bi-tag';
const getCategoryColorClass = (category: string) => `category-color-${category.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

const ShopSidebar = memo(function ShopSidebar({ filters, categories, brands, priceMin, priceMax, onFilterChange, onApply, onReset }: ShopSidebarProps) {
  const categoryOptions: CategoryOption[] = [{ name: 'All' }, ...categories];
  const minBound = Math.min(priceMin, priceMax);
  const maxBound = Math.max(priceMin, priceMax);
  const span = Math.max(maxBound - minBound, 1);
  const minVal = clamp(Math.min(filters.minPrice, filters.maxPrice), minBound, maxBound);
  const maxVal = clamp(Math.max(filters.minPrice, filters.maxPrice), minBound, maxBound);
  const minPct = ((minVal - minBound) / span) * 100;
  const maxPct = ((maxVal - minBound) / span) * 100;

  const toggleBrand = useCallback((brand: string) => {
    const next = filters.brands.includes(brand)
      ? filters.brands.filter((b) => b !== brand)
      : [...filters.brands, brand];
    onFilterChange({ brands: next });
  }, [filters.brands, onFilterChange]);

  const hasActiveFilters =
    filters.category !== 'All' ||
    filters.brands.length > 0 ||
    filters.minRating > 0 ||
    minVal > minBound ||
    maxVal < maxBound ||
    filters.sortBy !== 'relevance';

  const setMinPrice = (value: number) => {
    const safe = Number.isFinite(value) ? value : minBound;
    onFilterChange({ minPrice: clamp(Math.round(safe), minBound, maxVal) });
  };
  const setMaxPrice = (value: number) => {
    const safe = Number.isFinite(value) ? value : maxBound;
    onFilterChange({ maxPrice: clamp(Math.round(safe), minVal, maxBound) });
  };

  return (
    <aside className="shop-sidebar">
      <h3>Categories</h3>
      <p className="shop-sidebar-subtitle">Browse Departments</p>

      <div className="filter-section category-filter-list">
        {categoryOptions.map((cat) => {
          const isActive = filters.category === cat.name;
          return (
            <button
              key={cat.id ?? cat.slug ?? cat.name}
              type="button"
              className={`filter-item category-filter-item${isActive ? ' active' : ''}`}
              onClick={() => onFilterChange({ category: cat.name })}
              aria-pressed={isActive}
            >
              <span className={`category-filter-icon-wrap ${getCategoryColorClass(cat.name)}`}>
                {cat.image ? (
                  <img src={cat.image} alt="" className="category-filter-image" loading="lazy" onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} />
                ) : (
                  <i className={`bi ${getCategoryIcon(cat.name)} filter-category-icon`} />
                )}
              </span>
              <span className="category-filter-name">{cat.name}</span>
              {typeof cat.count === 'number' && <span className="category-filter-count">{cat.count}</span>}
            </button>
          );
        })}
      </div>

      <div className="filter-section">
        <h4>Price Range</h4>
        <p className="filter-help-text">Choose a minimum and maximum price.</p>
        <div className="price-range-wrap">
          <div className="price-inputs price-inputs-row">
            <label className="price-input-label">
              <span>Min price</span>
              <div className="price-input-shell">
                <span className="price-input-prefix">₹</span>
                <input
                  type="number"
                  className="price-number-input"
                  min={minBound}
                  max={maxVal}
                  value={minVal}
                  onChange={(e) => setMinPrice(Number(e.target.value))}
                  aria-label="Minimum price"
                  inputMode="numeric"
                />
              </div>
            </label>
            <label className="price-input-label">
              <span>Max price</span>
              <div className="price-input-shell">
                <span className="price-input-prefix">₹</span>
                <input
                  type="number"
                  className="price-number-input"
                  min={minVal}
                  max={maxBound}
                  value={maxVal}
                  onChange={(e) => setMaxPrice(Number(e.target.value))}
                  aria-label="Maximum price"
                  inputMode="numeric"
                />
              </div>
            </label>
          </div>

          <div className="price-slider" aria-hidden={false}>
            <div className="price-slider-track">
              <div className="price-slider-range" style={{ left: `${minPct}%`, width: `${Math.max(maxPct - minPct, 0)}%` }} />
            </div>
            <input
              type="range"
              min={minBound}
              max={maxBound}
              step={1}
              value={minVal}
              onChange={(e) => setMinPrice(Number(e.target.value))}
              className={`price-slider-thumb price-slider-thumb-min${minVal === maxVal && minVal === maxBound ? ' is-top' : ''}`}
              aria-label="Minimum price slider"
              aria-valuemin={minBound}
              aria-valuemax={maxBound}
              aria-valuenow={minVal}
            />
            <input
              type="range"
              min={minBound}
              max={maxBound}
              step={1}
              value={maxVal}
              onChange={(e) => setMaxPrice(Number(e.target.value))}
              className="price-slider-thumb price-slider-thumb-max"
              aria-label="Maximum price slider"
              aria-valuemin={minBound}
              aria-valuemax={maxBound}
              aria-valuenow={maxVal}
            />
          </div>

          <div className="price-range-values">
            <span className="price-value">{formatCurrency(minVal, 'INR', 0)}</span>
            <span className="price-value">{formatCurrency(maxVal, 'INR', 0)}</span>
          </div>
        </div>
      </div>

      <div className="filter-section">
        <h4>Brands</h4>
        {brands.length === 0 ? (
          <p className="filter-empty-note">No brand filters available for current products.</p>
        ) : brands.map((brand) => (
          <label key={brand} className="filter-item filter-check-row" htmlFor={`brand-${brand.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}>
            <input
              type="checkbox"
              id={`brand-${brand.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
              checked={filters.brands.includes(brand)}
              onChange={() => toggleBrand(brand)}
            />
            <span>{brand}</span>
          </label>
        ))}
      </div>

      <div className="filter-section">
        <h4>Ratings</h4>
        <div className="rating-filter-list">
          {[4, 3, 2].map((rating) => {
            const checked = filters.minRating === rating;
            return (
              <label key={rating} className={`filter-item filter-check-row rating-filter-row${checked ? ' active' : ''}`} htmlFor={`rating-${rating}`}>
                <input
                  type="radio"
                  id={`rating-${rating}`}
                  name="rating"
                  checked={checked}
                  onChange={() => onFilterChange({ minRating: rating })}
                />
                <span className="rating-filter-label">
                  <span className="stars" aria-hidden="true">
                    {'★'.repeat(rating)}<span className="stars-muted">{'★'.repeat(5 - rating)}</span>
                  </span>
                  <span className="rating-count">{rating}★ &amp; up</span>
                </span>
              </label>
            );
          })}
        </div>
        {filters.minRating > 0 && (
          <button className="filter-clear-btn" type="button" onClick={() => onFilterChange({ minRating: 0 })}>
            Clear rating filter
          </button>
        )}
      </div>

      <button className="apply-filters-btn" type="button" onClick={onApply}>
        Apply Filters
      </button>

      {hasActiveFilters && (
        <button className="reset-filters-btn" type="button" onClick={onReset}>
          Reset All
        </button>
      )}
    </aside>
  );
});

export default ShopSidebar;
