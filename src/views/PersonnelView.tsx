import { useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Download,
  Eye,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
  ArrowUpDown,
} from 'lucide-react';
import { apiFetch } from '../client/api.ts';
import { exportRowsToExcel, parseExcelPersonnelFile } from '../client/exportUtils.ts';
import type { AuthUser, AwardHistory, ApplicationDocument, AnnualApplication, Personnel } from '../client/types.ts';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import {
  calculateYearsSince,
  DOC_CATEGORY_LABELS,
  DOC_STATUS_LABELS,
  ELIGIBILITY_LABELS,
  formatThaiDate,
  PERSONNEL_TYPES,
  WORK_STATUSES,
} from '../shared/constants.ts';

interface PersonnelViewProps {
  user: AuthUser;
  personnel: Personnel[];
  onRefresh: () => void;
  onToast: (type: 'success' | 'error', message: string) => void;
}

const EMPTY_FORM = {
  personnel_code: '',
  prefix: 'นาย',
  first_name: '',
  last_name: '',
  position: 'ครู',
  academic_standing: '',
  personnel_type: PERSONNEL_TYPES[0],
  eligibility_account: 'บัญชี 11',
  appointment_date: '2020-05-01',
  birth_date: '',
  work_status: WORK_STATUSES[0],
  work_phone: '',
  email: '',
  notes: '',
};

export function PersonnelView({ user, personnel, onRefresh, onToast }: PersonnelViewProps) {
  const canEdit = user.role === 'super_admin' || user.role === 'admin';
  const [search, setSearch] = useState('');
  const [positionFilter, setPositionFilter] = useState('ALL');
  const [sortAsc, setSortAsc] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Personnel | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [detailData, setDetailData] = useState<{
    personnel: Personnel;
    awards: AwardHistory[];
    documents: ApplicationDocument[];
    applications: AnnualApplication[];
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const positions = useMemo(() => {
    const set = new Set(personnel.map((p) => p.position).filter(Boolean));
    return Array.from(set);
  }, [personnel]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = personnel.filter((p) => {
      if (positionFilter !== 'ALL' && p.position !== positionFilter) return false;
      if (!q) return true;
      return (
        p.personnel_code.toLowerCase().includes(q) ||
        `${p.prefix}${p.first_name} ${p.last_name}`.toLowerCase().includes(q) ||
        p.position.toLowerCase().includes(q) ||
        (p.academic_standing || '').toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) =>
      sortAsc
        ? a.personnel_code.localeCompare(b.personnel_code, 'th')
        : b.personnel_code.localeCompare(a.personnel_code, 'th')
    );
  }, [personnel, search, positionFilter, sortAsc]);

  const openAdd = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (p: Personnel) => {
    setEditingId(p.id);
    setForm({
      personnel_code: p.personnel_code,
      prefix: p.prefix,
      first_name: p.first_name,
      last_name: p.last_name,
      position: p.position,
      academic_standing: p.academic_standing || '',
      personnel_type: p.personnel_type,
      eligibility_account: p.eligibility_account || 'บัญชี 11',
      appointment_date: p.appointment_date,
      birth_date: p.birth_date || '',
      work_status: p.work_status,
      work_phone: p.work_phone || '',
      email: p.email || '',
      notes: p.notes || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingId) {
        await apiFetch(`/api/personnel/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        });
        onToast('success', 'แก้ไขทะเบียนประวัติบุคลากรเรียบร้อยแล้ว');
      } else {
        await apiFetch('/api/personnel', {
          method: 'POST',
          body: JSON.stringify(form),
        });
        onToast('success', 'เพิ่มทะเบียนประวัติบุคลากรเรียบร้อยแล้ว');
      }
      setModalOpen(false);
      onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'ไม่สามารถบันทึกข้อมูลได้');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/personnel/${deleteTarget.id}`, { method: 'DELETE' });
      onToast('success', 'ลบข้อมูลบุคลากรเรียบร้อยแล้ว');
      setDeleteTarget(null);
      onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'ไม่สามารถลบข้อมูลได้');
    } finally {
      setDeleting(false);
    }
  };

  const handleOpenDetail = async (id: number) => {
    try {
      const res = await apiFetch<{
        personnel: Personnel;
        awards: AwardHistory[];
        documents: ApplicationDocument[];
        applications: AnnualApplication[];
      }>(`/api/personnel/${id}`);
      setDetailData(res);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'ไม่สามารถโหลดประวัติรายบุคคลได้');
    }
  };

  const handleExportExcel = () => {
    const rows = filtered.map((p) => ({
      'รหัสบุคลากร': p.personnel_code,
      'คำนำหน้า': p.prefix,
      'ชื่อ': p.first_name,
      'นามสกุล': p.last_name,
      'ตำแหน่ง': p.position,
      'วิทยฐานะ': p.academic_standing,
      'ประเภทบุคลากร': p.personnel_type,
      'บัญชีที่ใช้ตรวจสอบ': p.eligibility_account,
      'วันบรรจุ': p.appointment_date,
      'อายุราชการ (ปี)': calculateYearsSince(p.appointment_date),
      'สถานะการปฏิบัติงาน': p.work_status,
      'เบอร์โทรศัพท์งาน': p.work_phone,
      'อีเมล': p.email,
      'ชั้นเครื่องราชฯ ล่าสุด': p.latest_award
        ? `${p.latest_award.award_class} (${p.latest_award.received_year_be})`
        : '-',
    }));
    exportRowsToExcel(rows, 'ทะเบียนบุคลากร', 'SAMS_ทะเบียนบุคลากร.xlsx');
    onToast('success', 'ส่งออกไฟล์ Excel ทะเบียนบุคลากรเรียบร้อยแล้ว');
  };

  const handleImportExcel = async (file: File) => {
    try {
      const parsed = await parseExcelPersonnelFile(file);
      if (parsed.length === 0) {
        onToast('error', 'ไม่พบข้อมูลบุคลากรในไฟล์ Excel กรุณาตรวจสอบหัวตาราง');
        return;
      }
      const res = await apiFetch<{ imported: number }>('/api/personnel/import', {
        method: 'POST',
        body: JSON.stringify({ rows: parsed }),
      });
      onToast('success', `นำเข้าข้อมูลบุคลากรสำเร็จ ${res.imported} รายการ`);
      onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'นำเข้าไฟล์ Excel ไม่สำเร็จ');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาชื่อ รหัส หรือตำแหน่ง..."
              className="w-full rounded-lg border border-slate-200 py-2 pr-3 pl-9 text-sm focus:border-[#0F2547] focus:outline-none"
            />
          </div>

          <select
            value={positionFilter}
            onChange={(e) => setPositionFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-[#0F2547] focus:outline-none"
          >
            <option value="ALL">ทุกตำแหน่ง</option>
            {positions.map((pos) => (
              <option key={pos} value={pos}>
                {pos}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setSortAsc((prev) => !prev)}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <ArrowUpDown className="h-3.5 w-3.5" />
            เรียงตามรหัส ({sortAsc ? 'ก-ฮ' : 'ฮ-ก'})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleImportExcel(f);
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5" />
                นำเข้า Excel
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={filtered.length === 0}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            ส่งออก Excel
          </button>

          {canEdit && (
            <button
              type="button"
              onClick={openAdd}
              className="flex items-center gap-1.5 rounded-lg bg-[#0F2547] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173668] whitespace-nowrap"
            >
              <Plus className="h-4 w-4 text-[#D4AF37]" />
              เพิ่มบุคลากร
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">รหัส</th>
                <th className="px-4 py-3 font-semibold">ชื่อ - สกุล</th>
                <th className="px-4 py-3 font-semibold">ตำแหน่ง / วิทยฐานะ</th>
                <th className="px-4 py-3 font-semibold">ประเภท / บัญชี</th>
                <th className="px-4 py-3 font-semibold">วันบรรจุ (อายุราชการ)</th>
                <th className="px-4 py-3 font-semibold">ชั้นตราสูงสุด</th>
                <th className="px-4 py-3 font-semibold">สถานะ</th>
                <th className="px-4 py-3 text-right font-semibold">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-14 text-center text-sm text-slate-500">
                    ไม่พบข้อมูลบุคลากรที่ตรงตามเงื่อนไข
                  </td>
                </tr>
              ) : (
                filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono-num text-xs font-semibold text-[#0F2547]">
                      {p.personnel_code}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">
                        {p.prefix}
                        {p.first_name} {p.last_name}
                      </div>
                      {p.email && <div className="text-xs text-slate-500">{p.email}</div>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-slate-800">{p.position}</div>
                      {p.academic_standing && (
                        <div className="text-xs text-slate-500">{p.academic_standing}</div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-xs text-slate-800">{p.personnel_type}</div>
                      <div className="text-xs text-slate-500">{p.eligibility_account || '-'}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-mono-num text-xs text-slate-800">
                        {formatThaiDate(p.appointment_date)}
                      </div>
                      <div className="font-mono-num text-xs text-slate-500">
                        {calculateYearsSince(p.appointment_date)} ปี
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono-num text-xs font-semibold text-[#B8860B]">
                      {p.latest_award
                        ? `${p.latest_award.award_class} (${p.latest_award.received_year_be})`
                        : '-'}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">{p.work_status}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => handleOpenDetail(p.id)}
                          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#0F2547]"
                          title="ดูประวัติรายบุคคล"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        {canEdit && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEdit(p)}
                              className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#0F2547]"
                              title="แก้ไขข้อมูล"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(p)}
                              className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"
                              title="ลบข้อมูล"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Personnel Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="mb-5 flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-[#0F2547]">
                {editingId ? 'แก้ไขทะเบียนประวัติบุคลากร' : 'เพิ่มทะเบียนประวัติบุคลากรใหม่'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">รหัสบุคลากร *</label>
                <input
                  type="text"
                  required
                  value={form.personnel_code}
                  onChange={(e) => setForm({ ...form, personnel_code: e.target.value })}
                  placeholder="เช่น T-6001"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2547] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">คำนำหน้า *</label>
                <select
                  value={form.prefix}
                  onChange={(e) => setForm({ ...form, prefix: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#0F2547] focus:outline-none"
                >
                  {['นาย', 'นาง', 'นางสาว', 'ดร.', 'ว่าที่ ร.ต.'].map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">ชื่อ *</label>
                <input
                  type="text"
                  required
                  value={form.first_name}
                  onChange={(e) => setForm({ ...form, first_name: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2547] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">นามสกุล *</label>
                <input
                  type="text"
                  required
                  value={form.last_name}
                  onChange={(e) => setForm({ ...form, last_name: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2547] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">ตำแหน่ง *</label>
                <input
                  type="text"
                  required
                  value={form.position}
                  onChange={(e) => setForm({ ...form, position: e.target.value })}
                  placeholder="เช่น ครู, ผู้อำนวยการสถานศึกษา"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2547] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">วิทยฐานะ</label>
                <input
                  type="text"
                  value={form.academic_standing}
                  onChange={(e) => setForm({ ...form, academic_standing: e.target.value })}
                  placeholder="เช่น ครูชำนาญการพิเศษ"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2547] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">ประเภทบุคลากร *</label>
                <select
                  value={form.personnel_type}
                  onChange={(e) => setForm({ ...form, personnel_type: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#0F2547] focus:outline-none"
                >
                  {PERSONNEL_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">บัญชีที่ใช้ตรวจสอบ</label>
                <input
                  type="text"
                  value={form.eligibility_account}
                  onChange={(e) => setForm({ ...form, eligibility_account: e.target.value })}
                  placeholder="เช่น บัญชี 11, บัญชี 12"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2547] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">วันบรรจุเข้ารับราชการ *</label>
                <input
                  type="date"
                  required
                  value={form.appointment_date}
                  onChange={(e) => setForm({ ...form, appointment_date: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2547] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  วันเกิด (กรอกเฉพาะเมื่อจำเป็น · PDPA)
                </label>
                <input
                  type="date"
                  value={form.birth_date}
                  onChange={(e) => setForm({ ...form, birth_date: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2547] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">สถานะการปฏิบัติงาน</label>
                <select
                  value={form.work_status}
                  onChange={(e) => setForm({ ...form, work_status: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#0F2547] focus:outline-none"
                >
                  {WORK_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">เบอร์โทรศัพท์งาน</label>
                <input
                  type="text"
                  value={form.work_phone}
                  onChange={(e) => setForm({ ...form, work_phone: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2547] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">อีเมล</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2547] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">หมายเหตุ</label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2547] focus:outline-none"
                />
              </div>

              <div className="mt-2 flex items-center justify-end gap-3 sm:col-span-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#0F2547] px-5 py-2 text-sm font-semibold text-white hover:bg-[#173668] disabled:opacity-60"
                >
                  {saving ? 'กำลังบันทึก...' : 'บันทึกข้อมูล'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Individual Profile Detail Drawer */}
      {detailData && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setDetailData(null)} />
          <div className="relative z-10 flex h-full w-full max-w-2xl flex-col overflow-y-auto border-l border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <p className="font-mono-num text-xs font-semibold text-[#B8860B]">
                  รหัสบุคลากร {detailData.personnel.personnel_code}
                </p>
                <h3 className="mt-1 text-xl font-bold text-[#0F2547]">
                  {detailData.personnel.prefix}
                  {detailData.personnel.first_name} {detailData.personnel.last_name}
                </h3>
                <p className="mt-0.5 text-sm text-slate-600">
                  {detailData.personnel.position}
                  {detailData.personnel.academic_standing ? ` (${detailData.personnel.academic_standing})` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailData(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
              <div>
                <span className="text-xs text-slate-500">ประเภทบุคลากร</span>
                <div className="mt-0.5 font-medium text-slate-900">{detailData.personnel.personnel_type}</div>
              </div>
              <div>
                <span className="text-xs text-slate-500">บัญชีที่ใช้ตรวจสอบ</span>
                <div className="mt-0.5 font-medium text-slate-900">{detailData.personnel.eligibility_account}</div>
              </div>
              <div>
                <span className="text-xs text-slate-500">วันบรรจุเข้ารับราชการ</span>
                <div className="mt-0.5 font-mono-num font-medium text-slate-900">
                  {formatThaiDate(detailData.personnel.appointment_date)} (
                  {calculateYearsSince(detailData.personnel.appointment_date)} ปี)
                </div>
              </div>
              <div>
                <span className="text-xs text-slate-500">สถานะการปฏิบัติงาน</span>
                <div className="mt-0.5 font-medium text-slate-900">{detailData.personnel.work_status}</div>
              </div>
            </div>

            <div className="mt-6">
              <h4 className="text-sm font-bold text-[#0F2547]">ประวัติการได้รับพระราชทานเครื่องราชอิสริยาภรณ์</h4>
              {detailData.awards.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">ยังไม่มีประวัติการได้รับพระราชทานเครื่องราชอิสริยาภรณ์</p>
              ) : (
                <div className="mt-3 space-y-3 border-l border-slate-200 pl-4">
                  {detailData.awards.map((a) => (
                    <div key={a.id} className="rounded-lg border border-slate-200 p-3">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#0F2547]">
                          {a.award_name} ({a.award_class})
                        </span>
                        <span className="font-mono-num text-xs font-semibold text-[#B8860B]">
                          พ.ศ. {a.received_year_be}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        ราชกิจจานุเบกษา เล่ม {a.gazette_volume || '-'} ตอน {a.gazette_part || '-'} หน้า{' '}
                        {a.gazette_page || '-'} ลำดับที่ {a.gazette_order || '-'} · ประกาศ{' '}
                        {formatThaiDate(a.gazette_date)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-6">
              <h4 className="text-sm font-bold text-[#0F2547]">ประวัติการเสนอขอประจำปี</h4>
              {detailData.applications.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">ยังไม่มีรายการเสนอขอในระบบ</p>
              ) : (
                <div className="mt-2 space-y-2">
                  {detailData.applications.map((app) => (
                    <div key={app.id} className="rounded-lg border border-slate-200 p-3 text-xs">
                      <div className="flex items-center justify-between font-semibold text-slate-900">
                        <span>
                          ปี พ.ศ. {app.budget_year_be} · ชั้นตรา {app.target_award_class}
                        </span>
                        <span>{ELIGIBILITY_LABELS[app.eligibility_status]}</span>
                      </div>
                      <p className="mt-1 text-slate-600">{app.eligibility_reason}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-6">
              <h4 className="text-sm font-bold text-[#0F2547]">เอกสารประกอบ ({detailData.documents.length})</h4>
              {detailData.documents.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">ยังไม่มีเอกสารอัปโหลด</p>
              ) : (
                <div className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {detailData.documents.map((d) => (
                    <div key={d.id} className="flex items-center justify-between px-3 py-2 text-xs">
                      <div>
                        <div className="font-medium text-slate-900">{d.file_name}</div>
                        <div className="text-slate-500">
                          {DOC_CATEGORY_LABELS[d.doc_category]} · {DOC_STATUS_LABELS[d.doc_status]}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="ยืนยันการลบข้อมูลบุคลากร"
        description={
          deleteTarget
            ? `ต้องการลบทะเบียนประวัติของ ${deleteTarget.prefix}${deleteTarget.first_name} ${deleteTarget.last_name} (${deleteTarget.personnel_code}) และประวัติที่เกี่ยวข้องใช่หรือไม่?`
            : ''
        }
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
