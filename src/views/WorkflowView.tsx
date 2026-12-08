import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Clock, Plus } from 'lucide-react';
import { apiFetch } from '../client/api.ts';
import type { AnnualApplication, AuthUser, WorkflowLog } from '../client/types.ts';
import { formatThaiDate, WORKFLOW_STEPS } from '../shared/constants.ts';

interface WorkflowViewProps {
  user: AuthUser;
  applications: AnnualApplication[];
  yearBe: number;
  onRefresh: () => void;
  onToast: (type: 'success' | 'error', message: string) => void;
}

export function WorkflowView({
  user,
  applications,
  yearBe,
  onRefresh,
  onToast,
}: WorkflowViewProps) {
  const canEdit = user.role === 'super_admin' || user.role === 'admin';
  const yearApps = applications.filter((a) => a.budget_year_be === yearBe);
  const [selectedAppId, setSelectedAppId] = useState<number | null>(yearApps[0]?.id ?? null);
  const [logs, setLogs] = useState<WorkflowLog[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  const [stepNumber, setStepNumber] = useState(1);
  const [actionDate, setActionDate] = useState(new Date().toISOString().slice(0, 10));
  const [responsiblePerson, setResponsiblePerson] = useState(user.full_name);
  const [officialDocNo, setOfficialDocNo] = useState('');
  const [evidenceNote, setEvidenceNote] = useState('');
  const [saving, setSaving] = useState(false);

  const activeApp = yearApps.find((a) => a.id === selectedAppId) || yearApps[0] || null;

  const loadWorkflow = async (appId: number) => {
    setLoadingLogs(true);
    try {
      const res = await apiFetch<{ logs: WorkflowLog[] }>(`/api/applications/${appId}/workflow`);
      setLogs(res.logs);
    } catch {
      setLogs([]);
    } finally {
      setLoadingLogs(false);
    }
  };

  useEffect(() => {
    if (activeApp) {
      setSelectedAppId(activeApp.id);
      setStepNumber(Math.min(10, activeApp.workflow_step + 1));
      loadWorkflow(activeApp.id);
    } else {
      setLogs([]);
    }
  }, [activeApp?.id]);

  const handleRecordStep = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeApp) return;
    setSaving(true);
    try {
      await apiFetch(`/api/applications/${activeApp.id}/workflow`, {
        method: 'POST',
        body: JSON.stringify({
          step_number: stepNumber,
          action_date: actionDate,
          responsible_person: responsiblePerson,
          official_doc_no: officialDocNo,
          evidence_note: evidenceNote,
        }),
      });
      onToast('success', `บันทึกขั้นตอนที่ ${stepNumber} เรียบร้อยแล้ว`);
      setOfficialDocNo('');
      setEvidenceNote('');
      await loadWorkflow(activeApp.id);
      onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'ไม่สามารถบันทึกขั้นตอนได้');
    } finally {
      setSaving(false);
    }
  };

  if (yearApps.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
        ยังไม่มีรายชื่อเสนอขอประจำปี พ.ศ. {yearBe} ที่เข้าสู่กระบวนการติดตามสถานะ
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left List of Nominees */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 lg:col-span-4">
        <h2 className="mb-3 text-sm font-bold text-[#0F2547]">
          รายชื่อติดตามสถานะ (ปี พ.ศ. {yearBe})
        </h2>
        <div className="divide-y divide-slate-100">
          {yearApps.map((app) => (
            <button
              key={app.id}
              type="button"
              onClick={() => setSelectedAppId(app.id)}
              className={`w-full rounded-lg px-3 py-3 text-left transition-colors ${
                activeApp?.id === app.id ? 'bg-[#0F2547] text-white' : 'hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-semibold">
                  {app.prefix}
                  {app.first_name} {app.last_name}
                </span>
                <span
                  className={`font-mono-num text-xs font-bold ${
                    activeApp?.id === app.id ? 'text-[#D4AF37]' : 'text-[#0F2547]'
                  }`}
                >
                  {app.target_award_class}
                </span>
              </div>
              <div
                className={`mt-1 text-xs ${
                  activeApp?.id === app.id ? 'text-slate-300' : 'text-slate-500'
                }`}
              >
                ขั้นตอน {app.workflow_step}/10 ·{' '}
                {WORKFLOW_STEPS.find((w) => w.step === app.workflow_step)?.name}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Right 10-Step Workflow Detail */}
      <div className="space-y-6 lg:col-span-8">
        {activeApp && (
          <>
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <h3 className="text-lg font-bold text-[#0F2547]">
                    {activeApp.prefix}
                    {activeApp.first_name} {activeApp.last_name} — ชั้นตรา {activeApp.target_award_class}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {activeApp.position} · รหัส {activeApp.personnel_code} · ปี พ.ศ. {activeApp.budget_year_be}
                  </p>
                </div>
                <span className="font-mono-num text-sm font-bold text-[#B8860B]">
                  ขั้นตอนปัจจุบัน: {activeApp.workflow_step} / 10
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {WORKFLOW_STEPS.map((ws) => {
                  const completed = activeApp.workflow_step >= ws.step;
                  const current = activeApp.workflow_step === ws.step;
                  return (
                    <div
                      key={ws.step}
                      className={`flex items-start gap-3 rounded-lg border p-3 ${
                        current
                          ? 'border-[#0F2547] bg-slate-50'
                          : completed
                            ? 'border-emerald-200 bg-emerald-50/40'
                            : 'border-slate-200 bg-white opacity-75'
                      }`}
                    >
                      <div className="mt-0.5">
                        {completed ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                        ) : (
                          <Clock className="h-4 w-4 text-slate-400" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900">
                          {ws.step}. {ws.name}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500">{ws.description}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {canEdit && (
              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <h4 className="mb-4 text-sm font-bold text-[#0F2547]">บันทึกความคืบหน้าและเลขที่หนังสือ</h4>
                <form onSubmit={handleRecordStep} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">ขั้นตอนที่ดำเนินการ *</label>
                    <select
                      value={stepNumber}
                      onChange={(e) => setStepNumber(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                    >
                      {WORKFLOW_STEPS.map((ws) => (
                        <option key={ws.step} value={ws.step}>
                          {ws.step}. {ws.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">วันที่ดำเนินการ *</label>
                    <input
                      type="date"
                      required
                      value={actionDate}
                      onChange={(e) => setActionDate(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">ผู้รับผิดชอบ *</label>
                    <input
                      type="text"
                      required
                      value={responsiblePerson}
                      onChange={(e) => setResponsiblePerson(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">เลขที่หนังสือราชการ</label>
                    <input
                      type="text"
                      value={officialDocNo}
                      onChange={(e) => setOfficialDocNo(e.target.value)}
                      placeholder="เช่น ศธ 04231/128"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-slate-700">บันทึกหลักฐาน / หมายเหตุ</label>
                    <input
                      type="text"
                      value={evidenceNote}
                      onChange={(e) => setEvidenceNote(e.target.value)}
                      placeholder="รายละเอียดการส่งเรื่องหรือผลการตรวจสอบ"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>

                  <div className="flex justify-end sm:col-span-2">
                    <button
                      type="submit"
                      disabled={saving}
                      className="flex items-center gap-1.5 rounded-lg bg-[#0F2547] px-5 py-2 text-xs font-semibold text-white hover:bg-[#173668]"
                    >
                      <Plus className="h-4 w-4 text-[#D4AF37]" />
                      {saving ? 'กำลังบันทึก...' : 'บันทึกความคืบหน้า'}
                    </button>
                  </div>
                </form>
              </div>
            )}

            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h4 className="mb-4 text-sm font-bold text-[#0F2547]">ประวัติการบันทึกขั้นตอน (Workflow Logs)</h4>
              {loadingLogs ? (
                <p className="text-xs text-slate-500">กำลังโหลดข้อมูล...</p>
              ) : logs.length === 0 ? (
                <p className="text-xs text-slate-500">ยังไม่มีบันทึกขั้นตอนเพิ่มเติม</p>
              ) : (
                <div className="space-y-3">
                  {logs.map((log) => (
                    <div key={log.id} className="rounded-lg border border-slate-200 bg-slate-50/50 p-3.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-[#0F2547]">
                          ขั้นตอนที่ {log.step_number}: {log.step_name}
                        </span>
                        <span className="font-mono-num text-slate-500">{formatThaiDate(log.action_date)}</span>
                      </div>
                      <div className="mt-1 text-slate-700">
                        ผู้รับผิดชอบ: {log.responsible_person}
                        {log.official_doc_no ? ` · เลขที่หนังสือ: ${log.official_doc_no}` : ''}
                      </div>
                      {log.evidence_note && (
                        <div className="mt-1 text-slate-600">หลักฐาน/หมายเหตุ: {log.evidence_note}</div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
