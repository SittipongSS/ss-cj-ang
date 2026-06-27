
export function SkeletonLoader({ type = 'page' }) {
  if (type === 'card') {
    return (
      <div className="skeleton-card" style={{ padding: '20px', background: 'var(--panel)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border)' }}>
        <div className="skeleton-box" style={{ width: '40%', height: '14px', marginBottom: '16px', borderRadius: '4px' }}></div>
        <div className="skeleton-box" style={{ width: '100%', height: '32px', marginBottom: '12px', borderRadius: '4px' }}></div>
        <div className="skeleton-box" style={{ width: '80%', height: '12px', borderRadius: '4px' }}></div>
      </div>
    );
  }

  if (type === 'table') {
    return (
      <div className="skeleton-table" style={{ background: 'var(--panel)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border)', overflow: 'hidden' }}>
        <div style={{ padding: '16px', borderBottom: '1px solid var(--border)', display: 'flex', gap: '16px' }}>
          <div className="skeleton-box" style={{ width: '150px', height: '24px', borderRadius: '4px' }}></div>
          <div className="skeleton-box" style={{ width: '100px', height: '24px', borderRadius: '4px', marginLeft: 'auto' }}></div>
        </div>
        <div style={{ padding: '0 16px' }}>
          {[...Array(5)].map((_, i) => (
            <div key={i} style={{ display: 'flex', gap: '16px', padding: '16px 0', borderBottom: i < 4 ? '1px solid var(--border)' : 'none' }}>
              <div className="skeleton-box" style={{ width: '40px', height: '16px', borderRadius: '4px' }}></div>
              <div className="skeleton-box" style={{ width: '30%', height: '16px', borderRadius: '4px' }}></div>
              <div className="skeleton-box" style={{ width: '20%', height: '16px', borderRadius: '4px' }}></div>
              <div className="skeleton-box" style={{ width: '15%', height: '16px', borderRadius: '4px', marginLeft: 'auto' }}></div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Default 'page' skeleton
  return (
    <div className="skeleton-page" style={{ padding: '24px', width: '100%', maxWidth: '1200px', margin: '0 auto' }}>
      <div className="skeleton-header" style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '24px' }}>
        <div>
          <div className="skeleton-box" style={{ width: '200px', height: '28px', marginBottom: '8px', borderRadius: '6px' }}></div>
          <div className="skeleton-box" style={{ width: '300px', height: '14px', borderRadius: '4px' }}></div>
        </div>
        <div className="skeleton-box" style={{ width: '120px', height: '36px', borderRadius: '6px' }}></div>
      </div>
      
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: '16px', marginBottom: '24px' }}>
        <SkeletonLoader type="card" />
        <SkeletonLoader type="card" />
        <SkeletonLoader type="card" />
        <SkeletonLoader type="card" />
      </div>

      <SkeletonLoader type="table" />
    </div>
  );
}
