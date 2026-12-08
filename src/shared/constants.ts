export type UserRole = 'super_admin' | 'admin' | 'executive' | 'staff';

export type EligibilityStatus =
  | 'eligible_prelim'
  | 'ineligible'
  | 'pending_review'
  | 'need_more_info';

export type ExecutiveDecision = 'pending' | 'approved' | 'returned' | 'rejected';

export type DocCategory =
  | 'personnel_profile'
  | 'appointment_order'
  | 'award_history_doc'
  | 'proposal_form'
  | 'cover_letter'
  | 'additional_doc';

export type DocStatus =
  | 'not_received'
  | 'received'
  | 'pending_check'
  | 'verified'
  | 'needs_revision';

export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'ผู้ดูแลระบบสูงสุด (Super Admin)',
  admin: 'เจ้าหน้าที่งานบุคคล (Admin)',
  executive: 'ผู้บริหารสถานศึกษา',
  staff: 'บุคลากร',
};

export const ROLE_SHORT_LABELS: Record<UserRole, string> = {
  super_admin: 'Super Admin',
  admin: 'งานบุคคล',
  executive: 'ผู้บริหาร',
  staff: 'บุคลากร',
};

export const AWARD_CATALOG: Array<{
  code: string;
  name: string;
  rankOrder: number;
}> = [
  { code: 'บ.ม.', name: 'เบญจมาภรณ์มงกุฎไทย', rankOrder: 1 },
  { code: 'บ.ช.', name: 'เบญจมาภรณ์ช้างเผือก', rankOrder: 2 },
  { code: 'จ.ม.', name: 'จัตุรถาภรณ์มงกุฎไทย', rankOrder: 3 },
  { code: 'จ.ช.', name: 'จัตุรถาภรณ์ช้างเผือก', rankOrder: 4 },
  { code: 'ต.ม.', name: 'ตริตาภรณ์มงกุฎไทย', rankOrder: 5 },
  { code: 'ต.ช.', name: 'ตริตาภรณ์ช้างเผือก', rankOrder: 6 },
  { code: 'ท.ม.', name: 'ทวีติยาภรณ์มงกุฎไทย', rankOrder: 7 },
  { code: 'ท.ช.', name: 'ทวีติยาภรณ์ช้างเผือก', rankOrder: 8 },
  { code: 'ป.ม.', name: 'ประถมาภรณ์มงกุฎไทย', rankOrder: 9 },
  { code: 'ป.ช.', name: 'ประถมาภรณ์ช้างเผือก', rankOrder: 10 },
  { code: 'ร.จ.พ.', name: 'เหรียญจักรพรรดิมาลา', rankOrder: 11 },
];

export const PERSONNEL_TYPES = [
  'ข้าราชการครูและบุคลากรทางการศึกษา',
  'ผู้บริหารสถานศึกษา',
  'บุคลากรทางการศึกษาอื่น ตามมาตรา 38 ค.(2)',
  'พนักงานราชการ',
  'ลูกจ้างประจำ',
];

export const WORK_STATUSES = [
  'ปฏิบัติราชการ',
  'ช่วยราชการ',
  'ลาศึกษาต่อ',
  'ย้าย',
  'เกษียณอายุราชการ',
];

export const ELIGIBILITY_LABELS: Record<EligibilityStatus, string> = {
  eligible_prelim: 'เข้าเงื่อนไขเบื้องต้น',
  ineligible: 'ไม่เข้าเงื่อนไข',
  pending_review: 'รอตรวจสอบ',
  need_more_info: 'ต้องขอข้อมูลเพิ่มเติม',
};

export const EXECUTIVE_DECISION_LABELS: Record<ExecutiveDecision, string> = {
  pending: 'รอการพิจารณา',
  approved: 'รับรอง / เห็นชอบเสนอขอ',
  returned: 'ส่งกลับแก้ไขข้อมูล',
  rejected: 'ไม่เห็นชอบ / ชะลอการเสนอขอ',
};

export const DOC_CATEGORY_LABELS: Record<DocCategory, string> = {
  personnel_profile: 'เอกสารประวัติบุคลากร',
  appointment_order: 'เอกสารคำสั่งบรรจุและแต่งตั้ง',
  award_history_doc: 'เอกสารประวัติเครื่องราชฯ',
  proposal_form: 'แบบเสนอขอ',
  cover_letter: 'หนังสือนำส่ง',
  additional_doc: 'เอกสารเพิ่มเติม',
};

export const DOC_STATUS_LABELS: Record<DocStatus, string> = {
  not_received: 'ยังไม่ได้รับ',
  received: 'ได้รับแล้ว',
  pending_check: 'รอตรวจสอบ',
  verified: 'ถูกต้องครบถ้วน',
  needs_revision: 'ต้องแก้ไข',
};

export const WORKFLOW_STEPS: Array<{ step: number; name: string; description: string }> = [
  { step: 1, name: 'สำรวจรายชื่อ', description: 'สำรวจและปรับปรุงทะเบียนประวัติบุคลากรประจำปี' },
  { step: 2, name: 'ตรวจสอบคุณสมบัติ', description: 'ตรวจสอบคุณสมบัติเบื้องต้นตามเกณฑ์ที่ผู้ดูแลระบบกำหนด' },
  { step: 3, name: 'รวบรวมเอกสาร', description: 'แจ้งบุคลากรส่งเอกสารหลักฐานประกอบการเสนอขอ' },
  { step: 4, name: 'ตรวจสอบความครบถ้วน', description: 'เจ้าหน้าที่งานบุคคลตรวจทานเอกสารและหลักฐานรายบุคคล' },
  { step: 5, name: 'เสนอผู้บริหาร', description: 'เสนอผู้อำนวยการโรงเรียนพิจารณาลงนามรับรอง' },
  { step: 6, name: 'ส่งหน่วยงานต้นสังกัด', description: 'ออกหนังสือนำส่งและส่งบัญชีรายชื่อไปยังเขตพื้นที่/ต้นสังกัด' },
  { step: 7, name: 'รอตรวจสอบจากต้นสังกัด', description: 'หน่วยงานต้นสังกัดตรวจสอบความถูกต้องของบัญชีรายชื่อ' },
  { step: 8, name: 'ติดตามผล', description: 'ติดตามผลการพิจารณาและการประกาศรายชื่อในราชกิจจานุเบกษา' },
  { step: 9, name: 'บันทึกผลการได้รับพระราชทาน', description: 'บันทึกประวัติเครื่องราชฯ ชั้นตราใหม่และเลขราชกิจจานุเบกษา' },
  { step: 10, name: 'ปิดงาน', description: 'สรุปผลการดำเนินงานประจำปีและจัดเก็บเข้าคลังประวัติถาวร' },
];

export const OFFICIAL_DISCLAIMER_TH =
  'ผลการคัดกรองเบื้องต้นจากระบบตามเกณฑ์ที่ผู้ดูแลระบบบันทึกไว้ ไม่ใช่การรับรองสิทธิอย่างเป็นทางการ ต้องผ่านการตรวจสอบและรับรองตามระเบียบสำนักนายกรัฐมนตรีว่าด้วยการขอพระราชทานเครื่องราชอิสริยาภรณ์ฯ พ.ศ. 2564 และหนังสือเวียนประจำปีจากหน่วยงานต้นสังกัด';

const THAI_MONTHS = [
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม',
];

const THAI_SHORT_MONTHS = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

export function formatThaiDate(isoDate?: string | null): string {
  if (!isoDate) return '-';
  const match = String(isoDate).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return String(isoDate);
  const yearCe = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (monthIdx < 0 || monthIdx > 11) return String(isoDate);
  const yearBe = yearCe > 2400 ? yearCe : yearCe + 543;
  return `${day} ${THAI_MONTHS[monthIdx]} ${yearBe}`;
}

export function formatThaiShortDate(isoDate?: string | null): string {
  if (!isoDate) return '-';
  const match = String(isoDate).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return String(isoDate);
  const yearCe = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (monthIdx < 0 || monthIdx > 11) return String(isoDate);
  const yearBe = yearCe > 2400 ? yearCe : yearCe + 543;
  return `${day} ${THAI_SHORT_MONTHS[monthIdx]} ${yearBe}`;
}

export function formatThaiDateTime(isoDateTime?: string | null): string {
  if (!isoDateTime) return '-';
  const d = new Date(isoDateTime);
  if (Number.isNaN(d.getTime())) return String(isoDateTime);
  const day = d.getDate();
  const month = THAI_SHORT_MONTHS[d.getMonth()];
  const yearBe = d.getFullYear() + 543;
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${day} ${month} ${yearBe} ${hh}:${mm} น.`;
}

export function calculateYearsSince(isoDate?: string | null, referenceYearBe?: number): number {
  if (!isoDate) return 0;
  const match = String(isoDate).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return 0;
  const startYearCe = Number(match[1]) > 2400 ? Number(match[1]) - 543 : Number(match[1]);
  const startMonth = Number(match[2]);
  const startDay = Number(match[3]);

  const refYearCe = referenceYearBe ? referenceYearBe - 543 : new Date().getFullYear();
  const refDate = new Date(refYearCe, 11, 5); // 5 ธันวาคม ของปีที่เสนอขอ (วันคล้ายวันพระบรมราชสมภพ ร.9)
  let years = refDate.getFullYear() - startYearCe;
  if (
    refDate.getMonth() + 1 < startMonth ||
    (refDate.getMonth() + 1 === startMonth && refDate.getDate() < startDay)
  ) {
    years -= 1;
  }
  return Math.max(0, years);
}

export function getAwardRankOrder(awardClass: string): number {
  const found = AWARD_CATALOG.find((a) => a.code === awardClass || a.name === awardClass);
  return found ? found.rankOrder : 0;
}
