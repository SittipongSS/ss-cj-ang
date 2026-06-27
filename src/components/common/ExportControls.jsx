import { useState, useRef, useEffect } from 'react';
import { Download, Image as ImageIcon, FileText, ChevronDown } from 'lucide-react';
import { exportElement } from '../../utils/exportUtils';

export default function ExportControls({ targetRef, filename = 'export' }) {
  const [isOpen, setIsOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [dropdownPos, setDropdownPos] = useState({ top: 0, right: 0 });
  const btnRef = useRef(null);
  const dropdownRef = useRef(null);

  // คำนวณตำแหน่ง dropdown เมื่อเปิด (ใช้ fixed เพื่อหนี overflow:hidden)
  const openDropdown = () => {
    if (btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      setDropdownPos({
        top: rect.bottom + 4,
        right: window.innerWidth - rect.right,
      });
    }
    setIsOpen(true);
  };

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (
        dropdownRef.current && !dropdownRef.current.contains(e.target) &&
        btnRef.current && !btnRef.current.contains(e.target)
      ) {
        setIsOpen(false);
      }
    };
    const handleScroll = () => setIsOpen(false);
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, []);

  const handleExport = async (type) => {
    if (!targetRef.current) {
      alert('ไม่พบพื้นที่ที่จะ Export กรุณาลองใหม่');
      return;
    }
    setIsOpen(false);
    setIsExporting(true);
    try {
      await exportElement(targetRef.current, filename, type);
    } catch (err) {
      console.error('Export error:', err);
      alert('เกิดข้อผิดพลาดในการ Export: ' + (err.message || 'Unknown error'));
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <>
      <button
        ref={btnRef}
        className="btn btn-secondary"
        onClick={() => isOpen ? setIsOpen(false) : openDropdown()}
        disabled={isExporting}
        style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', padding: '6px 12px', borderRadius: 'var(--radius)', position: 'relative', zIndex: 1 }}
      >
        {isExporting ? (
          <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span className="spinner-border" style={{ width: '12px', height: '12px', borderWidth: '2px', animation: 'spin 1s linear infinite' }} />
            กำลังเตรียมไฟล์...
          </span>
        ) : (
          <>
            <Download size={14} /> ส่งออก (Export) <ChevronDown size={14} />
          </>
        )}
      </button>

      {isOpen && (
        <div
          ref={dropdownRef}
          style={{
            position: 'fixed',
            top: dropdownPos.top,
            right: dropdownPos.right,
            background: 'var(--panel)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius)',
            boxShadow: '0 4px 16px rgba(0,0,0,0.15)',
            minWidth: '180px',
            zIndex: 9999,
            overflow: 'hidden',
          }}
        >
          <button
            onClick={() => handleExport('png')}
            style={{
              display: 'flex', alignItems: 'center', gap: '8px', width: '100%', padding: '10px 16px',
              border: 'none', background: 'transparent', textAlign: 'left', cursor: 'pointer',
              fontSize: '13px', color: 'var(--text-1)', borderBottom: '1px solid var(--border)'
            }}
          >
            <ImageIcon size={14} color="var(--blue)" /> รูปภาพ (PNG)
          </button>
          <button
            onClick={() => handleExport('pdf')}
            style={{
              display: 'flex', alignItems: 'center', gap: '8px', width: '100%', padding: '10px 16px',
              border: 'none', background: 'transparent', textAlign: 'left', cursor: 'pointer',
              fontSize: '13px', color: 'var(--text-1)'
            }}
          >
            <FileText size={14} color="var(--red)" /> เอกสาร (PDF)
          </button>
        </div>
      )}
    </>
  );
}
