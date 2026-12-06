import { useEffect } from 'react';
import { Link } from 'react-router-dom';

type PolicySection = {
  title: string;
  paragraphs?: string[];
  bullets?: string[];
};

function PolicyLayout({
  title,
  subtitle,
  updated,
  sections,
}: {
  title: string;
  subtitle: string;
  updated: string;
  sections: PolicySection[];
}) {
  useEffect(() => {
    document.title = `${title} - Zyra Luxe`;
  }, [title]);

  return (
    <main className="container" style={{ paddingTop: '4rem', paddingBottom: '5rem', maxWidth: 980 }}>
      <nav className="product-breadcrumb" aria-label="Breadcrumb" style={{ marginBottom: '2rem' }}>
        <Link to="/">Home</Link>
        <i className="bi bi-chevron-right" />
        <span>{title}</span>
      </nav>

      <div className="account-details-card" style={{ padding: '2.4rem' }}>
        <p style={{ color: '#f0c36a', fontSize: '1.2rem', letterSpacing: '0.12em', textTransform: 'uppercase', marginBottom: '0.8rem' }}>Zyra Luxe</p>
        <h1 style={{ marginBottom: '0.8rem' }}>{title}</h1>
        <p style={{ color: '#c0c7d2', fontSize: '1.45rem', marginBottom: '0.6rem' }}>{subtitle}</p>
        <p style={{ color: '#98a2b3', fontSize: '1.25rem', marginBottom: '2rem' }}>Last updated: {updated}</p>

        <div style={{ display: 'grid', gap: '2rem' }}>
          {sections.map((section) => (
            <section key={section.title}>
              <h2 style={{ fontSize: '1.8rem', marginBottom: '0.8rem' }}>{section.title}</h2>
              {section.paragraphs?.map((text) => (
                <p key={text} style={{ color: '#d5dbe3', fontSize: '1.4rem', lineHeight: 1.75, marginBottom: '0.8rem' }}>{text}</p>
              ))}
              {section.bullets && section.bullets.length > 0 && (
                <ul style={{ color: '#d5dbe3', fontSize: '1.4rem', lineHeight: 1.75, paddingLeft: '1.8rem', margin: 0 }}>
                  {section.bullets.map((item) => (
                    <li key={item} style={{ marginBottom: '0.5rem' }}>{item}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>

        <div style={{ marginTop: '2.4rem', paddingTop: '1.6rem', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
          <p style={{ color: '#c0c7d2', fontSize: '1.35rem', margin: 0 }}>
            For questions, contact us at <a href="mailto:zyraluxeofficial@gmail.com" style={{ color: '#8fb3ff' }}>zyraluxeofficial@gmail.com</a>.
          </p>
        </div>
      </div>
    </main>
  );
}

export function PrivacyPolicyPage() {
  return (
    <PolicyLayout
      title="Privacy Policy"
      subtitle="How Zyra Luxe collects, uses, and protects your information."
      updated="2026"
      sections={[
        {
          title: '1. Information We Collect',
          bullets: [
            'Personal information: name, email address, phone number, shipping/billing address, and payment-related details when you place an order.',
            'Non-personal information: browser type, IP address, and browsing behavior through cookies and analytics tools.',
          ],
        },
        {
          title: '2. How We Use Your Information',
          bullets: [
            'To process and deliver your orders.',
            'To communicate with you regarding your order, inquiries, or promotions.',
            'To improve our website, services, and customer experience.',
            'To comply with legal obligations.',
          ],
        },
        {
          title: '3. Sharing of Information',
          paragraphs: ['We do not sell, trade, or rent your personal information. We may share limited information only with:'],
          bullets: [
            'Trusted third-party service providers (for example, payment processors and shipping partners).',
            'Authorities, when required by law or to protect our rights.',
          ],
        },
        {
          title: '4. Data Security',
          paragraphs: ['We take appropriate security measures to protect your personal information. However, no method of transmission over the internet is 100% secure.'],
        },
        {
          title: '5. Cookies',
          paragraphs: ['Our website uses cookies to enhance your browsing experience. You can disable cookies in your browser settings, but some features of the site may not function properly.'],
        },
        {
          title: '6. Your Rights',
          bullets: [
            'Access, update, or request deletion of your personal data.',
            'Opt out of promotional emails by using the unsubscribe option where available.',
          ],
        },
        {
          title: '7. Changes to This Policy',
          paragraphs: ['We may update this Privacy Policy from time to time. Any changes will be posted on this page with an updated revision date.'],
        },
      ]}
    />
  );
}

export function ReturnPolicyPage() {
  return (
    <PolicyLayout
      title="Return & Refund Policy"
      subtitle="Information about returns, refunds, exchanges, and damaged or incorrect items."
      updated="2026"
      sections={[
        {
          title: 'Eligibility for Returns',
          bullets: [
            'You may request a return within 2 hours from the time of delivery.',
            'To be eligible, the item must be unused, unworn, and in the same condition that you received it.',
            'It must also be in the original packaging with tags, bills, and accessories included.',
            'Customized, personalized items, sale items, and gift cards are non-returnable.',
          ],
        },
        {
          title: 'Return Process',
          bullets: [
            'To initiate a return, please contact our support team at zyraluxeofficial@gmail.com with your order details.',
            'Once your request is approved, we will provide you with the return shipping address and instructions.',
            'Customers are responsible for return shipping costs unless the item is damaged, defective, or incorrect.',
          ],
        },
        {
          title: 'Refunds',
          bullets: [
            'After receiving and inspecting your return, we will notify you of the approval or rejection of your refund.',
            'If approved, your refund will be processed within 7-10 business days to your original payment method.',
            'Shipping fees, if any, are non-refundable.',
          ],
        },
        {
          title: 'Exchanges',
          paragraphs: ['Exchanges are allowed only for damaged or defective items. If you need a different size/product, please place a new order once your return is approved.'],
        },
        {
          title: 'Damaged or Incorrect Items',
          paragraphs: ['If you receive a damaged, defective, or wrong product, please notify us within 2 hours of delivery with photos/videos as proof. We will arrange a replacement or full refund.'],
        },
      ]}
    />
  );
}

export function ShippingPolicyPage() {
  return (
    <PolicyLayout
      title="Shipping Policy"
      subtitle="General shipping information for Zyra Luxe orders."
      updated="2026"
      sections={[
        {
          title: 'Order Processing',
          paragraphs: ['Orders are processed after order confirmation. You will receive order updates through the contact details provided at checkout.'],
        },
        {
          title: 'Shipping Charges',
          paragraphs: ['Shipping charges, if applicable, are shown during checkout before you place your order.'],
        },
        {
          title: 'Delivery Timelines',
          paragraphs: ['Delivery timelines may vary based on your location, product availability, and courier serviceability. Estimated delivery details are communicated during order processing or tracking updates when available.'],
        },
        {
          title: 'Order Tracking',
          paragraphs: ['Once your order is shipped, tracking details will be shared when available. You can also use the Track Order page with your order details.'],
        },
        {
          title: 'Delays',
          paragraphs: ['Delays may occur due to courier issues, public holidays, weather conditions, or other unforeseen circumstances. We appreciate your patience in such cases.'],
        },
        {
          title: 'Incorrect Address',
          paragraphs: ['Please ensure your shipping address and contact details are correct before placing the order. Zyra Luxe is not responsible for delays or delivery issues caused by incorrect address information provided by the customer.'],
        },
      ]}
    />
  );
}
