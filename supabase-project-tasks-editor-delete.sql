-- =============================================
-- FIX: รายการ timeline เบิ้ล/ซ้ำ เมื่อ editor แก้ไขขั้นตอน
--
-- ปัญหา: policy เดิมให้ DELETE project_tasks ได้เฉพาะ admin
--        แต่ editor แก้/เพิ่ม/recalc timeline ได้ (INSERT/UPDATE)
--        → ตอน replaceProjectTasks ลบ row เก่า/orphan, RLS ปฏิเสธเงียบๆ
--        → row เก่าค้างใน DB → realtime ดึงกลับมา = รายการเบิ้ล
--
-- ทางแก้: ให้ editor + admin ลบ project_tasks ได้ (เพราะการแก้ timeline
--        จำเป็นต้องลบ row ขั้นตอนที่ถูกถอด/แทนที่ออก)
--
-- วิธีใช้: Supabase Dashboard > SQL Editor > วาง SQL นี้ > Run
-- =============================================

DROP POLICY IF EXISTS "Admin can delete project_tasks"          ON public.project_tasks;
DROP POLICY IF EXISTS "Editor and Admin can delete project_tasks" ON public.project_tasks;

CREATE POLICY "Editor and Admin can delete project_tasks"
  ON public.project_tasks FOR DELETE
  USING (public.get_my_role() IN ('editor', 'admin'));

-- ตรวจผล
SELECT tablename, policyname, cmd FROM pg_policies
WHERE schemaname = 'public' AND tablename = 'project_tasks'
ORDER BY cmd;
