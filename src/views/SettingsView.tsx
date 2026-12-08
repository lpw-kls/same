import { useEffect, useState, type FormEvent } from 'react';
import {
  BookOpen,
  Database,
  Download,
  History,
  Save,
  Settings as SettingsIcon,
  Sparkles,
} from 'lucide-react';
import { apiFetch, downloadAuthorizedBlob } from '../client/api.ts';
import type { AuditLog, AuthUser, School, SystemSetting } from '../client/types.ts';
import { formatThaiDateTime } from '../shared/constants.ts';

interface SettingsViewProps {
  user: AuthUser;
  school: School | null;
  settings: SystemSetting[];
  onRefresh: () => void;
  onToast: (type: 'success' | 'error', message: string) => void;
}

export function SettingsView({
  user,
  school,
  settings,
  onRefresh,
  onToast,
}: SettingsViewProps) {
  const isSuperAdmin = user.role === 'super_admin';
  const canViewSql = user.role === 'super_admin' || user.role === 'admin';

  const [tab, setTab] = useState<'general' | 'audit' | 'sql' | 'admin_manual' | 'user_manual'>(
    isSuperAdmin ? 'general' : 'user_manual'
  );

  const [schoolForm, setSchoolForm] = useState({
    school_code: school?.school_code || '',
    name: school?.name || '',
    affiliation: school?.affiliation || '',
    province: school?.province || '',
    district: school?.district || '',
    address: school?.address || '',
    phone: school?.phone || '',
    director_name: school?.director_name || '',
  });

  const [settingsForm, setSettingsForm] = useState<Record<string, string>>({});
  const [savingSchool, setSavingSchool] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [schemaSql, setSchemaSql] = useState('');

  useEffect(() => {
    if (school) {
      setSchoolForm({
        school_code: school.school_code,
        name: school.name,
        affiliation: school.affiliation,
        province: school.province,
        district: school.district,
        address: school.address,
        phone: school.phone,
        director_name: school.director_name,
      });
    }
  }, [school]);

  useEffect(() => {
    const map: Record<string, string> = {};
    for (const s of settings) {
      map[s.setting_key] = s.setting_value;
    }
    setSettingsForm(map);
  }, [settings]);

  useEffect(() => {
    if (tab === 'audit' && isSuperAdmin) {
      apiFetch<{ logs: AuditLog[] }>('/api/audit-logs')
        .then((res) => setAuditLogs(res.logs))
        .catch(() => setAuditLogs([]));
    }
    if (tab === 'sql' && canViewSql && !schemaSql) {
      apiFetch<{ sql: string }>('/api/system/schema-sql')
        .then((res) => setSchemaSql(res.sql))
        .catch(() => setSchemaSql(''));
    }
  }, [tab, isSuperAdmin, canViewSql, schemaSql]);

  const handleSaveSchool = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSchool(true);
    try {
      await apiFetch('/api/school', {
        method: 'PUT',
        body: JSON.stringify(schoolForm),
      });
      onToast('success', 'บันทึกข้อมูลสถานศึกษาเรียบร้อยแล้ว');
      onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'ไม่สามารถบันทึกข้อมูลโรงเรียนได้');
    } finally {
      setSavingSchool(false);
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await apiFetch('/api/settings', {
        method: 'PUT',
        body: JSON.stringify({ settings: settingsForm }),
      });
      onToast('success', 'บันทึกการตั้งค่าระบบเรียบร้อยแล้ว');
      onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'ไม่สามารถบันทึกการตั้งค่าได้');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleBackup = async () => {
    try {
      await downloadAuthorizedBlob('/api/system/backup', `SAMS_Backup_${Date.now()}.json`);
      onToast('success', 'สำรองฐานข้อมูลทั้ง 12 ตารางเรียบร้อยแล้ว');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'สำรองข้อมูลไม่สำเร็จ');
    }
  };

  const handleSeedSample = async () => {
    setSeeding(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/system/seed-sample', { method: 'POST' });
      onToast('success', res.message);
      onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'ไม่สามารถนำเข้าข้อมูลตัวอย่างได้');
    } finally {
      setSeeding(false);
    }
  };

  const handleDownloadSql = () => {
    const blob = new Blob([schemaSql], { type: 'text/sql;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sams_schema_12_tables.sql';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Sub-Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white p-1.5">
        {isSuperAdmin && (
          <button
            type="button"
            onClick={() => setTab('general')}
            className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap ${
              tab === 'general' ? 'bg-[#0F2547] text-white' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <SettingsIcon className="h-3.5 w-3.5" />
            ตั้งค่าโรงเรียนและระบบ
          </button>
        )}
        {isSuperAdmin && (
          <button
            type="button"
            onClick={() => setTab('audit')}
            className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap ${
              tab === 'audit' ? 'bg-[#0F2547] text-white' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            ประวัติการใช้งาน (Audit Logs)
          </button>
        )}
        {canViewSql && (
          <button
            type="button"
            onClick={() => setTab('sql')}
            className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap ${
              tab === 'sql' ? 'bg-[#0F2547] text-white' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Database className="h-3.5 w-3.5" />
            โครงสร้างฐานข้อมูล (SQL)
          </button>
        )}
        {(user.role === 'super_admin' || user.role === 'admin') && (
          <button
            type="button"
            onClick={() => setTab('admin_manual')}
            className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap ${
              tab === 'admin_manual' ? 'bg-[#0F2547] text-white' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            คู่มือผู้ดูแลระบบ
          </button>
        )}
        <button
          type="button"
          onClick={() => setTab('user_manual')}
          className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap ${
            tab === 'user_manual' ? 'bg-[#0F2547] text-white' : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <BookOpen className="h-3.5 w-3.5" />
          คู่มือผู้ใช้งาน
        </button>
      </div>

      {/* Tab 1: General Settings & Backup */}
      {tab === 'general' && isSuperAdmin && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleSaveSchool}
            className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7"
          >
            <h2 className="text-base font-bold text-[#0F2547]">ข้อมูลสถานศึกษา</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">รหัสสถานศึกษา *</label>
                <input
                  type="text"
                  required
                  value={schoolForm.school_code}
                  onChange={(e) => setSchoolForm({ ...schoolForm, school_code: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">ชื่อโรงเรียน *</label>
                <input
                  type="text"
                  required
                  value={schoolForm.name}
                  onChange={(e) => setSchoolForm({ ...schoolForm, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">สังกัด / เขตพื้นที่การศึกษา</label>
                <input
                  type="text"
                  value={schoolForm.affiliation}
                  onChange={(e) => setSchoolForm({ ...schoolForm, affiliation: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">อำเภอ / เขต</label>
                <input
                  type="text"
                  value={schoolForm.district}
                  onChange={(e) => setSchoolForm({ ...schoolForm, district: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">จังหวัด</label>
                <input
                  type="text"
                  value={schoolForm.province}
                  onChange={(e) => setSchoolForm({ ...schoolForm, province: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">ผู้อำนวยการสถานศึกษา</label>
                <input
                  type="text"
                  value={schoolForm.director_name}
                  onChange={(e) => setSchoolForm({ ...schoolForm, director_name: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">โทรศัพท์</label>
                <input
                  type="text"
                  value={schoolForm.phone}
                  onChange={(e) => setSchoolForm({ ...schoolForm, phone: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">ที่อยู่</label>
                <textarea
                  rows={2}
                  value={schoolForm.address}
                  onChange={(e) => setSchoolForm({ ...schoolForm, address: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingSchool}
                className="flex items-center gap-1.5 rounded-lg bg-[#0F2547] px-5 py-2 text-xs font-semibold text-white hover:bg-[#173668]"
              >
                <Save className="h-4 w-4 text-[#D4AF37]" />
                {savingSchool ? 'กำลังบันทึก...' : 'บันทึกข้อมูลโรงเรียน'}
              </button>
            </div>
          </form>

          <div className="space-y-6 lg:col-span-5">
            <form
              onSubmit={handleSaveSettings}
              className="space-y-4 rounded-xl border border-slate-200 bg-white p-6"
            >
              <h2 className="text-base font-bold text-[#0F2547]">กำหนดค่ารอบการเสนอขอและความปลอดภัย PDPA</h2>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">ปีเสนอขอปัจจุบัน (พ.ศ.)</label>
                <input
                  type="number"
                  value={settingsForm.active_budget_year_be || '2569'}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, active_budget_year_be: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono-num text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">กำหนดส่งเอกสารประจำปี</label>
                <input
                  type="date"
                  value={settingsForm.submission_deadline || ''}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, submission_deadline: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={settingsForm.annual_cycle_open === '1'}
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      annual_cycle_open: e.target.checked ? '1' : '0',
                    })
                  }
                />
                เปิดรอบการสำรวจและแจ้งเตือนประจำปี
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={settingsForm.pdpa_mask_birth_date === '1'}
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      pdpa_mask_birth_date: e.target.checked ? '1' : '0',
                    })
                  }
                />
                ปกปิดวันเกิดในรายงานและมุมมองผู้บริหาร (PDPA)
              </label>
              <button
                type="submit"
                disabled={savingSettings}
                className="w-full rounded-lg bg-[#0F2547] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173668]"
              >
                {savingSettings ? 'กำลังบันทึก...' : 'บันทึกการตั้งค่าระบบ'}
              </button>
            </form>

            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-6">
              <h3 className="text-sm font-bold text-[#0F2547]">สำรองข้อมูลและชุดข้อมูลทดสอบ</h3>
              <p className="text-xs text-slate-500">
                ดาวน์โหลดข้อมูลทั้ง 12 ตารางเป็นไฟล์ JSON หรือโหลดชุดข้อมูลอ้างอิงเพื่อทดสอบระบบ (เฉพาะเมื่อฐานข้อมูลบุคลากรยังว่างอยู่)
              </p>
              <button
                type="button"
                onClick={handleBackup}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#0F2547] bg-white px-4 py-2 text-xs font-semibold text-[#0F2547] hover:bg-slate-50"
              >
                <Download className="h-4 w-4" />
                สำรองข้อมูลฐานข้อมูล (JSON Backup)
              </button>
              <button
                type="button"
                onClick={handleSeedSample}
                disabled={seeding}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                <Sparkles className="h-4 w-4 text-[#B8860B]" />
                {seeding ? 'กำลังนำเข้า...' : 'นำเข้าชุดข้อมูลตัวอย่างสำหรับการฝึกอบรม'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Audit Logs */}
      {tab === 'audit' && isSuperAdmin && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-bold text-[#0F2547]">บันทึกประวัติการใช้งานและการแก้ไขข้อมูล (Audit Logs)</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">วันเวลา</th>
                  <th className="px-4 py-3 font-semibold">ผู้ใช้งาน (สิทธิ์)</th>
                  <th className="px-4 py-3 font-semibold">การกระทำ / ตาราง</th>
                  <th className="px-4 py-3 font-semibold">รายละเอียด</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono-num text-slate-500">
                      {formatThaiDateTime(l.created_at)}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="font-medium text-slate-900">{l.user_email || '-'}</span>
                      <span className="text-slate-500"> ({l.user_role})</span>
                    </td>
                    <td className="px-4 py-2.5 font-mono-num font-semibold text-[#0F2547]">
                      {l.action} · {l.entity_type}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">{l.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: SQL Schema DDL */}
      {tab === 'sql' && canViewSql && (
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#0F2547]">
                โครงสร้างฐานข้อมูลและคำสั่ง SQL สำหรับสร้างทั้ง 12 ตาราง
              </h2>
              <p className="text-xs text-slate-500">
                สคริปต์ DDL มาตรฐาน PostgreSQL พร้อม Primary Key, Foreign Key และ Index
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadSql}
              className="flex items-center gap-1.5 rounded-lg bg-[#0F2547] px-4 py-2 text-xs font-semibold text-white"
            >
              <Download className="h-4 w-4 text-[#D4AF37]" />
              ดาวน์โหลด schema.sql
            </button>
          </div>
          <pre className="max-h-[520px] overflow-auto rounded-lg border border-slate-200 bg-slate-900 p-4 font-mono-num text-xs leading-relaxed text-slate-100">
            {schemaSql || 'กำลังโหลดสคริปต์ SQL...'}
          </pre>
        </div>
      )}

      {/* Tab 4: Thai Admin Manual */}
      {tab === 'admin_manual' && (
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 text-sm leading-relaxed text-slate-800">
          <h2 className="text-lg font-bold text-[#0F2547]">
            คู่มือผู้ดูแลระบบและเจ้าหน้าที่งานบุคคล (SAMS Admin Manual)
          </h2>
          <div className="space-y-3">
            <div>
              <h3 className="font-bold text-[#0F2547]">1. การตั้งค่าสถานศึกษาและผู้ใช้งาน (Super Admin)</h3>
              <p className="text-slate-600">
                เข้าที่เมนู &ldquo;ตั้งค่าระบบ&rdquo; เพื่อกรอกรหัสสถานศึกษา ชื่อโรงเรียน สังกัด และชื่อผู้อำนวยการ จากนั้นไปที่เมนู
                &ldquo;จัดการผู้ใช้งาน&rdquo; เพื่อสร้างบัญชีให้เจ้าหน้าที่งานบุคคล ผู้บริหาร และบุคลากร พร้อมเชื่อมโยงบัญชีบุคลากรกับรหัสทะเบียนประวัติ
              </p>
            </div>
            <div>
              <h3 className="font-bold text-[#0F2547]">2. การจัดทำทะเบียนบุคลากรและประวัติเครื่องราชฯ</h3>
              <p className="text-slate-600">
                สามารถเพิ่มรายบุคคลหรือนำเข้าไฟล์ Excel (.xlsx) ที่มีคอลัมน์ รหัสบุคลากร, คำนำหน้า, ชื่อ, นามสกุล, ตำแหน่ง, วิทยฐานะ, ประเภทบุคลากร, บัญชีที่ใช้ตรวจสอบ และวันบรรจุ
                จากนั้นบันทึกประวัติเครื่องราชฯ ย้อนหลังพร้อมเลขราชกิจจานุเบกษาในเมนู &ldquo;ประวัติเครื่องราชอิสริยาภรณ์&rdquo;
              </p>
            </div>
            <div>
              <h3 className="font-bold text-[#0F2547]">3. การกำหนดเกณฑ์และตรวจคัดกรองคุณสมบัติ</h3>
              <p className="text-slate-600">
                ในเมนู &ldquo;ตรวจสอบคุณสมบัติ&rdquo; ผู้ดูแลระบบต้องเพิ่มเกณฑ์ตามระเบียบสำนักนายกรัฐมนตรีฯ พ.ศ. 2564 และหนังสือเวียนประจำปีที่ตรวจสอบแล้ว
                โดยระบุปีที่ใช้ แหล่งอ้างอิง และวันที่มีผลก่อนกดประมวลผลคัดกรองเบื้องต้น
              </p>
            </div>
            <div>
              <h3 className="font-bold text-[#0F2547]">4. การอัปโหลดแบบฟอร์มราชการและออกหนังสือ</h3>
              <p className="text-slate-600">
                ก่อนจัดทำหนังสือราชการ เจ้าหน้าที่ต้องอัปโหลดแบบฟอร์มราชการฉบับจริงของหน่วยงานต้นสังกัดในเมนู &ldquo;จัดทำหนังสือราชการ&rdquo; ก่อนเสมอ
                ระบบจึงจะอนุญาตให้นำรายชื่อจากฐานข้อมูลไปสร้างไฟล์ DOCX หรือพิมพ์เป็น PDF
              </p>
            </div>
            <div>
              <h3 className="font-bold text-[#0F2547]">5. ความปลอดภัย การสำรองข้อมูล และ PDPA</h3>
              <p className="text-slate-600">
                ไฟล์เอกสารทั้งหมดถูกจัดเก็บใน Private Storage และเปิดดูผ่าน Signed URL อายุ 5 นาทีเท่านั้น
                ผู้ดูแลระบบสามารถสำรองฐานข้อมูลทั้ง 12 ตารางเป็น JSON และตรวจสอบ Audit Logs ได้ที่เมนูตั้งค่าระบบ
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Tab 5: Thai User Manual */}
      {tab === 'user_manual' && (
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 text-sm leading-relaxed text-slate-800">
          <h2 className="text-lg font-bold text-[#0F2547]">
            คู่มือผู้ใช้งานระบบ (SAMS User Manual — สำหรับบุคลากรและผู้บริหาร)
          </h2>
          <div className="space-y-3">
            <div>
              <h3 className="font-bold text-[#0F2547]">สำหรับบุคลากร (ครูและบุคลากรทางการศึกษา)</h3>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-slate-600">
                <li>ตรวจสอบข้อมูลทะเบียนประวัติและวันบรรจุของตนเองได้ที่เมนู &ldquo;ทะเบียนบุคลากร&rdquo;</li>
                <li>ดูประวัติเครื่องราชอิสริยาภรณ์ที่เคยได้รับพระราชทานแบบ Timeline ได้ที่เมนู &ldquo;ประวัติเครื่องราชอิสริยาภรณ์&rdquo;</li>
                <li>อัปโหลดเอกสารประกอบ (PDF, JPG, PNG, DOCX, XLSX) ได้ที่เมนู &ldquo;จัดการเอกสาร&rdquo; และติดตามผลการตรวจเอกสาร</li>
                <li>ติดตามความคืบหน้า 10 ขั้นตอนของการเสนอขอประจำปีได้ที่เมนู &ldquo;ติดตามสถานะการเสนอขอ&rdquo;</li>
              </ul>
            </div>
            <div>
              <h3 className="font-bold text-[#0F2547]">สำหรับผู้บริหารสถานศึกษา</h3>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-slate-600">
                <li>ดูภาพรวมสถิติและกราฟสรุปประจำปีได้ที่เมนู &ldquo;Dashboard&rdquo; และ &ldquo;รายงานและสถิติ&rdquo;</li>
                <li>ตรวจสอบเอกสารหลักฐานของบุคลากรผ่านระบบ Signed URL ได้ที่เมนู &ldquo;จัดการเอกสาร&rdquo;</li>
                <li>บันทึกผลการพิจารณาและรับรองรายชื่อตามอำนาจหน้าที่ได้ที่เมนู &ldquo;รายชื่อผู้มีสิทธิเสนอขอประจำปี&rdquo;</li>
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
