import { useState, useRef, useEffect } from 'react';
import { ChevronDown } from 'lucide-react';

export default function SearchableSelect({
  value,
  onChange,
  options, // array of strings or {value, label}
  placeholder = 'พิมพ์เพื่อค้นหา...',
  disabled = false,
  required = false
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState(value || '');
  const wrapperRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    setQuery(value || '');
  }, [value]);

  useEffect(() => {
    function handleClickOutside(event) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const normalizedOptions = options.map(opt =>
    typeof opt === 'string' ? { value: opt, label: opt } : opt
  );

  const filteredOptions = normalizedOptions.filter(opt =>
    (opt.label || opt.value || '').toLowerCase().includes(query.toLowerCase())
  );

  const handleSelect = (selectedValue) => {
    setQuery(selectedValue);
    onChange(selectedValue);
    setIsOpen(false);
  };

  const handleInputChange = (e) => {
    const val = e.target.value;
    setQuery(val);
    if (val === '') {
      onChange(''); // clear selection when empty
    }
    setIsOpen(true);
  };

  const handleBlur = () => {
    // revert query to the currently selected value's label
    const selectedOpt = normalizedOptions.find(o => o.value === value);
    setQuery(selectedOpt ? selectedOpt.label : (value || ''));
  };

  return (
    <div ref={wrapperRef} style={{ position: 'relative', width: '100%' }}>
      <div style={{ position: 'relative' }}>
        <input
          ref={inputRef}
          type="text"
          className="premium-input"
          style={{ width: '100%', paddingRight: '32px' }}
          value={query}
          onChange={handleInputChange}
          onFocus={() => setIsOpen(true)}
          onBlur={handleBlur}
          placeholder={placeholder}
          disabled={disabled}
          required={required}
        />
        <div
          style={{
            position: 'absolute',
            right: '8px',
            top: '50%',
            transform: 'translateY(-50%)',
            pointerEvents: 'none',
            color: 'var(--text-3)'
          }}
        >
          <ChevronDown size={16} />
        </div>
      </div>

      {isOpen && !disabled && (
        <div
          className="glass-panel"
          style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            right: 0,
            marginTop: '4px',
            maxHeight: '240px',
            overflowY: 'auto',
            zIndex: 1000,
            padding: '4px',
            background: 'var(--panel)'
          }}
        >
          {filteredOptions.length === 0 ? (
            <div style={{ padding: '8px 12px', fontSize: '13px', color: 'var(--text-3)', textAlign: 'center' }}>
              ไม่พบข้อมูล
            </div>
          ) : (
            filteredOptions.map((opt, i) => (
              <div
                key={`${opt.value}-${i}`}
                onMouseDown={(e) => {
                  e.preventDefault(); // prevent blur
                  handleSelect(opt.value);
                }}
                style={{
                  padding: '8px 12px',
                  fontSize: '13px',
                  color: 'var(--text)',
                  cursor: 'pointer',
                  borderRadius: '4px',
                  transition: 'background 0.1s'
                }}
                onMouseEnter={(e) => (e.target.style.background = 'var(--panel-2)')}
                onMouseLeave={(e) => (e.target.style.background = 'transparent')}
              >
                {opt.label}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
