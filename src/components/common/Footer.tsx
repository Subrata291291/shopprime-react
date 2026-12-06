import { memo, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../services/api';

const FOOTER_SOCIALS = [
  { icon: 'bi-globe-americas', label: 'Globe' },
  { icon: 'bi-at', label: 'At' },
  { icon: 'bi-chat-square-text', label: 'Chat' },
  { icon: 'bi-share', label: 'Share' },
];

type FooterLink = { label: string; to: string; external?: boolean };

const FOOTER_SUPPORT: FooterLink[] = [
  { label: 'Order Tracking', to: '/track-order' },
  { label: 'Shipping Policy', to: '/shipping-policy' },
];

const FOOTER_COMPANY: FooterLink[] = [
  { label: 'Privacy Policy', to: '/privacy-policy' },
  { label: 'Return Policy', to: '/return-policy' },
  { label: 'Refund Policy', to: '/refund-policy' },
];

const FOOTER_PAYMENT_ICONS = ['bi-credit-card', 'bi-wallet2', 'bi-patch-check', 'bi-shield-check'];

const Footer = memo(function Footer() {
  const [shoppingLinks, setShoppingLinks] = useState<FooterLink[]>([
    { label: 'All Products', to: '/shop' },
  ]);

  useEffect(() => {
    let active = true;
    api.getCategories().then((categories: any) => {
      if (!active) return;
      const list = Array.isArray(categories) ? categories : [];
      const links: FooterLink[] = [{ label: 'All Products', to: '/shop' }];
      list.slice(0, 4).forEach((cat: any) => {
        const name = String(cat?.name || '').trim();
        if (!name) return;
        links.push({ label: name, to: `/shop?category=${encodeURIComponent(name)}` });
      });
      setShoppingLinks(links);
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  const renderLink = (link: FooterLink) => (
    link.external ? (
      <a href={link.to} target="_blank" rel="noopener noreferrer">{link.label}</a>
    ) : (
      <Link to={link.to}>{link.label}</Link>
    )
  );

  return (
    <footer className="footer">
      <div className="container">
        <div className="row g-4 g-lg-5 align-items-start">
          <div className="col-12 col-lg-6">
            <div className="footer-brand">
              <img src="/site-logo.png" alt="Zyra Luxe" className="footer-brand-logo" />
              <p>
                The premium destination for the modern technologist. We curate elite hardware and accessories designed to elevate your digital lifestyle. Quality isn't an option; it's our standard.
              </p>
              <div className="d-flex gap-4 social-links">
                {FOOTER_SOCIALS.map((item) => (
                  <span aria-label={item.label} key={item.label}>
                    <i className={`bi ${item.icon}`}></i>
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="col-12 col-lg-6">
            <div className="row g-4">
              <div className="col-4">
                <h4>Shopping</h4>
                <ul className="list-unstyled">
                  {shoppingLinks.map((link) => (
                    <li key={link.label}>{renderLink(link)}</li>
                  ))}
                </ul>
              </div>
              <div className="col-4">
                <h4>Support</h4>
                <ul className="list-unstyled">
                  {FOOTER_SUPPORT.map((link) => (
                    <li key={link.label}>{renderLink(link)}</li>
                  ))}
                </ul>
              </div>
              <div className="col-4">
                <h4>Company</h4>
                <ul className="list-unstyled">
                  {FOOTER_COMPANY.map((link) => (
                    <li key={link.label}>{renderLink(link)}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="footer-bottom">
        <div className="container">
          <div className="footer-meta">
            <div className="footer-meta-left">
              <span>&copy; 2026 Zyra Luxe. All rights reserved.</span>
            </div>

            <div className="footer-meta-right">
              {FOOTER_PAYMENT_ICONS.map((icon) => (
                <span aria-label={icon.replace('bi-', '').replace('-', ' ')} key={icon}>
                  <i className={`bi ${icon}`}></i>
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
});

export default Footer;
