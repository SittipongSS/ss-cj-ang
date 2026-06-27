import React from 'react';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error('ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center',
          padding: '3rem', textAlign: 'center', gap: '1rem'
        }}>
          <div style={{ fontSize: '2.5rem' }}>⚠️</div>
          <h2 style={{ margin: 0, fontSize: '1.125rem', fontWeight: '600', color: 'var(--text-primary, #1a1a18)' }}>
            เกิดข้อผิดพลาด
          </h2>
          <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--text-secondary, #6b6b65)', maxWidth: '360px' }}>
            {this.state.error?.message || 'มีบางอย่างผิดพลาด กรุณาลองใหม่'}
          </p>
          <button
            onClick={() => this.setState({ hasError: false, error: null })}
            style={{
              padding: '0.625rem 1.25rem', borderRadius: '8px',
              border: '1.5px solid var(--border-primary, #e0deda)',
              background: 'transparent', color: 'var(--text-primary, #1a1a18)',
              fontSize: '0.875rem', fontWeight: '500', cursor: 'pointer', fontFamily: 'inherit'
            }}
          >
            ลองใหม่
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
