export function openUpdatesPrintWindow(project, updates, tasks) {
  const getTaskName = (taskId) => {
    const task = tasks.find(t => t.id === taskId);
    return task ? task.name : '';
  };

  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    alert('กรุณาอนุญาต Pop-ups เพื่อพิมพ์เอกสาร');
    return;
  }

  // วันที่ปัจจุบันสำหรับการออกรายงาน
  const nowStr = new Intl.DateTimeFormat('th-TH', { dateStyle: 'long', timeStyle: 'short' }).format(new Date());

  const html = `
    <!DOCTYPE html>
    <html lang="th">
    <head>
      <meta charset="UTF-8">
      <title>รายงานความคืบหน้า - ${project.code}</title>
      <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Thai:wght@300;400;500;600;700&display=swap" rel="stylesheet">
      <style>
        body {
          font-family: 'IBM Plex Sans Thai', sans-serif;
          margin: 0;
          padding: 0;
          color: #333;
          background: #e2e8f0;
          font-size: 14px;
        }
        .a4-page {
          width: 210mm;
          min-height: 297mm;
          margin: 40px auto;
          padding: 20mm;
          background: #fff;
          box-shadow: 0 10px 25px rgba(0,0,0,0.1);
          box-sizing: border-box;
        }
        .print-controls {
          text-align: center;
          padding: 20px;
          background: #fff;
          box-shadow: 0 2px 10px rgba(0,0,0,0.05);
          position: sticky;
          top: 0;
          z-index: 100;
        }
        .header {
          text-align: center;
          margin-bottom: 30px;
          border-bottom: 2px solid #2e3a59;
          padding-bottom: 15px;
        }
        .header h1 {
          margin: 0 0 10px 0;
          font-size: 24px;
          color: #2e3a59;
        }
        .info-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 10px;
          margin-bottom: 20px;
          text-align: left;
        }
        .info-item {
          display: flex;
          gap: 8px;
        }
        .info-label {
          font-weight: 600;
          width: 120px;
          flex-shrink: 0;
          color: #555;
        }
        .timeline {
          margin-top: 30px;
          position: relative;
        }
        /* เส้นแกนกลาง */
        .timeline::before {
          content: '';
          position: absolute;
          left: 15px;
          top: 0;
          bottom: 0;
          width: 2px;
          background: #e2e8f0;
        }
        .update-card {
          position: relative;
          margin-bottom: 24px;
          padding-left: 45px;
          page-break-inside: avoid;
        }
        /* วงกลมบนเส้น */
        .update-card::before {
          content: '';
          position: absolute;
          left: 8px;
          top: 4px;
          width: 12px;
          height: 12px;
          border-radius: 50%;
          border: 2px solid #2e3a59;
          background: #fff;
          z-index: 1;
        }
        .update-card.task-specific::before {
          border-color: #3b82f6;
        }
        
        .update-header {
          display: flex;
          align-items: baseline;
          gap: 10px;
          margin-bottom: 6px;
        }
        .author {
          font-weight: 600;
          font-size: 15px;
        }
        .date {
          color: #666;
          font-size: 13px;
        }
        .tag {
          display: inline-block;
          padding: 2px 8px;
          border-radius: 12px;
          font-size: 11px;
          font-weight: 600;
          background: #f1f5f9;
          color: #475569;
        }
        .tag.task {
          background: #eff6ff;
          color: #2563eb;
        }
        .content {
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          padding: 12px 16px;
          border-radius: 8px;
          line-height: 1.6;
          white-space: pre-wrap;
        }
        .empty {
          text-align: center;
          color: #94a3b8;
          padding: 40px;
        }
        @media print {
          @page { size: A4; margin: 0; }
          body { background: transparent; padding: 0; }
          .a4-page { margin: 0; box-shadow: none; width: 100%; min-height: 100%; padding: 20mm; }
          .print-controls { display: none; }
        }
      </style>
    </head>
    <body>
      <div class="print-controls">
        <button onclick="window.print()" style="padding: 10px 24px; background: #2e3a59; color: white; border: none; border-radius: 6px; cursor: pointer; font-family: inherit; font-size: 15px; font-weight: 600; box-shadow: 0 4px 6px rgba(0,0,0,0.1);">🖨️ สั่งพิมพ์ (Print A4)</button>
      </div>

      <div class="a4-page">
        <div class="header">
          <h1>รายงานความคืบหน้าโปรเจกต์ (Project Updates)</h1>
        </div>

        <div class="info-grid">
          <div class="info-item"><span class="info-label">รหัสโปรเจกต์:</span> <span>${project.code}</span></div>
          <div class="info-item"><span class="info-label">วันที่ออกรายงาน:</span> <span>${nowStr}</span></div>
          <div class="info-item"><span class="info-label">ชื่อโปรเจกต์:</span> <span>${project.name}</span></div>
          <div class="info-item"><span class="info-label">ลูกค้า:</span> <span>${project.customer || '-'}</span></div>
          <div class="info-item"><span class="info-label">สถานะ:</span> <span>${project.status}</span></div>
          <div class="info-item"><span class="info-label">จำนวนอัปเดต:</span> <span>${updates.length} รายการ</span></div>
        </div>

        <div class="timeline">
          ${updates.length === 0 ? '<div class="empty">ยังไม่มีประวัติการอัปเดตในโปรเจกต์นี้</div>' : ''}
          ${updates.map(u => {
            const dStr = new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(u.created_at));
            const isTask = !!u.task_id;
            const tagHtml = isTask 
              ? `<span class="tag task">งาน: ${getTaskName(u.task_id)}</span>` 
              : `<span class="tag">📣 ภาพรวมโปรเจกต์</span>`;
            
            return `
              <div class="update-card ${isTask ? 'task-specific' : ''}">
                <div class="update-header">
                  <span class="author">${u.author}</span>
                  <span class="date">${dStr}</span>
                  ${tagHtml}
                </div>
                <div class="content">${u.content.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    </body>
    </html>
  `;

  printWindow.document.write(html);
  printWindow.document.close();
}
