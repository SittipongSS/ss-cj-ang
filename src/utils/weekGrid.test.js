import { describe, it, expect } from 'vitest';
import { weekOfDay, cellKey, buildWeekColumns, autoCellsForTask, filledCellsForTask } from './weekGrid';

describe('weekOfDay', () => {
  it('แบ่งสัปดาห์ตามวันของเดือน (W1=1-7, W2=8-14, ...)', () => {
    expect(weekOfDay(1)).toBe(1);
    expect(weekOfDay(7)).toBe(1);
    expect(weekOfDay(8)).toBe(2);
    expect(weekOfDay(15)).toBe(3);
    expect(weekOfDay(28)).toBe(4);
    expect(weekOfDay(31)).toBe(5);
  });
});

describe('cellKey', () => {
  it('สร้าง key รูปแบบ ปี-เดือน(0-based)-Wn', () => {
    expect(cellKey(2026, 2, 1)).toBe('2026-2-W1');
  });
});

describe('buildWeekColumns', () => {
  it('คืน columns/months ว่างเมื่อช่วงไม่ถูกต้อง', () => {
    expect(buildWeekColumns(NaN, NaN)).toEqual({ months: [], columns: [] });
    const end = new Date('2026-01-01').getTime();
    const start = new Date('2026-02-01').getTime();
    expect(buildWeekColumns(start, end)).toEqual({ months: [], columns: [] }); // end < start
  });
  it('สร้างคอลัมน์เฉพาะสัปดาห์ที่มีวันจริง', () => {
    const start = new Date('2026-01-05').getTime(); // W1
    const end = new Date('2026-01-20').getTime();    // W3
    const { months, columns } = buildWeekColumns(start, end);
    expect(months).toHaveLength(1);
    expect(columns.map(c => c.week)).toEqual([1, 2, 3]);
  });
});

describe('autoCellsForTask / filledCellsForTask', () => {
  it('คืนเซ็ตว่างเมื่อวันที่ไม่ถูกต้อง', () => {
    expect(autoCellsForTask({ startDate: 'x', finishDate: 'y' }).size).toBe(0);
  });
  it('ครอบคลุมช่องสัปดาห์จาก start→finish', () => {
    const cells = autoCellsForTask({ startDate: '2026-01-05', finishDate: '2026-01-15' });
    expect(cells.has('2026-0-W1')).toBe(true); // 5 ม.ค.
    expect(cells.has('2026-0-W2')).toBe(true); // 8-14
    expect(cells.has('2026-0-W3')).toBe(true); // 15
  });
  it('filledCellsForTask เคารพ cellsOverride ถ้ามี', () => {
    const override = ['2026-0-W2'];
    const cells = filledCellsForTask({ startDate: '2026-01-05', finishDate: '2026-01-15', cellsOverride: override });
    expect([...cells]).toEqual(override);
  });
});
