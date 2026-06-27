import { useState, useRef, useEffect } from 'react';
import { ChevronDown, X } from 'lucide-react';

export default function MultiSelectDropdown({ options, selected, onChange, placeholder }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const toggle = (val) => onChange(selected.includes(val) ? selected.filter(v => v !== val) : [...selected, val]);

  const label = selected.length === 0
    ? placeholder
    : selected.length === 1
      ? selected[0]
      : `${selected.length} รายการ`;

  return (
    <div ref={ref} style={{ position: 'relative', display: 'inline-block' }}>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="premium-input"
        style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', width: '130px', justifyContent: 'space-between', background: selected.length > 0 ? 'color-mix(in oklab, var(--blue) 10%, var(--panel))' : undefined }}
      >
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: '12.5px', color: selected.length > 0 ? 'var(--blue)' : 'var(--text-2)' }}>{label}</span>
        <ChevronDown size={12} style={{ flexShrink: 0, opacity: 0.5, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }} />
      </button>
      {open && (
        <div style={{ position: 'absolute', top: 'calc(100% + 4px)', left: 0, zIndex: 200, background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: '8px', boxShadow: '0 8px 24px rgba(0,0,0,0.18)', minWidth: '160px', padding: '6px' }}>
          {options.map(opt => (
            <label key={opt} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 8px', borderRadius: '6px', cursor: 'pointer', fontSize: '12.5px', background: selected.includes(opt) ? 'var(--blue-soft)' : 'none' }}>
              <input type="checkbox" checked={selected.includes(opt)} onChange={() => toggle(opt)} style={{ cursor: 'pointer', accentColor: 'var(--blue)' }} />
              <span style={{ color: selected.includes(opt) ? 'var(--blue)' : 'var(--text)' }}>{opt}</span>
            </label>
          ))}
          {selected.length > 0 && (
            <button type="button" className="btn-clear-filter" onClick={() => { onChange([]); setOpen(false); }}
              style={{ width: '100%', marginTop: '4px', justifyContent: 'center', borderTop: '1px solid var(--border)', borderRadius: '0 0 6px 6px' }}>
              <X size={12} /> ล้างตัวกรอง
            </button>
          )}
        </div>
      )}
    </div>
  );
}
