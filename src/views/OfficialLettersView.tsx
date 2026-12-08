import { useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Download,
  FileText,
  Plus,
  Printer,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { apiFetch, downloadAuthorizedBlob, getAuthToken } from '../client/api.ts';
import type { AnnualApplication, AuthUser, OfficialLetter, School } from '../client/types.ts';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { ELIGIBILITY_LABELS, formatThaiDate } from '../shared/constants.ts';

interface OfficialLettersViewProps {
  user: AuthUser;
  school: School | null;
  templates: OfficialLetter[];
  letters: OfficialLetter[];
  applications: AnnualApplication[];
  yearBe: number;
  onRefresh: () => void;
  onToast: (type: 'success' | 'error', message: string) => void;
}

const LETTER_TYPE_LABELS: Record<string, string> = {
  cover_letter: 'หนังสือนำส่งรายชื่อ',
  nominee_list: 'บัญชีรายชื่อผู้เสนอขอ',
  eligibility_summary: 'แบบสรุปผลการตรวจสอบคุณสมบัติ',
  progress_report: 'รายงานผลการดำเนินงาน',
  doc_checklist: 'แบบตรวจสอบเอกสาร',
  individual_report: 'รายงานรายบุคคล',
};

export function OfficialLettersView({
  user,
  school,
  templates,
  letters,
  applications,
  yearBe,
  onRefresh,
  onToast,
}: OfficialLettersViewProps) {
  const canEdit = user.role === 'super_admin' || user.role === 'admin';

  // Template upload state
  const [tplOpen, setTplOpen] = useState(false);
  const [tplTitle, setTplTitle] = useState('');
  const [tplYear, setTplYear] = useState(String(yearBe));
  const [tplFile, setTplFile] = useState<File | null>(null);
  const [uploadingTpl, setUploadingTpl] = useState(false);
  const tplFileRef = useRef<HTMLInputElement>(null);

  // Create letter state
  const [letterOpen, setLetterOpen] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState(
    templates[0] ? String(templates[0].id) : ''
  );
  const [letterType, setLetterType] = useState('cover_letter');
  const [docNumber, setDocNumber] = useState('ศธ 04000/');
  const [letterDate, setLetterDate] = useState(new Date().toISOString().slice(0, 10));
  const [subject, setSubject] = useState(
    `ขอส่งบัญชีรายชื่อข้าราชการครูและบุคลากรทางการศึกษาเพื่อเสนอขอพระราชทานเครื่องราชอิสริยาภรณ์ ประจำปี พ.ศ. ${yearBe}`
  );
  const [recipient, setRecipient] = useState('ผู้อำนวยการสำนักงานเขตพื้นที่การศึกษา');
  const [bodyIntro, setBodyIntro] = useState('');
  const [savingLetter, setSavingLetter] = useState(false);

  // Print preview modal
  const [printTarget, setPrintTarget] = useState<OfficialLetter | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<OfficialLetter | null>(null);
  const [deleting, setDeleting] = useState(false);

  const handleUploadTemplate = async (e: FormEvent) => {
    e.preventDefault();
    if (!tplFile) {
      onToast('error', 'กรุณาแนบไฟล์แบบฟอร์มราชการฉบับจริง');
      return;
    }
    setUploadingTpl(true);
    try {
      const fd = new FormData();
      fd.append('file', tplFile);
      fd.append('title', tplTitle);
      fd.append('budget_year_be', tplYear);

      const res = await fetch('/api/official-letters/templates', {
        method: 'POST',
        headers: { Authorization: `Bearer ${getAuthToken() || ''}` },
        body: fd,
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || 'อัปโหลดแบบฟอร์มไม่สำเร็จ');
      }
      onToast('success', 'อัปโหลดแบบฟอร์มราชการฉบับจริงเรียบร้อยแล้ว');
      setTplOpen(false);
      setTplTitle('');
      setTplFile(null);
      onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'อัปโหลดแบบฟอร์มไม่สำเร็จ');
    } finally {
      setUploadingTpl(false);
    }
  };

  const handleCreateLetter = async (e: FormEvent) => {
    e.preventDefault();
    const tid = Number(selectedTemplateId || templates[0]?.id);
    if (!tid) {
      onToast('error', 'ต้องอัปโหลดและเลือกแบบฟอร์มราชการฉบับจริงจากหน่วยงานก่อนสร้างเอกสาร');
      return;
    }
    setSavingLetter(true);
    try {
      await apiFetch('/api/official-letters', {
        method: 'POST',
        body: JSON.stringify({
          template_id: tid,
          budget_year_be: yearBe,
          letter_type: letterType,
          doc_number: docNumber,
          letter_date: letterDate,
          subject,
          recipient,
          body_intro: bodyIntro,
        }),
      });
      onToast('success', 'จัดทำหนังสือราชการและบันทึกลงฐานข้อมูลเรียบร้อยแล้ว');
      setLetterOpen(false);
      onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'ไม่สามารถสร้างหนังสือราชการได้');
    } finally {
      setSavingLetter(false);
    }
  };

  const handleDownloadTemplate = async (tpl: OfficialLetter) => {
    try {
      const res = await apiFetch<{ url: string }>(
        `/api/official-letters/${tpl.id}/template-signed-url`,
        { method: 'POST' }
      );
      const link = document.createElement('a');
      link.href = res.url;
      link.download = tpl.template_file_name;
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'ไม่สามารถดาวน์โหลดแบบฟอร์มได้');
    }
  };

  const handleDownloadDocx = async (letter: OfficialLetter) => {
    try {
      await downloadAuthorizedBlob(
        `/api/official-letters/${letter.id}/docx`,
        `หนังสือราชการ_${letter.budget_year_be}_${letter.id}.docx`
      );
      onToast('success', 'ส่งออกไฟล์ DOCX หนังสือราชการเรียบร้อยแล้ว');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'ส่งออก DOCX ไม่สำเร็จ');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/official-letters/${deleteTarget.id}`, { method: 'DELETE' });
      onToast('success', 'ลบรายการเรียบร้อยแล้ว');
      setDeleteTarget(null);
      onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'ไม่สามารถลบรายการได้');
    } finally {
      setDeleting(false);
    }
  };

  const eligibleNominees = applications.filter(
    (a) => a.budget_year_be === (printTarget?.budget_year_be || yearBe) && a.eligibility_status === 'eligible_prelim'
  );

  return (
    <div className="space-y-6">
      {/* Regulation Notice */}
      <div className="no-print rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-sm text-amber-950">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
          <div>
            <p className="font-semibold">ข้อกำหนดการใช้แบบฟอร์มราชการฉบับจริง</p>
            <p className="mt-1 text-xs leading-relaxed text-amber-900">
              ระบบจะสร้างหนังสือราชการและบัญชีรายชื่อโดยอ้างอิงเฉพาะแบบฟอร์มราชการฉบับจริงที่ Admin อัปโหลดและกำหนดไว้เท่านั้น
              (รองรับการส่งออก DOCX และพิมพ์ PDF ตามมาตรฐานหนังสือราชการไทย)
            </p>
          </div>
        </div>
      </div>

      {/* Section 1: Admin Official Agency Templates */}
      <div className="no-print rounded-xl border border-slate-200 bg-white p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#0F2547]">
              แบบฟอร์มราชการฉบับจริงที่กำหนดไว้ ({templates.length} ฉบับ)
            </h2>
            <p className="text-xs text-slate-500">
              อัปโหลดแบบฟอร์มต้นฉบับจากหน่วยงานต้นสังกัด / สำนักเลขาธิการคณะรัฐมนตรี (PDF, DOCX, XLSX)
            </p>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={() => setTplOpen(true)}
              className="flex items-center gap-1.5 rounded-lg border border-[#0F2547] bg-white px-4 py-2 text-xs font-semibold text-[#0F2547] hover:bg-slate-50 whitespace-nowrap"
            >
              <Upload className="h-4 w-4" />
              อัปโหลดแบบฟอร์มราชการต้นฉบับ
            </button>
          )}
        </div>

        {templates.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
            ยังไม่มีแบบฟอร์มราชการฉบับจริง กรุณาอัปโหลดแบบฟอร์มต้นฉบับก่อนดำเนินการจัดทำหนังสือราชการ
          </div>
        ) : (
          <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {templates.map((tpl) => (
              <div key={tpl.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                <div>
                  <div className="font-semibold text-slate-900">{tpl.subject}</div>
                  <div className="text-xs text-slate-500">
                    ไฟล์ต้นฉบับ: {tpl.template_file_name} · ปี พ.ศ. {tpl.budget_year_be}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleDownloadTemplate(tpl)}
                    className="flex items-center gap-1 rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    ดาวน์โหลดต้นฉบับ
                  </button>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(tpl)}
                      className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Section 2: Generated Official Letters */}
      <div className="no-print rounded-xl border border-slate-200 bg-white p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#0F2547]">ทะเบียนหนังสือราชการและบัญชีรายชื่อ</h2>
            <p className="text-xs text-slate-500">
              สร้างจากข้อมูลจริงในฐานข้อมูลและอ้างอิงแบบฟอร์มต้นฉบับที่อัปโหลดไว้
            </p>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={() => {
                if (templates.length === 0) {
                  onToast('error', 'กรุณาอัปโหลดแบบฟอร์มราชการฉบับจริงอย่างน้อย 1 ฉบับก่อน');
                  return;
                }
                setSelectedTemplateId(String(templates[0].id));
                setLetterOpen(true);
              }}
              className="flex items-center gap-1.5 rounded-lg bg-[#0F2547] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173668] whitespace-nowrap"
            >
              <Plus className="h-4 w-4 text-[#D4AF37]" />
              จัดทำหนังสือราชการ
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">เลขที่หนังสือ / วันที่</th>
                <th className="px-4 py-3 font-semibold">ประเภทเอกสาร</th>
                <th className="px-4 py-3 font-semibold">เรื่อง</th>
                <th className="px-4 py-3 font-semibold">อ้างอิงแบบฟอร์มต้นฉบับ</th>
                <th className="px-4 py-3 text-right font-semibold">ส่งออก (DOCX / PDF)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {letters.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-sm text-slate-500">
                    ยังไม่มีหนังสือราชการที่จัดทำไว้
                  </td>
                </tr>
              ) : (
                letters.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-xs">
                      <div className="font-mono-num font-semibold text-[#0F2547]">{l.doc_number || '-'}</div>
                      <div className="text-slate-500">{formatThaiDate(l.letter_date)}</div>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-800">
                      {LETTER_TYPE_LABELS[l.letter_type] || l.letter_type}
                    </td>
                    <td className="max-w-sm px-4 py-3 text-xs text-slate-900">
                      <div className="font-medium">{l.subject}</div>
                      <div className="text-slate-500">เรียน: {l.recipient}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{l.template_file_name}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleDownloadDocx(l)}
                          className="flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-[#0F2547] hover:bg-slate-50 whitespace-nowrap"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          DOCX
                        </button>
                        <button
                          type="button"
                          onClick={() => setPrintTarget(l)}
                          className="flex items-center gap-1 rounded-md bg-[#0F2547] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[#173668] whitespace-nowrap"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          พิมพ์ PDF
                        </button>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(l)}
                            className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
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

      {/* Upload Official Template Modal */}
      {tplOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-[#0F2547]">อัปโหลดแบบฟอร์มราชการฉบับจริง</h3>
              <button type="button" onClick={() => setTplOpen(false)} className="rounded-lg p-1.5 text-slate-400">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleUploadTemplate} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">ชื่อแบบฟอร์มราชการ *</label>
                <input
                  type="text"
                  required
                  value={tplTitle}
                  onChange={(e) => setTplTitle(e.target.value)}
                  placeholder="เช่น แบบ บ.ก. 1 / หนังสือนำส่ง สพฐ. ประจำปี 2569"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">ปี พ.ศ. ที่ใช้ *</label>
                <input
                  type="number"
                  required
                  value={tplYear}
                  onChange={(e) => setTplYear(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">ไฟล์ต้นฉบับ (DOCX / PDF / XLSX) *</label>
                <input
                  ref={tplFileRef}
                  type="file"
                  required
                  accept=".pdf,.docx,.xlsx"
                  onChange={(e) => setTplFile(e.target.files?.[0] || null)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setTplOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={uploadingTpl}
                  className="rounded-lg bg-[#0F2547] px-5 py-2 text-sm font-semibold text-white"
                >
                  {uploadingTpl ? 'กำลังอัปโหลด...' : 'บันทึกแบบฟอร์ม'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Official Letter Modal */}
      {letterOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-[#0F2547]">จัดทำหนังสือราชการ</h3>
              <button type="button" onClick={() => setLetterOpen(false)} className="rounded-lg p-1.5 text-slate-400">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateLetter} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  เลือกแบบฟอร์มราชการฉบับจริงที่อัปโหลดไว้ *
                </label>
                <select
                  required
                  value={selectedTemplateId}
                  onChange={(e) => setSelectedTemplateId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  {templates.map((t) => (
                    <option key={t.id} value={String(t.id)}>
                      {t.subject} ({t.template_file_name})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">ประเภทหนังสือ *</label>
                  <select
                    value={letterType}
                    onChange={(e) => setLetterType(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                  >
                    {Object.entries(LETTER_TYPE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">เลขที่หนังสือ</label>
                  <input
                    type="text"
                    value={docNumber}
                    onChange={(e) => setDocNumber(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">ลงวันที่</label>
                  <input
                    type="date"
                    value={letterDate}
                    onChange={(e) => setLetterDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">เรียน</label>
                  <input
                    type="text"
                    value={recipient}
                    onChange={(e) => setRecipient(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">เรื่อง *</label>
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">ข้อความนำหนังสือ (ไม่บังคับ)</label>
                <textarea
                  rows={3}
                  value={bodyIntro}
                  onChange={(e) => setBodyIntro(e.target.value)}
                  placeholder="ระบบจะดึงรายชื่อผู้ผ่านเกณฑ์เบื้องต้นประจำปีมาแนบให้โดยอัตโนมัติ"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setLetterOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={savingLetter}
                  className="rounded-lg bg-[#0F2547] px-5 py-2 text-sm font-semibold text-white"
                >
                  {savingLetter ? 'กำลังสร้าง...' : 'บันทึกหนังสือราชการ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* A4 Official Thai Print / PDF Preview Modal */}
      {printTarget && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/70 p-4 print:static print:bg-white print:p-0">
          <div className="no-print mx-auto mb-4 flex max-w-3xl items-center justify-between rounded-xl bg-white px-5 py-3 shadow-lg">
            <span className="text-sm font-semibold text-[#0F2547]">
              ตัวอย่างเอกสารสำหรับบันทึกเป็น PDF (A4 หนังสือราชการไทย)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex items-center gap-1.5 rounded-lg bg-[#0F2547] px-4 py-2 text-xs font-semibold text-white"
              >
                <Printer className="h-4 w-4" />
                พิมพ์ / บันทึกเป็น PDF
              </button>
              <button
                type="button"
                onClick={() => setPrintTarget(null)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700"
              >
                ปิด
              </button>
            </div>
          </div>

          <div className="print-sheet font-doc mx-auto max-w-3xl rounded-xl bg-white p-12 text-[15px] leading-relaxed text-black shadow-2xl">
            <div className="mb-4 text-right text-xs text-slate-500">
              อ้างอิงแบบฟอร์มราชการ: {printTarget.template_file_name}
            </div>
            <div className="flex justify-between">
              <div>ที่ {printTarget.doc_number || 'ศธ ............/............'}</div>
              <div className="text-right">
                <div>{school?.name}</div>
                <div className="text-sm">{school?.affiliation}</div>
              </div>
            </div>

            <div className="my-5 text-center">{formatThaiDate(printTarget.letter_date)}</div>

            <div className="space-y-1">
              <div>
                <span className="font-bold">เรื่อง</span>&nbsp;&nbsp;{printTarget.subject}
              </div>
              <div>
                <span className="font-bold">เรียน</span>&nbsp;&nbsp;{printTarget.recipient}
              </div>
            </div>

            <p className="mt-5 indent-10">
              ด้วย {school?.name} ได้ดำเนินการสำรวจรายชื่อ ตรวจสอบคุณสมบัติเบื้องต้น
              และรวบรวมเอกสารหลักฐานประกอบการเสนอขอพระราชทานเครื่องราชอิสริยาภรณ์ ประจำปี พ.ศ.{' '}
              {printTarget.budget_year_be} เสร็จสิ้นเรียบร้อยแล้ว จึงขอส่ง
              {LETTER_TYPE_LABELS[printTarget.letter_type] || 'เอกสาร'} จำนวน {eligibleNominees.length} ราย
              ตามบัญชีรายชื่อแนบท้ายนี้ เพื่อโปรดพิจารณาดำเนินการตามระเบียบต่อไป
            </p>

            <table className="mt-6 w-full border-collapse border border-black text-sm">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-black px-2 py-1.5 text-center">ลำดับ</th>
                  <th className="border border-black px-2 py-1.5 text-left">ชื่อ - สกุล</th>
                  <th className="border border-black px-2 py-1.5 text-left">ตำแหน่ง</th>
                  <th className="border border-black px-2 py-1.5 text-center">ชั้นตราที่ขอ</th>
                  <th className="border border-black px-2 py-1.5 text-left">ผลตรวจ</th>
                </tr>
              </thead>
              <tbody>
                {eligibleNominees.map((n, idx) => (
                  <tr key={n.id}>
                    <td className="border border-black px-2 py-1.5 text-center">{idx + 1}</td>
                    <td className="border border-black px-2 py-1.5">
                      {n.prefix}
                      {n.first_name} {n.last_name}
                    </td>
                    <td className="border border-black px-2 py-1.5">
                      {n.position} {n.academic_standing ? `(${n.academic_standing})` : ''}
                    </td>
                    <td className="border border-black px-2 py-1.5 text-center font-bold">
                      {n.target_award_class}
                    </td>
                    <td className="border border-black px-2 py-1.5">
                      {ELIGIBILITY_LABELS[n.eligibility_status]}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <p className="mt-6 indent-10">จึงเรียนมาเพื่อโปรดพิจารณาดำเนินการต่อไป จักขอบคุณยิ่ง</p>

            <div className="mt-10 ml-auto w-72 text-center">
              <div>ขอแสดงความนับถือ</div>
              <div className="mt-12">({school?.director_name || '...........................................'})</div>
              <div>ผู้อำนวยการ{school?.name}</div>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="ยืนยันการลบรายการ"
        description={deleteTarget ? `ต้องการลบ "${deleteTarget.subject}" ใช่หรือไม่?` : ''}
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
