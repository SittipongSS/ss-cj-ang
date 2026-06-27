import { describe, it, expect, beforeEach } from 'vitest';
import {
  setHolidays,
  isBusinessDay,
  addBusinessDays,
  countBusinessDays,
  toLocalISODate,
  formatDate,
} from './dateHelpers';

// ใช้ชุดวันหยุดที่ควบคุมได้ในเทสต์ (1 ม.ค. 2026 = วันขึ้นปีใหม่)
const TEST_HOLIDAYS = ['2026-01-01'];
beforeEach(() => setHolidays(TEST_HOLIDAYS));

describe('isBusinessDay', () => {
  it('เสาร์/อาทิตย์ ไม่ใช่วันทำการ', () => {
    expect(isBusinessDay(new Date('2026-01-03'))).toBe(false); // เสาร์
    expect(isBusinessDay(new Date('2026-01-04'))).toBe(false); // อาทิตย์
  });
  it('วันธรรมดาเป็นวันทำการ', () => {
    expect(isBusinessDay(new Date('2026-01-05'))).toBe(true); // จันทร์
  });
  it('วันหยุดนักขัตฤกษ์ไม่ใช่วันทำการ', () => {
    expect(isBusinessDay(new Date('2026-01-01'))).toBe(false);
  });
});

describe('addBusinessDays', () => {
  it('บวกวันทำการข้ามสุดสัปดาห์', () => {
    // ศุกร์ 2026-01-09 + 1 วันทำการ → จันทร์ 2026-01-12 (ข้าม ส-อา)
    const r = addBusinessDays(new Date('2026-01-09'), 1);
    expect(toLocalISODate(r)).toBe('2026-01-12');
  });
  it('บวก 0 วัน คืนวันเดิม', () => {
    const r = addBusinessDays(new Date('2026-01-05'), 0);
    expect(toLocalISODate(r)).toBe('2026-01-05');
  });
  it('ข้ามวันหยุดนักขัตฤกษ์ด้วย', () => {
    // พุธ 2025-12-31 + 1 วันทำการ; 1 ม.ค. หยุด → 2 ม.ค. (ศุกร์)
    const r = addBusinessDays(new Date('2025-12-31'), 1);
    expect(toLocalISODate(r)).toBe('2026-01-02');
  });
});

describe('countBusinessDays', () => {
  it('นับวันทำการ (ไม่รวมวันเริ่ม รวมวันจบ) ในสัปดาห์เดียว', () => {
    // จันทร์→ศุกร์ = 4 วันทำการ
    expect(countBusinessDays(new Date('2026-01-05'), new Date('2026-01-09'))).toBe(4);
  });
  it('ข้ามสุดสัปดาห์ไม่นับ ส-อา', () => {
    // จันทร์ 5 → จันทร์ 12 = 5 วันทำการ (อ-ศ ของสัปดาห์ + จันทร์ถัดไป)
    expect(countBusinessDays(new Date('2026-01-05'), new Date('2026-01-12'))).toBe(5);
  });
  it('คืนค่าติดลบเมื่อ end < start', () => {
    expect(countBusinessDays(new Date('2026-01-09'), new Date('2026-01-05'))).toBe(-4);
  });
});

describe('round-trip: finish → duration → finish (กันบั๊ก off-by-one ของ ProjectDocumentView)', () => {
  // ProjectContext คำนวณ finish = addBusinessDays(start, durationDays - 1)
  // ProjectDocumentView แปลง finish กลับเป็น durationDays = countBusinessDays(start, finish) + 1
  const businessDaysBetween = (s, f) => countBusinessDays(new Date(s), new Date(f)) + 1;
  const recomputeFinish = (start, dur) => toLocalISODate(addBusinessDays(new Date(start), Math.max(0, dur - 1)));

  const cases = [
    ['2026-01-05', '2026-01-09'],
    ['2026-01-05', '2026-01-12'],
    ['2026-01-05', '2026-01-05'],
  ];
  it.each(cases)('start %s finish %s ครบวง', (start, finish) => {
    const dur = businessDaysBetween(start, finish);
    expect(recomputeFinish(start, dur)).toBe(finish);
  });
});

describe('formatDate', () => {
  it('จัดรูปแบบ DD/MM/YYYY', () => {
    expect(formatDate('2026-01-05')).toBe('05/01/2026');
  });
  it('ค่าว่างคืน -', () => {
    expect(formatDate('')).toBe('-');
    expect(formatDate(null)).toBe('-');
  });
});
