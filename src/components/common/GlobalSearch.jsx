import { useState, useEffect, useRef } from 'react';
import { Search, Package, FileSpreadsheet, FileCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useTracking } from '../../context/TrackingContext';

export default function GlobalSearch() {
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const { products, pos, forecasts } = useTracking();
  const navigate = useNavigate();
  const wrapperRef = useRef(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (path) => {
    navigate(path);
    setQuery('');
    setIsOpen(false);
  };

  // Search logic
  const searchLower = query.toLowerCase();
  
  const matchedProducts = query ? (products || []).filter(p => 
    (p.sku && p.sku.toLowerCase().includes(searchLower)) || 
    (p.name && p.name.toLowerCase().includes(searchLower))
  ).slice(0, 5) : [];

  // Group POs to avoid showing duplicate PO numbers if they have multiple items
  const matchedPOs = [];
  if (query && pos) {
    const seenPOs = new Set();
    for (const po of pos) {
      if ((po.poNumber && po.poNumber.toLowerCase().includes(searchLower)) ||
          (po.sku && po.sku.toLowerCase().includes(searchLower))) {
        if (!seenPOs.has(po.poNumber)) {
          seenPOs.add(po.poNumber);
          matchedPOs.push(po);
          if (matchedPOs.length >= 5) break;
        }
      }
    }
  }

  // Group Forecasts by SKU
  const matchedForecasts = [];
  if (query && forecasts) {
    const seenForecasts = new Set();
    for (const f of forecasts) {
      if (f.sku && f.sku.toLowerCase().includes(searchLower)) {
        if (!seenForecasts.has(f.sku)) {
          seenForecasts.add(f.sku);
          matchedForecasts.push(f);
          if (matchedForecasts.length >= 5) break;
        }
      }
    }
  }

  const hasResults = matchedProducts.length > 0 || matchedPOs.length > 0 || matchedForecasts.length > 0;

  return (
    <div className="global-search-container" ref={wrapperRef}>
      <div className={`search-glass global-search-input ${isOpen && query ? 'active' : ''}`}>
        <Search size={16} color="var(--text-3)" />
        <input
          type="text"
          placeholder="ค้นหา SKU, สินค้า, หรือ PO..."
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
        />
      </div>

      {isOpen && query && (
        <div className="global-search-dropdown glass-panel">
          {!hasResults ? (
            <div className="global-search-empty">ไม่พบผลลัพธ์สำหรับ "{query}"</div>
          ) : (
            <div className="global-search-results">
              {matchedProducts.length > 0 && (
                <div className="global-search-section">
                  <div className="global-search-section-title">
                    <Package size={14} /> สินค้า (Products)
                  </div>
                  {matchedProducts.map(p => (
                    <div key={p.sku} className="global-search-item" onClick={() => handleSelect(`/products/${encodeURIComponent(p.sku)}`)}>
                      <div className="gs-item-title">{p.sku}</div>
                      <div className="gs-item-desc">{p.name}</div>
                    </div>
                  ))}
                </div>
              )}

              {matchedPOs.length > 0 && (
                <div className="global-search-section">
                  <div className="global-search-section-title">
                    <FileCheck size={14} /> ใบสั่งซื้อ (POs)
                  </div>
                  {matchedPOs.map(po => (
                    <div key={po.id || po.poNumber} className="global-search-item" onClick={() => handleSelect(`/pos/${encodeURIComponent(po.poNumber)}`)}>
                      <div className="gs-item-title">{po.poNumber}</div>
                      <div className="gs-item-desc">
                        {po.sku && po.sku.toLowerCase().includes(searchLower) ? `เจอ SKU: ${po.sku}` : 'ตรงกับเลขที่ PO'}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {matchedForecasts.length > 0 && (
                <div className="global-search-section">
                  <div className="global-search-section-title">
                    <FileSpreadsheet size={14} /> แผนงาน (Forecasts)
                  </div>
                  {matchedForecasts.map(f => (
                    <div key={f.id || f.sku} className="global-search-item" onClick={() => handleSelect(`/forecasts/${encodeURIComponent(f.sku)}`)}>
                      <div className="gs-item-title">{f.sku}</div>
                      <div className="gs-item-desc">ดูข้อมูลแผนคาดการณ์ของสินค้านี้</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
