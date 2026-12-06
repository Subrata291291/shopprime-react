import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import './Policy.css';

export type PolicySection = {
  id: string;
  title: string;
  paragraphs?: string[];
  bullets?: string[];
  subsections?: { title: string; paragraphs?: string[]; bullets?: string[] }[];
  note?: string;
};

type PolicyLayoutProps = {
  title: string;
  description: string;
  icon: string;
  lastUpdated?: string;
  sections: PolicySection[];
};

const POLICY_LINKS = [
  { label: 'Privacy Policy', to: '/privacy-policy', icon: 'bi-shield-lock' },
  { label: 'Shipping Policy', to: '/shipping-policy', icon: 'bi-truck' },
  { label: 'Return Policy', to: '/return-policy', icon: 'bi-arrow-repeat' },
  { label: 'Refund Policy', to: '/refund-policy', icon: 'bi-wallet2' },
];

export default function PolicyLayout({ title, description, icon, lastUpdated, sections }: PolicyLayoutProps) {
  const [activeId, setActiveId] = useState(sections[0]?.id || '');
  const [mobileTocOpen, setMobileTocOpen] = useState(false);
  const headingRefs = useRef<Record<string, HTMLElement | null>>({});

  useEffect(() => {
    document.title = `${title} - Zyra Luxe`;
  }, [title]);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const ids = sections.map((s) => s.id);
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (visible?.target?.id) setActiveId(visible.target.id);
      },
      { rootMargin: '-15% 0px -65% 0px', threshold: [0, 1] }
    );
    ids.forEach((id) => {
      const el = headingRefs.current[id];
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [sections]);

  const tocItems = useMemo(() => sections.map((s, i) => ({ id: s.id, label: `${i + 1}. ${s.title}` })), [sections]);

  const scrollTo = (id: string) => {
    const el = headingRefs.current[id];
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY - 100;
    window.scrollTo({ top: Math.max(top, 0), behavior: 'smooth' });
    setMobileTocOpen(false);
  };

  return (
    <main className="policy-page">
      <div className="container policy-container">
        <nav className="policy-breadcrumb" aria-label="Breadcrumb">
          <Link to="/">Home</Link>
          <i className="bi bi-chevron-right" aria-hidden="true" />
          <span>{title}</span>
        </nav>

        <header className="policy-hero">
          <div className="policy-hero-icon" aria-hidden="true"><i className={`bi ${icon}`} /></div>
          <div className="policy-hero-copy">
            <p className="policy-eyebrow">Zyra Luxe Policies</p>
            <h1 className="policy-title">{title}</h1>
            <p className="policy-description">{description}</p>
            {lastUpdated ? <p className="policy-updated">Last updated: {lastUpdated}</p> : null}
          </div>
        </header>

        <div className="policy-mobile-toc">
          <button
            type="button"
            className="policy-mobile-toc-toggle"
            onClick={() => setMobileTocOpen((v) => !v)}
            aria-expanded={mobileTocOpen}
            aria-controls="policy-mobile-toc-list"
          >
            <span><i className="bi bi-list-ul" aria-hidden="true" /> On this page</span>
            <i className={`bi ${mobileTocOpen ? 'bi-chevron-up' : 'bi-chevron-down'}`} aria-hidden="true" />
          </button>
          {mobileTocOpen && (
            <div id="policy-mobile-toc-list" className="policy-mobile-toc-list">
              {tocItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`policy-toc-link ${activeId === item.id ? 'is-active' : ''}`}
                  onClick={() => scrollTo(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="policy-layout">
          <aside className="policy-toc" aria-label="Table of contents">
            <div className="policy-toc-inner">
              <p className="policy-toc-title">On this page</p>
              <nav className="policy-toc-nav">
                {tocItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`policy-toc-link ${activeId === item.id ? 'is-active' : ''}`}
                    onClick={() => scrollTo(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </nav>
            </div>
          </aside>

          <article className="policy-content-card">
            <div className="policy-content">
              {sections.map((section, index) => (
                <section
                  key={section.id}
                  id={section.id}
                  ref={(el) => { headingRefs.current[section.id] = el; }}
                  className="policy-section"
                >
                  <div className="policy-section-heading">
                    <span className="policy-section-num">{index + 1}</span>
                    <h2>{section.title}</h2>
                  </div>
                  {section.paragraphs?.map((text) => (
                    <p key={text} className="policy-text">{text}</p>
                  ))}
                  {section.bullets && section.bullets.length > 0 && (
                    <ul className="policy-list">
                      {section.bullets.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  )}
                  {section.subsections?.map((sub) => (
                    <div key={sub.title} className="policy-subsection">
                      <h3>{sub.title}</h3>
                      {sub.paragraphs?.map((text) => <p key={text} className="policy-text">{text}</p>)}
                      {sub.bullets && sub.bullets.length > 0 && (
                        <ul className="policy-list">
                          {sub.bullets.map((item) => <li key={item}>{item}</li>)}
                        </ul>
                      )}
                    </div>
                  ))}
                  {section.note ? <p className="policy-note"><i className="bi bi-info-circle" aria-hidden="true" /> {section.note}</p> : null}
                </section>
              ))}
            </div>

            <div className="policy-contact">
              <div>
                <h2 className="policy-contact-title">Questions about this policy?</h2>
                <p className="policy-text" style={{ marginBottom: 0 }}>
                  For policy-related questions or requests, contact Zyra Luxe support.
                </p>
              </div>
              <a className="btn btn-primary btn-shop" href="mailto:zyraluxeofficial@gmail.com">
                <i className="bi bi-envelope" aria-hidden="true" /> Contact Support
              </a>
            </div>
          </article>
        </div>

        <nav className="policy-crosslinks" aria-label="Other policies">
          <p className="policy-crosslinks-label">More policies &amp; help</p>
          <div className="policy-crosslinks-grid">
            {POLICY_LINKS.filter((p) => p.label !== title).map((p) => (
              <Link key={p.to} to={p.to} className="policy-crosslink-card">
                <span className="policy-crosslink-icon"><i className={`bi ${p.icon}`} aria-hidden="true" /></span>
                <span className="policy-crosslink-text">
                  <span className="policy-crosslink-name">{p.label}</span>
                  <span className="policy-crosslink-cta">Read policy <i className="bi bi-arrow-right" aria-hidden="true" /></span>
                </span>
              </Link>
            ))}
            <a href="mailto:zyraluxeofficial@gmail.com" className="policy-crosslink-card">
              <span className="policy-crosslink-icon"><i className="bi bi-chat-dots" aria-hidden="true" /></span>
              <span className="policy-crosslink-text">
                <span className="policy-crosslink-name">Contact Us</span>
                <span className="policy-crosslink-cta">zyraluxeofficial@gmail.com</span>
              </span>
            </a>
          </div>
        </nav>
      </div>
    </main>
  );
}
