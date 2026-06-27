import { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { logAction } from '../services/auditService';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { isBusinessDay } from '../utils/dateHelpers';

const ProjectContext = createContext();

export function useProjects() {
  return useContext(ProjectContext);
}

// ===== Templates (คงไว้เป็น constant — task รายโปรเจกต์แก้/เพิ่ม/ลบได้อิสระ) =====
// Role: SA=Sales, RD=R&D, PC=Production Control, PD=Production, QC=Quality Control, LG=Legal, WH=Warehouse, ALL=ทุกแผนก
// [Optional] = ขั้นตอนที่ใช้ตามสถานการณ์ — ลบออกได้หากไม่ใช้
const NPD_TEMPLATE = [
  // Phase 1: กระบวนการขายและบริการ
  { step: 1,  name: 'ประชุมลูกค้า',                                             role: 'SA',  durationDays: 3,  phase: 'กระบวนการขายและบริการ' },
  { step: 2,  name: 'ใบเสนอราคาออกแบบกลิ่น',                                   role: 'SA',  durationDays: 1,  phase: 'กระบวนการขายและบริการ' },
  { step: 3,  name: 'สัญญาออกแบบกลิ่น',                                         role: 'SA',  durationDays: 1,  isMilestone: true, phase: 'กระบวนการขายและบริการ' },
  { step: 4,  name: 'ใบสั่งขายออกแบบกลิ่น',                                     role: 'SA',  durationDays: 1,  phase: 'กระบวนการขายและบริการ', dependsOnSteps: [3] },
  { step: 5,  name: 'กรอกแบบฟอร์ม (PDR)',                                        role: 'SA',  durationDays: 1,  phase: 'กระบวนการขายและบริการ', dependsOnSteps: [3] },
  // Phase 2: พัฒนาสูตร / ออกแบบกลิ่น
  { step: 6,  name: 'ออกแบบกลิ่น',                                               role: 'RD',  durationDays: 20, phase: 'พัฒนาสูตร / ออกแบบกลิ่น', dependsOnSteps: [4, 5] },
  { step: 7,  name: 'ส่งกลิ่น ครั้งที่ 1',                                       role: 'RD',  durationDays: 3,  phase: 'พัฒนาสูตร / ออกแบบกลิ่น' },
  { step: 8,  name: 'Feedback/Confirm กลิ่น ครั้งที่ 1',                         role: 'SA',  durationDays: 3,  isMilestone: true, phase: 'พัฒนาสูตร / ออกแบบกลิ่น' },
  // หมายเหตุ: รอบแก้ไข/ส่งกลิ่นครั้งที่ 2-3 เป็น optional — เพิ่มเองภายหลังถ้ามี
  // Phase 3: ขึ้นต้นแบบ (Mock-up)
  { step: 15, name: 'ขึ้น Mock-up สินค้า',                                        role: 'RD',  durationDays: 10, phase: 'ขึ้นต้นแบบ (Mock-up)' },
  { step: 16, name: 'ส่ง Mock-up ครั้งที่ 1',                                     role: 'RD',  durationDays: 3,  phase: 'ขึ้นต้นแบบ (Mock-up)' },
  { step: 17, name: 'Feedback/Confirm Mock-up ครั้งที่ 1',                        role: 'SA',  durationDays: 3,  isMilestone: true, phase: 'ขึ้นต้นแบบ (Mock-up)' },
  // หมายเหตุ: รอบแก้ไข Mock-up ครั้งที่ 2-3 และจดแจ้ง อย. เป็น optional — เพิ่มเองภายหลังถ้ามี
  // Phase 4: เตรียมการผลิต
  { step: 25, name: 'หาบรรจุภัณฑ์ที่ลูกค้าต้องการ',                              role: 'PC',  durationDays: 30, phase: 'เตรียมการผลิต', dependsOnSteps: [3] },
  { step: 26, name: 'ใบเสนอราคาผลิต',                                             role: 'SA',  durationDays: 1,  phase: 'เตรียมการผลิต', dependsOnSteps: [17] },
  { step: 27, name: 'สัญญาจ้างผลิต',                                               role: 'SA',  durationDays: 2,  isMilestone: true, phase: 'เตรียมการผลิต' },
  { step: 28, name: 'ใบสั่งขายผลิต',                                               role: 'SA',  durationDays: 1,  phase: 'เตรียมการผลิต' },
  { step: 29, name: 'FM-SA-04 เอกสารระบุรายละเอียดผลิตภัณฑ์',                    role: 'SA',  durationDays: 1,  phase: 'เตรียมการผลิต', dependsOnSteps: [28] },
  { step: 30, name: 'FM-SA-07 ใบรายงานติดตามคำสั่งซื้อ',                         role: 'SA',  durationDays: 1,  phase: 'เตรียมการผลิต', dependsOnSteps: [28] },
  { step: 31, name: 'ขึ้นทะเบียนสรรพสามิต [Optional]',                           role: 'LG',  durationDays: 7,  phase: 'เตรียมการผลิต', dependsOnSteps: [29, 30], categoryOnly: '01-002' },
  { step: 32, name: 'ส่ง Check list Planner',                                      role: 'SA',  durationDays: 1,  phase: 'เตรียมการผลิต' },
  { step: 33, name: 'นัดประชุมระหว่างแผนก',                                        role: 'ALL', durationDays: 1,  phase: 'เตรียมการผลิต' },
  // Phase 4.1: ผลิต — New Product
  { step: 34, name: 'ส่งเรื่องให้ RD ลง BOM / PC ตั้ง Code',                     role: 'PD',  durationDays: 1,  phase: 'ผลิต — New Product' },
  { step: 35, name: 'ลง BOM ใน Express',                                           role: 'RD',  durationDays: 3,  phase: 'ผลิต — New Product', dependsOnSteps: [34] },
  { step: 36, name: 'ตั้ง Code',                                                   role: 'PC',  durationDays: 2,  phase: 'ผลิต — New Product', dependsOnSteps: [34] },
  { step: 37, name: 'ทำเอกสาร PR',                                                 role: 'PD',  durationDays: 2,  phase: 'ผลิต — New Product', dependsOnSteps: [35, 36] },
  { step: 38, name: 'สั่งซื้อสารและบรรจุภัณฑ์ — กำหนดของเข้าทั้งหมด',           role: 'PC',  durationDays: 45, isMilestone: true, phase: 'ผลิต — New Product' },
  // Phase 5: QC / ผลิตสินค้า
  { step: 39, name: 'QC สินค้า (ขาเข้า)',                                          role: 'QC',  durationDays: 3,  phase: 'QC / ผลิตสินค้า' },
  { step: 40, name: 'เบิกของเข้าไลน์ผลิต',                                         role: 'PD',  durationDays: 7,  phase: 'QC / ผลิตสินค้า' },
  { step: 41, name: 'ผลิตสินค้า',                                                   role: 'PD',  durationDays: 3,  phase: 'QC / ผลิตสินค้า' },
  { step: 42, name: 'ส่งมอบของให้คลัง',                                             role: 'PD',  durationDays: 1,  isMilestone: true, phase: 'QC / ผลิตสินค้า' },
  // Phase 6: ส่งมอบสินค้า
  { step: 43, name: 'วางบิลสินค้าก่อนส่ง + ค่าสรรพสามิต [Optional]',             role: 'SA',  durationDays: 7,  phase: 'ส่งมอบสินค้า', dependsOnSteps: [42], categoryOnly: '01-002' },
  { step: 44, name: 'วางบิลสินค้าก่อนส่ง (ไม่มีสรรพสามิต)',                      role: 'SA',  durationDays: 1,  phase: 'ส่งมอบสินค้า', dependsOnSteps: [42], categoryExclude: '01-002' },
  { step: 45, name: 'รับชำระเงิน / ยืนยันการโอน',                                  role: 'SA',  durationDays: 1,  isMilestone: true, phase: 'ส่งมอบสินค้า', dependsOnSteps: [43, 44] },
  { step: 46, name: 'ทำใบส่งของ (QD)',                                              role: 'WH',  durationDays: 1,  phase: 'ส่งมอบสินค้า' },
  { step: 47, name: 'จัดส่งสินค้า',                                                 role: 'WH',  durationDays: 1,  isMilestone: true, phase: 'ส่งมอบสินค้า' },
];

const REORDER_TEMPLATE = [
  // Phase 4: เตรียมการผลิต
  { step: 1,  name: 'ใบเสนอราคาผลิต',                                             role: 'SA',  durationDays: 1,  phase: 'เตรียมการผลิต' },
  { step: 2,  name: 'สัญญาจ้างผลิต',                                               role: 'SA',  durationDays: 2,  isMilestone: true, phase: 'เตรียมการผลิต' },
  { step: 3,  name: 'ใบสั่งขายผลิต',                                               role: 'SA',  durationDays: 1,  phase: 'เตรียมการผลิต' },
  { step: 4,  name: 'FM-SA-04 เอกสารระบุรายละเอียดผลิตภัณฑ์',                    role: 'SA',  durationDays: 1,  phase: 'เตรียมการผลิต' },
  { step: 5,  name: 'FM-SA-07 ใบรายงานติดตามคำสั่งซื้อ',                         role: 'SA',  durationDays: 1,  phase: 'เตรียมการผลิต' },
  { step: 6,  name: 'ขึ้นทะเบียนสรรพสามิต [Optional]',                           role: 'LG',  durationDays: 7,  phase: 'เตรียมการผลิต', categoryOnly: '01-002' },
  { step: 7,  name: 'ส่ง Check list Planner',                                      role: 'SA',  durationDays: 1,  phase: 'เตรียมการผลิต' },
  { step: 8,  name: 'นัดประชุมระหว่างแผนก',                                        role: 'ALL', durationDays: 1,  phase: 'เตรียมการผลิต' },
  // Phase 4.RE: ผลิต — Re-order
  { step: 9,  name: 'Planner Check วัตถุดิบ',                                      role: 'PD',  durationDays: 2,  phase: 'ผลิต — Re-order' },
  { step: 10, name: 'ทำเอกสาร PR',                                                 role: 'PD',  durationDays: 2,  phase: 'ผลิต — Re-order' },
  { step: 11, name: 'สั่งซื้อสารและบรรจุภัณฑ์ — กำหนดของเข้าทั้งหมด',           role: 'PC',  durationDays: 45, isMilestone: true, phase: 'ผลิต — Re-order' },
  // Phase 5: QC / ผลิตสินค้า
  { step: 12, name: 'QC สินค้า (ขาเข้า)',                                          role: 'QC',  durationDays: 3,  phase: 'QC / ผลิตสินค้า' },
  { step: 13, name: 'เบิกของเข้าไลน์ผลิต',                                         role: 'PD',  durationDays: 7,  phase: 'QC / ผลิตสินค้า' },
  { step: 14, name: 'ผลิตสินค้า',                                                   role: 'PD',  durationDays: 3,  phase: 'QC / ผลิตสินค้า' },
  { step: 15, name: 'ส่งมอบของให้คลัง',                                             role: 'PD',  durationDays: 1,  isMilestone: true, phase: 'QC / ผลิตสินค้า' },
  // Phase 6: ส่งมอบสินค้า
  { step: 16, name: 'วางบิลสินค้าก่อนส่ง + ค่าสรรพสามิต [Optional]',             role: 'SA',  durationDays: 7,  phase: 'ส่งมอบสินค้า', categoryOnly: '01-002' },
  { step: 17, name: 'วางบิลสินค้าก่อนส่ง (ไม่มีสรรพสามิต)',                      role: 'SA',  durationDays: 1,  phase: 'ส่งมอบสินค้า', categoryExclude: '01-002' },
  { step: 18, name: 'รับชำระเงิน / ยืนยันการโอน',                                  role: 'SA',  durationDays: 1,  isMilestone: true, phase: 'ส่งมอบสินค้า' },
  { step: 19, name: 'ทำใบส่งของ (QD)',                                              role: 'WH',  durationDays: 1,  phase: 'ส่งมอบสินค้า' },
  { step: 20, name: 'จัดส่งสินค้า',                                                 role: 'WH',  durationDays: 1,  isMilestone: true, phase: 'ส่งมอบสินค้า' },
];

// ===== Date helpers =====
const todayStr = () => new Date().toISOString().slice(0, 10);

const toDateStr = (d) => {
  if (!d) return null;
  const dt = new Date(d);
  return isNaN(dt.getTime()) ? null : dt.toISOString().slice(0, 10);
};

// Add business days (skip Sat/Sun + วันหยุดจากตาราง holidays ผ่าน isBusinessDay)
const addBusinessDays = (startDate, days) => {
  const currentDate = new Date(startDate);
  while (!isBusinessDay(currentDate)) currentDate.setDate(currentDate.getDate() + 1);

  let added = 0;
  while (added < days) {
    currentDate.setDate(currentDate.getDate() + 1);
    if (isBusinessDay(currentDate)) added++;
  }
  return currentDate;
};

const subtractBusinessDays = (endDate, days) => {
  const currentDate = new Date(endDate);
  while (!isBusinessDay(currentDate)) currentDate.setDate(currentDate.getDate() - 1);

  let subtracted = 0;
  while (subtracted < days) {
    currentDate.setDate(currentDate.getDate() - 1);
    if (isBusinessDay(currentDate)) subtracted++;
  }
  return currentDate;
};

// Recalculate timeline from a start date forwards
const recalculateTasks = (tasks, projectStartDate, allTasks = []) => {
  const taskMap = new Map();
  allTasks.forEach(t => taskMap.set(t.id, t));
  
  return tasks.map((t) => {
    let currentStart = new Date(projectStartDate);
    while (!isBusinessDay(currentStart)) currentStart.setDate(currentStart.getDate() + 1);

    if (t.predecessors && t.predecessors.length > 0) {
      let maxStartForNext = 0;
      t.predecessors.forEach(predId => {
        const pred = taskMap.get(predId);
        if (pred && pred.finishDate) {
          let nextStart = new Date(pred.finishDate);
          if (pred.durationDays > 0) {
            nextStart.setDate(nextStart.getDate() + 1);
          }
          while (!isBusinessDay(nextStart)) nextStart.setDate(nextStart.getDate() + 1);
          
          const pt = nextStart.getTime();
          if (pt > maxStartForNext) maxStartForNext = pt;
        }
      });
      // ใช้ predecessor date เฉพาะเมื่อ late กว่า currentStart เพื่อเคารพ manual startDate override
      if (maxStartForNext > 0 && maxStartForNext > currentStart.getTime()) {
        currentStart = new Date(maxStartForNext);
      }
    }

    const start = new Date(currentStart);
    const finish = addBusinessDays(start, Math.max(0, t.durationDays - 1));

    const startStr = toDateStr(start);
    const finishStr = toDateStr(finish);
    
    let cellsOverride = t.cellsOverride;
    if (t.startDate && t.finishDate && (t.startDate !== startStr || t.finishDate !== finishStr)) {
      cellsOverride = null;
    }

    const updatedTask = { ...t, startDate: startStr, finishDate: finishStr, cellsOverride };
    taskMap.set(t.id, updatedTask);
    return updatedTask;
  });
};

// Recalculate timeline from a finish date backwards
const recalculateTasksBackward = (tasks, projectDueDate, allTasks = []) => {
  const taskMap = new Map();
  allTasks.forEach(t => taskMap.set(t.id, t));
  
  const successorMap = new Map();
  allTasks.forEach(t => {
    if (t.predecessors) {
      t.predecessors.forEach(predId => {
        if (!successorMap.has(predId)) successorMap.set(predId, []);
        successorMap.get(predId).push(t.id);
      });
    }
  });

  const reversedTasks = [...tasks].reverse();
  
  reversedTasks.forEach((t) => {
    let currentFinish = new Date(projectDueDate);
    while (!isBusinessDay(currentFinish)) currentFinish.setDate(currentFinish.getDate() - 1);

    const successors = successorMap.get(t.id) || [];
    if (successors.length > 0) {
      let minFinishForMe = Infinity;
      successors.forEach(succId => {
        const succ = taskMap.get(succId);
        if (succ && succ.startDate) {
          let reqFinish = new Date(succ.startDate);
          if (t.durationDays > 0) {
            reqFinish.setDate(reqFinish.getDate() - 1);
          }
          while (!isBusinessDay(reqFinish)) reqFinish.setDate(reqFinish.getDate() - 1);
          
          if (reqFinish.getTime() < minFinishForMe) {
            minFinishForMe = reqFinish.getTime();
          }
        }
      });
      // ใช้ successor date เฉพาะเมื่อ early กว่า currentFinish เพื่อเคารพ manual finishDate override
      // (สมมาตรกับ guard ฝั่ง forward — กัน task จบหลัง successor เริ่ม แต่อนุญาตให้จบเร็วขึ้นได้)
      if (minFinishForMe !== Infinity && minFinishForMe < currentFinish.getTime()) {
        currentFinish = new Date(minFinishForMe);
      }
    }

    const finish = new Date(currentFinish);
    const start = subtractBusinessDays(finish, Math.max(0, t.durationDays - 1));

    const startStr = toDateStr(start);
    const finishStr = toDateStr(finish);

    let cellsOverride = t.cellsOverride;
    if (t.startDate && t.finishDate && (t.startDate !== startStr || t.finishDate !== finishStr)) {
      cellsOverride = null;
    }

    const updatedTask = { ...t, startDate: startStr, finishDate: finishStr, cellsOverride };
    taskMap.set(t.id, updatedTask);
  });

  return tasks.map(t => taskMap.get(t.id));
};

// ===== DB <-> JS mappers =====
const mapProjectFromDB = (row, tasks = []) => ({
  id: row.id,
  code: row.code,
  name: row.name,
  customer: row.customer || '',
  type: row.type,
  urgency: row.urgency,
  ae: row.ae_owner || '',
  status: row.status,
  startDate: row.start_date,
  dueDate: row.due_date,
  productMainCategory: row.product_main_category || '',
  productSubCategory: row.product_sub_category || '',
  // ── ISO Timeline header/footer fields ──
  docNumber: row.doc_number || '',
  productName: row.product_name || '',
  productCode: row.product_code || '',
  orderQty: row.order_qty || '',
  productionQty: row.production_qty || '',
  aeSupervisor: row.ae_supervisor || '',
  keyAccountExec: row.key_account_exec || '',
  customerEmail: row.customer_email || '',
  preparedBy: row.prepared_by || '',
  reviewedBy: row.reviewed_by || '',
  poId: row.po_id || null,
  poNumber: row.po_number || '',
  lossReason: row.loss_reason,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  tasks
});

const mapTaskFromDB = (row) => ({
  id: row.id,
  projectId: row.project_id,
  step: row.step_order,
  name: row.name,
  role: row.role,
  assignee: row.assignee || '',
  durationDays: row.duration_days,
  startDate: row.start_date,
  finishDate: row.finish_date,
  actualFinishDate: row.actual_finish_date,
  status: row.status,
  isMilestone: row.is_milestone,
  phase: row.phase || null,
  cellsOverride: Array.isArray(row.cells_override) ? row.cells_override : null,
  predecessors: Array.isArray(row.predecessors) ? row.predecessors : [],
});

const mapTaskToDB = (t, projectId, order) => {
  const parsedDuration = parseInt(t.durationDays, 10);
  const finalDuration = isNaN(parsedDuration) ? 1 : parsedDuration;
  
  const row = {
    project_id: projectId,
    step_order: order,
    name: t.name || '',
    role: t.role || 'SA',
    assignee: t.assignee || null,
    duration_days: finalDuration,
    start_date: toDateStr(t.startDate),
    finish_date: toDateStr(t.finishDate),
    actual_finish_date: toDateStr(t.actualFinishDate),
    status: t.status || 'Pending',
    is_milestone: !!t.isMilestone,
    phase: t.phase || null,
    cells_override: Array.isArray(t.cellsOverride) ? t.cellsOverride : null,
    predecessors: Array.isArray(t.predecessors) ? t.predecessors : [],
  };
  if (t.id) row.id = t.id;
  return row;
};

const mapPersonalTaskFromDB = (row) => ({
  id: row.id,
  name: row.name,
  assignee: row.assignee || '',
  projectId: row.project_id || null,
  role: row.role || 'Other',
  finishDate: row.finish_date,
  status: row.status,
  isPersonal: true // เพื่อแยกออกจากงานโปรเจกต์
});

const mapPersonalTaskToDB = (t) => ({
  name: t.name || '',
  assignee: t.assignee || '',
  project_id: t.projectId || null,
  role: t.role || 'Other',
  finish_date: toDateStr(t.finishDate),
  status: t.status || 'Pending'
});

// Default assignee for a task based on its role.
// งาน front-office (AE + AC) ตกเป็นของผู้ดูแลโปรเจกต์คนเดียว ส่วน RD/PC ปล่อยว่างไว้มอบหมายภายหลัง
const defaultAssignee = (role, project) => {
  if (role === 'SA') return project.ae || '';
  return '';
};

export function ProjectProvider({ children }) {
  const [projects, setProjects] = useState([]);
  const [personalTasks, setPersonalTasks] = useState([]);
  const [projectUpdates, setProjectUpdates] = useState([]);
  const [updateComments, setUpdateComments] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [employeeNames, setEmployeeNames] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toasts, setToasts] = useState([]);
  const [confirmDialog, setConfirmDialog] = useState(null);

  const showToast = useCallback((message, type = 'success') => {
    const id = Date.now().toString() + Math.random().toString(36).slice(2, 6);
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4000);
  }, []);

  const showConfirm = useCallback((title, message) => {
    return new Promise((resolve) => setConfirmDialog({ title, message, resolve }));
  }, []);

  // ===== Load all projects + tasks =====
  const loadProjects = useCallback(async () => {
    const [projRes, taskRes, pTaskRes, updateRes, commentRes, notifRes, empRes] = await Promise.all([
      supabase.from('projects').select('*').order('created_at', { ascending: false }),
      supabase.from('project_tasks').select('*').order('step_order', { ascending: true }),
      supabase.from('personal_tasks').select('*').order('created_at', { ascending: false }),
      supabase.from('project_updates').select('*').order('created_at', { ascending: false }),
      supabase.from('update_comments').select('*').order('created_at', { ascending: true }),
      supabase.from('notifications').select('*').order('created_at', { ascending: false }),
      supabase.from('employees').select('name, nickname, status')
    ]);

    if (projRes.error) {
      console.warn('projects table not found (run supabase-schema-projects.sql)', projRes.error.message);
      setProjects([]);
      setLoading(false);
      return;
    }

    const tasksByProject = {};
    (taskRes.data || []).forEach((row) => {
      (tasksByProject[row.project_id] ||= []).push(mapTaskFromDB(row));
    });

    const list = (projRes.data || []).map((p) => mapProjectFromDB(p, tasksByProject[p.id] || []));
    setProjects(list);
    
    if (pTaskRes && pTaskRes.data) {
      setPersonalTasks(pTaskRes.data.map(mapPersonalTaskFromDB));
    }

    if (updateRes && updateRes.data) {
      setProjectUpdates(updateRes.data);
    }

    if (commentRes && commentRes.data) {
      setUpdateComments(commentRes.data);
    }

    if (notifRes && notifRes.data) {
      setNotifications(notifRes.data);
    }

    if (empRes && empRes.data) {
      setEmployeeNames(empRes.data.filter(e => e.status === 'Active').map(e => e.name).filter(Boolean));
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    // เคลียร์ข้อมูลเก่าจากเวอร์ชัน localStorage ทิ้ง (ระบบใช้ Supabase แล้ว)
    localStorage.removeItem('ss_projects');
    loadProjects();
  }, [loadProjects]);

  // ===== Realtime: refetch on any change (debounced) =====
  const reloadTimer = useRef(null);
  useEffect(() => {
    const debouncedReload = () => {
      if (reloadTimer.current) clearTimeout(reloadTimer.current);
      reloadTimer.current = setTimeout(() => loadProjects(), 400);
    };
    const channel = supabase
      .channel('projects-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'projects' }, debouncedReload)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'project_tasks' }, debouncedReload)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'personal_tasks' }, debouncedReload)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'project_updates' }, debouncedReload)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'update_comments' }, debouncedReload)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, debouncedReload)
      .subscribe();
    return () => {
      if (reloadTimer.current) clearTimeout(reloadTimer.current);
      supabase.removeChannel(channel);
    };
  }, [loadProjects]);

  // ===== Helper: reload tasks for one project =====
  const reloadProjectTasks = useCallback(async (projectId) => {
    const { data } = await supabase
      .from('project_tasks')
      .select('*')
      .eq('project_id', projectId)
      .order('step_order', { ascending: true });
    if (data) {
      setProjects((prev) => prev.map((p) => (p.id === projectId ? { ...p, tasks: data.map(mapTaskFromDB) } : p)));
    }
  }, []);

  // ===== Helper: replace ALL tasks of a project (used for structural changes) =====
  const replaceProjectTasks = useCallback(async (projectId, tasksArr) => {
    const rows = tasksArr.map((t, idx) => mapTaskToDB(t, projectId, idx));
    const { data, error } = await supabase.from('project_tasks').upsert(rows).select();
    if (error) { showToast('บันทึกขั้นตอนไม่สำเร็จ: ' + error.message, 'error'); return false; }

    // ลบ row เก่า/orphan ที่ไม่อยู่ในชุดล่าสุด — ขั้นตอนนี้คือสิ่งที่กัน "รายการเบิ้ล"
    // ⚠ ต้องเช็ค error: ถ้า RLS ปฏิเสธ (เช่น editor ลบไม่ได้) row เก่าจะค้างใน DB แล้ว
    //    realtime จะดึงกลับมาเป็นรายการซ้ำ — ต้องรู้ทันที ไม่ปล่อยให้เงียบ
    const keepIds = rows.map(r => r.id).filter(Boolean);
    const delQuery = keepIds.length > 0
      ? supabase.from('project_tasks').delete().eq('project_id', projectId).not('id', 'in', `(${keepIds.map(id => `"${id}"`).join(',')})`)
      : supabase.from('project_tasks').delete().eq('project_id', projectId);
    const { error: delError } = await delQuery;
    if (delError) {
      showToast('ลบขั้นตอนเก่าไม่สำเร็จ (อาจเกิดรายการซ้ำ): ' + delError.message, 'error');
      await reloadProjectTasks(projectId); // sync กับความจริงใน DB กัน state เพี้ยน
      return false;
    }

    setProjects((prev) => prev.map((p) => (p.id === projectId ? { ...p, tasks: (data || []).map(mapTaskFromDB).sort((a, b) => a.step - b.step) } : p)));
    return true;
  }, [showToast, reloadProjectTasks]);

  // ===== Add project =====
  const addProject = useCallback(async (projectData) => {
    const baseTemplate = projectData.type === 'NPD' ? NPD_TEMPLATE : REORDER_TEMPLATE;
    const cat = projectData.productMainCategory || '';
    const template = baseTemplate.filter(t => {
      if (t.categoryOnly && t.categoryOnly !== cat) return false;
      if (t.categoryExclude && t.categoryExclude === cat) return false;
      return true;
    });

    const rawTasks = template.map((t, idx) => ({
      ...t,
      id: crypto.randomUUID(), // Generate ID here so we can reference it in predecessors
      status: idx === 0 ? 'In Progress' : 'Pending',
      assignee: defaultAssignee(t.role, projectData)
    }));

    const tasksWithPredecessors = rawTasks.map((t, idx) => {
      let preds = [];
      if (t.dependsOnSteps) {
        preds = t.dependsOnSteps.map(s => rawTasks.find(rt => rt.step === s)?.id).filter(Boolean);
      } else if (idx > 0) {
        preds = [rawTasks[idx - 1].id]; // default sequential
      }
      return { ...t, predecessors: preds };
    });

    let computed;
    let finalStartDate = projectData.startDate;

    if (!projectData.startDate && projectData.dueDate) {
      // Backward scheduling (Auto)
      computed = recalculateTasksBackward(tasksWithPredecessors, projectData.dueDate, tasksWithPredecessors);
      finalStartDate = computed[0]?.startDate || todayStr();
    } else {
      // Forward scheduling
      finalStartDate = finalStartDate || todayStr();
      computed = recalculateTasks(tasksWithPredecessors, finalStartDate, tasksWithPredecessors);
    }

    const insertRow = {
      code: projectData.code,
      name: projectData.name,
      customer: projectData.customer || '',
      type: projectData.type || 'NPD',
      urgency: projectData.urgency || 'Do Now',
      ae_owner: projectData.ae || '',
      status: 'New',
      start_date: toDateStr(finalStartDate),
      due_date: toDateStr(projectData.dueDate),
      product_main_category: projectData.productMainCategory || '',
      product_sub_category: projectData.productSubCategory || '',
      doc_number: projectData.docNumber || '',
      product_name: projectData.productName || '',
      product_code: projectData.productCode || '',
      order_qty: projectData.orderQty || '',
      production_qty: projectData.productionQty || '',
      ae_supervisor: projectData.aeSupervisor || '',
      key_account_exec: projectData.keyAccountExec || '',
      customer_email: projectData.customerEmail || '',
      prepared_by: projectData.preparedBy || '',
      reviewed_by: projectData.reviewedBy || ''
    };

    const { data: proj, error } = await supabase.from('projects').insert(insertRow).select().single();
    if (error) { showToast('สร้างโปรเจกต์ไม่สำเร็จ: ' + error.message, 'error'); return null; }

    const projObj = mapProjectFromDB(proj, []);
    const taskRows = computed.map((t, idx) => mapTaskToDB(t, proj.id, idx));

    const { data: taskData, error: taskErr } = await supabase.from('project_tasks').insert(taskRows).select();
    if (taskErr) { showToast('สร้างขั้นตอนไม่สำเร็จ: ' + taskErr.message, 'error'); }

    const created = { ...projObj, tasks: (taskData || []).map(mapTaskFromDB) };
    setProjects((prev) => [created, ...prev]);

    showToast(`สร้างโปรเจกต์ ${created.code} สำเร็จ`, 'success');
    logAction({ action: 'CREATE', tableName: 'projects', recordId: created.code, description: `สร้างโปรเจกต์ใหม่ ${created.code} — ${created.name}`, newData: insertRow });
    return created;
  }, [showToast]);

  // ===== Update project fields (urgency / status / owners / details) =====
  const updateProject = useCallback(async (projectId, fields) => {
    const dbFields = {};
    if (fields.code !== undefined) dbFields.code = fields.code;
    if (fields.name !== undefined) dbFields.name = fields.name;
    if (fields.customer !== undefined) dbFields.customer = fields.customer;
    if (fields.type !== undefined) dbFields.type = fields.type;
    if (fields.urgency !== undefined) dbFields.urgency = fields.urgency;
    if (fields.ae !== undefined) dbFields.ae_owner = fields.ae;
    if (fields.status !== undefined) dbFields.status = fields.status;
    if (fields.productMainCategory !== undefined) dbFields.product_main_category = fields.productMainCategory;
    if (fields.productSubCategory !== undefined) dbFields.product_sub_category = fields.productSubCategory;
    if (fields.startDate !== undefined) dbFields.start_date = toDateStr(fields.startDate);
    if (fields.dueDate !== undefined) dbFields.due_date = toDateStr(fields.dueDate);
    // ── ISO Timeline header/footer fields ──
    if (fields.docNumber !== undefined) dbFields.doc_number = fields.docNumber;
    if (fields.productName !== undefined) dbFields.product_name = fields.productName;
    if (fields.productCode !== undefined) dbFields.product_code = fields.productCode;
    if (fields.orderQty !== undefined) dbFields.order_qty = fields.orderQty;
    if (fields.productionQty !== undefined) dbFields.production_qty = fields.productionQty;
    if (fields.aeSupervisor !== undefined) dbFields.ae_supervisor = fields.aeSupervisor;
    if (fields.keyAccountExec !== undefined) dbFields.key_account_exec = fields.keyAccountExec;
    if (fields.customerEmail !== undefined) dbFields.customer_email = fields.customerEmail;
    if (fields.preparedBy !== undefined) dbFields.prepared_by = fields.preparedBy;
    if (fields.reviewedBy !== undefined) dbFields.reviewed_by = fields.reviewedBy;
    dbFields.updated_at = new Date().toISOString();

    const { error } = await supabase.from('projects').update(dbFields).eq('id', projectId);
    if (error) { showToast('แก้ไขโปรเจกต์ไม่สำเร็จ: ' + error.message, 'error'); return false; }

    setProjects((prev) => prev.map((p) => (p.id === projectId ? { ...p, ...fields } : p)));

    // Recalculate timeline เมื่อแก้ start/due — สมมาตรกับ addProject
    //   • แก้ startDate → forward จากวันเริ่มใหม่
    //   • แก้ dueDate (และไม่มี startDate) → backward จากวันส่งใหม่
    const project = projects.find((p) => p.id === projectId);
    if (project) {
      const newStartDate = fields.startDate !== undefined ? fields.startDate : project.startDate;
      const newDueDate = fields.dueDate !== undefined ? fields.dueDate : project.dueDate;

      if (fields.startDate !== undefined && newStartDate) {
        // Forward scheduling
        const recalced = recalculateTasks(project.tasks, newStartDate, project.tasks);
        await replaceProjectTasks(projectId, recalced);
        showToast('อัปเดตโปรเจกต์และคำนวณ Timeline (เดินหน้า) ใหม่เรียบร้อย', 'success');
        return true;
      }

      if (fields.dueDate !== undefined && newDueDate && !newStartDate) {
        // Backward scheduling — มีแต่กำหนดส่ง ยังไม่ปักวันเริ่ม
        const recalced = recalculateTasksBackward(project.tasks, newDueDate, project.tasks);
        // start_date ของโปรเจกต์ = วันเริ่มของ task แรกหลังคำนวณถอยหลัง
        const computedStart = recalced[0]?.startDate;
        if (computedStart) {
          await supabase.from('projects').update({ start_date: toDateStr(computedStart) }).eq('id', projectId);
          setProjects((prev) => prev.map((p) => (p.id === projectId ? { ...p, startDate: computedStart } : p)));
        }
        await replaceProjectTasks(projectId, recalced);
        showToast('อัปเดตโปรเจกต์และคำนวณ Timeline (ถอยหลังจากกำหนดส่ง) ใหม่เรียบร้อย', 'success');
        return true;
      }
    }

    showToast('อัปเดตโปรเจกต์สำเร็จ', 'success');
    return true;
  }, [projects, showToast, replaceProjectTasks]);

  const deleteProject = useCallback(async (projectId) => {
    const target = projects.find((p) => p.id === projectId);
    const { error } = await supabase.from('projects').delete().eq('id', projectId);
    if (error) { showToast('ลบโปรเจกต์ไม่สำเร็จ: ' + error.message, 'error'); return false; }
    setProjects((prev) => prev.filter((p) => p.id !== projectId));
    showToast('ลบโปรเจกต์เรียบร้อยแล้ว', 'info');
    if (target) logAction({ action: 'DELETE', tableName: 'projects', recordId: target.code, description: `ลบโปรเจกต์ ${target.code} — ${target.name}`, oldData: target });
    return true;
  }, [projects, showToast]);

  // ===== Drop Project (Win/Loss Tracking) =====
  const dropProject = useCallback(async (projectId, reason) => {
    const target = projects.find((p) => p.id === projectId);
    if (!target) return false;

    const dbFields = {
      status: 'Dropped',
      loss_reason: reason,
      updated_at: new Date().toISOString()
    };

    const { error } = await supabase.from('projects').update(dbFields).eq('id', projectId);
    if (error) { showToast('ยกเลิกโปรเจกต์ไม่สำเร็จ: ' + error.message, 'error'); return false; }

    setProjects((prev) => prev.map((p) => (p.id === projectId ? { ...p, status: 'Dropped', lossReason: reason } : p)));
    showToast('ยกเลิกโปรเจกต์เรียบร้อยแล้ว', 'info');
    logAction({ action: 'UPDATE', tableName: 'projects', recordId: target.code, description: `ยกเลิกโปรเจกต์ ${target.code} เนื่องจาก: ${reason}`, oldData: target, newData: { ...target, ...dbFields } });
    return true;
  }, [projects, showToast]);

  // ===== Link PO to Project =====
  const linkPOToProject = useCallback(async (projectId, poId, poNumber) => {
    const dbFields = { po_id: poId, po_number: poNumber, updated_at: new Date().toISOString() };
    const { error } = await supabase.from('projects').update(dbFields).eq('id', projectId);
    if (error) { showToast('ผูก PO ไม่สำเร็จ: ' + error.message, 'error'); return false; }
    setProjects((prev) => prev.map((p) => (p.id === projectId ? { ...p, poId, poNumber } : p)));
    showToast(`ผูก PO ${poNumber} เข้ากับโปรเจกต์สำเร็จ`, 'success');
    return true;
  }, [showToast]);

  // ===== Update task status (+ ripple next + project status + actual finish) =====
  const updateTaskStatus = useCallback(async (projectId, taskId, newStatus) => {
    const project = projects.find((p) => p.id === projectId);
    if (!project) return;

    const tasks = [...project.tasks];
    const idx = tasks.findIndex((t) => t.id === taskId);
    if (idx === -1) return;

    const dbUpdates = []; // { id, fields }

    const completedActual = newStatus === 'Completed' ? todayStr() : null;
    tasks[idx] = {
      ...tasks[idx],
      status: newStatus,
      actualFinishDate: newStatus === 'Completed' ? (tasks[idx].actualFinishDate || todayStr()) : tasks[idx].actualFinishDate
    };
    dbUpdates.push({ id: taskId, fields: { status: newStatus, ...(completedActual ? { actual_finish_date: tasks[idx].actualFinishDate } : {}) } });

    // ripple: เปิดงานถัดไป
    if (newStatus === 'Completed' && idx < tasks.length - 1 && tasks[idx + 1].status === 'Pending') {
      tasks[idx + 1] = { ...tasks[idx + 1], status: 'In Progress' };
      dbUpdates.push({ id: tasks[idx + 1].id, fields: { status: 'In Progress' } });
    }

    const allCompleted = tasks.every((t) => t.status === 'Completed');
    // ถ้า task หน้าบ้านครบแล้ว แต่โปรเจกต์ส่งเข้าผลิตแล้ว → ยังไม่ปิด ปล่อยให้ฝ่ายผลิต (ส่งมอบ) เป็นตัวปิด
    // โปรเจกต์ที่ไม่มีใบสั่งผลิต (เช่น งานบริการ) → ปิดเมื่อ task ครบเหมือนเดิม
    let projStatus = project.status === 'New' ? 'In Progress' : project.status;
    if (allCompleted) {
      const { count } = await supabase
        .from('production_tracking')
        .select('id', { count: 'exact', head: true })
        .eq('project_id', projectId);
      projStatus = (count || 0) > 0 ? 'In Progress' : 'Completed';
    }

    // optimistic
    setProjects((prev) => prev.map((p) => (p.id === projectId ? { ...p, tasks, status: projStatus } : p)));

    // persist
    await Promise.all(dbUpdates.map((u) => supabase.from('project_tasks').update({ ...u.fields, updated_at: new Date().toISOString() }).eq('id', u.id)));
    if (projStatus !== project.status) {
      await supabase.from('projects').update({ status: projStatus, updated_at: new Date().toISOString() }).eq('id', projectId);
    }
  }, [projects]);

  // ===== Update task details (name / role / assignee / duration / startDate) =====
  const updateTaskDetails = useCallback(async (projectId, taskId, updates) => {
    const project = projects.find((p) => p.id === projectId);
    if (!project) return;

    let newTasks = project.tasks.map((t) => (t.id === taskId ? { ...t, ...updates } : t));
    const taskIdx = project.tasks.findIndex((t) => t.id === taskId);

    if (updates.startDate !== undefined || updates.durationDays !== undefined || updates.predecessors !== undefined) {
      // วันเริ่ม, ระยะเวลา หรือ dependencies เปลี่ยน → คำนวณ cascade
      // หากเปลี่ยน predecessors เราควรเริ่มเช็คตั้งแต่ task นั้นลงไป
      const before = newTasks.slice(0, taskIdx);          
      const fromHere = newTasks.slice(taskIdx);           
      const anchorStart = updates.startDate || fromHere[0].startDate
        || project.startDate || todayStr();
      const recalcedFrom = recalculateTasks(fromHere, anchorStart, newTasks);
      newTasks = [...before, ...recalcedFrom];
      await replaceProjectTasks(projectId, newTasks);
    } else {
      // อัปเดตเฉพาะ field ที่ไม่กระทบวันที่
      const dbFields = {};
      if (updates.name !== undefined) dbFields.name = updates.name;
      if (updates.role !== undefined) dbFields.role = updates.role;
      if (updates.assignee !== undefined) dbFields.assignee = updates.assignee || null;
      if (updates.predecessors !== undefined) dbFields.predecessors = updates.predecessors;
      if (updates.isMilestone !== undefined) dbFields.is_milestone = updates.isMilestone;
      dbFields.updated_at = new Date().toISOString();
      const { error } = await supabase.from('project_tasks').update(dbFields).eq('id', taskId);
      if (error) { showToast('แก้ไขขั้นตอนไม่สำเร็จ: ' + error.message, 'error'); return; }
      setProjects((prev) => prev.map((p) => (p.id === projectId ? { ...p, tasks: newTasks } : p)));
    }
    showToast('อัปเดตขั้นตอนสำเร็จ', 'success');
  }, [projects, replaceProjectTasks, showToast]);

  // ===== Update week-grid override of a task (Gantt cells) =====
  // cellsOverride: array ของ cellKey ที่ระบายเอง หรือ null = กลับไปใช้ auto จาก start/finish
  const updateTaskCells = useCallback(async (projectId, taskId, cellsOverride) => {
    const value = Array.isArray(cellsOverride) ? cellsOverride : null;
    // optimistic
    setProjects((prev) => prev.map((p) => (p.id === projectId
      ? { ...p, tasks: p.tasks.map((t) => (t.id === taskId ? { ...t, cellsOverride: value } : t)) }
      : p)));
    const { error } = await supabase
      .from('project_tasks')
      .update({ cells_override: value, updated_at: new Date().toISOString() })
      .eq('id', taskId);
    if (error) showToast('บันทึกช่องสัปดาห์ไม่สำเร็จ: ' + error.message, 'error');
  }, [showToast]);

  // ===== Add a timeline task after a given task =====
  const addTimelineTask = useCallback(async (projectId, taskData, insertAfterTaskId) => {
    const project = projects.find((p) => p.id === projectId);
    if (!project) return;

    const newTasks = [...project.tasks];
    const index = newTasks.findIndex((t) => t.id === insertAfterTaskId);
    const newId = crypto.randomUUID();
    const newTask = {
      id: newId,
      name: taskData.name || 'ขั้นตอนใหม่',
      role: taskData.role || 'SA',
      durationDays: parseInt(taskData.durationDays, 10) || 1,
      assignee: defaultAssignee(taskData.role || 'AE', project),
      status: 'Pending',
      predecessors: insertAfterTaskId ? [insertAfterTaskId] : []
    };
    if (index === -1) newTasks.push(newTask);
    else newTasks.splice(index + 1, 0, newTask);

    const projectStart = project.startDate || (newTasks[0] && newTasks[0].startDate) || todayStr();
    const recalced = recalculateTasks(newTasks, projectStart, newTasks);

    // Find the newly inserted row to map to DB
    const insertIdx = recalced.findIndex((t) => t.id === newId);
    if (insertIdx === -1) return;
    const newRow = mapTaskToDB(recalced[insertIdx], projectId, insertIdx);
    const { data: inserted, error } = await supabase.from('project_tasks').insert(newRow).select().single();
    if (error) { showToast('เพิ่มขั้นตอนไม่สำเร็จ: ' + error.message, 'error'); return; }

    // Update step_order + dates for existing tasks that shifted
    const existingUpdates = recalced
      .filter((t) => t.id !== newId)
      .map((t) => supabase.from('project_tasks').update({
        step_order: recalced.indexOf(t),
        start_date: toDateStr(t.startDate),
        finish_date: toDateStr(t.finishDate),
        updated_at: new Date().toISOString(),
      }).eq('id', t.id));
    await Promise.all(existingUpdates);

    const finalTasks = recalced.map((t) => t.id !== newId ? t : mapTaskFromDB({ ...newRow, id: inserted.id, project_id: projectId }));
    setProjects((prev) => prev.map((p) => (p.id === projectId ? { ...p, tasks: finalTasks } : p)));
    showToast('เพิ่มขั้นตอนสำเร็จ', 'success');
  }, [projects, showToast]);

  const removeTimelineTask = useCallback(async (projectId, taskId) => {
    const project = projects.find((p) => p.id === projectId);
    if (!project) return;

    const remaining = project.tasks.filter((t) => t.id !== taskId);
    const projectStart = project.startDate || (remaining[0] && remaining[0].startDate) || todayStr();
    const recalced = recalculateTasks(remaining, projectStart, remaining);
    await replaceProjectTasks(projectId, recalced);
    
    // Optimistic update immediately — UI responds without waiting for DB
    setProjects((prev) => prev.map((p) => (p.id === projectId ? { ...p, tasks: recalced } : p)));

    // Delete only the target task (1 event, not N)
    const { error: delErr } = await supabase.from('project_tasks').delete().eq('id', taskId);
    if (delErr) {
      showToast('ลบขั้นตอนไม่สำเร็จ: ' + delErr.message, 'error');
      setProjects((prev) => prev.map((p) => (p.id === projectId ? { ...p, tasks: project.tasks } : p)));
      return;
    }

    // Update step_order + recalculated dates for remaining tasks
    if (recalced.length > 0) {
      await Promise.all(recalced.map((t, idx) =>
        supabase.from('project_tasks').update({
          step_order: idx,
          start_date: toDateStr(t.startDate),
          finish_date: toDateStr(t.finishDate),
          updated_at: new Date().toISOString(),
        }).eq('id', t.id)
      ));
    }

    showToast('ลบขั้นตอนเรียบร้อยแล้ว', 'info');
  }, [projects, showToast]);

  // ===== Personal Tasks Operations =====
  const addPersonalTask = useCallback(async (taskData) => {
    const row = mapPersonalTaskToDB(taskData);
    const { data, error } = await supabase.from('personal_tasks').insert(row).select().single();
    if (error) { showToast('เพิ่มงานส่วนตัวไม่สำเร็จ: ' + error.message, 'error'); return null; }
    const newTask = mapPersonalTaskFromDB(data);
    setPersonalTasks((prev) => [newTask, ...prev]);
    showToast('เพิ่มงานส่วนตัวเรียบร้อย', 'success');
    return newTask;
  }, [showToast]);

  const updatePersonalTaskStatus = useCallback(async (taskId, newStatus) => {
    // optimistic
    setPersonalTasks((prev) => prev.map((t) => t.id === taskId ? { ...t, status: newStatus } : t));
    const { error } = await supabase.from('personal_tasks').update({ status: newStatus, updated_at: new Date().toISOString() }).eq('id', taskId);
    if (error) showToast('แก้ไขสถานะไม่สำเร็จ: ' + error.message, 'error');
  }, [showToast]);

  const updatePersonalTaskDetails = useCallback(async (taskId, updates) => {
    setPersonalTasks((prev) => prev.map((t) => t.id === taskId ? { ...t, ...updates } : t));
    const dbFields = {};
    if (updates.name !== undefined) dbFields.name = updates.name;
    if (updates.finishDate !== undefined) dbFields.finish_date = toDateStr(updates.finishDate);
    if (updates.projectId !== undefined) dbFields.project_id = updates.projectId || null;
    dbFields.updated_at = new Date().toISOString();
    
    const { error } = await supabase.from('personal_tasks').update(dbFields).eq('id', taskId);
    if (error) showToast('แก้ไขงานส่วนตัวไม่สำเร็จ: ' + error.message, 'error');
    else showToast('บันทึกการแก้ไขงานส่วนตัวแล้ว', 'success');
  }, [showToast]);

  const removePersonalTask = useCallback(async (taskId) => {
    setPersonalTasks((prev) => prev.filter((t) => t.id !== taskId));
    const { error } = await supabase.from('personal_tasks').delete().eq('id', taskId);
    if (error) showToast('ลบงานส่วนตัวไม่สำเร็จ: ' + error.message, 'error');
  }, [showToast]);

  const extractMentions = (text) => {
    // จับชื่อหลัง @ โดยเทียบกับรายชื่อพนักงานจริง (รองรับชื่อที่มีเว้นวรรค)
    if (!text || employeeNames.length === 0) {
      // Fallback: ถ้าไม่มีรายชื่อพนักงาน ใช้ regex จับถึง newline/@ ถัดไป
      const matches = text.match(/@([^@\n]+)/g);
      if (!matches) return [];
      return matches.map(m => m.substring(1).trim()).filter(Boolean);
    }
    
    const found = [];
    // เรียงชื่อจากยาวไปสั้นเพื่อจับชื่อยาวก่อน (ป้องกัน substring match)
    const sortedNames = [...employeeNames].sort((a, b) => b.length - a.length);
    let remaining = text;
    
    for (const name of sortedNames) {
      // หา @ชื่อ ในข้อความ (case-sensitive)
      const pattern = `@${name}`;
      if (remaining.includes(pattern)) {
        found.push(name);
        // ลบออกเพื่อไม่ให้ซ้ำ
        remaining = remaining.split(pattern).join('');
      }
    }
    
    return found;
  };

  const createNotifications = async (updateId, type, senderName, targetUserNames) => {
    if (!targetUserNames || targetUserNames.length === 0) return;
    const rows = targetUserNames.filter(name => name !== senderName).map(name => ({
      user_name: name,
      sender_name: senderName,
      type: type,
      update_id: updateId
    }));
    if (rows.length > 0) {
      const { error } = await supabase.from('notifications').insert(rows);
      if (error) {
        console.error('Failed to create notifications:', error.message);
        showToast('ส่งการแจ้งเตือนไม่สำเร็จ: ' + error.message, 'error');
      }
    }
  };

  // ===== Project Updates =====
  const addProjectUpdate = useCallback(async (projectId, taskId, author, content) => {
    const row = {
      project_id: projectId,
      task_id: taskId || null,
      author: author,
      content: content
    };
    const { data, error } = await supabase.from('project_updates').insert(row).select().single();
    if (error) {
      showToast('โพสต์อัปเดตไม่สำเร็จ: ' + error.message, 'error');
      return null;
    }
    setProjectUpdates(prev => [data, ...prev]);
    showToast('โพสต์อัปเดตเรียบร้อย', 'success');

    // Create notifications for mentions
    const mentions = extractMentions(content);
    if (mentions.length > 0) {
      await createNotifications(data.id, 'MENTION', author, mentions);
    }

    return data;
  }, [showToast]);

  const updateProjectUpdate = useCallback(async (updateId, newContent) => {
    // optimistic
    setProjectUpdates(prev => prev.map(u => u.id === updateId ? { ...u, content: newContent } : u));
    const { error } = await supabase.from('project_updates').update({ content: newContent }).eq('id', updateId);
    if (error) {
      showToast('แก้ไขอัปเดตไม่สำเร็จ: ' + error.message, 'error');
    } else {
      showToast('บันทึกการแก้ไขเรียบร้อย', 'success');
    }
  }, [showToast]);

  const removeProjectUpdate = useCallback(async (updateId) => {
    const backup = projectUpdates;
    setProjectUpdates(prev => prev.filter(u => u.id !== updateId));
    const { error } = await supabase.from('project_updates').delete().eq('id', updateId);
    if (error) {
      setProjectUpdates(backup);
      showToast('ลบอัปเดตไม่สำเร็จ: ' + error.message, 'error');
    } else {
      showToast('ลบอัปเดตเรียบร้อยแล้ว', 'success');
    }
  }, [projectUpdates, showToast]);

  const addUpdateComment = useCallback(async (updateId, author, content) => {
    const { data, error } = await supabase.from('update_comments').insert({ update_id: updateId, author, content }).select().single();
    if (error) {
      showToast('คอมเมนต์ไม่สำเร็จ: ' + error.message, 'error');
      return null;
    }
    setUpdateComments(prev => [...prev, data]);

    const update = projectUpdates.find(u => u.id === updateId);
    let notifyUsers = new Set();
    
    // แจ้งเตือนเจ้าของโพสต์ (ถ้าไม่ใช่คนคอมเมนต์เอง)
    if (update && update.author !== author) {
      notifyUsers.add(update.author);
    }

    // แจ้งเตือนคนที่ถูก Mention
    const mentions = extractMentions(content);
    mentions.forEach(m => notifyUsers.add(m));

    await createNotifications(updateId, 'COMMENT', author, Array.from(notifyUsers));
    
    return data;
  }, [projectUpdates, showToast]);

  const removeUpdateComment = useCallback(async (commentId) => {
    const backup = updateComments;
    setUpdateComments(prev => prev.filter(c => c.id !== commentId));
    const { error } = await supabase.from('update_comments').delete().eq('id', commentId);
    if (error) {
      setUpdateComments(backup);
      showToast('ลบคอมเมนต์ไม่สำเร็จ: ' + error.message, 'error');
    } else {
      showToast('ลบคอมเมนต์เรียบร้อยแล้ว', 'success');
    }
  }, [updateComments, showToast]);

  const markNotificationRead = useCallback(async (notificationId) => {
    setNotifications(prev => prev.map(n => n.id === notificationId ? { ...n, is_read: true } : n));
    await supabase.from('notifications').update({ is_read: true }).eq('id', notificationId);
  }, []);

  const markAllNotificationsReadForUser = useCallback(async (userName) => {
    setNotifications(prev => prev.map(n => n.user_name === userName ? { ...n, is_read: true } : n));
    await supabase.from('notifications').update({ is_read: true }).eq('user_name', userName).eq('is_read', false);
  }, []);

  return (
    <ProjectContext.Provider value={{
      projects, personalTasks, projectUpdates, updateComments, notifications, loading,
      addProject, updateProject, deleteProject, dropProject, linkPOToProject,
      updateTaskStatus, updateTaskDetails, updateTaskCells, addTimelineTask, removeTimelineTask,
      addPersonalTask, updatePersonalTaskStatus, updatePersonalTaskDetails, removePersonalTask,
      addProjectUpdate, updateProjectUpdate, removeProjectUpdate,
      addUpdateComment, removeUpdateComment, markNotificationRead, markAllNotificationsReadForUser,
      reloadProjectTasks, loadProjects,
      showToast, showConfirm
    }}>
      {children}
      <div className="toast-container">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.type}`}>
            <span className="pulse-dot"></span>
            <span>{t.message}</span>
          </div>
        ))}
      </div>
      {confirmDialog && (
        <ConfirmDialog
          isOpen={true}
          title={confirmDialog.title}
          message={confirmDialog.message}
          confirmLabel="ยืนยัน"
          cancelLabel="ยกเลิก"
          onConfirm={() => { confirmDialog.resolve(true); setConfirmDialog(null); }}
          onCancel={() => { confirmDialog.resolve(false); setConfirmDialog(null); }}
        />
      )}
    </ProjectContext.Provider>
  );
}
