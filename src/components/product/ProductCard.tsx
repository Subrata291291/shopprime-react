import { memo } from 'react';
import { Link } from 'react-router-dom';
import { useCart } from '../../context/CartContext';
import { formatProductPrice } from '../../utils/currency';
import type { Product } from '../../types';

interface ProductCardProps {
  product: Product;
  listView?: boolean;
  showWishlistControls?: boolean;
  onRemove?: () => void;
}

const BADGE_CLASSES: Record<string, string> = {
  'best-seller': 'new',
  'top-rated': '',
  'pre-order': '',
  'sale': 'hot',
};

const ProductCard = memo(function ProductCard({ product, listView = false, showWishlistControls = false, onRemove }: ProductCardProps) {
  const { addToCart } = useCart();

  const isVariableProduct = product.type === 'variable' || (Array.isArray(product.variationAttributes) && product.variationAttributes.length > 0) || (Array.isArray(product.variations) && product.variations.length > 0);

  const handleCartClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isVariableProduct) return;
    addToCart(product, 1);
  };

  return (
    <article className={`product-card wide${listView ? ' product-card-list' : ''}`}>
      <div className="product-image-wrap position-relative">
        <Link to={`/product/${product.id}`} className="product-image d-block">
          {product.image ? (
            <img src={product.image} alt={product.name} loading="lazy" onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; (e.currentTarget.nextElementSibling as HTMLElement | null)?.removeAttribute('hidden'); }} />
          ) : null}
          <div className="product-image-fallback" hidden={Boolean(product.image)}>
            <i className="bi bi-image" aria-hidden="true" />
            <span>No image</span>
          </div>
        </Link>
        {product.badge && (
          <span className={`product-badge${product.badgeType ? ' ' + (BADGE_CLASSES[product.badgeType] ?? product.badgeType) : ''}`}>
            {product.badge}
          </span>
        )}
        {showWishlistControls && (
          <button className="product-remove-btn" onClick={(e) => { e.preventDefault(); e.stopPropagation(); onRemove?.(); }} aria-label="Remove">
            <i className="bi bi-x-lg" />
          </button>
        )}
      </div>
      <div className="product-content">
        <div className="product-content-main">
          {product.category && <div className="product-category-label">{product.category}</div>}
          <Link to={`/product/${product.id}`} className="text-decoration-none text-white">
            <h3 className="product-name">{product.name}</h3>
          </Link>
          <div className="product-rating">
            <span className="stars" aria-label={`${product.rating} out of 5 stars`}>{Array.from({ length: 5 }, (_, i) => (i < Math.round(product.rating) ? '★' : '☆')).join(' ')}</span>
            <span className="rating-count">({Number(product.reviewCount || 0).toLocaleString()})</span>
          </div>
          <div className="product-price">
            <span className="price-current">{formatProductPrice(product.price, product)}</span>
            {product.originalPrice ? (
              <span className="price-original">{formatProductPrice(product.originalPrice, product)}</span>
            ) : null}
          </div>

          <div className="product-stock mt-2">
            <span className={`in-stock${product.inStock === false ? ' out-of-stock' : ''}`}>
              <i className={`bi ${product.inStock === false ? 'bi-x-circle-fill' : 'bi-check-circle-fill'}`} />
              {product.inStock === false ? 'Out of Stock' : 'In Stock'}
            </span>
          </div>
        </div>
        <div className="product-actions mt-3">
          {isVariableProduct ? (
            <Link
              to={`/product/${product.id}`}
              className={`add-to-cart-btn w-100${product.isPreOrder ? ' pre-order' : ''}`}
              onClick={(e) => e.stopPropagation()}
              aria-label={`Select options for ${product.name}`}
            >
              Select Options
            </Link>
          ) : (
            <button
              className={`add-to-cart-btn w-100${product.isPreOrder ? ' pre-order' : ''}`}
              onClick={handleCartClick}
              disabled={!product.inStock && !product.isPreOrder}
              type="button"
            >
              {product.isPreOrder ? 'PRE-ORDER NOW' : 'Add to Cart'}
            </button>
          )}
        </div>
      </div>
    </article>
  );
});

export default ProductCard;
