import {
  Document,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
  AlignmentType,
  BorderStyle,
} from 'docx';

interface LetterDocData {
  schoolName: string;
  affiliation: string;
  docNumber: string;
  letterDateThai: string;
  subject: string;
  recipient: string;
  letterTypeLabel: string;
  templateFileName: string;
  budgetYearBe: number;
  directorName: string;
  bodyIntro: string;
  nominees: Array<{
    order: number;
    fullName: string;
    position: string;
    targetAwardClass: string;
    eligibilityAccount: string;
    statusText: string;
  }>;
}

export async function buildOfficialLetterDocx(data: LetterDocData): Promise<Buffer> {
  const headerRows = new TableRow({
    tableHeader: true,
    children: [
      'ลำดับ',
      'ชื่อ - สกุล',
      'ตำแหน่ง / วิทยฐานะ',
      'ชั้นตราที่เสนอขอ',
      'บัญชีอ้างอิง',
      'สถานะ',
    ].map(
      (label) =>
        new TableCell({
          shading: { fill: 'F1F5F9' },
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [new TextRun({ text: label, bold: true, font: 'TH Sarabun New', size: 28 })],
            }),
          ],
        })
    ),
  });

  const dataRows = data.nominees.map(
    (n) =>
      new TableRow({
        children: [
          new TableCell({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ text: String(n.order), font: 'TH Sarabun New', size: 28 })],
              }),
            ],
          }),
          new TableCell({
            children: [
              new Paragraph({
                children: [new TextRun({ text: n.fullName, font: 'TH Sarabun New', size: 28 })],
              }),
            ],
          }),
          new TableCell({
            children: [
              new Paragraph({
                children: [new TextRun({ text: n.position, font: 'TH Sarabun New', size: 28 })],
              }),
            ],
          }),
          new TableCell({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ text: n.targetAwardClass, font: 'TH Sarabun New', size: 28 })],
              }),
            ],
          }),
          new TableCell({
            children: [
              new Paragraph({
                children: [new TextRun({ text: n.eligibilityAccount || '-', font: 'TH Sarabun New', size: 28 })],
              }),
            ],
          }),
          new TableCell({
            children: [
              new Paragraph({
                children: [new TextRun({ text: n.statusText, font: 'TH Sarabun New', size: 28 })],
              }),
            ],
          }),
        ],
      })
  );

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 1134,
              right: 1134,
              bottom: 1134,
              left: 1417,
            },
          },
        },
        children: [
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            children: [
              new TextRun({
                text: `อ้างอิงแบบฟอร์มราชการ: ${data.templateFileName}`,
                italics: true,
                color: '475569',
                font: 'TH Sarabun New',
                size: 22,
              }),
            ],
          }),
          new Paragraph({
            spacing: { before: 120, after: 120 },
            children: [
              new TextRun({
                text: `ที่ ${data.docNumber || 'ศธ ............/............'}`,
                font: 'TH Sarabun New',
                size: 32,
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            children: [
              new TextRun({
                text: `${data.schoolName}`,
                font: 'TH Sarabun New',
                size: 32,
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            children: [
              new TextRun({
                text: `${data.affiliation}`,
                font: 'TH Sarabun New',
                size: 30,
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 160, after: 160 },
            children: [
              new TextRun({
                text: data.letterDateThai,
                font: 'TH Sarabun New',
                size: 32,
              }),
            ],
          }),
          new Paragraph({
            children: [
              new TextRun({ text: 'เรื่อง  ', bold: true, font: 'TH Sarabun New', size: 32 }),
              new TextRun({ text: data.subject, font: 'TH Sarabun New', size: 32 }),
            ],
          }),
          new Paragraph({
            spacing: { before: 80, after: 160 },
            children: [
              new TextRun({ text: 'เรียน  ', bold: true, font: 'TH Sarabun New', size: 32 }),
              new TextRun({ text: data.recipient || 'ผู้อำนวยการสำนักงานเขตพื้นที่การศึกษา', font: 'TH Sarabun New', size: 32 }),
            ],
          }),
          new Paragraph({
            indent: { firstLine: 720 },
            spacing: { after: 200 },
            children: [
              new TextRun({
                text:
                  data.bodyIntro ||
                  `ด้วย ${data.schoolName} ได้ดำเนินการสำรวจรายชื่อ ตรวจสอบคุณสมบัติเบื้องต้น และรวบรวมเอกสารหลักฐานประกอบการเสนอขอพระราชทานเครื่องราชอิสริยาภรณ์ ประจำปี พ.ศ. ${data.budgetYearBe} เสร็จสิ้นเรียบร้อยแล้ว จึงขอส่ง${data.letterTypeLabel} จำนวน ${data.nominees.length} ราย มาเพื่อโปรดพิจารณาดำเนินการตามระเบียบต่อไป`,
                font: 'TH Sarabun New',
                size: 32,
              }),
            ],
          }),
          ...(data.nominees.length > 0
            ? [
                new Table({
                  width: { size: 100, type: WidthType.PERCENTAGE },
                  borders: {
                    top: { style: BorderStyle.SINGLE, size: 4, color: '334155' },
                    bottom: { style: BorderStyle.SINGLE, size: 4, color: '334155' },
                    left: { style: BorderStyle.SINGLE, size: 4, color: '334155' },
                    right: { style: BorderStyle.SINGLE, size: 4, color: '334155' },
                    insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
                    insideVertical: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
                  },
                  rows: [headerRows, ...dataRows],
                }),
              ]
            : []),
          new Paragraph({
            spacing: { before: 320, after: 400 },
            indent: { firstLine: 720 },
            children: [
              new TextRun({
                text: 'จึงเรียนมาเพื่อโปรดพิจารณาดำเนินการต่อไป จักขอบคุณยิ่ง',
                font: 'TH Sarabun New',
                size: 32,
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            indent: { left: 3600 },
            children: [new TextRun({ text: 'ขอแสดงความนับถือ', font: 'TH Sarabun New', size: 32 })],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            indent: { left: 3600 },
            spacing: { before: 480 },
            children: [
              new TextRun({
                text: `(${data.directorName || '...................................................'})`,
                font: 'TH Sarabun New',
                size: 32,
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            indent: { left: 3600 },
            children: [
              new TextRun({
                text: `ผู้อำนวยการ${data.schoolName}`,
                font: 'TH Sarabun New',
                size: 30,
              }),
            ],
          }),
        ],
      },
    ],
  });

  return await Packer.toBuffer(doc);
}
