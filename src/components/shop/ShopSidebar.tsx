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

const ShopSidebar = memo(function ShopSidebar({ filters, categories, brands, priceMin, priceMax, onFilterChange, onApply, onReset }: ShopSidebarProps) {
  const categoryOptions: CategoryOption[] = [{ name: 'All' }, ...categories];
  const brandOptions = brands;
  const minBound = Math.min(priceMin, priceMax);
  const maxBound = Math.max(priceMin, priceMax, minBound + 1);

  const toggleBrand = useCallback((brand: string) => {
    const next = filters.brands.includes(brand)
      ? filters.brands.filter((b) => b !== brand)
      : [...filters.brands, brand];
    onFilterChange({ brands: next });
  }, [filters.brands, onFilterChange]);

  const setMinPrice = (value: number) => {
    const next = Math.max(minBound, Math.min(value, filters.maxPrice));
    onFilterChange({ minPrice: next });
  };
  const setMaxPrice = (value: number) => {
    const next = Math.min(maxBound, Math.max(value, filters.minPrice));
    onFilterChange({ maxPrice: next });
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
        <div className="price-range-wrap">
          <div className="price-inputs price-inputs-row">
            <label className="price-input-label">
              <span>Min</span>
              <input
                type="number"
                className="price-number-input"
                min={minBound}
                max={filters.maxPrice}
                value={filters.minPrice}
                onChange={(e) => setMinPrice(Number(e.target.value || minBound))}
                aria-label="Minimum price"
              />
            </label>
            <label className="price-input-label">
              <span>Max</span>
              <input
                type="number"
                className="price-number-input"
                min={filters.minPrice}
                max={maxBound}
                value={filters.maxPrice}
                onChange={(e) => setMaxPrice(Number(e.target.value || maxBound))}
                aria-label="Maximum price"
              />
            </label>
          </div>
          <div className="price-slider-stack">
            <input
              type="range"
              min={minBound}
              max={maxBound}
              step={1}
              value={Math.min(filters.minPrice, filters.maxPrice)}
              onChange={(e) => setMinPrice(Number(e.target.value))}
              aria-label="Minimum price slider"
            />
            <input
              type="range"
              min={minBound}
              max={maxBound}
              step={1}
              value={Math.max(filters.maxPrice, filters.minPrice)}
              onChange={(e) => setMaxPrice(Number(e.target.value))}
              aria-label="Maximum price slider"
            />
          </div>
          <div className="price-range-values">
            <span className="price-value">{formatCurrency(filters.minPrice, 'INR', 0)}</span>
            <span className="price-value">{formatCurrency(filters.maxPrice, 'INR', 0)}</span>
          </div>
        </div>
      </div>

      <div className="filter-section">
        <h4>Brands</h4>
        {brandOptions.length === 0 ? (
          <p className="filter-empty-note">No brand filters available.</p>
        ) : brandOptions.map((brand) => (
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
        {[4, 3, 2].map((rating) => (
          <label key={rating} className="filter-item filter-check-row" htmlFor={`rating-${rating}`}>
            <input
              type="radio"
              id={`rating-${rating}`}
              name="rating"
              checked={filters.minRating === rating}
              onChange={() => onFilterChange({ minRating: rating })}
            />
            <span className="rating-filter-label">
              <span className="stars" aria-hidden="true">
                {'★'.repeat(rating)}{'☆'.repeat(5 - rating)}
              </span>
              <span className="rating-count">{rating}★ &amp; Up</span>
            </span>
          </label>
        ))}
        {filters.minRating > 0 && (
          <button className="filter-clear-btn" type="button" onClick={() => onFilterChange({ minRating: 0 })}>
            Clear rating filter
          </button>
        )}
      </div>

      <button className="apply-filters-btn" type="button" onClick={onApply}>
        Apply Filters
      </button>

      <button className="reset-filters-btn" type="button" onClick={onReset}>
        Reset All
      </button>
    </aside>
  );
});

export default ShopSidebar;
