import { memo } from 'react';
import { Link } from 'react-router-dom';
import { formatProductPrice } from '../../utils/currency';
import type { CartItem } from '../../types';

interface CartItemCardProps {
  item: CartItem;
  onUpdateQuantity: (id: number, qty: number, variationId?: number) => void;
  onRemove: (id: number, variationId?: number) => void;
}

const CartItemCard = memo(function CartItemCard({ item, onUpdateQuantity, onRemove }: CartItemCardProps) {
  const { product, quantity, variationId, variationLabel, variationPrice, variationImage, selectedColor, selectedSize, selectedAttributes } = item;
  const unitPrice = (typeof variationPrice === 'number' && variationPrice > 0) ? variationPrice : (product.price || 0);
  const lineTotal = formatProductPrice(unitPrice * quantity, product);
  const image = variationImage || product.image;
  const attrs = selectedAttributes && Object.keys(selectedAttributes).length > 0
    ? Object.entries(selectedAttributes).map(([k, v]) => `${k}: ${v}`).join(', ')
    : [selectedColor ? `Color: ${selectedColor}` : '', selectedSize ? `Size: ${selectedSize}` : ''].filter(Boolean).join(', ');
  const detail = variationLabel || attrs || 'Standard';
  const maxQty = typeof item.maxQuantity === 'number' && item.maxQuantity > 0 ? item.maxQuantity : 99;

  return (
    <article className="cart-item-card">
      <div className="cart-item-image-wrap">
        <img src={image} alt={product.name} />
      </div>

      <div className="cart-item-main">
        <div className="cart-item-copy">
          <Link to={`/product/${product.id}`} className="text-decoration-none">
            <h3>{product.name}</h3>
          </Link>
          <div className="cart-item-meta">
            <span className="cart-item-price">{lineTotal}</span>
            <span className="cart-item-qty-label">{detail} · QTY ({quantity})</span>
          </div>
        </div>

        <div className="cart-item-controls">
          <div className="qty-stepper qty-stepper-compact">
            <button type="button" onClick={() => onUpdateQuantity(product.id, Math.max(1, quantity - 1), variationId)} aria-label="Decrease quantity">-</button>
            <span>{quantity}</span>
            <button type="button" onClick={() => onUpdateQuantity(product.id, Math.min(maxQty, quantity + 1), variationId)} aria-label="Increase quantity">+</button>
          </div>

          <button className="cart-remove-btn" onClick={() => onRemove(product.id, variationId)} aria-label={`Remove ${product.name}`}>
            <i className="bi bi-trash3" />
          </button>
        </div>
      </div>

      <div className="cart-item-total">
        <span>{lineTotal}</span>
      </div>
    </article>
  );
});

export default CartItemCard;
