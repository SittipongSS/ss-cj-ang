import { useState } from 'react';

/**
 * Hook สำหรับแสดง ConfirmDialog แบบ Promise-based
 * แทนที่ window.confirm() ที่ block UI และดูไม่ professional
 *
 * Usage:
 *   const { showConfirm, confirmDialogProps } = useConfirmDialog();
 *
 *   // ใน event handler (ต้อง async):
 *   const confirmed = await showConfirm('หัวข้อ', 'ข้อความ');
 *   if (!confirmed) return;
 *
 *   // ใน JSX:
 *   {confirmDialogProps && <ConfirmDialog {...confirmDialogProps} />}
 */
export function useConfirmDialog() {
  const [dialogState, setDialogState] = useState(null); // { title, message, resolve }

  const showConfirm = (title, message) => {
    return new Promise((resolve) => {
      setDialogState({ title, message, resolve });
    });
  };

  const confirmDialogProps = dialogState
    ? {
        isOpen: true,
        title: dialogState.title,
        message: dialogState.message,
        confirmLabel: 'ยืนยัน',
        cancelLabel: 'ยกเลิก',
        onConfirm: () => { dialogState.resolve(true); setDialogState(null); },
        onCancel: () => { dialogState.resolve(false); setDialogState(null); }
      }
    : null;

  return { showConfirm, confirmDialogProps };
}
