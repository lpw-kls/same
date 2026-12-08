import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import { db, initDatabase, UPLOAD_DIR, writeAuditLog } from './src/server/db.ts';
import {
  createSessionToken,
  createSignedFileToken,
  hashPassword,
  requireAuth,
  requireRole,
  verifyPassword,
  verifySignedFileToken,
  type AuthRequest,
  type AuthUser,
} from './src/server/auth.ts';
import { createNotificationOnce, runSmartNotificationScan } from './src/server/notifications.ts';
import { buildOfficialLetterDocx } from './src/server/docxGenerator.ts';
import {
  AWARD_CATALOG,
  calculateYearsSince,
  ELIGIBILITY_LABELS,
  formatThaiDate,
  getAwardRankOrder,
  WORKFLOW_STEPS,
  type EligibilityStatus,
  type UserRole,
} from './src/shared/constants.ts';

initDatabase();

const app = express();
const PORT = 3000;

app.set('trust proxy', 1);
app.use(express.json({ limit: '10mb' }));

// Allowed file extensions & MIME types per specification 6.4
const ALLOWED_EXTS = new Set(['.pdf', '.jpg', '.jpeg', '.png', '.docx', '.xlsx']);
const ALLOWED_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeName = `${Date.now()}_${crypto.randomBytes(12).toString('hex')}${ext}`;
    cb(null, safeName);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTS.has(ext) || !ALLOWED_MIMES.has(file.mimetype)) {
      cb(new Error('รองรับเฉพาะไฟล์ PDF, JPG, PNG, DOCX และ XLSX ขนาดไม่เกิน 15 MB เท่านั้น'));
      return;
    }
    cb(null, true);
  },
});

function getClientIp(req: express.Request): string {
  return (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip || '';
}

function getSafeFileName(rawName: string): string {
  // Handle multer latin1 encoding for UTF-8 filenames
  try {
    return Buffer.from(rawName, 'latin1').toString('utf8');
  } catch {
    return rawName;
  }
}

function isConfinedToUploads(storedPath: string): string | null {
  const resolved = path.resolve(storedPath);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

// =============================================================================
// 1. AUTHENTICATION & BOOTSTRAP ROUTES
// =============================================================================
app.get('/api/auth/status', (_req, res) => {
  const superAdminCount = db
    .prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'super_admin' AND is_active = 1")
    .get() as { cnt: number };
  const envPasscode = (process.env.SAMS_ADMIN_PASSCODE || '').trim();
  res.json({
    bootstrapRequired: superAdminCount.cnt === 0 && envPasscode.length === 0,
    envPasscodeConfigured: envPasscode.length > 0,
  });
});

app.post('/api/auth/bootstrap', (req, res) => {
  try {
    const envPasscode = (process.env.SAMS_ADMIN_PASSCODE || '').trim();
    const superAdminCount = db
      .prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'super_admin'")
      .get() as { cnt: number };

    if (superAdminCount.cnt > 0 || envPasscode.length > 0) {
      res.status(409).json({ error: 'ระบบได้ตั้งค่าผู้ดูแลระบบสูงสุดเรียบร้อยแล้ว' });
      return;
    }

    const { fullName, email, username, password, schoolName } = req.body as {
      fullName?: string;
      email?: string;
      username?: string;
      password?: string;
      schoolName?: string;
    };

    if (!fullName?.trim() || !email?.trim() || !password || password.length < 8) {
      res.status(400).json({ error: 'กรุณาระบุชื่อ-สกุล อีเมล และรหัสผ่านอย่างน้อย 8 ตัวอักษร' });
      return;
    }

    const school = db.prepare('SELECT id FROM schools ORDER BY id ASC LIMIT 1').get() as { id: number };
    if (schoolName?.trim()) {
      db.prepare("UPDATE schools SET name = ?, updated_at = datetime('now') WHERE id = ?").run(
        schoolName.trim(),
        school.id
      );
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanUsername = (username?.trim() || cleanEmail.split('@')[0]).toLowerCase();
    const passwordHash = hashPassword(password);

    const insertRes = db
      .prepare(
        `
      INSERT INTO users (school_id, username, email, password_hash, full_name, role, is_active, last_login_at)
      VALUES (?, ?, ?, ?, ?, 'super_admin', 1, datetime('now'))
    `
      )
      .run(school.id, cleanUsername, cleanEmail, passwordHash, fullName.trim());

    const user = db
      .prepare(
        'SELECT id, school_id, username, email, full_name, role, personnel_id, is_active FROM users WHERE id = ?'
      )
      .get(insertRes.lastInsertRowid) as unknown as AuthUser;

    const token = createSessionToken(user);
    writeAuditLog({
      userId: user.id,
      userEmail: user.email,
      userRole: user.role,
      action: 'CREATE',
      entityType: 'users',
      entityId: user.id,
      summary: 'ตั้งค่าบัญชีผู้ดูแลระบบสูงสุด (Super Admin) ครั้งแรก',
      ipAddress: getClientIp(req),
    });

    res.status(201).json({ token, user });
  } catch (err: unknown) {
    console.error('Bootstrap error:', err);
    res.status(500).json({ error: 'ไม่สามารถตั้งค่าผู้ดูแลระบบได้ กรุณาลองใหม่อีกครั้ง' });
  }
});

app.post('/api/auth/login', (req, res) => {
  try {
    const { identifier, password } = req.body as { identifier?: string; password?: string };
    if (!identifier?.trim() || !password) {
      res.status(400).json({ error: 'กรุณากรอกชื่อผู้ใช้หรืออีเมล และรหัสผ่าน' });
      return;
    }

    const cleanId = identifier.trim().toLowerCase();
    const envPasscode = (process.env.SAMS_ADMIN_PASSCODE || '').trim();

    // Check configured env passcode override for initial super_admin if no users exist yet
    if (envPasscode.length > 0 && password === envPasscode && (cleanId === 'admin' || cleanId === 'superadmin')) {
      let adminUser = db
        .prepare(
          "SELECT id, school_id, username, email, full_name, role, personnel_id, is_active FROM users WHERE role = 'super_admin' LIMIT 1"
        )
        .get() as AuthUser | undefined;
      if (!adminUser) {
        const school = db.prepare('SELECT id FROM schools ORDER BY id ASC LIMIT 1').get() as { id: number };
        const ins = db
          .prepare(
            `
          INSERT INTO users (school_id, username, email, password_hash, full_name, role, is_active, last_login_at)
          VALUES (?, 'superadmin', 'superadmin@school.local', ?, 'ผู้ดูแลระบบสูงสุด', 'super_admin', 1, datetime('now'))
        `
          )
          .run(school.id, hashPassword(envPasscode));
        adminUser = db
          .prepare(
            'SELECT id, school_id, username, email, full_name, role, personnel_id, is_active FROM users WHERE id = ?'
          )
          .get(ins.lastInsertRowid) as unknown as AuthUser;
      }
      const token = createSessionToken(adminUser);
      res.json({ token, user: adminUser });
      return;
    }

    const row = db
      .prepare(
        `
      SELECT id, school_id, username, email, password_hash, full_name, role, personnel_id, is_active
      FROM users
      WHERE LOWER(email) = ? OR LOWER(username) = ?
    `
      )
      .get(cleanId, cleanId) as (AuthUser & { password_hash: string }) | undefined;

    if (!row || !row.is_active) {
      res.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
      return;
    }

    const isEnvOverride = row.role === 'super_admin' && envPasscode.length > 0 && password === envPasscode;
    if (!isEnvOverride && !verifyPassword(password, row.password_hash)) {
      res.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
      return;
    }

    db.prepare("UPDATE users SET last_login_at = datetime('now') WHERE id = ?").run(row.id);

    const user: AuthUser = {
      id: row.id,
      school_id: row.school_id,
      username: row.username,
      email: row.email,
      full_name: row.full_name,
      role: row.role,
      personnel_id: row.personnel_id,
      is_active: row.is_active,
    };

    const token = createSessionToken(user);
    writeAuditLog({
      userId: user.id,
      userEmail: user.email,
      userRole: user.role,
      action: 'LOGIN',
      entityType: 'users',
      entityId: user.id,
      summary: `เข้าสู่ระบบสำเร็จ (${user.role})`,
      ipAddress: getClientIp(req),
    });

    res.json({ token, user });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'เกิดข้อผิดพลาดในการเข้าสู่ระบบ' });
  }
});

app.get('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
  res.json({ user: req.authUser });
});

app.post('/api/auth/logout', requireAuth, (req: AuthRequest, res) => {
  if (req.authUser) {
    writeAuditLog({
      userId: req.authUser.id,
      userEmail: req.authUser.email,
      userRole: req.authUser.role,
      action: 'LOGOUT',
      entityType: 'users',
      entityId: req.authUser.id,
      summary: 'ออกจากระบบ',
      ipAddress: getClientIp(req),
    });
  }
  res.json({ ok: true });
});

// =============================================================================
// 2. DASHBOARD & ANALYTICS
// =============================================================================
app.get('/api/dashboard', requireAuth, (req: AuthRequest, res) => {
  const user = req.authUser!;
  const settingsRows = db
    .prepare('SELECT setting_key, setting_value FROM system_settings')
    .all() as Array<{ setting_key: string; setting_value: string }>;
  const settingsMap = Object.fromEntries(settingsRows.map((s) => [s.setting_key, s.setting_value]));
  const yearBe = Number(req.query.yearBe || settingsMap.active_budget_year_be || 2569);

  if (user.role === 'staff') {
    const myPersonnel = user.personnel_id
      ? db.prepare('SELECT * FROM personnel WHERE id = ?').get(user.personnel_id)
      : null;
    const myAwards = user.personnel_id
      ? db
          .prepare('SELECT * FROM award_history WHERE personnel_id = ? ORDER BY received_year_be DESC')
          .all(user.personnel_id)
      : [];
    const myApps = user.personnel_id
      ? db
          .prepare('SELECT * FROM annual_applications WHERE personnel_id = ? ORDER BY budget_year_be DESC')
          .all(user.personnel_id)
      : [];
    const myDocs = user.personnel_id
      ? db
          .prepare('SELECT * FROM application_documents WHERE personnel_id = ? ORDER BY created_at DESC')
          .all(user.personnel_id)
      : [];
    res.json({
      role: user.role,
      yearBe,
      staffOverview: {
        personnel: myPersonnel,
        awardsCount: myAwards.length,
        latestAward: myAwards[0] || null,
        currentApplication: myApps[0] || null,
        docsCount: myDocs.length,
        verifiedDocsCount: myDocs.filter((d: unknown) => (d as { doc_status: string }).doc_status === 'verified').length,
      },
    });
    return;
  }

  const totalPersonnel = (db.prepare('SELECT COUNT(*) as cnt FROM personnel').get() as { cnt: number }).cnt;
  const positionBreakdown = db
    .prepare('SELECT position, COUNT(*) as count FROM personnel GROUP BY position ORDER BY count DESC')
    .all() as Array<{ position: string; count: number }>;

  const yearApps = db
    .prepare('SELECT * FROM annual_applications WHERE budget_year_be = ?')
    .all(yearBe) as Array<{
    id: number;
    personnel_id: number;
    eligibility_status: string;
    workflow_step: number;
    executive_decision: string;
    is_awarded: number;
    target_award_class: string;
  }>;

  const eligiblePrelimCount = yearApps.filter((a) => a.eligibility_status === 'eligible_prelim').length;
  const pendingReviewCount = yearApps.filter(
    (a) => a.eligibility_status === 'pending_review' || a.eligibility_status === 'need_more_info'
  ).length;
  const inProgressCount = yearApps.filter((a) => a.workflow_step >= 1 && a.workflow_step < 6).length;
  const submittedCount = yearApps.filter((a) => a.workflow_step >= 6 && !a.is_awarded).length;
  const awardedThisYearCount = yearApps.filter((a) => a.is_awarded === 1).length;
  const totalAwardedHistoryCount = (
    db.prepare('SELECT COUNT(*) as cnt FROM award_history').get() as { cnt: number }
  ).cnt;

  // Count personnel with incomplete docs in active annual applications
  let incompleteDocsCount = 0;
  for (const appRow of yearApps) {
    const docs = db
      .prepare('SELECT doc_status FROM application_documents WHERE personnel_id = ?')
      .all(appRow.personnel_id) as Array<{ doc_status: string }>;
    if (
      docs.length === 0 ||
      docs.some((d) => d.doc_status === 'not_received' || d.doc_status === 'needs_revision')
    ) {
      incompleteDocsCount += 1;
    }
  }

  const byYearStats = db
    .prepare(
      `
      SELECT received_year_be as year_be, COUNT(*) as count
      FROM award_history
      GROUP BY received_year_be
      ORDER BY received_year_be ASC
    `
    )
    .all() as Array<{ year_be: number; count: number }>;

  const byClassStats = db
    .prepare(
      `
      SELECT award_class, COUNT(*) as count
      FROM award_history
      GROUP BY award_class
      ORDER BY MAX(award_rank_order) ASC
    `
    )
    .all() as Array<{ award_class: string; count: number }>;

  const workflowSummary = WORKFLOW_STEPS.map((ws) => ({
    step: ws.step,
    name: ws.name,
    count: yearApps.filter((a) => a.workflow_step === ws.step).length,
  }));

  res.json({
    role: user.role,
    yearBe,
    kpis: {
      totalPersonnel,
      eligiblePrelimCount,
      pendingReviewCount,
      incompleteDocsCount,
      inProgressCount,
      submittedCount,
      awardedThisYearCount,
      totalAwardedHistoryCount,
    },
    positionBreakdown,
    byYearStats,
    byClassStats,
    workflowSummary,
  });
});

// =============================================================================
// 3. SCHOOL, SETTINGS, AUDIT LOGS, SCHEMA SQL & BACKUP
// =============================================================================
app.get('/api/school', requireAuth, (_req, res) => {
  const school = db.prepare('SELECT * FROM schools ORDER BY id ASC LIMIT 1').get();
  res.json({ school });
});

app.put('/api/school', requireAuth, requireRole('super_admin'), (req: AuthRequest, res) => {
  const { school_code, name, affiliation, province, district, address, phone, director_name } = req.body as Record<
    string,
    string
  >;
  if (!name?.trim() || !school_code?.trim()) {
    res.status(400).json({ error: 'กรุณาระบุรหัสสถานศึกษาและชื่อโรงเรียน' });
    return;
  }
  const school = db.prepare('SELECT id FROM schools ORDER BY id ASC LIMIT 1').get() as { id: number };
  db.prepare(
    `
    UPDATE schools
    SET school_code = ?, name = ?, affiliation = ?, province = ?, district = ?,
        address = ?, phone = ?, director_name = ?, updated_at = datetime('now')
    WHERE id = ?
  `
  ).run(
    school_code.trim(),
    name.trim(),
    (affiliation || '').trim(),
    (province || '').trim(),
    (district || '').trim(),
    (address || '').trim(),
    (phone || '').trim(),
    (director_name || '').trim(),
    school.id
  );
  writeAuditLog({
    userId: req.authUser!.id,
    userEmail: req.authUser!.email,
    userRole: req.authUser!.role,
    action: 'UPDATE',
    entityType: 'schools',
    entityId: school.id,
    summary: `ปรับปรุงข้อมูลสถานศึกษา: ${name.trim()}`,
    ipAddress: getClientIp(req),
  });
  res.json({ school: db.prepare('SELECT * FROM schools WHERE id = ?').get(school.id) });
});

app.get('/api/settings', requireAuth, (_req, res) => {
  const rows = db.prepare('SELECT setting_key, setting_value, description, updated_at FROM system_settings').all();
  res.json({ settings: rows });
});

app.put('/api/settings', requireAuth, requireRole('super_admin'), (req: AuthRequest, res) => {
  const { settings } = req.body as { settings?: Record<string, string> };
  if (!settings || typeof settings !== 'object') {
    res.status(400).json({ error: 'ข้อมูลการตั้งค่าไม่ถูกต้อง' });
    return;
  }
  const stmt = db.prepare(`
    INSERT INTO system_settings (setting_key, setting_value, updated_by, updated_at)
    VALUES (?, ?, ?, datetime('now'))
    ON CONFLICT(setting_key) DO UPDATE SET
      setting_value = excluded.setting_value,
      updated_by = excluded.updated_by,
      updated_at = datetime('now')
  `);
  for (const [key, value] of Object.entries(settings)) {
    stmt.run(key, String(value), req.authUser!.id);
  }
  writeAuditLog({
    userId: req.authUser!.id,
    userEmail: req.authUser!.email,
    userRole: req.authUser!.role,
    action: 'UPDATE',
    entityType: 'system_settings',
    summary: `อัปเดตการตั้งค่าระบบ (${Object.keys(settings).join(', ')})`,
    ipAddress: getClientIp(req),
  });
  res.json({ settings: db.prepare('SELECT setting_key, setting_value, description, updated_at FROM system_settings').all() });
});

app.get('/api/audit-logs', requireAuth, requireRole('super_admin'), (req, res) => {
  const limit = Math.min(Number(req.query.limit || 200), 500);
  const logs = db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT ?').all(limit);
  res.json({ logs });
});

app.get('/api/system/schema-sql', requireAuth, requireRole('super_admin', 'admin'), (_req, res) => {
  const schemaPath = path.resolve(process.cwd(), 'docs', 'schema.sql');
  const sql = fs.existsSync(schemaPath) ? fs.readFileSync(schemaPath, 'utf8') : '';
  res.json({ sql });
});

app.get('/api/system/backup', requireAuth, requireRole('super_admin'), (req: AuthRequest, res) => {
  const backup = {
    exportedAt: new Date().toISOString(),
    exportedBy: req.authUser!.email,
    tables: {
      schools: db.prepare('SELECT * FROM schools').all(),
      users: db
        .prepare('SELECT id, school_id, username, email, full_name, role, personnel_id, is_active, last_login_at, created_at, updated_at FROM users')
        .all(),
      personnel: db.prepare('SELECT * FROM personnel').all(),
      award_history: db.prepare('SELECT * FROM award_history').all(),
      award_criteria: db.prepare('SELECT * FROM award_criteria').all(),
      annual_applications: db.prepare('SELECT * FROM annual_applications').all(),
      application_documents: db.prepare('SELECT * FROM application_documents').all(),
      workflow_logs: db.prepare('SELECT * FROM workflow_logs').all(),
      notifications: db.prepare('SELECT * FROM notifications').all(),
      official_letters: db.prepare('SELECT * FROM official_letters').all(),
      audit_logs: db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 1000').all(),
      system_settings: db.prepare('SELECT * FROM system_settings').all(),
    },
  };
  writeAuditLog({
    userId: req.authUser!.id,
    userEmail: req.authUser!.email,
    userRole: req.authUser!.role,
    action: 'BACKUP',
    entityType: 'system',
    summary: 'สำรองข้อมูลฐานข้อมูลทั้ง 12 ตาราง (JSON Snapshot)',
    ipAddress: getClientIp(req),
  });
  res.setHeader('Content-Disposition', `attachment; filename="sams_backup_${Date.now()}.json"`);
  res.json(backup);
});

// Explicit Super Admin action to load reference training/testing dataset (never runs automatically on boot)
app.post('/api/system/seed-sample', requireAuth, requireRole('super_admin'), (req: AuthRequest, res) => {
  const existingPersonnel = (db.prepare('SELECT COUNT(*) as cnt FROM personnel').get() as { cnt: number }).cnt;
  if (existingPersonnel > 0) {
    res.status(409).json({ error: 'มีข้อมูลบุคลากรในระบบอยู่แล้ว หากต้องการทดสอบกรุณาเพิ่มข้อมูลหรือนำเข้าผ่าน Excel' });
    return;
  }

  const school = db.prepare('SELECT id FROM schools ORDER BY id ASC LIMIT 1').get() as { id: number };
  db.prepare(
    `UPDATE schools SET school_code='1040010501', name='โรงเรียนราชสีมาเฉลิมพระเกียรติ', affiliation='สำนักงานเขตพื้นที่การศึกษามัธยมศึกษานครราชสีมา', province='นครราชสีมา', district='เมืองนครราชสีมา', director_name='ดร.สมชาย วัฒนากูล', updated_at=datetime('now') WHERE id=?`
  ).run(school.id);

  // Official Regulation 2564 sample criteria
  const criteriaSamples = [
    ['CR-2564-11-BM', 'ขอพระราชทานชั้น บ.ม. (ข้าราชการครู บรรจุใหม่)', 2569, 'ระเบียบสำนักนายกรัฐมนตรีฯ พ.ศ. 2564 บัญชี 11', '2021-12-01', 'ข้าราชการครูและบุคลากรทางการศึกษา', 'บัญชี 11', 'ครูผู้ช่วย / ครู', 'บ.ม.', 'NONE', 5, 0, 'ปฏิบัติราชการติดต่อกันไม่น้อยกว่า 5 ปีบริบูรณ์ นับถึงวันที่ 5 ธันวาคม'],
    ['CR-2564-11-BC', 'เลื่อนชั้นเป็น บ.ช. (ข้าราชการครู)', 2569, 'ระเบียบสำนักนายกรัฐมนตรีฯ พ.ศ. 2564 บัญชี 11', '2021-12-01', 'ข้าราชการครูและบุคลากรทางการศึกษา', 'บัญชี 11', 'ครู / ครูชำนาญการ', 'บ.ช.', 'บ.ม.', 8, 5, 'ได้รับ บ.ม. มาแล้วไม่น้อยกว่า 5 ปี และวิทยฐานะไม่ต่ำกว่าครู'],
    ['CR-2564-11-JM', 'เลื่อนชั้นเป็น จ.ม. (ครูชำนาญการ)', 2569, 'ระเบียบสำนักนายกรัฐมนตรีฯ พ.ศ. 2564 บัญชี 11', '2021-12-01', 'ข้าราชการครูและบุคลากรทางการศึกษา', 'บัญชี 11', 'ครูชำนาญการ', 'จ.ม.', 'บ.ช.', 12, 5, 'ดำรงตำแหน่งครูชำนาญการ และได้รับ บ.ช. มาแล้วไม่น้อยกว่า 5 ปี'],
    ['CR-2564-11-TM', 'เลื่อนชั้นเป็น ต.ม. (ครูชำนาญการพิเศษ)', 2569, 'ระเบียบสำนักนายกรัฐมนตรีฯ พ.ศ. 2564 บัญชี 11', '2021-12-01', 'ข้าราชการครูและบุคลากรทางการศึกษา', 'บัญชี 11', 'ครูชำนาญการพิเศษ / รองผู้อำนวยการ', 'ต.ม.', 'จ.ช.', 15, 5, 'ดำรงตำแหน่งวิทยฐานะชำนาญการพิเศษ และได้รับ จ.ช. มาแล้วไม่น้อยกว่า 5 ปี'],
  ];

  const insertCrit = db.prepare(`
    INSERT INTO award_criteria (
      criteria_code, title, effective_year_be, reference_source, effective_date,
      personnel_type, account_name, position_level, target_award_class,
      required_previous_class, min_service_years, min_years_since_last_award,
      circular_conditions, is_active, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);
  for (const c of criteriaSamples) {
    insertCrit.run(...c, req.authUser!.id);
  }

  const personnelSamples = [
    ['T-6001', 'นาย', 'สมชาย', 'วัฒนากูล', 'ผู้อำนวยการสถานศึกษา', 'ผู้อำนวยการเชี่ยวชาญ', 'ผู้บริหารสถานศึกษา', 'บัญชี 11', '2001-05-16', '1976-08-14', 'ปฏิบัติราชการ', '081-901-1101', 'somchai@school.ac.th'],
    ['T-6002', 'นางสาว', 'สุภาวดี', 'แสงจันทร์', 'ครู', 'ครูชำนาญการพิเศษ', 'ข้าราชการครูและบุคลากรทางการศึกษา', 'บัญชี 11', '2008-05-01', '1983-11-22', 'ปฏิบัติราชการ', '081-901-1102', 'supawadee@school.ac.th'],
    ['T-6003', 'นาย', 'กิตติพงษ์', 'รุ่งเรือง', 'ครู', 'ครูชำนาญการ', 'ข้าราชการครูและบุคลากรทางการศึกษา', 'บัญชี 11', '2013-06-03', '1989-02-09', 'ปฏิบัติราชการ', '081-901-1103', 'kittipong@school.ac.th'],
    ['T-6004', 'นาง', 'พรทิพย์', 'ศรีสวัสดิ์', 'ครู', 'ครู', 'ข้าราชการครูและบุคลากรทางการศึกษา', 'บัญชี 11', '2020-07-01', '1995-04-18', 'ปฏิบัติราชการ', '081-901-1104', 'pornthip@school.ac.th'],
    ['T-6005', 'นาย', 'ธนากร', 'มีสุข', 'เจ้าหน้าที่ธุรการ', 'ปฏิบัติงาน', 'บุคลากรทางการศึกษาอื่น ตามมาตรา 38 ค.(2)', 'บัญชี 12', '2016-10-01', '1991-09-03', 'ปฏิบัติราชการ', '081-901-1105', 'thanakorn@school.ac.th'],
  ];

  const insertPers = db.prepare(`
    INSERT INTO personnel (
      school_id, personnel_code, prefix, first_name, last_name, position,
      academic_standing, personnel_type, eligibility_account, appointment_date,
      birth_date, work_status, work_phone, email, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '')
  `);

  const personIds: number[] = [];
  for (const p of personnelSamples) {
    const r = insertPers.run(school.id, ...p);
    personIds.push(Number(r.lastInsertRowid));
  }

  // Award histories
  const insertAward = db.prepare(`
    INSERT INTO award_history (
      personnel_id, award_name, award_class, award_rank_order,
      proposed_year_be, received_year_be, gazette_date, gazette_volume, gazette_part, gazette_page, gazette_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertAward.run(personIds[0], 'ตริตาภรณ์ช้างเผือก', 'ต.ช.', 6, 2562, 2563, '2021-01-04', '138', '1 ข', '45', '128');
  insertAward.run(personIds[0], 'ทวีติยาภรณ์มงกุฎไทย', 'ท.ม.', 7, 2566, 2567, '2024-08-13', '141', '3 ข', '12', '42');
  insertAward.run(personIds[1], 'จัตุรถาภรณ์มงกุฎไทย', 'จ.ม.', 3, 2559, 2560, '2017-09-28', '134', '47 ข', '89', '310');
  insertAward.run(personIds[1], 'จัตุรถาภรณ์ช้างเผือก', 'จ.ช.', 4, 2563, 2564, '2021-02-14', '138', '2 ข', '104', '512');
  insertAward.run(personIds[2], 'เบญจมาภรณ์มงกุฎไทย', 'บ.ม.', 1, 2559, 2560, '2017-09-28', '134', '47 ข', '210', '884');
  insertAward.run(personIds[2], 'เบญจมาภรณ์ช้างเผือก', 'บ.ช.', 2, 2563, 2564, '2021-02-14', '138', '2 ข', '330', '911');

  writeAuditLog({
    userId: req.authUser!.id,
    userEmail: req.authUser!.email,
    userRole: req.authUser!.role,
    action: 'CREATE',
    entityType: 'system',
    summary: 'นำเข้าข้อมูลตั้งต้นสำหรับทดสอบระบบ (บุคลากร 5 ราย, ประวัติเครื่องราชฯ 6 รายการ, เกณฑ์อ้างอิง 4 รายการ)',
    ipAddress: getClientIp(req),
  });

  res.json({ ok: true, message: 'นำเข้าข้อมูลตั้งต้นสำหรับทดสอบระบบเรียบร้อยแล้ว' });
});

// =============================================================================
// 4. USER & RBAC MANAGEMENT (SUPER ADMIN)
// =============================================================================
app.get('/api/users', requireAuth, requireRole('super_admin'), (_req, res) => {
  const users = db
    .prepare(
      `
      SELECT u.id, u.school_id, u.username, u.email, u.full_name, u.role, u.personnel_id,
             u.is_active, u.last_login_at, u.created_at,
             p.personnel_code, p.prefix, p.first_name, p.last_name
      FROM users u
      LEFT JOIN personnel p ON p.id = u.personnel_id
      ORDER BY u.id ASC
    `
    )
    .all();
  res.json({ users });
});

app.post('/api/users', requireAuth, requireRole('super_admin'), (req: AuthRequest, res) => {
  const { username, email, password, full_name, role, personnel_id } = req.body as {
    username?: string;
    email?: string;
    password?: string;
    full_name?: string;
    role?: UserRole;
    personnel_id?: number | null;
  };

  if (!username?.trim() || !email?.trim() || !password || password.length < 6 || !full_name?.trim() || !role) {
    res.status(400).json({ error: 'กรุณากรอกข้อมูลผู้ใช้ให้ครบถ้วน (รหัสผ่านอย่างน้อย 6 ตัวอักษร)' });
    return;
  }

  const school = db.prepare('SELECT id FROM schools ORDER BY id ASC LIMIT 1').get() as { id: number };
  try {
    const ins = db
      .prepare(
        `
        INSERT INTO users (school_id, username, email, password_hash, full_name, role, personnel_id, is_active)
        VALUES (?, ?, ?, ?, ?, ?, ?, 1)
      `
      )
      .run(
        school.id,
        username.trim().toLowerCase(),
        email.trim().toLowerCase(),
        hashPassword(password),
        full_name.trim(),
        role,
        personnel_id || null
      );

    writeAuditLog({
      userId: req.authUser!.id,
      userEmail: req.authUser!.email,
      userRole: req.authUser!.role,
      action: 'CREATE',
      entityType: 'users',
      entityId: Number(ins.lastInsertRowid),
      summary: `สร้างบัญชีผู้ใช้ใหม่: ${username.trim()} (${role})`,
      ipAddress: getClientIp(req),
    });

    const created = db
      .prepare('SELECT id, school_id, username, email, full_name, role, personnel_id, is_active, created_at FROM users WHERE id = ?')
      .get(ins.lastInsertRowid);
    res.status(201).json({ user: created });
  } catch (err: unknown) {
    res.status(400).json({ error: 'ชื่อผู้ใช้หรืออีเมลนี้มีอยู่ในระบบแล้ว' });
  }
});

app.put('/api/users/:id', requireAuth, requireRole('super_admin'), (req: AuthRequest, res) => {
  const targetId = Number(req.params.id);
  const { full_name, role, personnel_id, is_active, password } = req.body as {
    full_name?: string;
    role?: UserRole;
    personnel_id?: number | null;
    is_active?: boolean | number;
    password?: string;
  };

  const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId) as AuthUser | undefined;
  if (!existing) {
    res.status(404).json({ error: 'ไม่พบบัญชีผู้ใช้' });
    return;
  }

  if (targetId === req.authUser!.id && (is_active === false || is_active === 0)) {
    res.status(400).json({ error: 'ไม่สามารถระงับการใช้งานบัญชีของตนเองที่กำลังเข้าสู่ระบบอยู่ได้' });
    return;
  }

  if (password && password.length >= 6) {
    db.prepare(
      `
      UPDATE users
      SET full_name = ?, role = ?, personnel_id = ?, is_active = ?, password_hash = ?, updated_at = datetime('now')
      WHERE id = ?
    `
    ).run(
      full_name?.trim() || existing.full_name,
      role || existing.role,
      personnel_id === undefined ? existing.personnel_id : personnel_id || null,
      is_active === undefined ? existing.is_active : is_active ? 1 : 0,
      hashPassword(password),
      targetId
    );
  } else {
    db.prepare(
      `
      UPDATE users
      SET full_name = ?, role = ?, personnel_id = ?, is_active = ?, updated_at = datetime('now')
      WHERE id = ?
    `
    ).run(
      full_name?.trim() || existing.full_name,
      role || existing.role,
      personnel_id === undefined ? existing.personnel_id : personnel_id || null,
      is_active === undefined ? existing.is_active : is_active ? 1 : 0,
      targetId
    );
  }

  writeAuditLog({
    userId: req.authUser!.id,
    userEmail: req.authUser!.email,
    userRole: req.authUser!.role,
    action: 'ROLE_CHANGE',
    entityType: 'users',
    entityId: targetId,
    summary: `แก้ไขสิทธิ์/สถานะบัญชีผู้ใช้ #${targetId} (${role || existing.role})`,
    ipAddress: getClientIp(req),
  });

  res.json({
    user: db
      .prepare('SELECT id, school_id, username, email, full_name, role, personnel_id, is_active, created_at FROM users WHERE id = ?')
      .get(targetId),
  });
});

app.delete('/api/users/:id', requireAuth, requireRole('super_admin'), (req: AuthRequest, res) => {
  const targetId = Number(req.params.id);
  if (targetId === req.authUser!.id) {
    res.status(400).json({ error: 'ไม่สามารถลบบัญชีของตนเองได้' });
    return;
  }
  const existing = db.prepare('SELECT id, username, role FROM users WHERE id = ?').get(targetId) as
    | { id: number; username: string; role: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'ไม่พบบัญชีผู้ใช้' });
    return;
  }
  db.prepare('DELETE FROM users WHERE id = ?').run(targetId);
  writeAuditLog({
    userId: req.authUser!.id,
    userEmail: req.authUser!.email,
    userRole: req.authUser!.role,
    action: 'DELETE',
    entityType: 'users',
    entityId: targetId,
    summary: `ลบบัญชีผู้ใช้: ${existing.username}`,
    ipAddress: getClientIp(req),
  });
  res.json({ ok: true });
});

// =============================================================================
// 5. PERSONNEL REGISTRY (WITH PDPA PROTECTION & EXCEL IMPORT)
// =============================================================================
app.get('/api/personnel', requireAuth, (req: AuthRequest, res) => {
  const user = req.authUser!;
  const pdpaRow = db
    .prepare("SELECT setting_value FROM system_settings WHERE setting_key = 'pdpa_mask_birth_date'")
    .get() as { setting_value: string } | undefined;
  const maskBirthDate = pdpaRow?.setting_value === '1';

  let rows: Array<Record<string, unknown>>;
  if (user.role === 'staff') {
    if (!user.personnel_id) {
      res.json({ personnel: [] });
      return;
    }
    rows = db.prepare('SELECT * FROM personnel WHERE id = ?').all(user.personnel_id) as Array<Record<string, unknown>>;
  } else {
    rows = db.prepare('SELECT * FROM personnel ORDER BY personnel_code ASC').all() as Array<Record<string, unknown>>;
  }

  const enriched = rows.map((p) => {
    const pid = Number(p.id);
    const latestAward = db
      .prepare('SELECT award_class, award_name, received_year_be FROM award_history WHERE personnel_id = ? ORDER BY award_rank_order DESC, received_year_be DESC LIMIT 1')
      .get(pid);
    const shouldMask = maskBirthDate && user.role === 'executive';
    return {
      ...p,
      birth_date: shouldMask ? null : p.birth_date,
      latest_award: latestAward || null,
    };
  });

  res.json({ personnel: enriched });
});

app.get('/api/personnel/:id', requireAuth, (req: AuthRequest, res) => {
  const user = req.authUser!;
  const pid = Number(req.params.id);
  if (user.role === 'staff' && user.personnel_id !== pid) {
    res.status(403).json({ error: 'บุคลากรสามารถดูข้อมูลประวัติของตนเองได้เท่านั้น' });
    return;
  }

  const person = db.prepare('SELECT * FROM personnel WHERE id = ?').get(pid) as
    | Record<string, unknown>
    | undefined;
  if (!person) {
    res.status(404).json({ error: 'ไม่พบข้อมูลบุคลากร' });
    return;
  }

  const pdpaRow = db
    .prepare("SELECT setting_value FROM system_settings WHERE setting_key = 'pdpa_mask_birth_date'")
    .get() as { setting_value: string } | undefined;
  if (pdpaRow?.setting_value === '1' && user.role === 'executive') {
    person.birth_date = null;
  }

  const awards = db
    .prepare('SELECT * FROM award_history WHERE personnel_id = ? ORDER BY received_year_be DESC, award_rank_order DESC')
    .all(pid);
  const documents = db
    .prepare('SELECT * FROM application_documents WHERE personnel_id = ? ORDER BY created_at DESC')
    .all(pid);
  const applications = db
    .prepare('SELECT * FROM annual_applications WHERE personnel_id = ? ORDER BY budget_year_be DESC')
    .all(pid);

  res.json({ personnel: person, awards, documents, applications });
});

app.post('/api/personnel', requireAuth, requireRole('super_admin', 'admin'), (req: AuthRequest, res) => {
  const body = req.body as Record<string, string>;
  if (!body.personnel_code?.trim() || !body.first_name?.trim() || !body.last_name?.trim() || !body.position?.trim() || !body.appointment_date?.trim()) {
    res.status(400).json({ error: 'กรุณากรอกรหัสบุคลากร ชื่อ นามสกุล ตำแหน่ง และวันบรรจุให้ครบถ้วน' });
    return;
  }
  const school = db.prepare('SELECT id FROM schools ORDER BY id ASC LIMIT 1').get() as { id: number };
  try {
    const ins = db
      .prepare(
        `
        INSERT INTO personnel (
          school_id, personnel_code, prefix, first_name, last_name, position,
          academic_standing, personnel_type, eligibility_account, appointment_date,
          birth_date, work_status, work_phone, email, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `
      )
      .run(
        school.id,
        body.personnel_code.trim(),
        (body.prefix || 'นาย').trim(),
        body.first_name.trim(),
        body.last_name.trim(),
        body.position.trim(),
        (body.academic_standing || '').trim(),
        (body.personnel_type || 'ข้าราชการครูและบุคลากรทางการศึกษา').trim(),
        (body.eligibility_account || 'บัญชี 11').trim(),
        body.appointment_date.trim(),
        body.birth_date?.trim() || null,
        (body.work_status || 'ปฏิบัติราชการ').trim(),
        (body.work_phone || '').trim(),
        (body.email || '').trim(),
        (body.notes || '').trim()
      );

    writeAuditLog({
      userId: req.authUser!.id,
      userEmail: req.authUser!.email,
      userRole: req.authUser!.role,
      action: 'CREATE',
      entityType: 'personnel',
      entityId: Number(ins.lastInsertRowid),
      summary: `เพิ่มทะเบียนบุคลากร: ${body.prefix || ''}${body.first_name} ${body.last_name} (${body.personnel_code})`,
      ipAddress: getClientIp(req),
    });

    res.status(201).json({ personnel: db.prepare('SELECT * FROM personnel WHERE id = ?').get(ins.lastInsertRowid) });
  } catch {
    res.status(400).json({ error: 'รหัสบุคลากรนี้มีอยู่ในระบบแล้ว' });
  }
});

app.put('/api/personnel/:id', requireAuth, requireRole('super_admin', 'admin'), (req: AuthRequest, res) => {
  const pid = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM personnel WHERE id = ?').get(pid);
  if (!existing) {
    res.status(404).json({ error: 'ไม่พบข้อมูลบุคลากร' });
    return;
  }
  const body = req.body as Record<string, string>;
  if (!body.personnel_code?.trim() || !body.first_name?.trim() || !body.last_name?.trim() || !body.position?.trim() || !body.appointment_date?.trim()) {
    res.status(400).json({ error: 'กรุณากรอกข้อมูลสำคัญของบุคลากรให้ครบถ้วน' });
    return;
  }
  db.prepare(
    `
    UPDATE personnel
    SET personnel_code = ?, prefix = ?, first_name = ?, last_name = ?, position = ?,
        academic_standing = ?, personnel_type = ?, eligibility_account = ?, appointment_date = ?,
        birth_date = ?, work_status = ?, work_phone = ?, email = ?, notes = ?, updated_at = datetime('now')
    WHERE id = ?
  `
  ).run(
    body.personnel_code.trim(),
    (body.prefix || '').trim(),
    body.first_name.trim(),
    body.last_name.trim(),
    body.position.trim(),
    (body.academic_standing || '').trim(),
    (body.personnel_type || '').trim(),
    (body.eligibility_account || '').trim(),
    body.appointment_date.trim(),
    body.birth_date?.trim() || null,
    (body.work_status || 'ปฏิบัติราชการ').trim(),
    (body.work_phone || '').trim(),
    (body.email || '').trim(),
    (body.notes || '').trim(),
    pid
  );
  writeAuditLog({
    userId: req.authUser!.id,
    userEmail: req.authUser!.email,
    userRole: req.authUser!.role,
    action: 'UPDATE',
    entityType: 'personnel',
    entityId: pid,
    summary: `แก้ไขทะเบียนบุคลากร: ${body.prefix || ''}${body.first_name} ${body.last_name}`,
    ipAddress: getClientIp(req),
  });
  res.json({ personnel: db.prepare('SELECT * FROM personnel WHERE id = ?').get(pid) });
});

app.delete('/api/personnel/:id', requireAuth, requireRole('super_admin', 'admin'), (req: AuthRequest, res) => {
  const pid = Number(req.params.id);
  const existing = db.prepare('SELECT id, first_name, last_name, personnel_code FROM personnel WHERE id = ?').get(pid) as
    | { id: number; first_name: string; last_name: string; personnel_code: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'ไม่พบข้อมูลบุคลากร' });
    return;
  }
  db.prepare('DELETE FROM personnel WHERE id = ?').run(pid);
  writeAuditLog({
    userId: req.authUser!.id,
    userEmail: req.authUser!.email,
    userRole: req.authUser!.role,
    action: 'DELETE',
    entityType: 'personnel',
    entityId: pid,
    summary: `ลบทะเบียนบุคลากร: ${existing.first_name} ${existing.last_name} (${existing.personnel_code})`,
    ipAddress: getClientIp(req),
  });
  res.json({ ok: true });
});

app.post('/api/personnel/import', requireAuth, requireRole('super_admin', 'admin'), (req: AuthRequest, res) => {
  const { rows } = req.body as { rows?: Array<Record<string, string>> };
  if (!Array.isArray(rows) || rows.length === 0) {
    res.status(400).json({ error: 'ไม่พบรายการข้อมูลสำหรับนำเข้า' });
    return;
  }
  const school = db.prepare('SELECT id FROM schools ORDER BY id ASC LIMIT 1').get() as { id: number };
  const stmt = db.prepare(`
    INSERT INTO personnel (
      school_id, personnel_code, prefix, first_name, last_name, position,
      academic_standing, personnel_type, eligibility_account, appointment_date,
      birth_date, work_status, work_phone, email, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(personnel_code) DO UPDATE SET
      prefix = excluded.prefix,
      first_name = excluded.first_name,
      last_name = excluded.last_name,
      position = excluded.position,
      academic_standing = excluded.academic_standing,
      personnel_type = excluded.personnel_type,
      eligibility_account = excluded.eligibility_account,
      appointment_date = excluded.appointment_date,
      work_status = excluded.work_status,
      work_phone = excluded.work_phone,
      email = excluded.email,
      updated_at = datetime('now')
  `);

  let imported = 0;
  for (const r of rows) {
    if (!r.personnel_code || !r.first_name || !r.last_name) continue;
    stmt.run(
      school.id,
      String(r.personnel_code).trim(),
      String(r.prefix || 'นาย').trim(),
      String(r.first_name).trim(),
      String(r.last_name).trim(),
      String(r.position || 'ครู').trim(),
      String(r.academic_standing || '').trim(),
      String(r.personnel_type || 'ข้าราชการครูและบุคลากรทางการศึกษา').trim(),
      String(r.eligibility_account || 'บัญชี 11').trim(),
      String(r.appointment_date || '2020-01-01').trim(),
      r.birth_date ? String(r.birth_date).trim() : null,
      String(r.work_status || 'ปฏิบัติราชการ').trim(),
      String(r.work_phone || '').trim(),
      String(r.email || '').trim(),
      String(r.notes || '').trim()
    );
    imported += 1;
  }

  writeAuditLog({
    userId: req.authUser!.id,
    userEmail: req.authUser!.email,
    userRole: req.authUser!.role,
    action: 'CREATE',
    entityType: 'personnel',
    summary: `นำเข้าข้อมูลบุคลากรจากไฟล์ Excel จำนวน ${imported} รายการ`,
    ipAddress: getClientIp(req),
  });

  res.json({ imported });
});

// =============================================================================
// 6. AWARD HISTORY (MULTI-RECORD & TIMELINE)
// =============================================================================
app.get('/api/awards', requireAuth, (req: AuthRequest, res) => {
  const user = req.authUser!;
  if (user.role === 'staff') {
    if (!user.personnel_id) {
      res.json({ awards: [] });
      return;
    }
    const awards = db
      .prepare(
        `
        SELECT a.*, p.personnel_code, p.prefix, p.first_name, p.last_name, p.position
        FROM award_history a
        JOIN personnel p ON p.id = a.personnel_id
        WHERE a.personnel_id = ?
        ORDER BY a.received_year_be DESC, a.award_rank_order DESC
      `
      )
      .all(user.personnel_id);
    res.json({ awards });
    return;
  }

  const awards = db
    .prepare(
      `
      SELECT a.*, p.personnel_code, p.prefix, p.first_name, p.last_name, p.position
      FROM award_history a
      JOIN personnel p ON p.id = a.personnel_id
      ORDER BY a.received_year_be DESC, a.award_rank_order DESC
    `
    )
    .all();
  res.json({ awards });
});

app.post('/api/awards', requireAuth, requireRole('super_admin', 'admin'), (req: AuthRequest, res) => {
  const body = req.body as Record<string, string | number | null>;
  const personnelId = Number(body.personnel_id);
  const awardClass = String(body.award_class || '').trim();
  const receivedYearBe = Number(body.received_year_be);

  if (!personnelId || !awardClass || !receivedYearBe) {
    res.status(400).json({ error: 'กรุณาระบุบุคลากร ชั้นตรา และปีที่ได้รับพระราชทาน (พ.ศ.)' });
    return;
  }

  const catalogMatch = AWARD_CATALOG.find((a) => a.code === awardClass);
  const awardName = String(body.award_name || catalogMatch?.name || awardClass).trim();
  const rankOrder = getAwardRankOrder(awardClass);

  const ins = db
    .prepare(
      `
      INSERT INTO award_history (
        personnel_id, award_name, award_class, award_rank_order, proposed_year_be,
        received_year_be, gazette_date, gazette_volume, gazette_part, gazette_page,
        gazette_order, evidence_doc_id, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `
    )
    .run(
      personnelId,
      awardName,
      awardClass,
      rankOrder,
      body.proposed_year_be ? Number(body.proposed_year_be) : null,
      receivedYearBe,
      body.gazette_date ? String(body.gazette_date).trim() : null,
      String(body.gazette_volume || '').trim(),
      String(body.gazette_part || '').trim(),
      String(body.gazette_page || '').trim(),
      String(body.gazette_order || '').trim(),
      body.evidence_doc_id ? Number(body.evidence_doc_id) : null,
      String(body.notes || '').trim()
    );

  writeAuditLog({
    userId: req.authUser!.id,
    userEmail: req.authUser!.email,
    userRole: req.authUser!.role,
    action: 'CREATE',
    entityType: 'award_history',
    entityId: Number(ins.lastInsertRowid),
    summary: `บันทึกประวัติเครื่องราชฯ ${awardClass} (พ.ศ. ${receivedYearBe}) ให้บุคลากร #${personnelId}`,
    ipAddress: getClientIp(req),
  });

  res.status(201).json({ award: db.prepare('SELECT * FROM award_history WHERE id = ?').get(ins.lastInsertRowid) });
});

app.put('/api/awards/:id', requireAuth, requireRole('super_admin', 'admin'), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM award_history WHERE id = ?').get(id);
  if (!existing) {
    res.status(404).json({ error: 'ไม่พบประวัติเครื่องราชฯ' });
    return;
  }
  const body = req.body as Record<string, string | number | null>;
  const awardClass = String(body.award_class || '').trim();
  const catalogMatch = AWARD_CATALOG.find((a) => a.code === awardClass);
  const awardName = String(body.award_name || catalogMatch?.name || awardClass).trim();
  const rankOrder = getAwardRankOrder(awardClass);

  db.prepare(
    `
    UPDATE award_history
    SET award_name = ?, award_class = ?, award_rank_order = ?, proposed_year_be = ?,
        received_year_be = ?, gazette_date = ?, gazette_volume = ?, gazette_part = ?,
        gazette_page = ?, gazette_order = ?, evidence_doc_id = ?, notes = ?, updated_at = datetime('now')
    WHERE id = ?
  `
  ).run(
    awardName,
    awardClass,
    rankOrder,
    body.proposed_year_be ? Number(body.proposed_year_be) : null,
    Number(body.received_year_be),
    body.gazette_date ? String(body.gazette_date).trim() : null,
    String(body.gazette_volume || '').trim(),
    String(body.gazette_part || '').trim(),
    String(body.gazette_page || '').trim(),
    String(body.gazette_order || '').trim(),
    body.evidence_doc_id ? Number(body.evidence_doc_id) : null,
    String(body.notes || '').trim(),
    id
  );

  writeAuditLog({
    userId: req.authUser!.id,
    userEmail: req.authUser!.email,
    userRole: req.authUser!.role,
    action: 'UPDATE',
    entityType: 'award_history',
    entityId: id,
    summary: `แก้ไขประวัติเครื่องราชฯ #${id} (${awardClass})`,
    ipAddress: getClientIp(req),
  });

  res.json({ award: db.prepare('SELECT * FROM award_history WHERE id = ?').get(id) });
});

app.delete('/api/awards/:id', requireAuth, requireRole('super_admin', 'admin'), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id, award_class FROM award_history WHERE id = ?').get(id) as
    | { id: number; award_class: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'ไม่พบประวัติเครื่องราชฯ' });
    return;
  }
  db.prepare('DELETE FROM award_history WHERE id = ?').run(id);
  writeAuditLog({
    userId: req.authUser!.id,
    userEmail: req.authUser!.email,
    userRole: req.authUser!.role,
    action: 'DELETE',
    entityType: 'award_history',
    entityId: id,
    summary: `ลบประวัติเครื่องราชฯ #${id} (${existing.award_class})`,
    ipAddress: getClientIp(req),
  });
  res.json({ ok: true });
});

// =============================================================================
// 7. AWARD CRITERIA & ELIGIBILITY CHECKING ENGINE
// =============================================================================
app.get('/api/criteria', requireAuth, (_req, res) => {
  const criteria = db.prepare('SELECT * FROM award_criteria ORDER BY effective_year_be DESC, id DESC').all();
  res.json({ criteria });
});

app.post('/api/criteria', requireAuth, requireRole('super_admin', 'admin'), (req: AuthRequest, res) => {
  const body = req.body as Record<string, string | number | boolean>;
  if (
    !String(body.criteria_code || '').trim() ||
    !String(body.title || '').trim() ||
    !body.effective_year_be ||
    !String(body.reference_source || '').trim() ||
    !String(body.effective_date || '').trim() ||
    !String(body.target_award_class || '').trim()
  ) {
    res.status(400).json({
      error: 'ต้องระบุรหัสเกณฑ์ ชื่อเกณฑ์ ปีที่ใช้ (พ.ศ.) แหล่งอ้างอิงเอกสารราชการ วันที่มีผล และชั้นตราที่เสนอขอให้ครบถ้วน',
    });
    return;
  }
  try {
    const ins = db
      .prepare(
        `
        INSERT INTO award_criteria (
          criteria_code, title, effective_year_be, reference_source, effective_date,
          personnel_type, account_name, position_level, target_award_class,
          required_previous_class, min_service_years, min_years_since_last_award,
          circular_conditions, is_active, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `
      )
      .run(
        String(body.criteria_code).trim(),
        String(body.title).trim(),
        Number(body.effective_year_be),
        String(body.reference_source).trim(),
        String(body.effective_date).trim(),
        String(body.personnel_type || 'ข้าราชการครูและบุคลากรทางการศึกษา').trim(),
        String(body.account_name || 'บัญชี 11').trim(),
        String(body.position_level || '').trim(),
        String(body.target_award_class).trim(),
        String(body.required_previous_class || 'NONE').trim(),
        Number(body.min_service_years || 0),
        Number(body.min_years_since_last_award || 0),
        String(body.circular_conditions || '').trim(),
        body.is_active === false || body.is_active === 0 ? 0 : 1,
        req.authUser!.id
      );

    writeAuditLog({
      userId: req.authUser!.id,
      userEmail: req.authUser!.email,
      userRole: req.authUser!.role,
      action: 'CREATE',
      entityType: 'award_criteria',
      entityId: Number(ins.lastInsertRowid),
      summary: `กำหนดเกณฑ์คุณสมบัติ: ${body.title} (อ้างอิง: ${body.reference_source})`,
      ipAddress: getClientIp(req),
    });

    res.status(201).json({ criteria: db.prepare('SELECT * FROM award_criteria WHERE id = ?').get(ins.lastInsertRowid) });
  } catch {
    res.status(400).json({ error: 'รหัสเกณฑ์นี้มีอยู่ในระบบแล้ว' });
  }
});

app.put('/api/criteria/:id', requireAuth, requireRole('super_admin', 'admin'), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM award_criteria WHERE id = ?').get(id);
  if (!existing) {
    res.status(404).json({ error: 'ไม่พบเกณฑ์คุณสมบัติ' });
    return;
  }
  const body = req.body as Record<string, string | number | boolean>;
  if (!String(body.reference_source || '').trim() || !String(body.effective_date || '').trim() || !body.effective_year_be) {
    res.status(400).json({ error: 'ต้องระบุปีที่ใช้ แหล่งอ้างอิง และวันที่มีผลตามเอกสารราชการ' });
    return;
  }

  db.prepare(
    `
    UPDATE award_criteria
    SET criteria_code = ?, title = ?, effective_year_be = ?, reference_source = ?, effective_date = ?,
        personnel_type = ?, account_name = ?, position_level = ?, target_award_class = ?,
        required_previous_class = ?, min_service_years = ?, min_years_since_last_award = ?,
        circular_conditions = ?, is_active = ?, updated_at = datetime('now')
    WHERE id = ?
  `
  ).run(
    String(body.criteria_code).trim(),
    String(body.title).trim(),
    Number(body.effective_year_be),
    String(body.reference_source).trim(),
    String(body.effective_date).trim(),
    String(body.personnel_type || '').trim(),
    String(body.account_name || '').trim(),
    String(body.position_level || '').trim(),
    String(body.target_award_class).trim(),
    String(body.required_previous_class || 'NONE').trim(),
    Number(body.min_service_years || 0),
    Number(body.min_years_since_last_award || 0),
    String(body.circular_conditions || '').trim(),
    body.is_active === false || body.is_active === 0 ? 0 : 1,
    id
  );

  writeAuditLog({
    userId: req.authUser!.id,
    userEmail: req.authUser!.email,
    userRole: req.authUser!.role,
    action: 'UPDATE',
    entityType: 'award_criteria',
    entityId: id,
    summary: `แก้ไขเกณฑ์คุณสมบัติ #${id}: ${body.title}`,
    ipAddress: getClientIp(req),
  });

  res.json({ criteria: db.prepare('SELECT * FROM award_criteria WHERE id = ?').get(id) });
});

app.delete('/api/criteria/:id', requireAuth, requireRole('super_admin', 'admin'), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM award_criteria WHERE id = ?').run(id);
  writeAuditLog({
    userId: req.authUser!.id,
    userEmail: req.authUser!.email,
    userRole: req.authUser!.role,
    action: 'DELETE',
    entityType: 'award_criteria',
    entityId: id,
    summary: `ลบเกณฑ์คุณสมบัติ #${id}`,
    ipAddress: getClientIp(req),
  });
  res.json({ ok: true });
});

// Evaluate personnel strictly against Admin-configured award_criteria
app.post('/api/eligibility/evaluate', requireAuth, requireRole('super_admin', 'admin'), (req: AuthRequest, res) => {
  const { criteria_id, personnel_ids, budget_year_be } = req.body as {
    criteria_id?: number;
    personnel_ids?: number[];
    budget_year_be?: number;
  };

  if (!criteria_id || !budget_year_be) {
    res.status(400).json({ error: 'กรุณาเลือกเกณฑ์การตรวจสอบและปีที่เสนอขอ (พ.ศ.)' });
    return;
  }

  const criteria = db.prepare('SELECT * FROM award_criteria WHERE id = ? AND is_active = 1').get(criteria_id) as
    | {
        id: number;
        title: string;
        reference_source: string;
        effective_year_be: number;
        effective_date: string;
        personnel_type: string;
        account_name: string;
        position_level: string;
        target_award_class: string;
        required_previous_class: string;
        min_service_years: number;
        min_years_since_last_award: number;
        circular_conditions: string;
      }
    | undefined;

  if (!criteria) {
    res.status(404).json({ error: 'ไม่พบเกณฑ์การตรวจสอบที่เปิดใช้งาน' });
    return;
  }

  const deadlineRow = db
    .prepare("SELECT setting_value FROM system_settings WHERE setting_key = 'submission_deadline'")
    .get() as { setting_value: string } | undefined;
  const deadline = deadlineRow?.setting_value || null;

  const sanitizedIds = Array.isArray(personnel_ids)
    ? personnel_ids.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0)
    : [];

  const targetPersonnel =
    sanitizedIds.length > 0
      ? (db
          .prepare(
            `SELECT * FROM personnel WHERE id IN (${sanitizedIds.map(() => '?').join(',')})`
          )
          .all(...sanitizedIds) as Array<Record<string, unknown>>)
      : (db.prepare("SELECT * FROM personnel WHERE work_status = 'ปฏิบัติราชการ'").all() as Array<
          Record<string, unknown>
        >);

  const results: Array<{
    personnel_id: number;
    full_name: string;
    status: EligibilityStatus;
    reason: string;
  }> = [];

  for (const person of targetPersonnel) {
    const pid = Number(person.id);
    const fullName = `${person.prefix}${person.first_name} ${person.last_name}`;
    const serviceYears = calculateYearsSince(String(person.appointment_date), budget_year_be);

    const awards = db
      .prepare('SELECT * FROM award_history WHERE personnel_id = ? ORDER BY award_rank_order DESC, received_year_be DESC')
      .all(pid) as Array<{ award_class: string; award_rank_order: number; received_year_be: number }>;

    const targetRank = getAwardRankOrder(criteria.target_award_class);
    const alreadyHasTargetOrHigher = awards.some((a) => a.award_rank_order >= targetRank && targetRank > 0);
    const latestAward = awards[0];

    const reasons: string[] = [];
    let status: EligibilityStatus = 'eligible_prelim';

    // Check personnel type & account
    if (criteria.personnel_type && person.personnel_type !== criteria.personnel_type) {
      status = 'ineligible';
      reasons.push(`ประเภทบุคลากร (${person.personnel_type}) ไม่ตรงกับเกณฑ์ (${criteria.personnel_type})`);
    }

    if (criteria.account_name && person.eligibility_account !== criteria.account_name) {
      status = 'ineligible';
      reasons.push(`บัญชีอ้างอิง (${person.eligibility_account || 'ไม่ระบุ'}) ไม่ตรงกับ ${criteria.account_name}`);
    }

    // Check appointment date & service years
    if (!person.appointment_date) {
      status = 'need_more_info';
      reasons.push('ไม่พบวันบรรจุเข้ารับราชการในทะเบียนประวัติ');
    } else if (serviceYears < criteria.min_service_years) {
      status = 'ineligible';
      reasons.push(
        `อายุราชการ ${serviceYears} ปี น้อยกว่าเกณฑ์ขั้นต่ำ ${criteria.min_service_years} ปี`
      );
    } else {
      reasons.push(`อายุราชการ ${serviceYears} ปี (ผ่านเกณฑ์ขั้นต่ำ ${criteria.min_service_years} ปี)`);
    }

    // Check previous award class & gap
    if (alreadyHasTargetOrHigher) {
      status = 'ineligible';
      reasons.push(`ได้รับชั้นตรา ${latestAward.award_class} (ปี พ.ศ. ${latestAward.received_year_be}) ซึ่งเท่ากับหรือสูงกว่า ${criteria.target_award_class} แล้ว`);
    } else if (criteria.required_previous_class !== 'NONE') {
      const prevAward = awards.find((a) => a.award_class === criteria.required_previous_class);
      if (!prevAward) {
        if (awards.length === 0) {
          status = 'need_more_info';
          reasons.push(`ไม่พบประวัติการได้รับชั้นตรา ${criteria.required_previous_class} ในระบบ กรุณาตรวจสอบเอกสารย้อนหลัง`);
        } else {
          status = 'ineligible';
          reasons.push(`ยังไม่ได้รับชั้นตราก่อนหน้าตามเกณฑ์ (${criteria.required_previous_class}) ล่าสุดคือ ${latestAward.award_class}`);
        }
      } else {
        const yearsSinceLast = budget_year_be - prevAward.received_year_be;
        if (yearsSinceLast < criteria.min_years_since_last_award) {
          status = 'ineligible';
          reasons.push(
            `ได้รับ ${prevAward.award_class} เมื่อ พ.ศ. ${prevAward.received_year_be} (ห่าง ${yearsSinceLast} ปี น้อยกว่าเกณฑ์ ${criteria.min_years_since_last_award} ปี)`
          );
        } else {
          reasons.push(
            `ได้รับ ${prevAward.award_class} เมื่อ พ.ศ. ${prevAward.received_year_be} (ห่าง ${yearsSinceLast} ปี ผ่านเกณฑ์ ${criteria.min_years_since_last_award} ปี)`
          );
        }
      }
    }

    // Check circular conditions -> prompt review if circular conditions exist & currently eligible
    if (status === 'eligible_prelim' && criteria.circular_conditions) {
      reasons.push(`โปรดตรวจทานเงื่อนไขหนังสือเวียนเพิ่มเติม: ${criteria.circular_conditions}`);
    }

    const fullReason = `${reasons.join(' | ')} [เกณฑ์: ${criteria.reference_source} · มีผล ${formatThaiDate(criteria.effective_date)}]`;

    const schoolId = Number(person.school_id);
    db.prepare(
      `
      INSERT INTO annual_applications (
        school_id, personnel_id, budget_year_be, criteria_id, target_award_class,
        eligibility_status, eligibility_reason, checked_by, checked_at,
        workflow_step, submission_deadline
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), 2, ?)
      ON CONFLICT(personnel_id, budget_year_be, target_award_class) DO UPDATE SET
        criteria_id = excluded.criteria_id,
        eligibility_status = excluded.eligibility_status,
        eligibility_reason = excluded.eligibility_reason,
        checked_by = excluded.checked_by,
        checked_at = datetime('now'),
        updated_at = datetime('now')
    `
    ).run(
      schoolId,
      pid,
      budget_year_be,
      criteria.id,
      criteria.target_award_class,
      status,
      fullReason,
      req.authUser!.id,
      deadline
    );

    results.push({ personnel_id: pid, full_name: fullName, status, reason: fullReason });
  }

  writeAuditLog({
    userId: req.authUser!.id,
    userEmail: req.authUser!.email,
    userRole: req.authUser!.role,
    action: 'VERIFY',
    entityType: 'annual_applications',
    summary: `ตรวจคัดกรองคุณสมบัติประจำปี ${budget_year_be} ด้วยเกณฑ์ "${criteria.title}" จำนวน ${results.length} ราย`,
    ipAddress: getClientIp(req),
  });

  runSmartNotificationScan();
  res.json({ evaluated: results.length, results });
});

// =============================================================================
// 8. ANNUAL APPLICATIONS, EXECUTIVE DECISIONS & 10-STEP WORKFLOW
// =============================================================================
app.get('/api/applications', requireAuth, (req: AuthRequest, res) => {
  const user = req.authUser!;
  const yearBe = req.query.yearBe ? Number(req.query.yearBe) : null;

  let where = 'WHERE 1=1';
  const params: Array<string | number> = [];

  if (yearBe) {
    where += ' AND a.budget_year_be = ?';
    params.push(yearBe);
  }
  if (user.role === 'staff') {
    if (!user.personnel_id) {
      res.json({ applications: [] });
      return;
    }
    where += ' AND a.personnel_id = ?';
    params.push(user.personnel_id);
  }

  const rows = db
    .prepare(
      `
      SELECT a.*,
             p.personnel_code, p.prefix, p.first_name, p.last_name, p.position,
             p.academic_standing, p.personnel_type, p.eligibility_account, p.appointment_date,
             c.title as criteria_title, c.reference_source as criteria_source,
             u_chk.full_name as checker_name,
             u_exe.full_name as executive_name,
             (SELECT COUNT(*) FROM application_documents d WHERE d.personnel_id = a.personnel_id) as doc_count,
             (SELECT COUNT(*) FROM application_documents d WHERE d.personnel_id = a.personnel_id AND d.doc_status = 'verified') as verified_doc_count
      FROM annual_applications a
      JOIN personnel p ON p.id = a.personnel_id
      LEFT JOIN award_criteria c ON c.id = a.criteria_id
      LEFT JOIN users u_chk ON u_chk.id = a.checked_by
      LEFT JOIN users u_exe ON u_exe.id = a.executive_id
      ${where}
      ORDER BY a.budget_year_be DESC, a.eligibility_status ASC, p.personnel_code ASC
    `
    )
    .all(...params);

  res.json({ applications: rows });
});

app.post('/api/applications', requireAuth, requireRole('super_admin', 'admin'), (req: AuthRequest, res) => {
  const body = req.body as {
    personnel_id?: number;
    budget_year_be?: number;
    criteria_id?: number | null;
    target_award_class?: string;
    eligibility_status?: EligibilityStatus;
    eligibility_reason?: string;
    submission_deadline?: string | null;
    notes?: string;
  };
  if (!body.personnel_id || !body.budget_year_be || !body.target_award_class) {
    res.status(400).json({ error: 'กรุณาระบุบุคลากร ปีที่เสนอขอ และชั้นตราที่เสนอขอ' });
    return;
  }

  const person = db.prepare('SELECT school_id FROM personnel WHERE id = ?').get(body.personnel_id) as
    | { school_id: number }
    | undefined;
  if (!person) {
    res.status(404).json({ error: 'ไม่พบข้อมูลบุคลากร' });
    return;
  }

  try {
    const ins = db
      .prepare(
        `
        INSERT INTO annual_applications (
          school_id, personnel_id, budget_year_be, criteria_id, target_award_class,
          eligibility_status, eligibility_reason, checked_by, checked_at,
          workflow_step, submission_deadline, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), 1, ?, ?)
      `
      )
      .run(
        person.school_id,
        body.personnel_id,
        body.budget_year_be,
        body.criteria_id || null,
        body.target_award_class.trim(),
        body.eligibility_status || 'pending_review',
        (body.eligibility_reason || 'เพิ่มเข้ารายชื่อสำรวจประจำปีโดยเจ้าหน้าที่งานบุคคล').trim(),
        req.authUser!.id,
        body.submission_deadline || null,
        (body.notes || '').trim()
      );

    writeAuditLog({
      userId: req.authUser!.id,
      userEmail: req.authUser!.email,
      userRole: req.authUser!.role,
      action: 'CREATE',
      entityType: 'annual_applications',
      entityId: Number(ins.lastInsertRowid),
      summary: `เพิ่มรายชื่อผู้เสนอขอประจำปี ${body.budget_year_be} ชั้น ${body.target_award_class}`,
      ipAddress: getClientIp(req),
    });

    res.status(201).json({
      application: db.prepare('SELECT * FROM annual_applications WHERE id = ?').get(ins.lastInsertRowid),
    });
  } catch {
    res.status(400).json({ error: 'มีรายชื่อเสนอขอชั้นตรานี้ในปีงบประมาณดังกล่าวอยู่แล้ว' });
  }
});

app.put('/api/applications/:id', requireAuth, requireRole('super_admin', 'admin'), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM annual_applications WHERE id = ?').get(id) as
    | { id: number; eligibility_status: string; personnel_id: number; budget_year_be: number; target_award_class: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'ไม่พบรายการเสนอขอ' });
    return;
  }
  const body = req.body as {
    eligibility_status?: EligibilityStatus;
    eligibility_reason?: string;
    target_award_class?: string;
    is_awarded?: boolean | number;
    submission_deadline?: string | null;
    notes?: string;
  };

  const nextStatus = body.eligibility_status || existing.eligibility_status;
  db.prepare(
    `
    UPDATE annual_applications
    SET eligibility_status = ?, eligibility_reason = ?, target_award_class = ?,
        is_awarded = ?, submission_deadline = ?, notes = ?,
        checked_by = ?, checked_at = datetime('now'), updated_at = datetime('now')
    WHERE id = ?
  `
  ).run(
    nextStatus,
    body.eligibility_reason ?? '',
    body.target_award_class || existing.target_award_class,
    body.is_awarded ? 1 : 0,
    body.submission_deadline || null,
    body.notes ?? '',
    req.authUser!.id,
    id
  );

  if (nextStatus !== existing.eligibility_status) {
    const staffUser = db
      .prepare('SELECT id FROM users WHERE personnel_id = ? AND is_active = 1')
      .get(existing.personnel_id) as { id: number } | undefined;
    if (staffUser) {
      createNotificationOnce({
        userId: staffUser.id,
        personnelId: existing.personnel_id,
        applicationId: id,
        notifType: 'status_change',
        dedupeKey: `status_change:${id}:${nextStatus}:${new Date().toISOString().slice(0, 10)}`,
        title: `อัปเดตสถานะการตรวจคุณสมบัติ (${existing.target_award_class})`,
        message: `ผลการตรวจสอบเบื้องต้นประจำปี พ.ศ. ${existing.budget_year_be} เปลี่ยนเป็น "${
          ELIGIBILITY_LABELS[nextStatus as EligibilityStatus] || nextStatus
        }"`,
        emailEnabled: true,
      });
    }
  }

  writeAuditLog({
    userId: req.authUser!.id,
    userEmail: req.authUser!.email,
    userRole: req.authUser!.role,
    action: 'UPDATE',
    entityType: 'annual_applications',
    entityId: id,
    summary: `ปรับปรุงสถานะรายการเสนอขอ #${id} เป็น ${nextStatus}`,
    ipAddress: getClientIp(req),
  });

  res.json({ application: db.prepare('SELECT * FROM annual_applications WHERE id = ?').get(id) });
});

app.post('/api/applications/:id/executive-decision', requireAuth, requireRole('executive', 'super_admin'), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const { executive_decision, executive_note } = req.body as {
    executive_decision?: 'approved' | 'returned' | 'rejected' | 'pending';
    executive_note?: string;
  };
  if (!executive_decision) {
    res.status(400).json({ error: 'กรุณาระบุผลการพิจารณาของผู้บริหาร' });
    return;
  }

  const existing = db.prepare('SELECT * FROM annual_applications WHERE id = ?').get(id) as
    | { id: number; personnel_id: number; budget_year_be: number; target_award_class: string; workflow_step: number }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'ไม่พบรายการเสนอขอ' });
    return;
  }

  const nextStep = executive_decision === 'approved' && existing.workflow_step < 5 ? 5 : existing.workflow_step;
  db.prepare(
    `
    UPDATE annual_applications
    SET executive_decision = ?, executive_note = ?, executive_id = ?,
        executive_decided_at = datetime('now'), workflow_step = ?, updated_at = datetime('now')
    WHERE id = ?
  `
  ).run(executive_decision, (executive_note || '').trim(), req.authUser!.id, nextStep, id);

  createNotificationOnce({
    targetRole: 'admin',
    personnelId: existing.personnel_id,
    applicationId: id,
    notifType: 'decision_result',
    dedupeKey: `decision_result:${id}:${executive_decision}:${Date.now()}`,
    title: `ผู้บริหารบันทึกผลการพิจารณา (${existing.target_award_class})`,
    message: `ผลการพิจารณา: ${executive_decision} ${executive_note ? `· หมายเหตุ: ${executive_note}` : ''}`,
    emailEnabled: true,
  });

  writeAuditLog({
    userId: req.authUser!.id,
    userEmail: req.authUser!.email,
    userRole: req.authUser!.role,
    action: 'VERIFY',
    entityType: 'annual_applications',
    entityId: id,
    summary: `ผู้บริหารบันทึกผลพิจารณา #${id}: ${executive_decision}`,
    ipAddress: getClientIp(req),
  });

  res.json({ application: db.prepare('SELECT * FROM annual_applications WHERE id = ?').get(id) });
});

app.delete('/api/applications/:id', requireAuth, requireRole('super_admin', 'admin'), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM annual_applications WHERE id = ?').run(id);
  writeAuditLog({
    userId: req.authUser!.id,
    userEmail: req.authUser!.email,
    userRole: req.authUser!.role,
    action: 'DELETE',
    entityType: 'annual_applications',
    entityId: id,
    summary: `ลบรายการเสนอขอประจำปี #${id}`,
    ipAddress: getClientIp(req),
  });
  res.json({ ok: true });
});

app.get('/api/applications/:id/workflow', requireAuth, (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const appRow = db.prepare('SELECT personnel_id FROM annual_applications WHERE id = ?').get(id) as
    | { personnel_id: number }
    | undefined;
  if (!appRow) {
    res.status(404).json({ error: 'ไม่พบรายการเสนอขอ' });
    return;
  }
  if (req.authUser!.role === 'staff' && req.authUser!.personnel_id !== appRow.personnel_id) {
    res.status(403).json({ error: 'คุณไม่มีสิทธิ์ดูข้อมูลของบุคลากรท่านอื่น' });
    return;
  }
  const logs = db
    .prepare(
      `
      SELECT w.*, u.full_name as recorded_by_name
      FROM workflow_logs w
      LEFT JOIN users u ON u.id = w.recorded_by
      WHERE w.application_id = ?
      ORDER BY w.step_number ASC, w.id ASC
    `
    )
    .all(id);
  res.json({ logs });
});

app.post('/api/applications/:id/workflow', requireAuth, requireRole('super_admin', 'admin'), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const { step_number, action_date, responsible_person, official_doc_no, evidence_note, evidence_doc_id } = req.body as {
    step_number?: number;
    action_date?: string;
    responsible_person?: string;
    official_doc_no?: string;
    evidence_note?: string;
    evidence_doc_id?: number | null;
  };

  if (!step_number || step_number < 1 || step_number > 10 || !action_date || !responsible_person?.trim()) {
    res.status(400).json({ error: 'กรุณาระบุขั้นตอน (1-10) วันที่ดำเนินการ และผู้รับผิดชอบให้ครบถ้วน' });
    return;
  }

  const appRow = db.prepare('SELECT * FROM annual_applications WHERE id = ?').get(id) as
    | { id: number; personnel_id: number; budget_year_be: number; target_award_class: string }
    | undefined;
  if (!appRow) {
    res.status(404).json({ error: 'ไม่พบรายการเสนอขอ' });
    return;
  }

  const stepDef = WORKFLOW_STEPS.find((w) => w.step === step_number);
  const stepName = stepDef ? stepDef.name : `ขั้นตอนที่ ${step_number}`;

  const ins = db
    .prepare(
      `
      INSERT INTO workflow_logs (
        application_id, step_number, step_name, action_date,
        responsible_person, official_doc_no, evidence_note, evidence_doc_id, recorded_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `
    )
    .run(
      id,
      step_number,
      stepName,
      action_date.trim(),
      responsible_person.trim(),
      (official_doc_no || '').trim(),
      (evidence_note || '').trim(),
      evidence_doc_id || null,
      req.authUser!.id
    );

  const markAwarded = step_number >= 9 ? 1 : 0;
  db.prepare(
    `
    UPDATE annual_applications
    SET workflow_step = ?,
        is_awarded = CASE WHEN ? = 1 THEN 1 ELSE is_awarded END,
        updated_at = datetime('now')
    WHERE id = ?
  `
  ).run(step_number, markAwarded, id);

  const staffUser = db
    .prepare('SELECT id FROM users WHERE personnel_id = ? AND is_active = 1')
    .get(appRow.personnel_id) as { id: number } | undefined;
  if (staffUser) {
    createNotificationOnce({
      userId: staffUser.id,
      personnelId: appRow.personnel_id,
      applicationId: id,
      notifType: 'status_change',
      dedupeKey: `workflow:${id}:step${step_number}:${action_date}`,
      title: `ความคืบหน้าขั้นตอนที่ ${step_number}: ${stepName}`,
      message: `คำขอ ${appRow.target_award_class} (พ.ศ. ${appRow.budget_year_be}) ดำเนินการถึงขั้นตอน "${stepName}" โดย ${responsible_person.trim()}`,
      emailEnabled: true,
    });
  }

  writeAuditLog({
    userId: req.authUser!.id,
    userEmail: req.authUser!.email,
    userRole: req.authUser!.role,
    action: 'UPDATE',
    entityType: 'workflow_logs',
    entityId: Number(ins.lastInsertRowid),
    summary: `บันทึกขั้นตอนที่ ${step_number} (${stepName}) สำหรับรายการ #${id}`,
    ipAddress: getClientIp(req),
  });

  res.status(201).json({ log: db.prepare('SELECT * FROM workflow_logs WHERE id = ?').get(ins.lastInsertRowid) });
});

// =============================================================================
// 9. PRIVATE DOCUMENT STORAGE & SIGNED URLS
// =============================================================================
app.get('/api/documents', requireAuth, (req: AuthRequest, res) => {
  const user = req.authUser!;
  if (user.role === 'staff') {
    if (!user.personnel_id) {
      res.json({ documents: [] });
      return;
    }
    const docs = db
      .prepare(
        `
        SELECT d.id, d.personnel_id, d.application_id, d.doc_category, d.doc_status,
               d.file_name, d.mime_type, d.file_size, d.notes, d.verified_at, d.created_at,
               p.personnel_code, p.prefix, p.first_name, p.last_name
        FROM application_documents d
        JOIN personnel p ON p.id = d.personnel_id
        WHERE d.personnel_id = ?
        ORDER BY d.created_at DESC
      `
      )
      .all(user.personnel_id);
    res.json({ documents: docs });
    return;
  }

  const docs = db
    .prepare(
      `
      SELECT d.id, d.personnel_id, d.application_id, d.doc_category, d.doc_status,
             d.file_name, d.mime_type, d.file_size, d.notes, d.verified_at, d.created_at,
             p.personnel_code, p.prefix, p.first_name, p.last_name,
             u_up.full_name as uploaded_by_name, u_ver.full_name as verified_by_name
      FROM application_documents d
      JOIN personnel p ON p.id = d.personnel_id
      LEFT JOIN users u_up ON u_up.id = d.uploaded_by
      LEFT JOIN users u_ver ON u_ver.id = d.verified_by
      ORDER BY d.created_at DESC
    `
    )
    .all();
  res.json({ documents: docs });
});

app.post('/api/documents/upload', requireAuth, upload.single('file'), (req: AuthRequest, res) => {
  const user = req.authUser!;
  const file = req.file;
  const { personnel_id, application_id, doc_category, doc_status, notes } = req.body as Record<string, string>;

  if (!file) {
    res.status(400).json({ error: 'กรุณาเลือกไฟล์เอกสารที่ต้องการอัปโหลด' });
    return;
  }

  const targetPersonnelId = Number(personnel_id || user.personnel_id || 0);
  if (!targetPersonnelId) {
    if (fs.existsSync(file.path)) fs.unlinkSync(file.path);
    res.status(400).json({ error: 'กรุณาระบุบุคลากรเจ้าของเอกสาร' });
    return;
  }

  if (user.role === 'staff' && user.personnel_id !== targetPersonnelId) {
    if (fs.existsSync(file.path)) fs.unlinkSync(file.path);
    res.status(403).json({ error: 'บุคลากรสามารถอัปโหลดเอกสารเฉพาะของตนเองเท่านั้น' });
    return;
  }

  const originalName = getSafeFileName(file.originalname);
  const initialStatus = user.role === 'staff' ? 'pending_check' : doc_status || 'received';

  const ins = db
    .prepare(
      `
      INSERT INTO application_documents (
        personnel_id, application_id, doc_category, doc_status,
        file_name, stored_path, mime_type, file_size, uploaded_by, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `
    )
    .run(
      targetPersonnelId,
      application_id ? Number(application_id) : null,
      doc_category || 'additional_doc',
      initialStatus,
      originalName,
      file.path,
      file.mimetype,
      file.size,
      user.id,
      (notes || '').trim()
    );

  writeAuditLog({
    userId: user.id,
    userEmail: user.email,
    userRole: user.role,
    action: 'CREATE',
    entityType: 'application_documents',
    entityId: Number(ins.lastInsertRowid),
    summary: `อัปโหลดเอกสาร "${originalName}" เข้า Private Storage`,
    ipAddress: getClientIp(req),
  });

  res.status(201).json({
    document: db
      .prepare(
        'SELECT id, personnel_id, application_id, doc_category, doc_status, file_name, mime_type, file_size, notes, created_at FROM application_documents WHERE id = ?'
      )
      .get(ins.lastInsertRowid),
  });
});

app.patch('/api/documents/:id/status', requireAuth, requireRole('super_admin', 'admin', 'executive'), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const { doc_status, notes } = req.body as { doc_status?: string; notes?: string };
  if (!doc_status) {
    res.status(400).json({ error: 'กรุณาระบุสถานะเอกสาร' });
    return;
  }
  const existing = db.prepare('SELECT id, personnel_id, file_name FROM application_documents WHERE id = ?').get(id) as
    | { id: number; personnel_id: number; file_name: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'ไม่พบเอกสาร' });
    return;
  }

  db.prepare(
    `
    UPDATE application_documents
    SET doc_status = ?, notes = COALESCE(?, notes),
        verified_by = ?, verified_at = datetime('now'), updated_at = datetime('now')
    WHERE id = ?
  `
  ).run(doc_status, notes ?? null, req.authUser!.id, id);

  if (doc_status === 'needs_revision') {
    const staffUser = db
      .prepare('SELECT id FROM users WHERE personnel_id = ? AND is_active = 1')
      .get(existing.personnel_id) as { id: number } | undefined;
    if (staffUser) {
      createNotificationOnce({
        userId: staffUser.id,
        personnelId: existing.personnel_id,
        notifType: 'status_change',
        dedupeKey: `doc_rev:${id}:${Date.now()}`,
        title: `เอกสารต้องแก้ไข: ${existing.file_name}`,
        message: `เจ้าหน้าที่ตรวจสอบเอกสาร "${existing.file_name}" แล้วพบว่าต้องแก้ไข${notes ? `: ${notes}` : ''}`,
        emailEnabled: true,
      });
    }
  }

  writeAuditLog({
    userId: req.authUser!.id,
    userEmail: req.authUser!.email,
    userRole: req.authUser!.role,
    action: 'VERIFY',
    entityType: 'application_documents',
    entityId: id,
    summary: `ปรับปรุงสถานะเอกสาร "${existing.file_name}" เป็น ${doc_status}`,
    ipAddress: getClientIp(req),
  });

  res.json({ ok: true });
});

app.delete('/api/documents/:id', requireAuth, (req: AuthRequest, res) => {
  const user = req.authUser!;
  const id = Number(req.params.id);
  const doc = db.prepare('SELECT * FROM application_documents WHERE id = ?').get(id) as
    | { id: number; personnel_id: number; stored_path: string; file_name: string; doc_status: string }
    | undefined;
  if (!doc) {
    res.status(404).json({ error: 'ไม่พบเอกสาร' });
    return;
  }
  if (user.role === 'staff' && (user.personnel_id !== doc.personnel_id || doc.doc_status === 'verified')) {
    res.status(403).json({ error: 'ไม่มีสิทธิ์ลบเอกสารฉบับนี้' });
    return;
  }
  if (user.role === 'executive') {
    res.status(403).json({ error: 'ผู้บริหารไม่มีสิทธิ์ลบเอกสารหลักฐาน' });
    return;
  }

  const safePath = isConfinedToUploads(doc.stored_path);
  if (safePath && fs.existsSync(safePath)) {
    fs.unlinkSync(safePath);
  }
  db.prepare('DELETE FROM application_documents WHERE id = ?').run(id);
  writeAuditLog({
    userId: user.id,
    userEmail: user.email,
    userRole: user.role,
    action: 'DELETE',
    entityType: 'application_documents',
    entityId: id,
    summary: `ลบเอกสาร "${doc.file_name}"`,
    ipAddress: getClientIp(req),
  });
  res.json({ ok: true });
});

app.post('/api/documents/:id/signed-url', requireAuth, (req: AuthRequest, res) => {
  const user = req.authUser!;
  const id = Number(req.params.id);
  const doc = db.prepare('SELECT id, personnel_id FROM application_documents WHERE id = ?').get(id) as
    | { id: number; personnel_id: number }
    | undefined;
  if (!doc) {
    res.status(404).json({ error: 'ไม่พบเอกสาร' });
    return;
  }
  if (user.role === 'staff' && user.personnel_id !== doc.personnel_id) {
    res.status(403).json({ error: 'ไม่มีสิทธิ์เข้าถึงเอกสารของบุคลากรท่านอื่น' });
    return;
  }
  const token = createSignedFileToken('doc', id, user.id);
  res.json({ url: `/api/files/download?token=${encodeURIComponent(token)}` });
});

app.get('/api/files/download', (req, res) => {
  const token = String(req.query.token || '');
  const payload = verifySignedFileToken(token);
  if (!payload) {
    res.status(403).send('ลิงก์ดาวน์โหลดหมดอายุหรือไม่ถูกต้อง กรุณาเปิดจากระบบใหม่อีกครั้ง');
    return;
  }
  const activeUser = db
    .prepare('SELECT id, is_active FROM users WHERE id = ?')
    .get(payload.uid) as { id: number; is_active: number } | undefined;
  if (!activeUser || !activeUser.is_active) {
    res.status(403).send('บัญชีผู้ใช้งานไม่มีสิทธิ์เข้าถึงไฟล์นี้');
    return;
  }

  let storedPath = '';
  let fileName = 'document';
  let mimeType = 'application/octet-stream';

  if (payload.type === 'doc') {
    const doc = db.prepare('SELECT file_name, stored_path, mime_type FROM application_documents WHERE id = ?').get(payload.id) as
      | { file_name: string; stored_path: string; mime_type: string }
      | undefined;
    if (!doc) {
      res.status(404).send('ไม่พบไฟล์เอกสาร');
      return;
    }
    storedPath = doc.stored_path;
    fileName = doc.file_name;
    mimeType = doc.mime_type;
  } else {
    const tpl = db
      .prepare('SELECT template_file_name, template_stored_path FROM official_letters WHERE id = ? AND is_template = 1')
      .get(payload.id) as { template_file_name: string; template_stored_path: string } | undefined;
    if (!tpl) {
      res.status(404).send('ไม่พบไฟล์แบบฟอร์มราชการ');
      return;
    }
    storedPath = tpl.template_stored_path;
    fileName = tpl.template_file_name;
  }

  const confined = isConfinedToUploads(storedPath);
  if (!confined || !fs.existsSync(confined)) {
    res.status(404).send('ไม่พบไฟล์ในพื้นที่จัดเก็บปลอดภัย');
    return;
  }

  const inline = req.query.inline === '1';
  res.setHeader('Content-Type', mimeType);
  res.setHeader(
    'Content-Disposition',
    `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(fileName)}`
  );
  res.sendFile(confined);
});

// =============================================================================
// 10. OFFICIAL LETTERS & ADMIN-UPLOADED OFFICIAL AGENCY TEMPLATES
// =============================================================================
app.get('/api/official-letters', requireAuth, requireRole('super_admin', 'admin', 'executive'), (_req, res) => {
  const templates = db
    .prepare(
      `
      SELECT o.*, u.full_name as created_by_name
      FROM official_letters o
      LEFT JOIN users u ON u.id = o.created_by
      WHERE o.is_template = 1
      ORDER BY o.created_at DESC
    `
    )
    .all();

  const letters = db
    .prepare(
      `
      SELECT o.*, u.full_name as created_by_name
      FROM official_letters o
      LEFT JOIN users u ON u.id = o.created_by
      WHERE o.is_template = 0
      ORDER BY o.created_at DESC
    `
    )
    .all();

  res.json({ templates, letters });
});

app.post(
  '/api/official-letters/templates',
  requireAuth,
  requireRole('super_admin', 'admin'),
  upload.single('file'),
  (req: AuthRequest, res) => {
    const file = req.file;
    const { title, letter_type, budget_year_be } = req.body as Record<string, string>;
    if (!file || !title?.trim()) {
      if (file && fs.existsSync(file.path)) fs.unlinkSync(file.path);
      res.status(400).json({ error: 'กรุณาแนบไฟล์แบบฟอร์มราชการฉบับจริงและระบุชื่อแบบฟอร์ม' });
      return;
    }

    const school = db.prepare('SELECT id FROM schools ORDER BY id ASC LIMIT 1').get() as { id: number };
    const originalName = getSafeFileName(file.originalname);

    const ins = db
      .prepare(
        `
        INSERT INTO official_letters (
          school_id, budget_year_be, letter_type, is_template,
          template_stored_path, template_file_name, subject, created_by
        ) VALUES (?, ?, ?, 1, ?, ?, ?, ?)
      `
      )
      .run(
        school.id,
        Number(budget_year_be || 2569),
        letter_type || 'official_template',
        file.path,
        originalName,
        title.trim(),
        req.authUser!.id
      );

    writeAuditLog({
      userId: req.authUser!.id,
      userEmail: req.authUser!.email,
      userRole: req.authUser!.role,
      action: 'CREATE',
      entityType: 'official_letters',
      entityId: Number(ins.lastInsertRowid),
      summary: `อัปโหลดแบบฟอร์มราชการฉบับจริง: ${title.trim()} (${originalName})`,
      ipAddress: getClientIp(req),
    });

    res.status(201).json({
      template: db.prepare('SELECT * FROM official_letters WHERE id = ?').get(ins.lastInsertRowid),
    });
  }
);

app.post('/api/official-letters', requireAuth, requireRole('super_admin', 'admin'), (req: AuthRequest, res) => {
  const { template_id, budget_year_be, letter_type, doc_number, letter_date, subject, recipient, body_intro } =
    req.body as {
      template_id?: number;
      budget_year_be?: number;
      letter_type?: string;
      doc_number?: string;
      letter_date?: string;
      subject?: string;
      recipient?: string;
      body_intro?: string;
    };

  if (!template_id) {
    res.status(400).json({
      error: 'ต้องเลือกแบบฟอร์มราชการฉบับจริงที่ผู้ดูแลระบบอัปโหลดไว้เท่านั้น ห้ามสร้างแบบฟอร์มราชการขึ้นเองโดยไม่มีต้นฉบับ',
    });
    return;
  }

  const template = db
    .prepare('SELECT * FROM official_letters WHERE id = ? AND is_template = 1')
    .get(template_id) as { id: number; template_file_name: string; subject: string } | undefined;
  if (!template) {
    res.status(404).json({ error: 'ไม่พบแบบฟอร์มราชการต้นฉบับที่เลือก' });
    return;
  }

  if (!subject?.trim() || !budget_year_be) {
    res.status(400).json({ error: 'กรุณาระบุเรื่องและปีงบประมาณ (พ.ศ.)' });
    return;
  }

  const school = db.prepare('SELECT id FROM schools ORDER BY id ASC LIMIT 1').get() as { id: number };
  const contentJson = JSON.stringify({
    template_id: template.id,
    template_title: template.subject,
    template_file_name: template.template_file_name,
    body_intro: body_intro || '',
  });

  const ins = db
    .prepare(
      `
      INSERT INTO official_letters (
        school_id, budget_year_be, letter_type, is_template,
        template_file_name, doc_number, letter_date, subject, recipient, content_json, created_by
      ) VALUES (?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?)
    `
    )
    .run(
      school.id,
      budget_year_be,
      letter_type || 'cover_letter',
      template.template_file_name,
      (doc_number || '').trim(),
      letter_date || new Date().toISOString().slice(0, 10),
      subject.trim(),
      (recipient || '').trim(),
      contentJson,
      req.authUser!.id
    );

  writeAuditLog({
    userId: req.authUser!.id,
    userEmail: req.authUser!.email,
    userRole: req.authUser!.role,
    action: 'CREATE',
    entityType: 'official_letters',
    entityId: Number(ins.lastInsertRowid),
    summary: `จัดทำหนังสือราชการ "${subject.trim()}" โดยอ้างอิงแบบฟอร์ม "${template.template_file_name}"`,
    ipAddress: getClientIp(req),
  });

  res.status(201).json({
    letter: db.prepare('SELECT * FROM official_letters WHERE id = ?').get(ins.lastInsertRowid),
  });
});

app.get('/api/official-letters/:id/docx', requireAuth, requireRole('super_admin', 'admin', 'executive'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const letter = db.prepare('SELECT * FROM official_letters WHERE id = ? AND is_template = 0').get(id) as
    | {
        id: number;
        school_id: number;
        budget_year_be: number;
        letter_type: string;
        template_file_name: string;
        doc_number: string;
        letter_date: string;
        subject: string;
        recipient: string;
        content_json: string;
      }
    | undefined;

  if (!letter) {
    res.status(404).json({ error: 'ไม่พบหนังสือราชการ' });
    return;
  }

  const school = db.prepare('SELECT * FROM schools WHERE id = ?').get(letter.school_id) as {
    name: string;
    affiliation: string;
    director_name: string;
  };

  const apps = db
    .prepare(
      `
      SELECT a.target_award_class, a.eligibility_status, a.executive_decision,
             p.prefix, p.first_name, p.last_name, p.position, p.academic_standing, p.eligibility_account
      FROM annual_applications a
      JOIN personnel p ON p.id = a.personnel_id
      WHERE a.budget_year_be = ? AND a.eligibility_status = 'eligible_prelim'
      ORDER BY p.personnel_code ASC
    `
    )
    .all(letter.budget_year_be) as Array<{
    target_award_class: string;
    eligibility_status: string;
    executive_decision: string;
    prefix: string;
    first_name: string;
    last_name: string;
    position: string;
    academic_standing: string;
    eligibility_account: string;
  }>;

  let parsedContent: { body_intro?: string } = {};
  try {
    parsedContent = JSON.parse(letter.content_json || '{}');
  } catch {
    parsedContent = {};
  }

  const letterTypeNames: Record<string, string> = {
    cover_letter: 'หนังสือนำส่งรายชื่อ',
    nominee_list: 'บัญชีรายชื่อผู้เสนอขอ',
    eligibility_summary: 'แบบสรุปผลการตรวจสอบคุณสมบัติ',
    progress_report: 'รายงานผลการดำเนินงาน',
    doc_checklist: 'แบบตรวจสอบเอกสาร',
    individual_report: 'รายงานรายบุคคล',
  };

  const buffer = await buildOfficialLetterDocx({
    schoolName: school.name,
    affiliation: school.affiliation,
    docNumber: letter.doc_number,
    letterDateThai: formatThaiDate(letter.letter_date),
    subject: letter.subject,
    recipient: letter.recipient,
    letterTypeLabel: letterTypeNames[letter.letter_type] || 'เอกสารราชการ',
    templateFileName: letter.template_file_name,
    budgetYearBe: letter.budget_year_be,
    directorName: school.director_name,
    bodyIntro: parsedContent.body_intro || '',
    nominees: apps.map((a, idx) => ({
      order: idx + 1,
      fullName: `${a.prefix}${a.first_name} ${a.last_name}`,
      position: a.academic_standing ? `${a.position} (${a.academic_standing})` : a.position,
      targetAwardClass: a.target_award_class,
      eligibilityAccount: a.eligibility_account,
      statusText: a.executive_decision === 'approved' ? 'ผู้บริหารรับรองแล้ว' : 'เข้าเงื่อนไขเบื้องต้น',
    })),
  });

  writeAuditLog({
    userId: req.authUser!.id,
    userEmail: req.authUser!.email,
    userRole: req.authUser!.role,
    action: 'EXPORT',
    entityType: 'official_letters',
    entityId: id,
    summary: `ส่งออกหนังสือราชการ DOCX #${id} (${letter.subject})`,
    ipAddress: getClientIp(req),
  });

  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  );
  res.setHeader(
    'Content-Disposition',
    `attachment; filename*=UTF-8''${encodeURIComponent(`official_letter_${id}_${letter.budget_year_be}.docx`)}`
  );
  res.send(buffer);
});

app.post('/api/official-letters/:id/template-signed-url', requireAuth, requireRole('super_admin', 'admin', 'executive'), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const tpl = db.prepare('SELECT id FROM official_letters WHERE id = ? AND is_template = 1').get(id);
  if (!tpl) {
    res.status(404).json({ error: 'ไม่พบแบบฟอร์มราชการ' });
    return;
  }
  const token = createSignedFileToken('template', id, req.authUser!.id);
  res.json({ url: `/api/files/download?token=${encodeURIComponent(token)}` });
});

app.delete('/api/official-letters/:id', requireAuth, requireRole('super_admin', 'admin'), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const item = db.prepare('SELECT id, is_template, template_stored_path, subject FROM official_letters WHERE id = ?').get(id) as
    | { id: number; is_template: number; template_stored_path: string; subject: string }
    | undefined;
  if (!item) {
    res.status(404).json({ error: 'ไม่พบรายการ' });
    return;
  }
  if (item.is_template && item.template_stored_path) {
    const safePath = isConfinedToUploads(item.template_stored_path);
    if (safePath && fs.existsSync(safePath)) fs.unlinkSync(safePath);
  }
  db.prepare('DELETE FROM official_letters WHERE id = ?').run(id);
  writeAuditLog({
    userId: req.authUser!.id,
    userEmail: req.authUser!.email,
    userRole: req.authUser!.role,
    action: 'DELETE',
    entityType: 'official_letters',
    entityId: id,
    summary: `ลบ${item.is_template ? 'แบบฟอร์มราชการ' : 'หนังสือราชการ'}: ${item.subject}`,
    ipAddress: getClientIp(req),
  });
  res.json({ ok: true });
});

// =============================================================================
// 11. NOTIFICATIONS
// =============================================================================
app.get('/api/notifications', requireAuth, (req: AuthRequest, res) => {
  const user = req.authUser!;
  const rows = db
    .prepare(
      `
      SELECT * FROM notifications
      WHERE user_id = ? OR (user_id IS NULL AND (target_role = ? OR target_role IS NULL))
      ORDER BY is_read ASC, id DESC
      LIMIT 60
    `
    )
    .all(user.id, user.role === 'super_admin' ? 'admin' : user.role);

  res.json({ notifications: rows });
});

app.post('/api/notifications/scan', requireAuth, requireRole('super_admin', 'admin'), (req: AuthRequest, res) => {
  const result = runSmartNotificationScan();
  writeAuditLog({
    userId: req.authUser!.id,
    userEmail: req.authUser!.email,
    userRole: req.authUser!.role,
    action: 'CREATE',
    entityType: 'notifications',
    summary: `ประมวลผลการแจ้งเตือนอัตโนมัติ (เพิ่มใหม่ ${result.createdCount} รายการ)`,
    ipAddress: getClientIp(req),
  });
  res.json(result);
});

app.patch('/api/notifications/:id/read', requireAuth, (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const user = req.authUser!;
  db.prepare(
    `
    UPDATE notifications SET is_read = 1, updated_at = datetime('now')
    WHERE id = ? AND (user_id = ? OR (user_id IS NULL AND (target_role = ? OR target_role IS NULL)))
  `
  ).run(id, user.id, user.role === 'super_admin' ? 'admin' : user.role);
  res.json({ ok: true });
});

app.post('/api/notifications/read-all', requireAuth, (req: AuthRequest, res) => {
  const user = req.authUser!;
  db.prepare(
    `
    UPDATE notifications SET is_read = 1, updated_at = datetime('now')
    WHERE user_id = ? OR (user_id IS NULL AND (target_role = ? OR target_role IS NULL))
  `
  ).run(user.id, user.role === 'super_admin' ? 'admin' : user.role);
  res.json({ ok: true });
});

// Error handler for multer & unexpected errors
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err instanceof Error) {
    res.status(400).json({ error: err.message });
    return;
  }
  res.status(500).json({ error: 'เกิดข้อผิดพลาดภายในเซิร์ฟเวอร์' });
});

// =============================================================================
// VITE MIDDLEWARE (DEV) / STATIC DIST (PROD)
// =============================================================================
async function startServer() {
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SAMS Server running at http://localhost:${PORT}`);
  });
}

startServer();
