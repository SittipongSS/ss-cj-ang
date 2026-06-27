import { useState, useRef, useMemo } from 'react';
import {
  Download,
  Upload,
  FileSpreadsheet,
  X,
  AlertCircle,
  CheckCircle
} from 'lucide-react';
import { downloadTemplate, parseXlsxFile, validateRows } from '../utils/xlsxHelpers';
import ConfirmDialog from './ui/ConfirmDialog';
import { useConfirmDialog } from '../hooks/useConfirmDialog';

/**
 * Shared importer that supports:
 *  - Download .xlsx template seeded with latest data
 *  - Upload .xlsx and parse back into rows
 *  - Inline grid editor (Excel-like table)
 *
 * Props:
 *   open, onClose
 *   title, description
 *   sheetName, fileName
 *   columns: [{ key, label, type: 'text'|'number'|'date'|'month', required, options, width }]
 *   currentRows: latest rows to seed template/grid
 *   extraFields: [{ key, label, type, defaultValue }]  (e.g. updateDate)
 *   instructions: array of strings for README sheet
 *   onImport: (rows, extras, mode) => void   mode: 'upsert' | 'replace'
 */
export default function BulkImporter({
  open,
  onClose,
  title,
  description,
  sheetName,
  fileName,
  columns,
  currentRows = [],
  extraFields = [],
  instructions = [],
  onImport,
  glowClass = 'glow-emerald'
}) {
  const [tab, setTab] = useState('upload'); // 'upload' | 'download'
  const { showConfirm, confirmDialogProps } = useConfirmDialog();
  const [extras, setExtras] = useState(() => {
    const init = {};
    extraFields.forEach(f => { init[f.key] = f.defaultValue ?? ''; });
    return init;
  });
  const [parsedFromFile, setParsedFromFile] = useState(null);
  const [parseError, setParseError] = useState('');
  const [parsedFileName, setParsedFileName] = useState('');
  const [showValidation, setShowValidation] = useState(false);
  const fileInputRef = useRef(null);

  const validationErrors = useMemo(() => {
    if (!parsedFromFile || parsedFromFile.length === 0) return [];
    const nonEmpty = parsedFromFile.filter(r => columns.some(c => r[c.key] !== '' && r[c.key] !== undefined && r[c.key] !== null));
    return validateRows(nonEmpty, columns);
  }, [parsedFromFile, columns]);

  const getDuplicates = (rows) => {
    const keyColumns = columns.filter(c => c.required && c.type !== 'number');
    const seen = {};
    const dupeRows = [];
    rows.forEach((row, idx) => {
      const key = keyColumns.map(c => row[c.key]).join('|');
      if (key in seen) {
        dupeRows.push(idx + 1);
      } else {
        seen[key] = idx + 1;
      }
    });
    return dupeRows;
  };

  const activeRows = useMemo(() => {
    if (!parsedFromFile) return [];
    return parsedFromFile.filter(r => columns.some(c => r[c.key] !== '' && r[c.key] !== undefined && r[c.key] !== null));
  }, [parsedFromFile, columns]);

  if (!open) return null;

  const handleDownloadTemplate = () => {
    downloadTemplate({
      fileName,
      sheetName,
      columns,
      currentRows,
      instructions
    });
  };

  const handleFileSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParseError('');
    setParsedFromFile(null);
    setParsedFileName(file.name);
    try {
      const rows = await parseXlsxFile(file, columns, sheetName);
      if (rows.length === 0) {
        setParseError('ไม่พบข้อมูลในไฟล์ที่อัปโหลด');
        return;
      }
      setParsedFromFile(rows);
    } catch (err) {
      setParseError(err.message || 'อ่านไฟล์ไม่สำเร็จ');
    }
  };

  const handleSubmit = async () => {
    if (activeRows.length === 0) {
      return; // ไม่มีข้อมูล — ปล่อยให้ UI แสดง validation แทน alert
    }

    // Duplicate check (advisory — let user decide)
    const dupeRows = getDuplicates(activeRows);
    if (dupeRows.length > 0) {
      const proceed = await showConfirm(
        'พบข้อมูลซ้ำ',
        `พบแถวที่มีข้อมูลซ้ำกัน (แถวที่ ${dupeRows.join(', ')}) ระบบจะนำค่าล่าสุดของแต่ละคู่เข้าไป ต้องการดำเนินการต่อหรือไม่?`
      );
      if (!proceed) return;
    }

    // Show validation errors if any
    setShowValidation(true);
    if (validationErrors.length > 0) return;

    onImport(activeRows, extras, 'upsert');
  };

  const tabs = [
    { id: 'upload', label: 'อัปโหลดไฟล์ Excel', icon: <Upload size={13} /> },
    { id: 'download', label: 'ดาวน์โหลด Template', icon: <Download size={13} /> }
  ];

  return (
    <div className={`glass-panel ${glowClass}`} style={{ padding: '24px', marginBottom: '24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px', gap: '12px' }}>
        <div>
          <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <FileSpreadsheet size={18} style={{ color: 'var(--text)', flexShrink: 0 }} />
            {title}
          </h3>
          {description && (
            <p style={{ fontSize: '12px', color: 'var(--text-2)', margin: '6px 0 0' }}>{description}</p>
          )}
        </div>
        <button type="button" className="btn btn-secondary" onClick={onClose} style={{ padding: '6px 10px' }}>
          <X size={14} />
        </button>
      </div>

      {/* Tab bar */}
      <div style={{ display: 'flex', gap: 0, borderBottom: '2px solid var(--border)', marginBottom: '20px' }}>
        {tabs.map(t => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className="btn"
            style={{
              padding: '10px 18px',
              fontSize: '12px',
              fontWeight: 600,
              color: tab === t.id ? 'var(--accent)' : 'var(--text-3)',
              background: 'transparent',
              border: 'none',
              borderBottom: tab === t.id ? '2px solid var(--accent)' : '2px solid transparent',
              marginBottom: '-2px',
              borderRadius: 0,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              height: 'auto',
              minWidth: 'auto'
            }}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {/* Extra fields (e.g. update date for Forecast) */}
      {extraFields.length > 0 && (
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginBottom: '16px' }}>
          {extraFields.map(f => (
            <div key={f.key} className="form-group" style={{ marginBottom: 0, minWidth: '200px' }}>
              <label>{f.label}</label>
              <input
                type={f.type || 'text'}
                className="premium-input"
                value={extras[f.key] || ''}
                onChange={(e) => setExtras(prev => ({ ...prev, [f.key]: e.target.value }))}
              />
            </div>
          ))}
        </div>
      )}

      {/* Tab: Download */}
      {tab === 'download' && (
        <div style={{ padding: '20px', border: '1px dashed var(--border)', borderRadius: 'var(--radius)', textAlign: 'center' }}>
          <FileSpreadsheet size={36} style={{ color: 'var(--green)', marginBottom: '10px' }} />
          <h4 style={{ margin: '0 0 6px' }}>ดาวน์โหลด Template Excel (.xlsx)</h4>
          <p style={{ fontSize: '12.5px', color: 'var(--text-2)', marginBottom: '14px' }}>
            ไฟล์เทมเพลตจะมี <strong>ข้อมูลล่าสุดในระบบ ({currentRows.length} รายการ)</strong> เตรียมพร้อมไว้แล้ว<br/>
            สามารถแก้ตัวเลข/เพิ่มแถวใหม่ใน Excel แล้วอัปโหลดกลับเข้ามาทับได้
          </p>
          <button type="button" className="btn btn-primary" onClick={handleDownloadTemplate}>
            <Download size={14} />
            <span>ดาวน์โหลด {fileName}</span>
          </button>
        </div>
      )}

      {/* Tab: Upload */}
      {tab === 'upload' && (
        <div>
          <div style={{ padding: '20px', border: '1px dashed var(--border)', borderRadius: 'var(--radius)', textAlign: 'center', marginBottom: '16px' }}>
            <Upload size={32} style={{ color: 'var(--accent)', marginBottom: '8px' }} />
            <h4 style={{ margin: '0 0 6px' }}>เลือกไฟล์ Excel (.xlsx / .xls / .csv) ที่กรอกแล้ว</h4>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileSelect}
              style={{ display: 'none' }}
            />
            <div style={{ display: 'flex', justifyContent: 'center', gap: '8px', marginTop: '10px' }}>
              <button type="button" className="btn btn-secondary" onClick={() => fileInputRef.current?.click()}>
                <FileSpreadsheet size={14} />
                <span>เลือกไฟล์...</span>
              </button>
              <button type="button" className="btn btn-secondary" onClick={handleDownloadTemplate}>
                <Download size={14} />
                <span>ดาวน์โหลด Template</span>
              </button>
            </div>
            {parsedFileName && !parseError && (
              <div style={{ marginTop: '12px', fontSize: '12px', color: 'var(--green)' }}>
                <CheckCircle size={12} /> ไฟล์: <strong>{parsedFileName}</strong> ({parsedFromFile?.length || 0} แถว)
              </div>
            )}
            {parseError && (
              <div style={{ marginTop: '12px', fontSize: '12px', color: 'var(--red)' }}>
                <AlertCircle size={12} /> {parseError}
              </div>
            )}
          </div>

          {parsedFromFile && parsedFromFile.length > 0 && (
            <PreviewTable rows={parsedFromFile} columns={columns} errors={validationErrors} />
          )}
        </div>
      )}

      {/* Validation errors — shown only after submit attempt */}
      {showValidation && validationErrors.length > 0 && (tab === 'upload' && parsedFromFile) && (
        <div style={{ marginTop: '16px', padding: '10px 14px', background: 'var(--red-soft)', border: '1px solid var(--red)', borderRadius: 'var(--radius)' }}>
          <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--red)', marginBottom: '6px' }}>
            <AlertCircle size={12} /> พบข้อผิดพลาด {validationErrors.length} จุด — กรุณาแก้ไขแล้วกดยืนยันอีกครั้ง:
          </div>
          <div style={{ fontSize: '11.5px', color: 'var(--red)', maxHeight: '120px', overflowY: 'auto' }}>
            {validationErrors.slice(0, 20).map((e, i) => (
              <div key={i}>แถวที่ {e.row}: {e.message}</div>
            ))}
            {validationErrors.length > 20 && <div>... และอีก {validationErrors.length - 20} จุด</div>}
          </div>
        </div>
      )}

      {/* Action footer */}
      {(tab === 'upload' && parsedFromFile) && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '20px', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-2)' }}>
            พร้อมนำเข้า <strong>{activeRows.length}</strong> รายการ
            {showValidation && validationErrors.length > 0 && <span style={{ color: 'var(--red)' }}> (มี error)</span>}
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-primary"
              disabled={activeRows.length === 0}
              onClick={() => handleSubmit()}
              title="เพิ่ม/อัปเดต โดยอิงคีย์หลัก"
            >
              <CheckCircle size={14} />
              <span>นำเข้าแบบ Upsert (แนะนำ)</span>
            </button>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              ยกเลิก
            </button>
          </div>
        </div>
      )}
      {confirmDialogProps && <ConfirmDialog {...confirmDialogProps} />}
    </div>
  );
}

function PreviewTable({ rows, columns, errors }) {
  return (
    <div className="premium-table-wrapper" style={{ maxHeight: '420px', overflowY: 'auto' }}>
      <table className="premium-table">
        <thead style={{ position: 'sticky', top: 0, background: 'var(--panel-2)' }}>
          <tr>
            <th style={{ width: '40px', textAlign: 'center' }}>#</th>
            {columns.map(c => <th key={c.key}>{c.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, idx) => {
            const rowErrs = errors.filter(e => e.row === idx + 1);
            const hasErr = rowErrs.length > 0;
            return (
              <tr key={idx} style={{ background: hasErr ? 'color-mix(in oklab, var(--red) 6%, transparent)' : undefined }}>
                <td style={{ textAlign: 'center', fontSize: '11px', color: 'var(--text-3)' }}>{idx + 1}</td>
                {columns.map(c => {
                  const cellErr = rowErrs.some(e => e.column === c.label);
                  return (
                    <td key={c.key} style={{ color: cellErr ? 'var(--red)' : undefined, fontWeight: cellErr ? 600 : undefined }}>
                      {row[c.key] !== '' && row[c.key] !== undefined && row[c.key] !== null ? String(row[c.key]) : <span style={{ opacity: 0.3 }}>—</span>}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
