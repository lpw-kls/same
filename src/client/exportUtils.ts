import * as XLSX from 'xlsx';

export function exportRowsToExcel(
  rows: Array<Record<string, string | number>>,
  sheetName: string,
  filename: string
): void {
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

export function exportRowsToCsv(
  rows: Array<Record<string, string | number>>,
  filename: string
): void {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const lines = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => headers.map((h) => escapeCell(row[h])).join(',')),
  ];
  // UTF-8 BOM for flawless Thai character rendering in Microsoft Excel
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export async function parseExcelPersonnelFile(
  file: File
): Promise<Array<Record<string, string>>> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const firstSheet = wb.Sheets[wb.SheetNames[0]];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: '' });

  return rawRows.map((r) => ({
    personnel_code: String(r['รหัสบุคลากร'] ?? r['personnel_code'] ?? '').trim(),
    prefix: String(r['คำนำหน้า'] ?? r['prefix'] ?? 'นาย').trim(),
    first_name: String(r['ชื่อ'] ?? r['first_name'] ?? '').trim(),
    last_name: String(r['นามสกุล'] ?? r['last_name'] ?? '').trim(),
    position: String(r['ตำแหน่ง'] ?? r['position'] ?? 'ครู').trim(),
    academic_standing: String(r['วิทยฐานะ'] ?? r['academic_standing'] ?? '').trim(),
    personnel_type: String(
      r['ประเภทบุคลากร'] ?? r['personnel_type'] ?? 'ข้าราชการครูและบุคลากรทางการศึกษา'
    ).trim(),
    eligibility_account: String(r['บัญชีที่ใช้ตรวจสอบ'] ?? r['eligibility_account'] ?? 'บัญชี 11').trim(),
    appointment_date: String(r['วันบรรจุ'] ?? r['appointment_date'] ?? '2020-01-01').trim(),
    work_status: String(r['สถานะการปฏิบัติงาน'] ?? r['work_status'] ?? 'ปฏิบัติราชการ').trim(),
    work_phone: String(r['เบอร์โทรศัพท์งาน'] ?? r['work_phone'] ?? '').trim(),
    email: String(r['อีเมล'] ?? r['email'] ?? '').trim(),
  }));
}
