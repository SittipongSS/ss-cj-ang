import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';

export default function LoginPage() {
  const { loginWithEmail, authLoading, authError } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [localError, setLocalError] = useState('');

  const handleEmailLogin = async (e) => {
    e.preventDefault();
    setLocalError('');
    if (!email || !password) return;

    if (!email.toLowerCase().endsWith('@scentandsense.co.th')) {
      setLocalError('อนุญาตให้เข้าใช้งานด้วยอีเมล @scentandsense.co.th เท่านั้น');
      return;
    }

    setLoading(true);
    await loginWithEmail(email, password);
    setLoading(false);
  };

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'var(--bg-primary, #f7f6f2)',
      padding: '1rem'
    }}>
      <div style={{
        width: '100%',
        maxWidth: '400px'
      }}>
        {/* Logo & Brand */}
        <div style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
          <img
            src="/logo.png"
            alt="Scent & Sense"
            style={{ height: '90px', width: 'auto', marginBottom: '1rem', objectFit: 'contain' }}
          />
          <p style={{
            fontSize: '0.875rem',
            color: 'var(--text-secondary, #6b6b65)',
            margin: 0
          }}>ระบบติดตาม Forecast & PO - SAHAMIT</p>
        </div>

        {/* Login Card */}
        <div style={{
          background: 'var(--bg-card, #fff)',
          borderRadius: '16px',
          padding: '2rem',
          border: '1px solid var(--border-primary, #e0deda)',
          boxShadow: '0 4px 24px rgba(0,0,0,0.06)'
        }}>
          <h2 style={{
            fontSize: '1.125rem',
            fontWeight: '600',
            color: 'var(--text-primary, #1a1a18)',
            margin: '0 0 1.5rem',
            textAlign: 'center'
          }}>เข้าสู่ระบบ</h2>

          {/* Error message */}
          {(authError || localError) && (
            <div style={{
              background: '#fef2f2',
              border: '1px solid #fecaca',
              borderRadius: '8px',
              padding: '0.75rem 1rem',
              marginBottom: '1rem',
              color: '#dc2626',
              fontSize: '0.875rem'
            }}>
              {localError || (authError === 'Invalid login credentials'
                ? 'อีเมลหรือรหัสผ่านไม่ถูกต้อง'
                : authError)}
            </div>
          )}



          {/* Email/Password Form */}
          <form onSubmit={handleEmailLogin}>
            <div style={{ marginBottom: '1rem' }}>
              <label style={{
                display: 'block',
                fontSize: '0.875rem',
                fontWeight: '500',
                color: 'var(--text-primary, #1a1a18)',
                marginBottom: '0.375rem'
              }}>อีเมล</label>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="your@email.com"
                required
                style={{
                  width: '100%',
                  padding: '0.625rem 0.875rem',
                  borderRadius: '8px',
                  border: '1.5px solid var(--border-primary, #e0deda)',
                  background: 'var(--bg-primary, #f7f6f2)',
                  color: 'var(--text-primary, #1a1a18)',
                  fontSize: '0.9375rem',
                  outline: 'none',
                  boxSizing: 'border-box',
                  fontFamily: 'inherit',
                  transition: 'border-color 0.15s'
                }}
                onFocus={e => e.target.style.borderColor = 'var(--accent-primary, #2d6a4f)'}
                onBlur={e => e.target.style.borderColor = 'var(--border-primary, #e0deda)'}
              />
            </div>

            <div style={{ marginBottom: '1.5rem' }}>
              <label style={{
                display: 'block',
                fontSize: '0.875rem',
                fontWeight: '500',
                color: 'var(--text-primary, #1a1a18)',
                marginBottom: '0.375rem'
              }}>รหัสผ่าน</label>
              <div style={{ position: 'relative' }}>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  style={{
                    width: '100%',
                    padding: '0.625rem 2.75rem 0.625rem 0.875rem',
                    borderRadius: '8px',
                    border: '1.5px solid var(--border-primary, #e0deda)',
                    background: 'var(--bg-primary, #f7f6f2)',
                    color: 'var(--text-primary, #1a1a18)',
                    fontSize: '0.9375rem',
                    outline: 'none',
                    boxSizing: 'border-box',
                    fontFamily: 'inherit',
                    transition: 'border-color 0.15s'
                  }}
                  onFocus={e => e.target.style.borderColor = 'var(--accent-primary, #2d6a4f)'}
                  onBlur={e => e.target.style.borderColor = 'var(--border-primary, #e0deda)'}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(p => !p)}
                  style={{
                    position: 'absolute',
                    right: '0.75rem',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    color: 'var(--text-muted, #9b9b93)',
                    fontSize: '0.875rem',
                    padding: '0'
                  }}
                >
                  {showPassword ? '🙈' : '👁'}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || authLoading}
              style={{
                width: '100%',
                padding: '0.75rem 1rem',
                borderRadius: '10px',
                border: 'none',
                background: loading ? '#9b9b93' : 'var(--text-primary, #1a1a18)',
                color: '#fff',
                fontSize: '0.9375rem',
                fontWeight: '600',
                cursor: loading ? 'not-allowed' : 'pointer',
                transition: 'background 0.15s ease, transform 0.15s ease, box-shadow 0.15s ease',
                fontFamily: 'inherit'
              }}
            >
              {loading ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบ'}
            </button>
          </form>
        </div>

        <p style={{
          textAlign: 'center',
          marginTop: '1.5rem',
          fontSize: '0.8125rem',
          color: 'var(--text-muted, #9b9b93)'
        }}>สำหรับทีม Scent & Sense เท่านั้น</p>
      </div>
    </div>
  );
}
