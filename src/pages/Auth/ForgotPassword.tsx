import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../services/api';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const normalizedEmail = email.trim();
    if (!normalizedEmail || !normalizedEmail.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.forgotPassword(normalizedEmail);
      if (res?.success) {
        setSubmitted(true);
      } else {
        setError('We could not process your request right now. Please try again.');
      }
    } catch {
      setError('We could not process your request right now. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="auth-main">
      <div className="auth-container">
        <div className="auth-card auth-card-premium">
          <div className="auth-card-inner">
            <div className="auth-brand">
              <span className="auth-brand-mark" aria-hidden="true">
                <i className="bi bi-bag"></i>
              </span>
              <span className="auth-brand-name">Zyra Luxe</span>
            </div>

            <div className="auth-header">
              <p className="auth-eyebrow">Password assistance</p>
              <h1 className="auth-title">Forgot Your Password?</h1>
              <p className="auth-subtitle">
                Enter your email address and we&apos;ll send a password reset link if an account exists.
              </p>
            </div>

            {error && (
              <div className="auth-error" role="alert">
                <i className="bi bi-exclamation-circle-fill" aria-hidden="true"></i>
                <span>{error}</span>
              </div>
            )}

            {submitted ? (
              <div className="auth-success" role="status">
                <i className="bi bi-check-circle-fill" aria-hidden="true"></i>
                <div>
                  <p className="auth-success-title">Check your email</p>
                  <p className="auth-success-text">
                    If an account exists for that email address, a password reset link has been sent.
                  </p>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="auth-form" noValidate>
                <label className="auth-field">
                  <span className="auth-field-label">Email address</span>
                  <div className="auth-input-group">
                    <i className="bi bi-envelope auth-input-icon" aria-hidden="true"></i>
                    <input
                      type="email"
                      placeholder="Enter your email address"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      autoComplete="email"
                      name="email"
                    />
                  </div>
                </label>

                <button type="submit" className="auth-submit-btn" disabled={loading}>
                  {loading ? (
                    <>
                      <span className="auth-spinner" aria-hidden="true"></span>
                      Sending reset link...
                    </>
                  ) : (
                    'Send Reset Link'
                  )}
                </button>
              </form>
            )}

            <div className="auth-footer-text">
              <Link to="/auth" className="auth-link-btn auth-toggle-btn">
                <i className="bi bi-arrow-left" aria-hidden="true"></i> Back to Sign In
              </Link>
            </div>
          </div>
        </div>
        <p className="auth-trust-note">
          <i className="bi bi-shield-lock" aria-hidden="true"></i>
          Secure account access powered by Zyra Luxe
        </p>
      </div>
    </main>
  );
}

