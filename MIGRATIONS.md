# Database Migrations — ลำดับการรัน SQL (Supabase)

ไฟล์ `supabase-*.sql` ทั้งหมดต้องรันผ่าน **Supabase Dashboard → SQL Editor** ตามลำดับด้านล่าง
สคริปต์ส่วนใหญ่เขียนแบบ idempotent (`IF NOT EXISTS`, `DROP POLICY IF EXISTS`) รันซ้ำได้ปลอดภัย

> ⚠️ ตั้งระบบใหม่ให้รัน **Phase 1 (Base)** ให้ครบตามลำดับก่อน แล้วจึงรัน **Phase 2 (Patches)**
> ลำดับใน Phase 1 สำคัญ เพราะ RLS หลายตัวพึ่ง `public.get_my_role()` ที่สร้างใน `supabase-user-roles.sql`

---

## Phase 1 — Base schema (รันตามลำดับนี้)

| # | ไฟล์ | สร้าง |
|---|------|-------|
| 1 | `supabase-user-roles.sql` | ตาราง `user_roles` + ฟังก์ชัน `get_my_role()` — **ต้องรันก่อนทุกตัวที่มี RLS** |
| 2 | `supabase-restrict-email-domain.sql` | ฟังก์ชันจำกัดโดเมนอีเมลตอนสมัคร |
| 3 | `supabase-schema.sql` | ตารางหลัก: products, forecasts, purchase_orders ฯลฯ |
| 4 | `supabase-customers.sql` | ตาราง customers |
| 5 | `supabase-schema-employees.sql` | ตาราง employees |
| 6 | `supabase-schema-bom.sql` | ตาราง components / BOM |
| 7 | `supabase-inventory-movements.sql` | ตาราง inventory movements + ฟังก์ชัน |
| 8 | `supabase-settings.sql` | ตาราง system_settings |
| 9 | `supabase-holidays.sql` | ตาราง holidays (ขับเคลื่อนการคำนวณวันทำการ) |
| 10 | `supabase-audit-schema.sql` | ตาราง audit log |
| 11 | `supabase-schema-projects.sql` | ตาราง projects + project_tasks (CHECK constraint อัปเดตเป็นปัจจุบันแล้ว: role=SA/RD/PC/PD/QC/LG/WH/ALL, status รวม Dropped) |
| 12 | `supabase-personal-tasks.sql` | ตาราง personal_tasks |
| 13 | `supabase-project-updates.sql` | ตาราง project_updates (feed) |
| 14 | `supabase-comments-notifications.sql` | ตาราง update_comments + notifications |
| 15 | `supabase-rls-role-based.sql` | RLS แบบ role-based ของตารางหลัก (รันหลังตารางครบ) |

## Phase 2 — Patches / migrations (รันหลัง Base; idempotent)

| ไฟล์ | ทำอะไร |
|------|--------|
| `supabase-project-roles-migration.sql` | อัปเดต role constraint + แปลง AE/AC→SA (ของเดิม) |
| `supabase-project-phase-migration.sql` | เพิ่มคอลัมน์ `phase` ใน project_tasks |
| `supabase-add-predecessors.sql` | เพิ่มคอลัมน์ `predecessors` (dependency scheduling) |
| `supabase-project-iso-fields.sql` | เพิ่มฟิลด์หัว/ท้ายเอกสาร ISO Timeline |
| `supabase-update-project-po-link.sql` | เพิ่ม `po_id` / `po_number` ผูกโปรเจกต์กับ PO |
| `supabase-update-production-from-project.sql` | ผูกใบสั่งผลิตกับโปรเจกต์ |
| `supabase-remove-production-tasks-from-projects.sql` | ถอด task ฝ่ายผลิตออกจาก template |
| `supabase-update-timeline-winloss.sql` | เพิ่ม `loss_reason` + status `Dropped` (win/loss) |
| `supabase-production-material-packaging.sql` | แยก stage สั่งสาร/บรรจุภัณฑ์ |
| `supabase-po-received-date.sql` | เพิ่ม `received_date` (ใช้คำนวณ LD 60/90) |
| `supabase-po-destination.sql` | เพิ่ม `destination` ใน PO |
| `supabase-fix-updates.sql` | แก้ RLS/โครงสร้าง project_updates |
| `supabase-fix-rls-auth.sql` | แก้ RLS auth |
| `supabase-project-tasks-editor-delete.sql` | ให้ editor ลบ project_tasks ได้ (แก้บั๊กรายการ timeline เบิ้ล) |
| `supabase-settings-admin-read.sql` | **Security:** จำกัดอ่าน system_settings เฉพาะ admin (กัน GEMINI_API_KEY หลุดถึง browser); ใช้คู่กับ Edge Function `gemini-summarize` |

---

## หมายเหตุ
- ตอนนี้ `supabase-schema-projects.sql` มี CHECK constraint ที่ตรงกับโค้ดแล้ว ดังนั้นถ้าตั้งระบบใหม่ patch เรื่อง role/status จะซ้ำซ้อน (รันได้ ไม่พัง)
- ตรวจ RLS ของ project_tasks ควรเห็น 4 policy: SELECT (ทุกคน), INSERT/UPDATE/DELETE (editor+admin)
