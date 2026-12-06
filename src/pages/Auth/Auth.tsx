import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import AuthPanel from '../../components/auth/AuthPanel';

export default function Auth() {
  const { isLoggedIn } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (isLoggedIn) navigate('/my-account');
  }, [isLoggedIn, navigate]);

  return (
    <main className="auth-main">
      <div className="auth-container">
        <div className="auth-card auth-card-premium">
          <div className="auth-card-inner">
            <AuthPanel onSuccess={() => navigate('/my-account')} />
          </div>
        </div>
        <p className="auth-trust-note">
          <i className="bi bi-shield-lock" aria-hidden="true"></i>
          Secure account access powered by ShopPrime
        </p>
      </div>
    </main>
  );
}
