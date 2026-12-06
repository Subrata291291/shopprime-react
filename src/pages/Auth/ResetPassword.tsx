import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../../services/api';

export default function ResetPassword() {
  const [searchParams] = useSearchParams();
  const key = useMemo(() => (searchParams.get('key') || '').trim(), [searchParams]);
  const login = useMemo(() => (searchParams.get('login') || '').trim(), [searchParams]);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const missingParams = !key || !login;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (missingParams) {
      setError('This password reset link is invalid or incomplete. Please request a new reset link.');
      return;
    }
    if (!password || password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.resetPassword(key, login, password, confirmPassword);
      if (res?.success) {
        setSuccess(true);
        setPassword('');
        setConfirmPassword('');
      } else {
        setError('This password reset link is invalid or has expired. Please request a new reset link.');
      }
    } catch (err: any) {
      const message = err?.response?.data?.message || 'This password reset link is invalid or has expired. Please request a new reset link.';
      setError(message);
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
              <p className="auth-eyebrow">Secure password reset</p>
              <h1 className="auth-title">Set a New Password</h1>
              <p className="auth-subtitle">
                Choose a new password for your Zyra Luxe account.
              </p>
            </div>

            {missingParams && !success && (
              <div className="auth-error" role="alert">
                <i className="bi bi-exclamation-circle-fill" aria-hidden="true"></i>
                <span>This password reset link is invalid or incomplete. Please request a new reset link.</span>
              </div>
            )}

            {error && !missingParams && (
              <div className="auth-error" role="alert">
                <i className="bi bi-exclamation-circle-fill" aria-hidden="true"></i>
                <span>{error}</span>
              </div>
            )}

            {success ? (
              <div className="auth-success" role="status">
                <i className="bi bi-check-circle-fill" aria-hidden="true"></i>
                <div>
                  <p className="auth-success-title">Password updated</p>
                  <p className="auth-success-text">Your password has been reset successfully. You can now sign in with your new password.</p>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="auth-form" noValidate>
                <label className="auth-field">
                  <span className="auth-field-label">New password</span>
                  <div className="auth-input-group">
                    <i className="bi bi-lock auth-input-icon" aria-hidden="true"></i>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      placeholder="Enter a new password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="new-password"
                      name="password"
                      disabled={missingParams}
                    />
                    <button
                      type="button"
                      className="auth-pw-toggle"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      aria-pressed={showPassword}
                      disabled={missingParams}
                    >
                      <i className={`bi ${showPassword ? 'bi-eye-slash' : 'bi-eye'}`} aria-hidden="true"></i>
                    </button>
                  </div>
                  <span className="auth-field-hint">Use at least 8 characters for a secure password.</span>
                </label>

                <label className="auth-field">
                  <span className="auth-field-label">Confirm new password</span>
                  <div className="auth-input-group">
                    <i className="bi bi-lock auth-input-icon" aria-hidden="true"></i>
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      placeholder="Confirm your new password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      autoComplete="new-password"
                      name="confirm_password"
                      disabled={missingParams}
                    />
                    <button
                      type="button"
                      className="auth-pw-toggle"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                      aria-pressed={showConfirmPassword}
                      disabled={missingParams}
                    >
                      <i className={`bi ${showConfirmPassword ? 'bi-eye-slash' : 'bi-eye'}`} aria-hidden="true"></i>
                    </button>
                  </div>
                </label>

                <button type="submit" className="auth-submit-btn" disabled={loading || missingParams}>
                  {loading ? (
                    <>
                      <span className="auth-spinner" aria-hidden="true"></span>
                      Resetting password...
                    </>
                  ) : (
                    'Reset Password'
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

