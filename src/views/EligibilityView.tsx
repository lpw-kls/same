import { useState, type FormEvent } from 'react';
import { AlertTriangle, CheckSquare, Pencil, Play, Plus, Trash2, X } from 'lucide-react';
import { apiFetch } from '../client/api.ts';
import type { AnnualApplication, AwardCriteria, Personnel } from '../client/types.ts';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import {
  AWARD_CATALOG,
  ELIGIBILITY_LABELS,
  formatThaiDate,
  OFFICIAL_DISCLAIMER_TH,
  PERSONNEL_TYPES,
} from '../shared/constants.ts';

interface EligibilityViewProps {
  criteria: AwardCriteria[];
  personnel: Personnel[];
  applications: AnnualApplication[];
  yearBe: number;
  onRefresh: () => void;
  onToast: (type: 'success' | 'error', message: string) => void;
}

const EMPTY_CRITERIA = {
  criteria_code: '',
  title: '',
  effective_year_be: '2569',
  reference_source: 'ระเบียบสำนักนายกรัฐมนตรีว่าด้วยการขอพระราชทานเครื่องราชอิสริยาภรณ์ฯ พ.ศ. 2564',
  effective_date: '2021-12-01',
  personnel_type: PERSONNEL_TYPES[0],
  account_name: 'บัญชี 11',
  position_level: '',
  target_award_class: 'บ.ม.',
  required_previous_class: 'NONE',
  min_service_years: '5',
  min_years_since_last_award: '0',
  circular_conditions: '',
  is_active: true,
};

export function EligibilityView({
  criteria,
  personnel,
  applications,
  yearBe,
  onRefresh,
  onToast,
}: EligibilityViewProps) {
  const [selectedCriteriaId, setSelectedCriteriaId] = useState<string>(
    criteria[0] ? String(criteria[0].id) : ''
  );
  const [evalYearBe, setEvalYearBe] = useState<number>(yearBe);
  const [evaluating, setEvaluating] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(EMPTY_CRITERIA);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<AwardCriteria | null>(null);
  const [deleting, setDeleting] = useState(false);

  const openAdd = () => {
    setEditingId(null);
    setForm({ ...EMPTY_CRITERIA, effective_year_be: String(yearBe) });
    setModalOpen(true);
  };

  const openEdit = (c: AwardCriteria) => {
    setEditingId(c.id);
    setForm({
      criteria_code: c.criteria_code,
      title: c.title,
      effective_year_be: String(c.effective_year_be),
      reference_source: c.reference_source,
      effective_date: c.effective_date,
      personnel_type: c.personnel_type,
      account_name: c.account_name,
      position_level: c.position_level || '',
      target_award_class: c.target_award_class,
      required_previous_class: c.required_previous_class || 'NONE',
      min_service_years: String(c.min_service_years),
      min_years_since_last_award: String(c.min_years_since_last_award),
      circular_conditions: c.circular_conditions || '',
      is_active: c.is_active === 1,
    });
    setModalOpen(true);
  };

  const handleSaveCriteria = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        effective_year_be: Number(form.effective_year_be),
        min_service_years: Number(form.min_service_years),
        min_years_since_last_award: Number(form.min_years_since_last_award),
      };
      if (editingId) {
        await apiFetch(`/api/criteria/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        onToast('success', 'แก้ไขเกณฑ์การตรวจสอบคุณสมบัติเรียบร้อยแล้ว');
      } else {
        await apiFetch('/api/criteria', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        onToast('success', 'บันทึกเกณฑ์การตรวจสอบคุณสมบัติจากเอกสารราชการเรียบร้อยแล้ว');
      }
      setModalOpen(false);
      onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'ไม่สามารถบันทึกเกณฑ์ได้');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCriteria = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/criteria/${deleteTarget.id}`, { method: 'DELETE' });
      onToast('success', 'ลบเกณฑ์การตรวจสอบเรียบร้อยแล้ว');
      setDeleteTarget(null);
      onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'ไม่สามารถลบเกณฑ์ได้');
    } finally {
      setDeleting(false);
    }
  };

  const handleEvaluateAll = async () => {
    const cid = Number(selectedCriteriaId || criteria[0]?.id);
    if (!cid) {
      onToast('error', 'กรุณาเพิ่มและเลือกเกณฑ์การตรวจสอบที่อ้างอิงจากเอกสารราชการก่อน');
      return;
    }
    setEvaluating(true);
    try {
      const res = await apiFetch<{ evaluated: number }>('/api/eligibility/evaluate', {
        method: 'POST',
        body: JSON.stringify({
          criteria_id: cid,
          budget_year_be: evalYearBe,
        }),
      });
      onToast('success', `ประมวลผลคัดกรองเบื้องต้นเสร็จสิ้น ${res.evaluated} ราย`);
      onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'ประมวลผลตรวจสอบคุณสมบัติไม่สำเร็จ');
    } finally {
      setEvaluating(false);
    }
  };

  const yearApps = applications.filter((a) => a.budget_year_be === evalYearBe);

  return (
    <div className="space-y-6">
      {/* Mandatory Official Disclaimer */}
      <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-sm text-amber-950">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
          <div>
            <p className="font-semibold">ข้อกำหนดสำคัญตามระเบียบสำนักนายกรัฐมนตรีฯ พ.ศ. 2564</p>
            <p className="mt-1 text-xs leading-relaxed text-amber-900">{OFFICIAL_DISCLAIMER_TH}</p>
          </div>
        </div>
      </div>

      {/* Criteria Management Section */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#0F2547]">
              เกณฑ์การตรวจสอบคุณสมบัติตามเอกสารราชการที่ตรวจสอบแล้ว
            </h2>
            <p className="text-xs text-slate-500">
              ผู้ดูแลระบบเป็นผู้กำหนดเกณฑ์โดยระบุปีที่ใช้ แหล่งอ้างอิง และวันที่มีผลตามหนังสือเวียน
            </p>
          </div>
          <button
            type="button"
            onClick={openAdd}
            className="flex items-center gap-1.5 rounded-lg bg-[#0F2547] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173668] whitespace-nowrap"
          >
            <Plus className="h-4 w-4 text-[#D4AF37]" />
            เพิ่มเกณฑ์อ้างอิงราชการ
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
              <tr>
                <th className="px-3 py-2.5 font-semibold">รหัส / ชื่อเกณฑ์</th>
                <th className="px-3 py-2.5 font-semibold">แหล่งอ้างอิง / วันที่มีผล</th>
                <th className="px-3 py-2.5 font-semibold">ประเภท / บัญชี</th>
                <th className="px-3 py-2.5 font-semibold">ชั้นตราที่ขอ / เดิม</th>
                <th className="px-3 py-2.5 font-semibold">อายุราชการ / ระยะห่าง</th>
                <th className="px-3 py-2.5 text-right font-semibold">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {criteria.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-3 py-10 text-center text-sm text-slate-500">
                    ยังไม่มีเกณฑ์ที่กำหนดไว้ กรุณาเพิ่มเกณฑ์จากระเบียบสำนักนายกรัฐมนตรีฯ พ.ศ. 2564 และหนังสือเวียนประจำปี
                  </td>
                </tr>
              ) : (
                criteria.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="px-3 py-3">
                      <div className="font-mono-num text-xs font-semibold text-[#B8860B]">
                        {c.criteria_code} · ปี {c.effective_year_be}
                      </div>
                      <div className="font-medium text-slate-900">{c.title}</div>
                    </td>
                    <td className="px-3 py-3 text-xs text-slate-700">
                      <div>{c.reference_source}</div>
                      <div className="text-slate-500">มีผล: {formatThaiDate(c.effective_date)}</div>
                    </td>
                    <td className="px-3 py-3 text-xs">
                      <div className="text-slate-800">{c.personnel_type}</div>
                      <div className="text-slate-500">{c.account_name}</div>
                    </td>
                    <td className="px-3 py-3 font-mono-num text-xs">
                      <span className="font-semibold text-[#0F2547]">{c.target_award_class}</span>
                      <span className="text-slate-500"> (เดิม: {c.required_previous_class})</span>
                    </td>
                    <td className="px-3 py-3 font-mono-num text-xs text-slate-700">
                      ราชการ ≥ {c.min_service_years} ปี · ห่าง ≥ {c.min_years_since_last_award} ปี
                    </td>
                    <td className="px-3 py-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(c)}
                          className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#0F2547]"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(c)}
                          className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Run Eligibility Check Runner */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h3 className="text-base font-bold text-[#0F2547]">ประมวลผลคัดกรองคุณสมบัติเบื้องต้น</h3>
        <p className="mt-1 text-xs text-slate-500">
          ระบบจะเปรียบเทียบวันบรรจุ ประเภทบุคลากร บัญชีท้ายระเบียบ ประวัติเครื่องราชฯ ล่าสุด และระยะเวลาตามเกณฑ์ที่เลือก
          พร้อมบันทึกผู้ตรวจสอบและเหตุผลประกอบ
        </p>

        <div className="mt-4 flex flex-wrap items-end gap-4">
          <div className="min-w-[260px] flex-1">
            <label className="mb-1 block text-xs font-medium text-slate-700">เลือกเกณฑ์ราชการที่ใช้คัดกรอง</label>
            <select
              value={selectedCriteriaId || (criteria[0] ? String(criteria[0].id) : '')}
              onChange={(e) => setSelectedCriteriaId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#0F2547] focus:outline-none"
            >
              {criteria.filter((c) => c.is_active === 1).map((c) => (
                <option key={c.id} value={String(c.id)}>
                  [{c.criteria_code}] {c.title} — ชั้น {c.target_award_class} ({c.account_name})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">ปีที่เสนอขอ (พ.ศ.)</label>
            <input
              type="number"
              value={evalYearBe}
              onChange={(e) => setEvalYearBe(Number(e.target.value))}
              className="w-32 rounded-lg border border-slate-200 px-3 py-2 font-mono-num text-sm focus:border-[#0F2547] focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={handleEvaluateAll}
            disabled={evaluating || criteria.length === 0 || personnel.length === 0}
            className="flex items-center gap-2 rounded-lg bg-[#0F2547] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#173668] disabled:opacity-50 whitespace-nowrap"
          >
            <Play className="h-4 w-4 text-[#D4AF37]" />
            {evaluating ? 'กำลังตรวจสอบ...' : `คัดกรองบุคลากรที่ปฏิบัติราชการ (${personnel.length} ราย)`}
          </button>
        </div>

        {/* Evaluation Results Table */}
        <div className="mt-6 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
              <tr>
                <th className="px-3 py-2.5 font-semibold">บุคลากร</th>
                <th className="px-3 py-2.5 font-semibold">ชั้นตราที่ตรวจ</th>
                <th className="px-3 py-2.5 font-semibold">ผลการคัดกรองเบื้องต้น</th>
                <th className="px-3 py-2.5 font-semibold">เหตุผลและแหล่งอ้างอิง</th>
                <th className="px-3 py-2.5 font-semibold">ผู้ตรวจ / วันที่ตรวจ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {yearApps.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-10 text-center text-sm text-slate-500">
                    ยังไม่มีผลการตรวจสอบสำหรับปี พ.ศ. {evalYearBe}
                  </td>
                </tr>
              ) : (
                yearApps.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td className="px-3 py-3">
                      <div className="font-medium text-slate-900">
                        {a.prefix}
                        {a.first_name} {a.last_name}
                      </div>
                      <div className="text-xs text-slate-500">{a.position}</div>
                    </td>
                    <td className="px-3 py-3 font-mono-num font-semibold text-[#0F2547]">
                      {a.target_award_class}
                    </td>
                    <td className="px-3 py-3 text-xs font-semibold">
                      <span
                        className={
                          a.eligibility_status === 'eligible_prelim'
                            ? 'text-emerald-700'
                            : a.eligibility_status === 'ineligible'
                              ? 'text-red-700'
                              : 'text-amber-700'
                        }
                      >
                        <CheckSquare className="mr-1 inline h-3.5 w-3.5" />
                        {ELIGIBILITY_LABELS[a.eligibility_status]}
                      </span>
                    </td>
                    <td className="max-w-md px-3 py-3 text-xs leading-relaxed text-slate-700">
                      {a.eligibility_reason}
                    </td>
                    <td className="px-3 py-3 text-xs text-slate-600">
                      <div>{a.checker_name || '-'}</div>
                      <div className="font-mono-num text-slate-400">
                        {a.checked_at ? formatThaiDate(a.checked_at.slice(0, 10)) : '-'}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Criteria Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-[#0F2547]">
                {editingId ? 'แก้ไขเกณฑ์การตรวจสอบคุณสมบัติ' : 'เพิ่มเกณฑ์ตามเอกสารราชการ'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCriteria} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">รหัสเกณฑ์ *</label>
                <input
                  type="text"
                  required
                  value={form.criteria_code}
                  onChange={(e) => setForm({ ...form, criteria_code: e.target.value })}
                  placeholder="เช่น CR-2564-11-BM"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2547] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">ปีที่ใช้ (พ.ศ.) *</label>
                <input
                  type="number"
                  required
                  value={form.effective_year_be}
                  onChange={(e) => setForm({ ...form, effective_year_be: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2547] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">ชื่อเกณฑ์ *</label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="เช่น ขอพระราชทานชั้น บ.ม. (ข้าราชการครู บรรจุใหม่)"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2547] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  แหล่งอ้างอิงเอกสารราชการ / หนังสือเวียน *
                </label>
                <input
                  type="text"
                  required
                  value={form.reference_source}
                  onChange={(e) => setForm({ ...form, reference_source: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2547] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">วันที่มีผลบังคับใช้ *</label>
                <input
                  type="date"
                  required
                  value={form.effective_date}
                  onChange={(e) => setForm({ ...form, effective_date: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2547] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">บัญชีท้ายระเบียบ *</label>
                <input
                  type="text"
                  required
                  value={form.account_name}
                  onChange={(e) => setForm({ ...form, account_name: e.target.value })}
                  placeholder="เช่น บัญชี 11"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2547] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">ประเภทบุคลากร</label>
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
                <label className="mb-1 block text-xs font-medium text-slate-700">ตำแหน่ง / ระดับ</label>
                <input
                  type="text"
                  value={form.position_level}
                  onChange={(e) => setForm({ ...form, position_level: e.target.value })}
                  placeholder="เช่น ครูชำนาญการ"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2547] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">ชั้นตราที่เสนอขอ *</label>
                <select
                  value={form.target_award_class}
                  onChange={(e) => setForm({ ...form, target_award_class: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#0F2547] focus:outline-none"
                >
                  {AWARD_CATALOG.map((a) => (
                    <option key={a.code} value={a.code}>
                      {a.code} — {a.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">ชั้นตราเดิมที่ต้องมี</label>
                <select
                  value={form.required_previous_class}
                  onChange={(e) => setForm({ ...form, required_previous_class: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#0F2547] focus:outline-none"
                >
                  <option value="NONE">NONE (เริ่มต้นขอครั้งแรก)</option>
                  {AWARD_CATALOG.map((a) => (
                    <option key={a.code} value={a.code}>
                      {a.code} — {a.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">อายุราชการขั้นต่ำ (ปี)</label>
                <input
                  type="number"
                  min={0}
                  value={form.min_service_years}
                  onChange={(e) => setForm({ ...form, min_service_years: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2547] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">ระยะห่างจากชั้นตราเดิม (ปี)</label>
                <input
                  type="number"
                  min={0}
                  value={form.min_years_since_last_award}
                  onChange={(e) => setForm({ ...form, min_years_since_last_award: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2547] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">เงื่อนไขเพิ่มเติมตามหนังสือเวียนประจำปี</label>
                <textarea
                  rows={2}
                  value={form.circular_conditions}
                  onChange={(e) => setForm({ ...form, circular_conditions: e.target.value })}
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
                  {saving ? 'กำลังบันทึก...' : 'บันทึกเกณฑ์'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="ยืนยันการลบเกณฑ์คุณสมบัติ"
        description={deleteTarget ? `ต้องการลบเกณฑ์ "${deleteTarget.title}" ใช่หรือไม่?` : ''}
        loading={deleting}
        onConfirm={handleDeleteCriteria}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
