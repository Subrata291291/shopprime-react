import { useEffect, useState, useRef } from 'react';
import { useWishlist } from '../../context/WishlistContext';
import { api } from '../../services/api';
import EmptyState from '../../components/ui/EmptyState';
import ProductCard from '../../components/product/ProductCard';

export default function Wishlist() {
  const { items, removeFromWishlist, itemCount } = useWishlist();
  const [products, setProducts] = useState<any[]>([]);
  const fetchIdRef = useRef(0);

  useEffect(() => {
    document.title = 'My Wishlist - ShopPrime';
    if (items.length === 0) {
      setProducts([]);
      return;
    }

    // Fetch fresh product data from API
    const currentFetchId = ++fetchIdRef.current;

    // Immediately show local items while fetching fresh data
    setProducts(items);

    const ids = items.map((w) => w.id).filter(Boolean);
    api.getProducts({ include: ids, perPage: Math.max(1, ids.length), page: 1 } as any).then((all: any) => {
      // Ignore stale responses
      if (currentFetchId !== fetchIdRef.current) return;

      const list = Array.isArray(all) ? all : [];
      const wishlisted = ids
        .map((id) => list.find((p: any) => p.id === id))
        .filter(Boolean);
      setProducts(wishlisted.length > 0 ? wishlisted : items);
    }).catch(() => {
      if (currentFetchId !== fetchIdRef.current) return;
      setProducts(items);
    });
  }, [items]);

  const displayItems = products.length > 0 ? products : items;

  if (displayItems.length === 0) {
    return (
      <main className="container py-5">
        <EmptyState
          icon="bi-heart"
          title="Your wishlist is empty"
          description="Save items you love and check back later."
          linkTo="/shop"
          linkText="Browse Products"
        />
      </main>
    );
  }

  return (
    <main className="container py-5">
      <div className="wishlist-page">
        <div className="wishlist-header">
          <h1>My Wishlist</h1>
          <span className="wishlist-count">{itemCount} items</span>
        </div>

        <div className="wishlist-grid">
          {displayItems.map((item: any) => (
            <div key={item.id}>
              <ProductCard
                product={item}
                showWishlistControls
                onRemove={() => removeFromWishlist(item.id)}
              />
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
