import { toCanvas } from 'html-to-image';
import jsPDF from 'jspdf';

function waitPaintFrame(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(() => window.setTimeout(resolve, 60));
    } else {
      window.setTimeout(resolve, 60);
    }
  });
}

async function capturePageCanvas(pageNode: HTMLElement): Promise<HTMLCanvasElement> {
  await waitPaintFrame();
  return toCanvas(pageNode, {
    pixelRatio: 2.2,
    backgroundColor: '#ffffff',
    cacheBust: true,
    skipFonts: typeof navigator !== 'undefined' && !navigator.onLine,
  });
}

export async function exportCustomStudioToPdf(
  exportRootNode: HTMLElement,
  widthMm: number,
  heightMm: number,
  filename: string
): Promise<void> {
  const pageNodes = Array.from(
    exportRootNode.querySelectorAll<HTMLElement>('.custom-export-page')
  );
  if (pageNodes.length === 0) return;

  const isLandscape = widthMm > heightMm;
  const pdf = new jsPDF({
    orientation: isLandscape ? 'landscape' : 'portrait',
    unit: 'mm',
    format: [widthMm, heightMm],
    compress: true,
  });

  for (let i = 0; i < pageNodes.length; i++) {
    if (i > 0) {
      pdf.addPage([widthMm, heightMm], isLandscape ? 'landscape' : 'portrait');
    }
    const canvas = await capturePageCanvas(pageNodes[i]);
    const imgData = canvas.toDataURL('image/jpeg', 0.95);
    pdf.addImage(imgData, 'JPEG', 0, 0, widthMm, heightMm, undefined, 'FAST');
  }

  pdf.save(filename);
}

export async function exportCustomStudioToImage(
  exportRootNode: HTMLElement,
  format: 'png' | 'jpeg',
  filename: string,
  activePageIndex: number = 0
): Promise<void> {
  const pageNodes = Array.from(
    exportRootNode.querySelectorAll<HTMLElement>('.custom-export-page')
  );
  if (pageNodes.length === 0) return;
  const targetNode = pageNodes[Math.min(activePageIndex, pageNodes.length - 1)] || pageNodes[0];

  const canvas = await capturePageCanvas(targetNode);
  const mime = format === 'png' ? 'image/png' : 'image/jpeg';
  const quality = format === 'png' ? undefined : 0.95;
  const dataUrl = canvas.toDataURL(mime, quality);

  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
