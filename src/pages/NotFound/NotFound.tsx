import { useEffect } from 'react';
import { Link } from 'react-router-dom';

export default function NotFound() {
  useEffect(() => {
    document.title = 'Page Not Found - ShopPrime';
  }, []);

  return (
    <main className="container py-5" style={{ minHeight: '60vh' }}>
      <div className="text-center" style={{ maxWidth: 640, margin: '0 auto' }}>
        <p className="text-secondary mb-2" style={{ fontSize: '1.4rem', letterSpacing: '0.2em' }}>
          404
        </p>
        <h1>Page not found</h1>
        <p className="text-secondary mb-4">
          The page you are looking for does not exist or may have moved.
        </p>
        <div className="d-flex justify-content-center gap-3 flex-wrap">
          <Link className="btn btn-primary" to="/">
            Back to home
          </Link>
          <Link className="btn btn-outline-light" to="/shop">
            Browse the shop
          </Link>
        </div>
      </div>
    </main>
  );
}
