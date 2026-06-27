// ============================================================
// PM Reservation — คำนวณ "การจอง" PM ตามคิว PO (เรียงตามวันรับ PO)
//
// แนวคิด: ไม่ตัดสต๊อกจริงตอน PO มา แต่ "กัก" ทางตัวเลข
//   PM ว่างสำหรับ PO หนึ่ง = สต๊อกจริง − PM ที่ PO รับก่อนหน้า (ยังไม่ส่ง) จองไว้
//   PO ที่ส่งแล้ว (มี actualDeliveredDate) = ออกจากคิว (ถือว่าตัดสต๊อกไปแล้ว)
//
// ใช้ตัดสินใจ Lead Time ผลิต:
//   PM ว่าง ≥ ที่ PO ต้องการ (ทุกตัว) → พอ → LD 60 วันทำการ
//   ไม่พอ                              → LD 90 วันทำการ
// ============================================================

/**
 * @param {object} args
 * @param {Array} args.pos - purchase orders (มี id, poNumber, productSku, quantity, receivedDate, orderDate)
 * @param {Array} args.productionTracking - production_tracking rows (มี poId, actualDeliveredDate)
 * @param {Array} args.productBom - BOM (มี productSku, componentId, quantity)
 * @param {Array} args.components - PM (มี id, currentStock)
 * @returns {{ byPo: Object, queueByComp: Object, deliveredPoIds: Set }}
 *   byPo[poId]        = { hasBom, sufficient, lines: [{ componentId, required, availableBefore, sufficient }] }
 *   queueByComp[cid]  = [{ poId, poNumber, sku, qty, required, availableBefore, remainingAfter, sufficient }]
 */
export function computePmReservations({ pos = [], productionTracking = [], productBom = [], components = [] }) {
  // PO ที่ส่งแล้ว → ออกจากคิวจอง
  const deliveredPoIds = new Set(
    (productionTracking || [])
      .filter((pt) => pt.actualDeliveredDate)
      .map((pt) => pt.poId)
  );

  const stockByComp = {};
  components.forEach((c) => { stockByComp[c.id] = Number(c.currentStock) || 0; });

  const bomBySku = {};
  productBom.forEach((b) => {
    (bomBySku[b.productSku] = bomBySku[b.productSku] || []).push(b);
  });

  // PO ที่ยัง active → เรียงตามวันรับ PO (fallback วันออกเอกสาร) แล้วตาม id
  const activePos = (pos || [])
    .filter((p) => !deliveredPoIds.has(p.id))
    .slice()
    .sort((a, b) => {
      const ra = a.receivedDate || a.orderDate || '';
      const rb = b.receivedDate || b.orderDate || '';
      if (ra !== rb) return ra < rb ? -1 : 1;
      return String(a.id).localeCompare(String(b.id));
    });

  const runningReserved = {}; // componentId -> จองสะสม
  const byPo = {};
  const queueByComp = {};

  activePos.forEach((po) => {
    const bom = bomBySku[po.productSku] || [];
    const lines = bom.map((b) => {
      const required = Number(b.quantity) * Number(po.quantity || 0);
      const reservedBefore = runningReserved[b.componentId] || 0;
      const stock = stockByComp[b.componentId] || 0;
      const availableBefore = stock - reservedBefore;
      const sufficient = availableBefore >= required;

      (queueByComp[b.componentId] = queueByComp[b.componentId] || []).push({
        poId: po.id,
        poNumber: po.poNumber,
        sku: po.productSku,
        qty: Number(po.quantity || 0),
        required,
        availableBefore,
        remainingAfter: availableBefore - required,
        sufficient,
      });

      // ทุก PO ที่ active ถือว่ามีสิทธิ์จองเต็มจำนวน (แม้ของจะไม่พอ — รอ LD90)
      runningReserved[b.componentId] = reservedBefore + required;
      return { componentId: b.componentId, required, availableBefore, sufficient };
    });

    byPo[po.id] = {
      hasBom: bom.length > 0,
      sufficient: bom.length > 0 && lines.every((l) => l.sufficient),
      lines,
    };
  });

  return { byPo, queueByComp, deliveredPoIds };
}

/**
 * แปลงผลความพอของ PM → Lead Time (วันทำการ)
 * @param {object|undefined} poRes - byPo[poId]
 * @returns {number|null} 60 / 90 หรือ null ถ้าไม่มี BOM (ระบุไม่ได้)
 */
export function leadTimeFromReservation(poRes) {
  if (!poRes || !poRes.hasBom) return null;
  return poRes.sufficient ? 60 : 90;
}
