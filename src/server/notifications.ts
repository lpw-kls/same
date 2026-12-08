import { db } from './db.ts';
import { formatThaiShortDate } from '../shared/constants.ts';

interface NotificationInput {
  userId?: number | null;
  targetRole?: string | null;
  personnelId?: number | null;
  applicationId?: number | null;
  notifType: string;
  dedupeKey: string;
  title: string;
  message: string;
  emailEnabled?: boolean;
}

export function createNotificationOnce(input: NotificationInput): boolean {
  const res = db
    .prepare(
      `
      INSERT INTO notifications (
        user_id, target_role, personnel_id, application_id,
        notif_type, dedupe_key, title, message, is_read, email_sent
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
      ON CONFLICT(dedupe_key) DO NOTHING
    `
    )
    .run(
      input.userId ?? null,
      input.targetRole ?? null,
      input.personnelId ?? null,
      input.applicationId ?? null,
      input.notifType,
      input.dedupeKey,
      input.title,
      input.message,
      input.emailEnabled ? 1 : 0
    );

  return Number(res.changes) > 0;
}

export function runSmartNotificationScan(): { createdCount: number } {
  const settingsRows = db
    .prepare('SELECT setting_key, setting_value FROM system_settings')
    .all() as Array<{ setting_key: string; setting_value: string }>;

  const settings = Object.fromEntries(settingsRows.map((s) => [s.setting_key, s.setting_value]));
  const yearBe = Number(settings.active_budget_year_be || '2569');
  const deadline = settings.submission_deadline || '';
  const cycleOpen = settings.annual_cycle_open === '1';
  const emailEnabled = settings.email_notifications_enabled === '1';

  let createdCount = 0;

  if (cycleOpen) {
    const added = createNotificationOnce({
      targetRole: 'admin',
      notifType: 'annual_cycle',
      dedupeKey: `annual_cycle:${yearBe}`,
      title: `เปิดรอบการตรวจสอบคุณสมบัติประจำปี พ.ศ. ${yearBe}`,
      message: `ถึงรอบสำรวจรายชื่อและตรวจสอบคุณสมบัติผู้มีสิทธิเสนอขอพระราชทานเครื่องราชอิสริยาภรณ์ ประจำปี พ.ศ. ${yearBe}${
        deadline ? ` กำหนดส่งภายใน ${formatThaiShortDate(deadline)}` : ''
      }`,
      emailEnabled,
    });
    if (added) createdCount += 1;
  }

  const apps = db
    .prepare(
      `
      SELECT
        a.id, a.personnel_id, a.budget_year_be, a.target_award_class,
        a.eligibility_status, a.workflow_step, a.submission_deadline,
        p.prefix, p.first_name, p.last_name
      FROM annual_applications a
      JOIN personnel p ON p.id = a.personnel_id
      WHERE a.budget_year_be = ?
    `
    )
    .all(yearBe) as Array<{
    id: number;
    personnel_id: number;
    budget_year_be: number;
    target_award_class: string;
    eligibility_status: string;
    workflow_step: number;
    submission_deadline: string | null;
    prefix: string;
    first_name: string;
    last_name: string;
  }>;

  const now = new Date();

  for (const app of apps) {
    const fullName = `${app.prefix}${app.first_name} ${app.last_name}`;

    if (app.eligibility_status === 'pending_review' || app.eligibility_status === 'need_more_info') {
      const added = createNotificationOnce({
        targetRole: 'admin',
        personnelId: app.personnel_id,
        applicationId: app.id,
        notifType: 'pending_review',
        dedupeKey: `pending_review:${yearBe}:${app.id}:${app.eligibility_status}`,
        title: `รอตรวจสอบคุณสมบัติ: ${fullName}`,
        message: `${fullName} (${app.target_award_class}) อยู่ในสถานะรอตรวจสอบหรือขอข้อมูลเพิ่มเติม ประจำปี ${yearBe}`,
        emailEnabled,
      });
      if (added) createdCount += 1;
    }

    // Check missing or needs_revision documents
    const docs = db
      .prepare('SELECT doc_status FROM application_documents WHERE personnel_id = ?')
      .all(app.personnel_id) as Array<{ doc_status: string }>;

    const verifiedCount = docs.filter((d) => d.doc_status === 'verified').length;
    const hasIncomplete = docs.length === 0 || docs.some((d) => d.doc_status === 'not_received' || d.doc_status === 'needs_revision');

    if (app.eligibility_status === 'eligible_prelim' && (hasIncomplete || verifiedCount === 0)) {
      const addedAdmin = createNotificationOnce({
        targetRole: 'admin',
        personnelId: app.personnel_id,
        applicationId: app.id,
        notifType: 'incomplete_docs',
        dedupeKey: `incomplete_docs:admin:${yearBe}:${app.id}`,
        title: `เอกสารประกอบยังไม่ครบถ้วน: ${fullName}`,
        message: `รายชื่อเสนอขอ ${app.target_award_class} ของ ${fullName} ยังไม่มีเอกสารที่ผ่านการตรวจสอบครบถ้วน`,
        emailEnabled,
      });
      if (addedAdmin) createdCount += 1;

      // Also notify linked staff user if any
      const staffUser = db
        .prepare('SELECT id FROM users WHERE personnel_id = ? AND is_active = 1')
        .get(app.personnel_id) as { id: number } | undefined;

      if (staffUser) {
        const addedStaff = createNotificationOnce({
          userId: staffUser.id,
          personnelId: app.personnel_id,
          applicationId: app.id,
          notifType: 'incomplete_docs',
          dedupeKey: `incomplete_docs:staff:${yearBe}:${app.id}`,
          title: `แจ้งส่งเอกสารประกอบการเสนอขอเครื่องราชฯ (${app.target_award_class})`,
          message: `กรุณาอัปโหลดหรือตรวจสอบความครบถ้วนของเอกสารประกอบการเสนอขอประจำปี พ.ศ. ${yearBe}`,
          emailEnabled,
        });
        if (addedStaff) createdCount += 1;
      }
    }

    // Deadline checks
    const effectiveDeadline = app.submission_deadline || deadline;
    if (effectiveDeadline && app.workflow_step < 6) {
      const dlDate = new Date(effectiveDeadline);
      if (!Number.isNaN(dlDate.getTime())) {
        const diffDays = Math.ceil((dlDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
        if (diffDays < 0) {
          const added = createNotificationOnce({
            targetRole: 'admin',
            personnelId: app.personnel_id,
            applicationId: app.id,
            notifType: 'overdue',
            dedupeKey: `overdue:${yearBe}:${app.id}`,
            title: `เลยกำหนดส่งเอกสาร: ${fullName}`,
            message: `รายการเสนอขอ ${app.target_award_class} ของ ${fullName} เลยกำหนดส่งวันที่ ${formatThaiShortDate(effectiveDeadline)} (อยู่ขั้นตอนที่ ${app.workflow_step})`,
            emailEnabled,
          });
          if (added) createdCount += 1;
        } else if (diffDays <= 14) {
          const added = createNotificationOnce({
            targetRole: 'admin',
            personnelId: app.personnel_id,
            applicationId: app.id,
            notifType: 'deadline_soon',
            dedupeKey: `deadline_soon:${yearBe}:${app.id}`,
            title: `ใกล้ถึงกำหนดส่ง (${diffDays} วัน): ${fullName}`,
            message: `รายการเสนอขอ ${app.target_award_class} ของ ${fullName} กำหนดส่งภายใน ${formatThaiShortDate(effectiveDeadline)}`,
            emailEnabled,
          });
          if (added) createdCount += 1;
        }
      }
    }
  }

  return { createdCount };
}
