import { domToPng, domToCanvas } from 'modern-screenshot';
import { jsPDF } from 'jspdf';

/**
 * Capture an HTML element and download it as an image or PDF.
 * Uses `modern-screenshot` (more reliable than html2canvas with modern CSS).
 * @param {HTMLElement} element - The DOM element to capture.
 * @param {string} filename - The base filename (without extension).
 * @param {string} type - 'png' or 'pdf'.
 */
export async function exportElement(element, filename, type = 'png') {
  if (!element) return;

  // Save original styles
  const originalStyle = element.getAttribute('style');

  try {
    // Add exporting-mode class for styling overrides (white bg, expanded widths, etc.)
    element.classList.add('exporting-mode');
    // Ensure full content is captured
    element.style.width = `${element.scrollWidth}px`;
    element.style.height = `${element.scrollHeight}px`;
    element.style.overflow = 'visible';
    element.style.overflowX = 'visible';

    const captureOptions = {
      scale: 2, // Higher resolution
      backgroundColor: '#ffffff',
      style: {
        // Force visibility during capture
        overflow: 'visible',
      },
      // Allow embedded resources
      fetch: {
        requestInit: {
          mode: 'cors',
        },
      },
    };

    if (type === 'png') {
      const dataUrl = await domToPng(element, captureOptions);
      if (!dataUrl) {
        console.error('Export failed: no data returned');
        return;
      }
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `${filename}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } else if (type === 'pdf') {
      const canvas = await domToCanvas(element, captureOptions);
      if (!canvas) {
        console.error('Export failed: no canvas returned');
        return;
      }
      const imgData = canvas.toDataURL('image/png');
      const imgWidth = 297; // A4 landscape width in mm
      const pageHeight = 210; // A4 landscape height in mm
      const imgHeight = (canvas.height * imgWidth) / canvas.width;

      const doc = new jsPDF('l', 'mm', 'a4'); // Landscape A4

      let heightLeft = imgHeight;
      let position = 0;

      doc.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
      heightLeft -= pageHeight;

      while (heightLeft >= 0) {
        position = heightLeft - imgHeight;
        doc.addPage();
        doc.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
        heightLeft -= pageHeight;
      }

      doc.save(`${filename}.pdf`);
    }
  } catch (error) {
    console.error('Export failed:', error);
    alert('เกิดข้อผิดพลาดในการ Export กรุณาลองใหม่อีกครั้ง');
  } finally {
    // Restore original styles
    element.classList.remove('exporting-mode');
    if (originalStyle !== null) {
      element.setAttribute('style', originalStyle);
    } else {
      element.removeAttribute('style');
    }
  }
}
