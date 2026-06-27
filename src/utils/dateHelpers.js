/**
 * Generate an array of YYYY-MM month strings starting from the current month.
 * @param {number} count - number of months to generate (default 8)
 * @param {number} offsetMonths - how many months from now to start (default 0 = current month)
 * @returns {string[]} Array of 'YYYY-MM' strings
 */
export const getMonthRange = (count = 8, offsetMonths = 0) => {
  const months = [];
  const now = new Date();
  for (let i = offsetMonths; i < count + offsetMonths; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    months.push(`${year}-${month}`);
  }
  return months;
};

/**
 * Get the current month as YYYY-MM string
 */
export const getCurrentMonth = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
};

/**
 * Get a default delivery date (15th of next month) as YYYY-MM-DD string
 */
export const getDefaultDeliveryDate = () => {
  const d = new Date();
  d.setMonth(d.getMonth() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-15`;
};

/**
 * Get the next month as YYYY-MM string
 */
export const getNextMonth = () => {
  const d = new Date();
  d.setMonth(d.getMonth() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

// ============================================================
// Business-day helpers (สำหรับคำนวณ LD ผลิต 60/90 วันทำการ)
// ============================================================

/**
 * วันหยุดนักขัตฤกษ์ไทย (รวมวันหยุดชดเชย) — hardcode ปี 2025-2026 ก่อน
 *
 * ⚠ ต้องตรวจสอบ/อัปเดตตามประกาศคณะรัฐมนตรีจริงทุกปี
 *   (โดยเฉพาะวันสำคัญทางพุทธศาสนาที่เลื่อนทุกปี + วันหยุดชดเชย)
 *   ภายหลังจะย้ายไปเก็บใน Supabase table `holidays` ให้ admin แก้เองได้
 *
 * รูปแบบ: 'YYYY-MM-DD'
 */
export const THAI_HOLIDAYS = new Set([
  // ----- 2025 -----
  '2025-01-01', // วันขึ้นปีใหม่
  '2025-02-12', // วันมาฆบูชา
  '2025-04-07', // ชดเชยวันจักรี (6 เม.ย. ตรงวันอาทิตย์)
  '2025-04-14', // วันสงกรานต์
  '2025-04-15', // วันสงกรานต์
  '2025-04-16', // ชดเชยวันสงกรานต์ (13 เม.ย. ตรงวันอาทิตย์)
  '2025-05-01', // วันแรงงานแห่งชาติ
  '2025-05-05', // ชดเชยวันฉัตรมงคล (4 พ.ค. ตรงวันอาทิตย์)
  '2025-05-12', // ชดเชยวันวิสาขบูชา (11 พ.ค. ตรงวันอาทิตย์)
  '2025-06-03', // วันเฉลิมฯ สมเด็จพระนางเจ้าฯ พระบรมราชินี
  '2025-07-10', // วันอาสาฬหบูชา
  '2025-07-11', // วันเข้าพรรษา
  '2025-07-28', // วันเฉลิมฯ พระบาทสมเด็จพระเจ้าอยู่หัว
  '2025-08-12', // วันแม่แห่งชาติ
  '2025-10-13', // วันคล้ายวันสวรรคต ร.9
  '2025-10-23', // วันปิยมหาราช
  '2025-12-05', // วันพ่อแห่งชาติ
  '2025-12-10', // วันรัฐธรรมนูญ
  '2025-12-31', // วันสิ้นปี

  // ----- 2026 (โดยประมาณ — รอประกาศ ครม. ยืนยัน) -----
  '2026-01-01', // วันขึ้นปีใหม่
  '2026-03-03', // วันมาฆบูชา (โดยประมาณ)
  '2026-04-06', // วันจักรี
  '2026-04-13', // วันสงกรานต์
  '2026-04-14', // วันสงกรานต์
  '2026-04-15', // วันสงกรานต์
  '2026-05-01', // วันแรงงานแห่งชาติ
  '2026-05-04', // วันฉัตรมงคล
  '2026-05-31', // วันวิสาขบูชา (โดยประมาณ)
  '2026-06-01', // ชดเชยวันวิสาขบูชา (โดยประมาณ)
  '2026-06-03', // วันเฉลิมฯ สมเด็จพระนางเจ้าฯ พระบรมราชินี
  '2026-07-28', // วันเฉลิมฯ พระบาทสมเด็จพระเจ้าอยู่หัว
  '2026-07-29', // วันอาสาฬหบูชา (โดยประมาณ)
  '2026-07-30', // วันเข้าพรรษา (โดยประมาณ)
  '2026-08-12', // วันแม่แห่งชาติ
  '2026-10-13', // วันคล้ายวันสวรรคต ร.9
  '2026-10-23', // วันปิยมหาราช
  '2026-12-07', // ชดเชยวันพ่อแห่งชาติ (5 ธ.ค. ตรงวันเสาร์)
  '2026-12-10', // วันรัฐธรรมนูญ
  '2026-12-31', // วันสิ้นปี
]);

/**
 * ชุดวันหยุดที่ "ใช้งานจริง" ตอน runtime — เริ่มต้นจาก THAI_HOLIDAYS (hardcode)
 * แต่จะถูกแทนที่ด้วยข้อมูลจากตาราง `holidays` ใน Supabase เมื่อแอปโหลดเสร็จ
 * (ดู TrackingContext → setHolidays). ถ้าโหลด DB ไม่ได้ จะ fallback มาใช้ค่านี้
 */
let activeHolidays = new Set(THAI_HOLIDAYS);

/**
 * แทนที่ชุดวันหยุดที่ใช้คำนวณวันทำการทั้งระบบ (เรียกจาก TrackingContext หลังโหลด DB)
 * @param {Iterable<string>} dates - รายการวันที่ 'YYYY-MM-DD'
 */
export const setHolidays = (dates) => {
  activeHolidays = new Set(dates || []);
};

/**
 * อ่านชุดวันหยุดที่ใช้งานอยู่ปัจจุบัน (ใช้เป็น default ของฟังก์ชันคำนวณวันทำการ)
 * @returns {Set<string>}
 */
export const getHolidays = () => activeHolidays;

/**
 * แปลง Date เป็น 'YYYY-MM-DD' โดยอิงเวลาท้องถิ่น (ไม่ใช้ UTC เพื่อกันวันเพี้ยน)
 */
export const toLocalISODate = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

/**
 * เป็นวันทำการหรือไม่ (ไม่ใช่เสาร์/อาทิตย์ และไม่ใช่วันหยุดนักขัตฤกษ์)
 * @param {Date} date
 * @param {Set<string>} [holidays] - default = THAI_HOLIDAYS
 * @returns {boolean}
 */
export const isBusinessDay = (date, holidays = activeHolidays) => {
  const day = date.getDay(); // 0 = อาทิตย์, 6 = เสาร์
  if (day === 0 || day === 6) return false;
  return !holidays.has(toLocalISODate(date));
};

/**
 * บวกจำนวน "วันทำการ" เข้ากับวันเริ่มต้น (ข้ามเสาร์-อาทิตย์ + วันหยุด)
 * ใช้คำนวณวันส่งมอบจากวันรับ PO: deliveryDate = addBusinessDays(receivedDate, 60 หรือ 90)
 *
 * @param {Date} startDate - วันเริ่มนับ (เช่น วันรับ PO)
 * @param {number} numDays - จำนวนวันทำการที่ต้องบวก (เช่น 60, 90)
 * @param {Set<string>} [holidays] - default = THAI_HOLIDAYS
 * @returns {Date} วันที่ผลลัพธ์ (Date ใหม่)
 */
export const addBusinessDays = (startDate, numDays, holidays = activeHolidays) => {
  const result = new Date(startDate);
  if (!(result instanceof Date) || isNaN(result.getTime())) return result;

  let added = 0;
  while (added < numDays) {
    result.setDate(result.getDate() + 1);
    if (isBusinessDay(result, holidays)) added++;
  }
  return result;
};

/**
 * นับจำนวนวันทำการระหว่าง 2 วัน (ไม่นับวันเริ่ม นับถึงวันสิ้นสุด)
 * คืนค่าบวกถ้า end > start, ลบถ้า end < start
 *
 * @param {Date} startDate
 * @param {Date} endDate
 * @param {Set<string>} [holidays] - default = THAI_HOLIDAYS
 * @returns {number}
 */
export const countBusinessDays = (startDate, endDate, holidays = activeHolidays) => {
  const start = new Date(startDate);
  const end = new Date(endDate);
  if (isNaN(start.getTime()) || isNaN(end.getTime())) return 0;

  const sign = end >= start ? 1 : -1;
  let count = 0;
  const cursor = new Date(sign > 0 ? start : end);
  const target = new Date(sign > 0 ? end : start);
  while (cursor < target) {
    cursor.setDate(cursor.getDate() + 1);
    if (isBusinessDay(cursor, holidays)) count++;
  }
  return count * sign;
};


/**
 * Format a Date object or ISO string to standard DD/MM/YYYY (A.D. year)
 * Returns '-' if invalid or empty.
 */
export const formatDate = (dateInput) => {
  if (!dateInput) return '-';
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return String(dateInput);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
};
