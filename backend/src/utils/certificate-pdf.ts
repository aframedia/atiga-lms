import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";

export interface CertificatePdfData {
  studentName: string;
  courseTitle: string;
  instructorName: string;
  issuedAt: string | Date;
  certificateId: string;
  verifyUrl: string;
}

const PAGE_W = 841.89; // A4 landscape (pt)
const PAGE_H = 595.28;

const NAVY = rgb(0.09, 0.16, 0.27);
const GOLD = rgb(0.76, 0.6, 0.2);
const GREY = rgb(0.35, 0.38, 0.42);

function fitFontSize(font: PDFFont, text: string, size: number, maxWidth: number): number {
  let s = size;
  while (s > 10 && font.widthOfTextAtSize(text, s) > maxWidth) s -= 1;
  return s;
}

function centerText(
  page: ReturnType<PDFDocument["addPage"]>,
  font: PDFFont,
  text: string,
  size: number,
  y: number,
  color = NAVY,
) {
  const w = font.widthOfTextAtSize(text, size);
  page.drawText(text, { x: (PAGE_W - w) / 2, y, size, font, color });
}

function formatDate(value: string | Date): string {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

/**
 * Build an A4 landscape certificate PDF. Pure pdf-lib, no external assets.
 */
export async function buildCertificatePdf(data: CertificatePdfData): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Certificate of Completion — ${data.courseTitle}`);
  doc.setAuthor("ATIGA LMS");
  doc.setSubject(`Certificate ${data.certificateId}`);
  const page = doc.addPage([PAGE_W, PAGE_H]);

  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const italic = await doc.embedFont(StandardFonts.HelveticaOblique);

  // Double border
  page.drawRectangle({ x: 24, y: 24, width: PAGE_W - 48, height: PAGE_H - 48, borderColor: NAVY, borderWidth: 2 });
  page.drawRectangle({ x: 32, y: 32, width: PAGE_W - 64, height: PAGE_H - 64, borderColor: GOLD, borderWidth: 0.75 });
  // Gold corner accents
  page.drawRectangle({ x: 24, y: PAGE_H - 32, width: PAGE_W - 48, height: 8, color: GOLD });

  const issued = formatDate(data.issuedAt);

  // Header
  centerText(page, bold, "ATIGA LMS", 16, PAGE_H - 84, NAVY);
  centerText(page, regular, "LEARNING MANAGEMENT SYSTEM", 9, PAGE_H - 102, GREY);

  // Title
  centerText(page, bold, "Certificate of Completion", 34, PAGE_H - 158, NAVY);
  // Gold rule under the title
  const ruleW = 220;
  page.drawRectangle({ x: (PAGE_W - ruleW) / 2, y: PAGE_H - 172, width: ruleW, height: 2, color: GOLD });

  // Body
  centerText(page, italic, "This certificate is proudly presented to", 13, PAGE_H - 214, GREY);

  const nameSize = fitFontSize(bold, data.studentName, 32, PAGE_W - 160);
  centerText(page, bold, data.studentName, nameSize, PAGE_H - 256, NAVY);

  centerText(page, regular, "has successfully completed the course", 13, PAGE_H - 292, GREY);
  const courseSize = fitFontSize(bold, data.courseTitle, 22, PAGE_W - 160);
  centerText(page, bold, data.courseTitle, courseSize, PAGE_H - 326, NAVY);

  // Footer row: date | instructor
  const footerY = 118;
  const leftX = 120;
  const rightX = PAGE_W - 120;
  page.drawLine({ start: { x: leftX, y: footerY + 18 }, end: { x: leftX + 170, y: footerY + 18 }, color: GREY, thickness: 0.75 });
  page.drawLine({ start: { x: rightX - 170, y: footerY + 18 }, end: { x: rightX, y: footerY + 18 }, color: GREY, thickness: 0.75 });
  const dateW = regular.widthOfTextAtSize(issued, 11);
  page.drawText(issued, { x: leftX + (170 - dateW) / 2, y: footerY, size: 11, font: regular, color: NAVY });
  const instrSize = fitFontSize(regular, data.instructorName, 11, 170);
  const instrW = regular.widthOfTextAtSize(data.instructorName, instrSize);
  page.drawText(data.instructorName, { x: rightX - 170 + (170 - instrW) / 2, y: footerY, size: instrSize, font: regular, color: NAVY });
  const issuedLabel = "Date Issued";
  const instrLabel = "Instructor";
  page.drawText(issuedLabel, { x: leftX + (170 - regular.widthOfTextAtSize(issuedLabel, 9)) / 2, y: footerY - 16, size: 9, font: regular, color: GREY });
  page.drawText(instrLabel, { x: rightX - 170 + (170 - regular.widthOfTextAtSize(instrLabel, 9)) / 2, y: footerY - 16, size: 9, font: regular, color: GREY });

  // Certificate ID + verification URL
  centerText(page, regular, `Certificate ID: ${data.certificateId}`, 10, 78, GREY);
  centerText(page, regular, `Verify this certificate at ${data.verifyUrl}`, 10, 62, GREY);

  return doc.save();
}
