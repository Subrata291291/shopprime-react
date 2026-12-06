import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

type AuthMode = 'login' | 'register';

interface AuthPanelProps {
  onSuccess?: () => void;
  onForgotPassword?: () => void;
  inModal?: boolean;
}

export default function AuthPanel({ onSuccess, onForgotPassword, inModal = false }: AuthPanelProps) {
  const { login, register, loading } = useAuth();
  const [mode, setMode] = useState<AuthMode>('login');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [remember, setRemember] = useState(false);

  const isLogin = mode === 'login';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!username.trim()) {
      setError(isLogin ? 'Please enter your username or email.' : 'Please choose a username.');
      return;
    }
    if (!password.trim() || password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (!isLogin) {
      if (!email.trim() || !email.includes('@')) {
        setError('Please enter a valid email address.');
        return;
      }
    }

    const success = isLogin
      ? await login(username, password)
      : await register(username, email, password);

    if (success) {
      onSuccess?.();
    } else {
      setError(
        isLogin
          ? 'Invalid username or password. Please try again.'
          : 'Registration failed. This username or email may already be taken.'
      );
    }
  };

  const toggleMode = () => {
    setMode((prev) => (prev === 'login' ? 'register' : 'login'));
    setError('');
    setPassword('');
  };

  return (
    <div className={inModal ? 'auth-panel auth-panel-modal' : 'auth-panel'}>
      <div className="auth-header">
        <p className="auth-eyebrow">{isLogin ? 'Secure sign in' : 'New to Zyra Luxe'}</p>
        <h2 className="auth-title">{isLogin ? 'Welcome Back' : 'Create Your Account'}</h2>
        <p className="auth-subtitle">
          {isLogin
            ? 'Sign in to continue shopping with Zyra Luxe.'
            : 'Join Zyra Luxe and discover your next favourite products.'}
        </p>
      </div>

      <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
        <button
          type="button"
          role="tab"
          aria-selected={isLogin}
          className={`auth-tab ${isLogin ? 'active' : ''}`}
          onClick={() => { if (!isLogin) toggleMode(); }}
        >
          Sign In
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={!isLogin}
          className={`auth-tab ${!isLogin ? 'active' : ''}`}
          onClick={() => { if (isLogin) toggleMode(); }}
        >
          Register
        </button>
      </div>

      {error && (
        <div className="auth-error" role="alert">
          <i className="bi bi-exclamation-circle-fill" aria-hidden="true"></i>
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="auth-form" autoComplete="off" noValidate>
        <label className="auth-field">
          <span className="auth-field-label">{isLogin ? 'Username or email' : 'Username'}</span>
          <div className="auth-input-group">
            <i className="bi bi-person auth-input-icon" aria-hidden="true"></i>
            <input
              type="text"
              placeholder={isLogin ? 'Enter your username or email' : 'Choose a username'}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete={isLogin ? 'username' : 'new-username'}
              name="username"
            />
          </div>
        </label>

        {!isLogin && (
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
        )}

        <label className="auth-field">
          <span className="auth-field-label">Password</span>
          <div className="auth-input-group">
            <i className="bi bi-lock auth-input-icon" aria-hidden="true"></i>
            <input
              type={showPassword ? 'text' : 'password'}
              placeholder={isLogin ? 'Enter your password' : 'Create a password (min 8 characters)'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={isLogin ? 'current-password' : 'new-password'}
              name="password"
            />
            <button
              type="button"
              className="auth-pw-toggle"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
            >
              <i className={`bi ${showPassword ? 'bi-eye-slash' : 'bi-eye'}`} aria-hidden="true"></i>
            </button>
          </div>
          {!isLogin && (
            <span className="auth-field-hint">Use at least 8 characters for a secure password.</span>
          )}
        </label>

        {isLogin && (
          <div className="auth-row">
            <label className="auth-checkbox">
              <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
              <span>Remember me</span>
            </label>
            {onForgotPassword ? (
              <button type="button" className="auth-link-btn" onClick={onForgotPassword}>
                Forgot password?
              </button>
            ) : (
              <Link className="auth-link-btn" to="/forgot-password">
                Forgot password?
              </Link>
            )}
          </div>
        )}

        <button type="submit" className="auth-submit-btn" disabled={loading}>
          {loading ? (
            <>
              <span className="auth-spinner" aria-hidden="true"></span>
              {isLogin ? 'Signing in...' : 'Creating account...'}
            </>
          ) : (
            <>{isLogin ? 'Sign In' : 'Create Account'}</>
          )}
        </button>
      </form>

      <div className="auth-footer-text">
        {isLogin ? (
          <span>
            Don&apos;t have an account?{' '}
            <button type="button" className="auth-link-btn auth-toggle-btn" onClick={toggleMode}>
              Create one
            </button>
          </span>
        ) : (
          <span>
            Already have an account?{' '}
            <button type="button" className="auth-link-btn auth-toggle-btn" onClick={toggleMode}>
              Sign in
            </button>
          </span>
        )}
      </div>
    </div>
  );
}

