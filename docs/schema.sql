-- =============================================================================
-- School Award Management System (SAMS)
-- ระบบบริหารจัดการการขอพระราชทานเครื่องราชอิสริยาภรณ์ระดับโรงเรียน
-- Database Schema (PostgreSQL / Standard SQL DDL) - 12 Core Tables
-- =============================================================================

-- 1. ตารางข้อมูลสถานศึกษา (schools)
CREATE TABLE IF NOT EXISTS schools (
  id              BIGSERIAL PRIMARY KEY,
  school_code     VARCHAR(32) NOT NULL UNIQUE,
  name            VARCHAR(255) NOT NULL,
  affiliation     VARCHAR(255) NOT NULL DEFAULT '',
  province        VARCHAR(120) NOT NULL DEFAULT '',
  district        VARCHAR(120) NOT NULL DEFAULT '',
  address         TEXT NOT NULL DEFAULT '',
  phone           VARCHAR(64) NOT NULL DEFAULT '',
  director_name   VARCHAR(255) NOT NULL DEFAULT '',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. ตารางผู้ใช้งานและสิทธิ์ (users)
CREATE TABLE IF NOT EXISTS users (
  id              BIGSERIAL PRIMARY KEY,
  school_id       BIGINT NOT NULL REFERENCES schools(id) ON DELETE RESTRICT,
  username        VARCHAR(120) NOT NULL UNIQUE,
  email           VARCHAR(255) NOT NULL UNIQUE,
  password_hash   TEXT NOT NULL,
  full_name       VARCHAR(255) NOT NULL,
  role            VARCHAR(32) NOT NULL CHECK (role IN ('super_admin', 'admin', 'executive', 'staff')),
  personnel_id    BIGINT NULL,
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at   TIMESTAMPTZ NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. ตารางทะเบียนประวัติบุคลากร (personnel)
CREATE TABLE IF NOT EXISTS personnel (
  id                  BIGSERIAL PRIMARY KEY,
  school_id           BIGINT NOT NULL REFERENCES schools(id) ON DELETE RESTRICT,
  personnel_code      VARCHAR(64) NOT NULL UNIQUE,
  prefix              VARCHAR(64) NOT NULL,
  first_name          VARCHAR(120) NOT NULL,
  last_name           VARCHAR(120) NOT NULL,
  position            VARCHAR(150) NOT NULL,
  academic_standing   VARCHAR(120) NOT NULL DEFAULT '',
  personnel_type      VARCHAR(120) NOT NULL,
  eligibility_account VARCHAR(120) NOT NULL DEFAULT '',
  appointment_date    DATE NOT NULL,
  birth_date          DATE NULL,
  work_status         VARCHAR(64) NOT NULL DEFAULT 'ปฏิบัติราชการ',
  work_phone          VARCHAR(64) NOT NULL DEFAULT '',
  email               VARCHAR(255) NOT NULL DEFAULT '',
  notes               TEXT NOT NULL DEFAULT '',
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE users
  ADD CONSTRAINT fk_users_personnel
  FOREIGN KEY (personnel_id) REFERENCES personnel(id) ON DELETE SET NULL;

-- 4. ตารางประวัติการได้รับพระราชทานเครื่องราชอิสริยาภรณ์ (award_history)
CREATE TABLE IF NOT EXISTS award_history (
  id                BIGSERIAL PRIMARY KEY,
  personnel_id      BIGINT NOT NULL REFERENCES personnel(id) ON DELETE CASCADE,
  award_name        VARCHAR(255) NOT NULL,
  award_class       VARCHAR(64) NOT NULL,
  award_rank_order  INTEGER NOT NULL DEFAULT 0,
  proposed_year_be  INTEGER NULL,
  received_year_be  INTEGER NOT NULL,
  gazette_date      DATE NULL,
  gazette_volume    VARCHAR(32) NOT NULL DEFAULT '',
  gazette_part      VARCHAR(32) NOT NULL DEFAULT '',
  gazette_page      VARCHAR(32) NOT NULL DEFAULT '',
  gazette_order     VARCHAR(32) NOT NULL DEFAULT '',
  evidence_doc_id   BIGINT NULL,
  notes             TEXT NOT NULL DEFAULT '',
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. ตารางเกณฑ์การตรวจสอบคุณสมบัติ (award_criteria)
CREATE TABLE IF NOT EXISTS award_criteria (
  id                          BIGSERIAL PRIMARY KEY,
  criteria_code               VARCHAR(64) NOT NULL UNIQUE,
  title                       VARCHAR(255) NOT NULL,
  effective_year_be           INTEGER NOT NULL,
  reference_source            TEXT NOT NULL,
  effective_date              DATE NOT NULL,
  personnel_type              VARCHAR(120) NOT NULL,
  account_name                VARCHAR(120) NOT NULL,
  position_level              VARCHAR(120) NOT NULL DEFAULT '',
  target_award_class          VARCHAR(64) NOT NULL,
  required_previous_class     VARCHAR(64) NOT NULL DEFAULT 'NONE',
  min_service_years           INTEGER NOT NULL DEFAULT 0,
  min_years_since_last_award  INTEGER NOT NULL DEFAULT 0,
  circular_conditions         TEXT NOT NULL DEFAULT '',
  is_active                   BOOLEAN NOT NULL DEFAULT TRUE,
  created_by                  BIGINT NULL REFERENCES users(id) ON DELETE SET NULL,
  created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. ตารางรายชื่อผู้เสนอขอพระราชทานประจำปี (annual_applications)
CREATE TABLE IF NOT EXISTS annual_applications (
  id                   BIGSERIAL PRIMARY KEY,
  school_id            BIGINT NOT NULL REFERENCES schools(id) ON DELETE RESTRICT,
  personnel_id         BIGINT NOT NULL REFERENCES personnel(id) ON DELETE CASCADE,
  budget_year_be       INTEGER NOT NULL,
  criteria_id          BIGINT NULL REFERENCES award_criteria(id) ON DELETE SET NULL,
  target_award_class   VARCHAR(64) NOT NULL,
  eligibility_status   VARCHAR(32) NOT NULL CHECK (eligibility_status IN ('eligible_prelim', 'ineligible', 'pending_review', 'need_more_info')),
  eligibility_reason   TEXT NOT NULL DEFAULT '',
  checked_by           BIGINT NULL REFERENCES users(id) ON DELETE SET NULL,
  checked_at           TIMESTAMPTZ NULL,
  workflow_step        INTEGER NOT NULL DEFAULT 1 CHECK (workflow_step BETWEEN 1 AND 10),
  executive_decision   VARCHAR(32) NOT NULL DEFAULT 'pending' CHECK (executive_decision IN ('pending', 'approved', 'returned', 'rejected')),
  executive_note       TEXT NOT NULL DEFAULT '',
  executive_id         BIGINT NULL REFERENCES users(id) ON DELETE SET NULL,
  executive_decided_at TIMESTAMPTZ NULL,
  submission_deadline  DATE NULL,
  is_awarded           BOOLEAN NOT NULL DEFAULT FALSE,
  notes                TEXT NOT NULL DEFAULT '',
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (personnel_id, budget_year_be, target_award_class)
);

-- 7. ตารางเอกสารประกอบรายบุคคล (application_documents)
CREATE TABLE IF NOT EXISTS application_documents (
  id              BIGSERIAL PRIMARY KEY,
  personnel_id    BIGINT NOT NULL REFERENCES personnel(id) ON DELETE CASCADE,
  application_id  BIGINT NULL REFERENCES annual_applications(id) ON DELETE SET NULL,
  doc_category    VARCHAR(64) NOT NULL CHECK (doc_category IN (
                    'personnel_profile', 'appointment_order', 'award_history_doc',
                    'proposal_form', 'cover_letter', 'additional_doc'
                  )),
  doc_status      VARCHAR(32) NOT NULL DEFAULT 'received' CHECK (doc_status IN (
                    'not_received', 'received', 'pending_check', 'verified', 'needs_revision'
                  )),
  file_name       VARCHAR(255) NOT NULL,
  stored_path     TEXT NOT NULL,
  mime_type       VARCHAR(128) NOT NULL,
  file_size       BIGINT NOT NULL DEFAULT 0,
  uploaded_by     BIGINT NULL REFERENCES users(id) ON DELETE SET NULL,
  verified_by     BIGINT NULL REFERENCES users(id) ON DELETE SET NULL,
  verified_at     TIMESTAMPTZ NULL,
  notes           TEXT NOT NULL DEFAULT '',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. ตารางบันทึกขั้นตอนการทำงาน (workflow_logs)
CREATE TABLE IF NOT EXISTS workflow_logs (
  id                 BIGSERIAL PRIMARY KEY,
  application_id     BIGINT NOT NULL REFERENCES annual_applications(id) ON DELETE CASCADE,
  step_number        INTEGER NOT NULL CHECK (step_number BETWEEN 1 AND 10),
  step_name          VARCHAR(150) NOT NULL,
  action_date        DATE NOT NULL,
  responsible_person VARCHAR(255) NOT NULL,
  official_doc_no    VARCHAR(120) NOT NULL DEFAULT '',
  evidence_note      TEXT NOT NULL DEFAULT '',
  evidence_doc_id    BIGINT NULL REFERENCES application_documents(id) ON DELETE SET NULL,
  recorded_by        BIGINT NULL REFERENCES users(id) ON DELETE SET NULL,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. ตารางการแจ้งเตือน (notifications)
CREATE TABLE IF NOT EXISTS notifications (
  id              BIGSERIAL PRIMARY KEY,
  user_id         BIGINT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_role     VARCHAR(32) NULL,
  personnel_id    BIGINT NULL REFERENCES personnel(id) ON DELETE CASCADE,
  application_id  BIGINT NULL REFERENCES annual_applications(id) ON DELETE CASCADE,
  notif_type      VARCHAR(64) NOT NULL,
  dedupe_key      VARCHAR(255) NOT NULL UNIQUE,
  title           VARCHAR(255) NOT NULL,
  message         TEXT NOT NULL,
  is_read         BOOLEAN NOT NULL DEFAULT FALSE,
  email_sent      BOOLEAN NOT NULL DEFAULT FALSE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. ตารางหนังสือราชการและแบบฟอร์มต้นฉบับ (official_letters)
CREATE TABLE IF NOT EXISTS official_letters (
  id                   BIGSERIAL PRIMARY KEY,
  school_id            BIGINT NOT NULL REFERENCES schools(id) ON DELETE RESTRICT,
  budget_year_be       INTEGER NOT NULL,
  letter_type          VARCHAR(64) NOT NULL,
  is_template          BOOLEAN NOT NULL DEFAULT FALSE,
  template_stored_path TEXT NOT NULL DEFAULT '',
  template_file_name   VARCHAR(255) NOT NULL DEFAULT '',
  doc_number           VARCHAR(120) NOT NULL DEFAULT '',
  letter_date          DATE NULL,
  subject              VARCHAR(500) NOT NULL,
  recipient            VARCHAR(255) NOT NULL DEFAULT '',
  content_json         TEXT NOT NULL DEFAULT '{}',
  created_by           BIGINT NULL REFERENCES users(id) ON DELETE SET NULL,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. ตารางประวัติการใช้งานและแก้ไขข้อมูล (audit_logs)
CREATE TABLE IF NOT EXISTS audit_logs (
  id          BIGSERIAL PRIMARY KEY,
  user_id     BIGINT NULL REFERENCES users(id) ON DELETE SET NULL,
  user_email  VARCHAR(255) NOT NULL DEFAULT '',
  user_role   VARCHAR(32) NOT NULL DEFAULT '',
  action      VARCHAR(64) NOT NULL,
  entity_type VARCHAR(64) NOT NULL,
  entity_id   VARCHAR(64) NOT NULL DEFAULT '',
  summary     TEXT NOT NULL,
  ip_address  VARCHAR(64) NOT NULL DEFAULT '',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. ตารางตั้งค่าระบบ (system_settings)
CREATE TABLE IF NOT EXISTS system_settings (
  id            BIGSERIAL PRIMARY KEY,
  setting_key   VARCHAR(120) NOT NULL UNIQUE,
  setting_value TEXT NOT NULL,
  description   TEXT NOT NULL DEFAULT '',
  updated_by    BIGINT NULL REFERENCES users(id) ON DELETE SET NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes สำหรับเพิ่มประสิทธิภาพการค้นหาและออกรายงาน
CREATE INDEX IF NOT EXISTS idx_personnel_school ON personnel(school_id);
CREATE INDEX IF NOT EXISTS idx_personnel_position ON personnel(position);
CREATE INDEX IF NOT EXISTS idx_award_history_personnel ON award_history(personnel_id);
CREATE INDEX IF NOT EXISTS idx_annual_apps_year ON annual_applications(budget_year_be);
CREATE INDEX IF NOT EXISTS idx_annual_apps_personnel ON annual_applications(personnel_id);
CREATE INDEX IF NOT EXISTS idx_docs_personnel ON application_documents(personnel_id);
CREATE INDEX IF NOT EXISTS idx_workflow_logs_app ON workflow_logs(application_id);
CREATE INDEX IF NOT EXISTS idx_notifications_role ON notifications(target_role, is_read);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);
