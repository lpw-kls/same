import { useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, Plus, Search, ShieldCheck, Trash2, X } from 'lucide-react';
import { apiFetch } from '../client/api.ts';
import type { AnnualApplication, AuthUser, Personnel } from '../client/types.ts';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import {
  AWARD_CATALOG,
  ELIGIBILITY_LABELS,
  EXECUTIVE_DECISION_LABELS,
  formatThaiDate,
  WORKFLOW_STEPS,
  type EligibilityStatus,
  type ExecutiveDecision,
} from '../shared/constants.ts';

interface NomineesViewProps {
  user: AuthUser;
  applications: AnnualApplication[];
  personnel: Personnel[];
  yearBe: number;
  onChangeYearBe: (y: number) => void;
  onRefresh: () => void;
  onToast: (type: 'success' | 'error', message: string) => void;
}

export function NomineesView({
  user,
  applications,
  personnel,
  yearBe,
  onChangeYearBe,
  onRefresh,
  onToast,
}: NomineesViewProps) {
  const canEdit = user.role === 'super_admin' || user.role === 'admin';
  const canApprove = user.role === 'executive' || user.role === 'super_admin';

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const [addOpen, setAddOpen] = useState(false);
  const [addForm, setAddForm] = useState({
    personnel_id: personnel[0] ? String(personnel[0].id) : '',
    budget_year_be: String(yearBe),
    target_award_class: 'บ.ม.',
    eligibility_status: 'pending_review' as EligibilityStatus,
    eligibility_reason: '',
  });
  const [savingAdd, setSavingAdd] = useState(false);

  const [decisionTarget, setDecisionTarget] = useState<AnnualApplication | null>(null);
  const [decisionVal, setDecisionVal] = useState<ExecutiveDecision>('approved');
  const [decisionNote, setDecisionNote] = useState('');
  const [savingDecision, setSavingDecision] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<AnnualApplication | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return applications.filter((a) => {
      if (a.budget_year_be !== yearBe) return false;
      if (statusFilter !== 'ALL' && a.eligibility_status !== statusFilter) return false;
      if (!q) return true;
      return (
        `${a.prefix}${a.first_name} ${a.last_name}`.toLowerCase().includes(q) ||
        a.personnel_code.toLowerCase().includes(q) ||
        a.target_award_class.toLowerCase().includes(q)
      );
    });
  }, [applications, yearBe, statusFilter, search]);

  const handleAddNominee = async (e: FormEvent) => {
    e.preventDefault();
    setSavingAdd(true);
    try {
      await apiFetch('/api/applications', {
        method: 'POST',
        body: JSON.stringify({
          personnel_id: Number(addForm.personnel_id),
          budget_year_be: Number(addForm.budget_year_be),
          target_award_class: addForm.target_award_class,
          eligibility_status: addForm.eligibility_status,
          eligibility_reason: addForm.eligibility_reason,
        }),
      });
      onToast('success', 'เพิ่มรายชื่อผู้มีสิทธิเสนอขอประจำปีเรียบร้อยแล้ว');
      setAddOpen(false);
      onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'ไม่สามารถเพิ่มรายชื่อได้');
    } finally {
      setSavingAdd(false);
    }
  };

  const handleStatusChange = async (app: AnnualApplication, newStatus: EligibilityStatus) => {
    try {
      await apiFetch(`/api/applications/${app.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          eligibility_status: newStatus,
          eligibility_reason: app.eligibility_reason,
          target_award_class: app.target_award_class,
          is_awarded: app.is_awarded,
          submission_deadline: app.submission_deadline,
        }),
      });
      onToast('success', 'อัปเดตสถานะคุณสมบัติเรียบร้อยแล้ว');
      onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'อัปเดตสถานะไม่สำเร็จ');
    }
  };

  const handleSaveDecision = async (e: FormEvent) => {
    e.preventDefault();
    if (!decisionTarget) return;
    setSavingDecision(true);
    try {
      await apiFetch(`/api/applications/${decisionTarget.id}/executive-decision`, {
        method: 'POST',
        body: JSON.stringify({
          executive_decision: decisionVal,
          executive_note: decisionNote,
        }),
      });
      onToast('success', 'บันทึกผลการรับรองของผู้บริหารเรียบร้อยแล้ว');
      setDecisionTarget(null);
      onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'ไม่สามารถบันทึกผลพิจารณาได้');
    } finally {
      setSavingDecision(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/applications/${deleteTarget.id}`, { method: 'DELETE' });
      onToast('success', 'ลบรายการเสนอขอเรียบร้อยแล้ว');
      setDeleteTarget(null);
      onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'ไม่สามารถลบรายการได้');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <select
            value={yearBe}
            onChange={(e) => onChangeYearBe(Number(e.target.value))}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono-num text-sm font-medium text-[#0F2547] focus:border-[#0F2547] focus:outline-none"
          >
            {[2566, 2567, 2568, 2569, 2570, 2571].map((y) => (
              <option key={y} value={y}>
                ปี พ.ศ. {y}
              </option>
            ))}
          </select>

          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาชื่อ รหัส หรือชั้นตรา..."
              className="w-full rounded-lg border border-slate-200 py-2 pr-3 pl-9 text-sm focus:border-[#0F2547] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
            {[
              ['ALL', 'ทั้งหมด'],
              ['eligible_prelim', 'เข้าเงื่อนไขเบื้องต้น'],
              ['pending_review', 'รอตรวจสอบ'],
              ['need_more_info', 'ขอข้อมูลเพิ่ม'],
              ['ineligible', 'ไม่เข้าเงื่อนไข'],
            ].map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                onClick={() => setStatusFilter(val)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                  statusFilter === val ? 'bg-white text-[#0F2547] shadow-xs' : 'text-slate-600'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={() => {
              setAddForm({
                personnel_id: personnel[0] ? String(personnel[0].id) : '',
                budget_year_be: String(yearBe),
                target_award_class: 'บ.ม.',
                eligibility_status: 'pending_review',
                eligibility_reason: '',
              });
              setAddOpen(true);
            }}
            disabled={personnel.length === 0}
            className="flex items-center gap-1.5 rounded-lg bg-[#0F2547] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173668] disabled:opacity-50 whitespace-nowrap"
          >
            <Plus className="h-4 w-4 text-[#D4AF37]" />
            เพิ่มรายชื่อเสนอขอ
          </button>
        )}
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">บุคลากร</th>
                <th className="px-4 py-3 font-semibold">ชั้นตราที่ขอ</th>
                <th className="px-4 py-3 font-semibold">ผลตรวจสอบเบื้องต้น</th>
                <th className="px-4 py-3 font-semibold">เอกสาร / ขั้นตอน</th>
                <th className="px-4 py-3 font-semibold">ผลการรับรองผู้บริหาร</th>
                <th className="px-4 py-3 text-right font-semibold">ดำเนินการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-14 text-center text-sm text-slate-500">
                    ไม่พบรายชื่อผู้มีสิทธิเสนอขอประจำปี พ.ศ. {yearBe}
                  </td>
                </tr>
              ) : (
                filtered.map((app) => {
                  const stepObj = WORKFLOW_STEPS.find((w) => w.step === app.workflow_step);
                  return (
                    <tr key={app.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">
                          {app.prefix}
                          {app.first_name} {app.last_name}
                        </div>
                        <div className="text-xs text-slate-500">
                          {app.personnel_code} · {app.position}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono-num text-sm font-bold text-[#0F2547]">
                        {app.target_award_class}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {canEdit ? (
                          <select
                            value={app.eligibility_status}
                            onChange={(e) =>
                              handleStatusChange(app, e.target.value as EligibilityStatus)
                            }
                            className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-800"
                          >
                            {Object.entries(ELIGIBILITY_LABELS).map(([k, v]) => (
                              <option key={k} value={k}>
                                {v}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="font-semibold text-slate-800">
                            {ELIGIBILITY_LABELS[app.eligibility_status]}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <div className="font-mono-num">
                          เอกสารตรวจแล้ว: {app.verified_doc_count}/{app.doc_count}
                        </div>
                        <div>
                          ขั้นตอน {app.workflow_step}/10: {stepObj?.name || ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div
                          className={`font-semibold ${
                            app.executive_decision === 'approved'
                              ? 'text-emerald-700'
                              : app.executive_decision === 'rejected'
                                ? 'text-red-700'
                                : app.executive_decision === 'returned'
                                  ? 'text-amber-700'
                                  : 'text-slate-500'
                          }`}
                        >
                          {EXECUTIVE_DECISION_LABELS[app.executive_decision]}
                        </div>
                        {app.executive_name && (
                          <div className="text-[11px] text-slate-400">
                            โดย {app.executive_name} ·{' '}
                            {app.executive_decided_at ? formatThaiDate(app.executive_decided_at.slice(0, 10)) : ''}
                          </div>
                        )}
                        {app.executive_note && (
                          <div className="mt-0.5 text-[11px] text-slate-600">หมายเหตุ: {app.executive_note}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {canApprove && (
                            <button
                              type="button"
                              onClick={() => {
                                setDecisionTarget(app);
                                setDecisionVal(
                                  app.executive_decision === 'pending' ? 'approved' : app.executive_decision
                                );
                                setDecisionNote(app.executive_note || '');
                              }}
                              className="flex items-center gap-1 rounded-md border border-[#0F2547] bg-white px-2.5 py-1 text-xs font-medium text-[#0F2547] hover:bg-slate-50 whitespace-nowrap"
                            >
                              <ShieldCheck className="h-3.5 w-3.5 text-[#B8860B]" />
                              รับรองผล
                            </button>
                          )}
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(app)}
                              className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"
                              title="ลบรายการ"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Nominee Modal */}
      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-[#0F2547]">เพิ่มรายชื่อผู้มีสิทธิเสนอขอประจำปี</h3>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleAddNominee} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">บุคลากร *</label>
                <select
                  required
                  value={addForm.personnel_id}
                  onChange={(e) => setAddForm({ ...addForm, personnel_id: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  {personnel.map((p) => (
                    <option key={p.id} value={String(p.id)}>
                      {p.personnel_code} · {p.prefix}
                      {p.first_name} {p.last_name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">ปีที่เสนอขอ (พ.ศ.) *</label>
                  <input
                    type="number"
                    required
                    value={addForm.budget_year_be}
                    onChange={(e) => setAddForm({ ...addForm, budget_year_be: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">ชั้นตราที่เสนอขอ *</label>
                  <select
                    value={addForm.target_award_class}
                    onChange={(e) => setAddForm({ ...addForm, target_award_class: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                  >
                    {AWARD_CATALOG.map((a) => (
                      <option key={a.code} value={a.code}>
                        {a.code} — {a.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">สถานะเบื้องต้น</label>
                <select
                  value={addForm.eligibility_status}
                  onChange={(e) =>
                    setAddForm({ ...addForm, eligibility_status: e.target.value as EligibilityStatus })
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  {Object.entries(ELIGIBILITY_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">เหตุผลประกอบ</label>
                <textarea
                  rows={2}
                  value={addForm.eligibility_reason}
                  onChange={(e) => setAddForm({ ...addForm, eligibility_reason: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={savingAdd}
                  className="rounded-lg bg-[#0F2547] px-5 py-2 text-sm font-semibold text-white hover:bg-[#173668]"
                >
                  {savingAdd ? 'กำลังบันทึก...' : 'บันทึกรายชื่อ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Executive Decision Modal */}
      {decisionTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-[#0F2547]">บันทึกผลการรับรองของผู้บริหาร</h3>
              <button
                type="button"
                onClick={() => setDecisionTarget(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveDecision} className="space-y-4">
              <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                <div className="font-semibold text-slate-900">
                  {decisionTarget.prefix}
                  {decisionTarget.first_name} {decisionTarget.last_name}
                </div>
                <div className="mt-0.5">
                  เสนอขอชั้นตรา {decisionTarget.target_award_class} · ปี พ.ศ. {decisionTarget.budget_year_be}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">ผลการพิจารณาตามอำนาจหน้าที่ *</label>
                <select
                  value={decisionVal}
                  onChange={(e) => setDecisionVal(e.target.value as ExecutiveDecision)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  <option value="approved">รับรอง / เห็นชอบเสนอขอ</option>
                  <option value="returned">ส่งกลับแก้ไขข้อมูล</option>
                  <option value="rejected">ไม่เห็นชอบ / ชะลอการเสนอขอ</option>
                  <option value="pending">รอการพิจารณา</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">ความเห็น / หมายเหตุผู้บริหาร</label>
                <textarea
                  rows={3}
                  value={decisionNote}
                  onChange={(e) => setDecisionNote(e.target.value)}
                  placeholder="ระบุความเห็นประกอบการรับรอง..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setDecisionTarget(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={savingDecision}
                  className="flex items-center gap-1.5 rounded-lg bg-[#0F2547] px-5 py-2 text-sm font-semibold text-white hover:bg-[#173668]"
                >
                  <CheckCircle2 className="h-4 w-4 text-[#D4AF37]" />
                  {savingDecision ? 'กำลังบันทึก...' : 'บันทึกผลการรับรอง'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="ยืนยันการลบรายชื่อเสนอขอ"
        description={
          deleteTarget
            ? `ต้องการลบรายการเสนอขอของ ${deleteTarget.prefix}${deleteTarget.first_name} ${deleteTarget.last_name} ใช่หรือไม่?`
            : ''
        }
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
