import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";

export interface RaporSubjectRow {
  subject_code: string;
  subject_name: string;
  kkm: number;
  final: number | null;
  predicate: string | null;
  description: string;
}

export interface RaporPdfData {
  studentName: string;
  className: string;
  classGrade: number | string;
  semesterName: string;
  academicYearName: string;
  homeroomTeacherName?: string | null;
  subjects: RaporSubjectRow[];
  attendance: { H: number; S: number; I: number; A: number; total: number; percent_present: number };
  graduateProfile: Array<{ code: string; name: string; level: string | null; level_label?: string | null }>;
}

const PAGE_W = 595.28; // A4 portrait (pt)
const PAGE_H = 841.89;
const MARGIN = 48;
const CONTENT_W = PAGE_W - MARGIN * 2;

const NAVY = rgb(0.09, 0.16, 0.27);
const GOLD = rgb(0.76, 0.6, 0.2);
const GREY = rgb(0.35, 0.38, 0.42);
const LIGHT = rgb(0.93, 0.95, 0.98);
const WHITE = rgb(1, 1, 1);

const MONTHS_ID = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

function todayID(): string {
  const d = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Jakarta" }));
  return `${d.getDate()} ${MONTHS_ID[d.getMonth()]} ${d.getFullYear()}`;
}

function wrapText(font: PDFFont, text: string, size: number, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (font.widthOfTextAtSize(test, size) <= maxWidth) {
      line = test;
    } else {
      if (line) lines.push(line);
      // Very long single word: hard-split it.
      let rest = w;
      while (font.widthOfTextAtSize(rest, size) > maxWidth && rest.length > 1) {
        let cut = rest.length;
        while (cut > 1 && font.widthOfTextAtSize(rest.slice(0, cut), size) > maxWidth) cut--;
        lines.push(rest.slice(0, cut));
        rest = rest.slice(cut);
      }
      line = rest;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

function fitFontSize(font: PDFFont, text: string, size: number, maxWidth: number): number {
  let s = size;
  while (s > 9 && font.widthOfTextAtSize(text, s) > maxWidth) s -= 1;
  return s;
}

type Page = ReturnType<PDFDocument["addPage"]>;

function drawHeader(page: Page, bold: PDFFont, regular: PDFFont, data: RaporPdfData) {
  let y = PAGE_H - 56;
  page.drawText("ATIGA LMS", { x: MARGIN, y, size: 14, font: bold, color: NAVY });
  const right = "SEKOLAH MENENGAH PERTAMA";
  page.drawText(right, { x: PAGE_W - MARGIN - regular.widthOfTextAtSize(right, 9), y: y + 2, size: 9, font: regular, color: GREY });
  y -= 6;
  page.drawRectangle({ x: MARGIN, y, width: CONTENT_W, height: 2, color: GOLD });
  y -= 30;
  const titleSize = fitFontSize(bold, `Rapor Semester ${data.semesterName}`, 20, CONTENT_W);
  page.drawText(`Rapor Semester ${data.semesterName}`, { x: MARGIN, y, size: titleSize, font: bold, color: NAVY });
  y -= 18;
  page.drawText(`Tahun Ajaran ${data.academicYearName}`, { x: MARGIN, y, size: 11, font: regular, color: GREY });
  return y - 22;
}

function drawIdentity(page: Page, bold: PDFFont, regular: PDFFont, data: RaporPdfData, y: number): number {
  const rows: Array<[string, string]> = [
    ["Nama", data.studentName],
    ["Kelas", `${data.className} (Kelas ${data.classGrade})`],
    ["Semester", data.semesterName],
    ["Tahun Ajaran", data.academicYearName],
  ];
  const labelX = MARGIN;
  const valueX = MARGIN + 110;
  for (const [label, value] of rows) {
    page.drawText(label, { x: labelX, y, size: 10, font: bold, color: NAVY });
    page.drawText(`: ${value}`, { x: valueX, y, size: 10, font: regular, color: NAVY });
    y -= 16;
  }
  return y - 8;
}

/**
 * Build an A4 portrait rapor PDF. Pure pdf-lib, no external assets.
 * Adds extra pages if the subject table does not fit on one page.
 */
export async function buildRaporPdf(data: RaporPdfData): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Rapor ${data.semesterName} — ${data.studentName}`);
  doc.setAuthor("ATIGA LMS");
  doc.setSubject(`Rapor Semester ${data.semesterName} Tahun Ajaran ${data.academicYearName}`);

  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  // Column layout: Mapel | KKM | Nilai | Predikat | Deskripsi
  const COLS = [
    { x: MARGIN, w: 150, title: "Mata Pelajaran" },
    { x: MARGIN + 150, w: 42, title: "KKM" },
    { x: MARGIN + 192, w: 48, title: "Nilai" },
    { x: MARGIN + 240, w: 62, title: "Predikat" },
    { x: MARGIN + 302, w: CONTENT_W - 302, title: "Deskripsi" },
  ];
  const ROW_PAD = 4;
  const LINE_H = 12;

  let page = doc.addPage([PAGE_W, PAGE_H]);
  let y = drawHeader(page, bold, regular, data);
  y = drawIdentity(page, bold, regular, data, y);

  const drawTableHeader = (p: Page, yy: number) => {
    p.drawRectangle({ x: MARGIN, y: yy - 2, width: CONTENT_W, height: 18, color: NAVY });
    for (const col of COLS) {
      p.drawText(col.title, { x: col.x + 4, y: yy + 3, size: 9, font: bold, color: WHITE });
    }
    return yy - 18;
  };

  y = drawTableHeader(page, y);

  const drawRow = (p: Page, yy: number, row: RaporSubjectRow, shade: boolean) => {
    const descLines = wrapText(regular, row.description || "—", 9, COLS[4].w - 8);
    const height = Math.max(18, descLines.length * LINE_H + ROW_PAD * 2);
    if (shade) {
      p.drawRectangle({ x: MARGIN, y: yy - height + 2, width: CONTENT_W, height: height - 2, color: LIGHT });
    }
    const textY = yy - 12;
    const nameLines = wrapText(bold, row.subject_name, 9, COLS[0].w - 8);
    nameLines.forEach((ln, i) => {
      p.drawText(ln, { x: COLS[0].x + 4, y: textY - i * LINE_H, size: 9, font: bold, color: NAVY });
    });
    p.drawText(String(row.kkm), { x: COLS[1].x + 4, y: textY, size: 9, font: regular, color: NAVY });
    p.drawText(row.final === null ? "—" : String(row.final), { x: COLS[2].x + 4, y: textY, size: 9, font: bold, color: NAVY });
    p.drawText(row.predicate ?? "—", { x: COLS[3].x + 4, y: textY, size: 9, font: regular, color: NAVY });
    descLines.forEach((ln, i) => {
      p.drawText(ln, { x: COLS[4].x + 4, y: textY - i * LINE_H, size: 9, font: regular, color: NAVY });
    });
    // Row separator
    p.drawLine({
      start: { x: MARGIN, y: yy - height + 2 },
      end: { x: MARGIN + CONTENT_W, y: yy - height + 2 },
      color: rgb(0.85, 0.87, 0.9),
      thickness: 0.5,
    });
    return yy - height;
  };

  let shade = false;
  for (const row of data.subjects) {
    const descLines = wrapText(regular, row.description || "—", 9, COLS[4].w - 8);
    const height = Math.max(18, descLines.length * LINE_H + ROW_PAD * 2);
    if (y - height < 150) {
      page = doc.addPage([PAGE_W, PAGE_H]);
      y = PAGE_H - 56;
      y = drawTableHeader(page, y);
    }
    y = drawRow(page, y, row, shade);
    shade = !shade;
  }
  if (!data.subjects.length) {
    page.drawText("Belum ada nilai pada semester ini.", { x: MARGIN, y: y - 12, size: 10, font: regular, color: GREY });
    y -= 30;
  }

  const ensureSpace = (needed: number) => {
    if (y - needed < 110) {
      page = doc.addPage([PAGE_W, PAGE_H]);
      y = PAGE_H - 56;
    }
  };

  // Attendance summary
  ensureSpace(40);
  y -= 10;
  const att = data.attendance;
  const attText = `Kehadiran: Hadir ${att.H} · Sakit ${att.S} · Izin ${att.I} · Alpa ${att.A}` +
    (att.total > 0 ? ` (${att.percent_present}% hadir dari ${att.total} pertemuan)` : " (belum ada absensi semester ini)");
  page.drawText("Kehadiran", { x: MARGIN, y, size: 11, font: bold, color: NAVY });
  y -= 16;
  wrapText(regular, attText, 10, CONTENT_W).forEach((ln) => {
    page.drawText(ln, { x: MARGIN, y, size: 10, font: regular, color: NAVY });
    y -= 14;
  });

  // Profil Lulusan
  ensureSpace(40);
  y -= 6;
  page.drawText("Profil Lulusan", { x: MARGIN, y, size: 11, font: bold, color: NAVY });
  y -= 16;
  const gpText = data.graduateProfile.length
    ? data.graduateProfile.map((d) => `${d.code}: ${d.level ? `${d.level}${d.level_label ? ` (${d.level_label})` : ""}` : "Belum dinilai"}`).join(" · ")
    : "Belum ada penilaian Profil Lulusan semester ini.";
  wrapText(regular, gpText, 10, CONTENT_W).forEach((ln) => {
    page.drawText(ln, { x: MARGIN, y, size: 10, font: regular, color: NAVY });
    y -= 14;
  });

  // Signatures
  ensureSpace(110);
  y -= 14;
  const dateText = `Jakarta, ${todayID()}`;
  page.drawText(dateText, { x: PAGE_W - MARGIN - regular.widthOfTextAtSize(dateText, 10), y, size: 10, font: regular, color: NAVY });
  y -= 24;
  const sigW = 170;
  const leftX = MARGIN;
  const rightX = PAGE_W - MARGIN - sigW;
  const sigY = y - 52;
  page.drawLine({ start: { x: leftX, y: sigY + 16 }, end: { x: leftX + sigW, y: sigY + 16 }, color: GREY, thickness: 0.75 });
  page.drawLine({ start: { x: rightX, y: sigY + 16 }, end: { x: rightX + sigW, y: sigY + 16 }, color: GREY, thickness: 0.75 });
  const wali = data.homeroomTeacherName || "";
  if (wali) {
    const w = regular.widthOfTextAtSize(wali, 10);
    page.drawText(wali, { x: leftX + (sigW - w) / 2, y: sigY, size: 10, font: regular, color: NAVY });
  }
  page.drawText("Wali Kelas", { x: leftX + (sigW - regular.widthOfTextAtSize("Wali Kelas", 9)) / 2, y: sigY - 14, size: 9, font: regular, color: GREY });
  page.drawText("Kepala Sekolah", { x: rightX + (sigW - regular.widthOfTextAtSize("Kepala Sekolah", 9)) / 2, y: sigY - 14, size: 9, font: regular, color: GREY });

  // Footer on the last page
  const footer = "Rapor ini dicetak dari ATIGA LMS";
  page.drawText(footer, { x: (PAGE_W - regular.widthOfTextAtSize(footer, 8)) / 2, y: 32, size: 8, font: regular, color: GREY });

  return doc.save();
}
