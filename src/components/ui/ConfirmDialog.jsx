
export default function ConfirmDialog({ isOpen, title, message, confirmLabel = 'ยืนยัน', cancelLabel = 'ยกเลิก', confirmVariant = 'danger', onConfirm, onCancel }) {
  if (!isOpen) return null;
  
  const confirmStyle = {
    padding: '0.625rem 1.25rem',
    borderRadius: '8px',
    border: 'none',
    fontSize: '0.9375rem',
    fontWeight: '600',
    cursor: 'pointer',
    fontFamily: 'inherit',
    background: confirmVariant === 'danger' ? '#dc2626' : 'var(--text-primary, #1a1a18)',
    color: '#fff',
    transition: 'opacity 0.15s'
  };
  
  return (
    <div className="overlay" style={{
      zIndex: 9999,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: '1rem'
    }} onClick={onCancel}>
      <div className="glass-panel glow-gold" style={{
        borderRadius: '16px',
        padding: '1.75rem',
        maxWidth: '400px',
        width: '100%',
        boxShadow: '0 20px 60px rgba(0,0,0,0.2)',
        border: '1px solid var(--border-primary, #e0deda)'
      }} onClick={e => e.stopPropagation()}>
        <h3 style={{ margin: '0 0 0.75rem', fontSize: '1.0625rem', fontWeight: '600', color: 'var(--text-primary, #1a1a18)' }}>
          {title}
        </h3>
        <p style={{ margin: '0 0 1.5rem', fontSize: '0.9375rem', color: 'var(--text-secondary, #6b6b65)', lineHeight: 1.6 }}>
          {message}
        </p>
        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
          <button onClick={onCancel} style={{
            padding: '0.625rem 1.25rem', borderRadius: '8px',
            border: '1.5px solid var(--border-primary, #e0deda)',
            background: 'transparent', color: 'var(--text-primary, #1a1a18)',
            fontSize: '0.9375rem', fontWeight: '500', cursor: 'pointer', fontFamily: 'inherit'
          }}>{cancelLabel}</button>
          <button onClick={onConfirm} style={confirmStyle}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}
