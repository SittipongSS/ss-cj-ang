import { supabase } from '../lib/supabase';

// Main function to summarize a project
export const summarizeProject = async (project, updates, comments) => {
  try {
    // Prepare context data
    const statusText = project.status === 'Completed' ? 'เสร็จสิ้น' : project.status === 'Dropped' ? 'ยกเลิก' : project.status === 'On Hold' ? 'พักไว้' : 'กำลังดำเนินการ';
    
    // Tasks string
    const tasks = project.tasks || [];
    const taskDetails = tasks.map(t => {
      let state = 'รอดำเนินการ';
      if (t.status === 'In Progress') state = 'กำลังทำ';
      if (t.status === 'Completed') state = 'เสร็จแล้ว';
      return `- ${t.name} (ผู้รับผิดชอบ: ${t.assignee || 'ยังไม่กำหนด'}, สถานะ: ${state})`;
    }).join('\n');

    // Updates string
    const projectUpdates = updates.filter(u => u.project_id === project.id);
    const updateDetails = projectUpdates.map(u => {
      const uComments = comments.filter(c => c.update_id === u.id);
      let text = `[อัปเดตโดย ${u.author} เมื่อ ${new Date(u.created_at).toLocaleDateString('th-TH')}]: ${u.content}`;
      if (uComments.length > 0) {
        text += '\n    (คอมเมนต์ตอบกลับ):';
        uComments.forEach(c => {
          text += `\n    - ${c.author}: ${c.content}`;
        });
      }
      return text;
    }).join('\n\n');

    const prompt = `
คุณคือผู้ช่วยบริหารจัดการโครงการ (Project Manager Assistant) ที่เชี่ยวชาญการวิเคราะห์ข้อมูล
หน้าที่ของคุณคือ "สรุปความคืบหน้าของโครงการ" ให้ผู้บริหารและทีมงานอ่านและเข้าใจได้ง่ายที่สุดใน 1 นาที

ข้อมูลโครงการ:
ชื่อ: ${project.name} (รหัส: ${project.code})
ลูกค้า: ${project.customer || '-'}
ประเภทงาน: ${project.type}
สถานะภาพรวม: ${statusText}

รายการขั้นตอนการทำงาน (Tasks):
${taskDetails || 'ไม่มีข้อมูลขั้นตอน'}

ประวัติการอัปเดตและคอมเมนต์ล่าสุด:
${updateDetails || 'ไม่มีประวัติการอัปเดต'}

คำสั่ง:
โปรดสรุปข้อมูลทั้งหมดข้างต้นออกมาเป็น 3 หัวข้อหลัก ดังนี้ (ตอบเป็นภาษาไทย รูปแบบ Markdown สวยงาม เป็นทางการแต่เข้าใจง่าย)
1. 📊 ภาพรวมความคืบหน้า (สรุปสั้นๆ ว่าโครงการไปถึงไหนแล้ว ขั้นตอนไหนกำลังทำอยู่)
2. ⚠️ จุดคอขวด หรือ ความเสี่ยง (วิเคราะห์ว่ามีงานไหนที่น่าจะล่าช้า มีใครทวงถาม หรือมีปัญหาอะไรเกิดขึ้นบ้าง หากไม่มีให้บอกว่าราบรื่นดี)
3. 📝 สรุปแอคชั่นล่าสุด (สรุปประวัติการอัปเดตหรือคอมเมนต์ล่าสุดว่าทีมกำลังโฟกัสเรื่องอะไร หรือมีการตัดสินใจอะไรไปล่าสุด)

หมายเหตุ: ไม่ต้องอธิบายวิธีการทำงานของคุณ ให้ตอบผลลัพธ์มาเลย
    `.trim();

    // เรียกผ่าน Edge Function ฝั่ง server — GEMINI_API_KEY จะไม่ถูกส่งลงมาที่ browser
    const { data, error } = await supabase.functions.invoke('gemini-summarize', {
      body: { prompt },
    });

    if (error) {
      // พยายามดึงข้อความ error ที่ function ส่งกลับมา (อยู่ใน response body)
      let message = error.message || 'เกิดข้อผิดพลาดในการเชื่อมต่อกับ AI';
      try {
        const body = await error.context?.json?.();
        if (body?.error) message = body.error;
      } catch { /* ใช้ message เดิม */ }
      throw new Error(message);
    }

    if (!data?.text) {
      throw new Error('AI ไม่ได้ส่งผลลัพธ์กลับมา');
    }

    return data.text;
  } catch (error) {
    console.error('AI Summarize Error:', error);
    throw error;
  }
};
