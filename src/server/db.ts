import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOAD_DIR = path.resolve(process.cwd(), 'private_uploads');
export const DB_PATH = path.join(DATA_DIR, 'sams.db');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schools (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      school_code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      affiliation TEXT NOT NULL DEFAULT '',
      province TEXT NOT NULL DEFAULT '',
      district TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      director_name TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS personnel (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE RESTRICT,
      personnel_code TEXT NOT NULL UNIQUE,
      prefix TEXT NOT NULL,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      position TEXT NOT NULL,
      academic_standing TEXT NOT NULL DEFAULT '',
      personnel_type TEXT NOT NULL,
      eligibility_account TEXT NOT NULL DEFAULT '',
      appointment_date TEXT NOT NULL,
      birth_date TEXT NULL,
      work_status TEXT NOT NULL DEFAULT 'ปฏิบัติราชการ',
      work_phone TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE RESTRICT,
      username TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('super_admin', 'admin', 'executive', 'staff')),
      personnel_id INTEGER NULL REFERENCES personnel(id) ON DELETE SET NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      last_login_at TEXT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS application_documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      personnel_id INTEGER NOT NULL REFERENCES personnel(id) ON DELETE CASCADE,
      application_id INTEGER NULL,
      doc_category TEXT NOT NULL CHECK (doc_category IN (
        'personnel_profile', 'appointment_order', 'award_history_doc',
        'proposal_form', 'cover_letter', 'additional_doc'
      )),
      doc_status TEXT NOT NULL DEFAULT 'received' CHECK (doc_status IN (
        'not_received', 'received', 'pending_check', 'verified', 'needs_revision'
      )),
      file_name TEXT NOT NULL,
      stored_path TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      file_size INTEGER NOT NULL DEFAULT 0,
      uploaded_by INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
      verified_by INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
      verified_at TEXT NULL,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS award_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      personnel_id INTEGER NOT NULL REFERENCES personnel(id) ON DELETE CASCADE,
      award_name TEXT NOT NULL,
      award_class TEXT NOT NULL,
      award_rank_order INTEGER NOT NULL DEFAULT 0,
      proposed_year_be INTEGER NULL,
      received_year_be INTEGER NOT NULL,
      gazette_date TEXT NULL,
      gazette_volume TEXT NOT NULL DEFAULT '',
      gazette_part TEXT NOT NULL DEFAULT '',
      gazette_page TEXT NOT NULL DEFAULT '',
      gazette_order TEXT NOT NULL DEFAULT '',
      evidence_doc_id INTEGER NULL REFERENCES application_documents(id) ON DELETE SET NULL,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS award_criteria (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      criteria_code TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      effective_year_be INTEGER NOT NULL,
      reference_source TEXT NOT NULL,
      effective_date TEXT NOT NULL,
      personnel_type TEXT NOT NULL,
      account_name TEXT NOT NULL,
      position_level TEXT NOT NULL DEFAULT '',
      target_award_class TEXT NOT NULL,
      required_previous_class TEXT NOT NULL DEFAULT 'NONE',
      min_service_years INTEGER NOT NULL DEFAULT 0,
      min_years_since_last_award INTEGER NOT NULL DEFAULT 0,
      circular_conditions TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_by INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS annual_applications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE RESTRICT,
      personnel_id INTEGER NOT NULL REFERENCES personnel(id) ON DELETE CASCADE,
      budget_year_be INTEGER NOT NULL,
      criteria_id INTEGER NULL REFERENCES award_criteria(id) ON DELETE SET NULL,
      target_award_class TEXT NOT NULL,
      eligibility_status TEXT NOT NULL CHECK (eligibility_status IN ('eligible_prelim', 'ineligible', 'pending_review', 'need_more_info')),
      eligibility_reason TEXT NOT NULL DEFAULT '',
      checked_by INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
      checked_at TEXT NULL,
      workflow_step INTEGER NOT NULL DEFAULT 1 CHECK (workflow_step BETWEEN 1 AND 10),
      executive_decision TEXT NOT NULL DEFAULT 'pending' CHECK (executive_decision IN ('pending', 'approved', 'returned', 'rejected')),
      executive_note TEXT NOT NULL DEFAULT '',
      executive_id INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
      executive_decided_at TEXT NULL,
      submission_deadline TEXT NULL,
      is_awarded INTEGER NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (personnel_id, budget_year_be, target_award_class)
    );

    CREATE TABLE IF NOT EXISTS workflow_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      application_id INTEGER NOT NULL REFERENCES annual_applications(id) ON DELETE CASCADE,
      step_number INTEGER NOT NULL CHECK (step_number BETWEEN 1 AND 10),
      step_name TEXT NOT NULL,
      action_date TEXT NOT NULL,
      responsible_person TEXT NOT NULL,
      official_doc_no TEXT NOT NULL DEFAULT '',
      evidence_note TEXT NOT NULL DEFAULT '',
      evidence_doc_id INTEGER NULL REFERENCES application_documents(id) ON DELETE SET NULL,
      recorded_by INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NULL REFERENCES users(id) ON DELETE CASCADE,
      target_role TEXT NULL,
      personnel_id INTEGER NULL REFERENCES personnel(id) ON DELETE CASCADE,
      application_id INTEGER NULL REFERENCES annual_applications(id) ON DELETE CASCADE,
      notif_type TEXT NOT NULL,
      dedupe_key TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      email_sent INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS official_letters (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE RESTRICT,
      budget_year_be INTEGER NOT NULL,
      letter_type TEXT NOT NULL,
      is_template INTEGER NOT NULL DEFAULT 0,
      template_stored_path TEXT NOT NULL DEFAULT '',
      template_file_name TEXT NOT NULL DEFAULT '',
      doc_number TEXT NOT NULL DEFAULT '',
      letter_date TEXT NULL,
      subject TEXT NOT NULL,
      recipient TEXT NOT NULL DEFAULT '',
      content_json TEXT NOT NULL DEFAULT '{}',
      created_by INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
      user_email TEXT NOT NULL DEFAULT '',
      user_role TEXT NOT NULL DEFAULT '',
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL DEFAULT '',
      summary TEXT NOT NULL,
      ip_address TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS system_settings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      setting_key TEXT NOT NULL UNIQUE,
      setting_value TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      updated_by INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const schoolCount = db.prepare('SELECT COUNT(*) as cnt FROM schools').get() as { cnt: number };
  if (schoolCount.cnt === 0) {
    db.prepare(`
      INSERT INTO schools (school_code, name, affiliation, province, district, address, phone, director_name)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      '1010000001',
      'โรงเรียนตัวอย่างวิทยาคาร (ตั้งค่าชื่อโรงเรียนในเมนูตั้งค่าระบบ)',
      'สำนักงานเขตพื้นที่การศึกษามัธยมศึกษา',
      'กรุงเทพมหานคร',
      'ดุสิต',
      'กรุณาระบุที่ตั้งสถานศึกษาในเมนูตั้งค่าระบบ',
      '02-000-0000',
      'ผู้อำนวยการสถานศึกษา'
    );
  }

  const defaultSettings: Array<[string, string, string]> = [
    ['active_budget_year_be', '2569', 'ปีงบประมาณ / ปีที่เสนอขอพระราชทานปัจจุบัน (พ.ศ.)'],
    ['submission_deadline', '2026-05-31', 'กำหนดส่งเอกสารและบัญชีรายชื่อประจำปี (ค.ศ. YYYY-MM-DD)'],
    ['annual_cycle_open', '1', 'สถานะเปิดรอบการสำรวจและเสนอขอประจำปี (1=เปิด, 0=ปิด)'],
    ['email_notifications_enabled', '1', 'เปิดใช้งานระบบแจ้งเตือนทางอีเมลควบคู่กับหน้าเว็บ'],
    ['pdpa_mask_birth_date', '1', 'ซ่อนวันเดือนปีเกิดเมื่อแสดงผลในบัญชีผู้บริหารและรายงานทั่วไป (PDPA)'],
  ];

  const insertSetting = db.prepare(`
    INSERT INTO system_settings (setting_key, setting_value, description)
    VALUES (?, ?, ?)
    ON CONFLICT(setting_key) DO NOTHING
  `);

  for (const [k, v, d] of defaultSettings) {
    insertSetting.run(k, v, d);
  }
}

export function writeAuditLog(params: {
  userId?: number | null;
  userEmail?: string;
  userRole?: string;
  action: string;
  entityType: string;
  entityId?: string | number;
  summary: string;
  ipAddress?: string;
}): void {
  db.prepare(`
    INSERT INTO audit_logs (user_id, user_email, user_role, action, entity_type, entity_id, summary, ip_address)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    params.userId ?? null,
    params.userEmail ?? '',
    params.userRole ?? '',
    params.action,
    params.entityType,
    String(params.entityId ?? ''),
    params.summary,
    params.ipAddress ?? ''
  );
}
