import { useMemo, useRef, useState, type FormEvent } from 'react';
import { Download, Eye, FileText, Search, Trash2, Upload, X } from 'lucide-react';
import { apiFetch, getAuthToken } from '../client/api.ts';
import type { ApplicationDocument, AuthUser, Personnel } from '../client/types.ts';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import {
  DOC_CATEGORY_LABELS,
  DOC_STATUS_LABELS,
  formatThaiDateTime,
  type DocCategory,
  type DocStatus,
} from '../shared/constants.ts';

interface DocumentsViewProps {
  user: AuthUser;
  documents: ApplicationDocument[];
  personnel: Personnel[];
  onRefresh: () => void;
  onToast: (type: 'success' | 'error', message: string) => void;
}

export function DocumentsView({
  user,
  documents,
  personnel,
  onRefresh,
  onToast,
}: DocumentsViewProps) {
  const canVerify = user.role === 'super_admin' || user.role === 'admin' || user.role === 'executive';
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [uploadOpen, setUploadOpen] = useState(false);
  const [targetPersonnelId, setTargetPersonnelId] = useState(
    user.personnel_id ? String(user.personnel_id) : personnel[0] ? String(personnel[0].id) : ''
  );
  const [docCategory, setDocCategory] = useState<DocCategory>('personnel_profile');
  const [notes, setNotes] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const [previewDoc, setPreviewDoc] = useState<{ doc: ApplicationDocument; signedUrl: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ApplicationDocument | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents.filter((d) => {
      if (categoryFilter !== 'ALL' && d.doc_category !== categoryFilter) return false;
      if (statusFilter !== 'ALL' && d.doc_status !== statusFilter) return false;
      if (!q) return true;
      const personName = `${d.prefix || ''}${d.first_name || ''} ${d.last_name || ''}`.toLowerCase();
      return d.file_name.toLowerCase().includes(q) || personName.includes(q);
    });
  }, [documents, search, categoryFilter, statusFilter]);

  const handleUpload = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      onToast('error', 'กรุณาเลือกไฟล์เอกสาร (PDF, JPG, PNG, DOCX, XLSX)');
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', selectedFile);
      fd.append('personnel_id', targetPersonnelId || String(user.personnel_id || ''));
      fd.append('doc_category', docCategory);
      fd.append('notes', notes);

      const res = await fetch('/api/documents/upload', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${getAuthToken() || ''}`,
        },
        body: fd,
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || 'อัปโหลดเอกสารไม่สำเร็จ');
      }

      onToast('success', 'อัปโหลดเอกสารเข้าพื้นที่จัดเก็บปลอดภัยเรียบร้อยแล้ว');
      setUploadOpen(false);
      setSelectedFile(null);
      setNotes('');
      onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'อัปโหลดเอกสารไม่สำเร็จ');
    } finally {
      setUploading(false);
    }
  };

  const handleUpdateStatus = async (docId: number, status: DocStatus) => {
    try {
      await apiFetch(`/api/documents/${docId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ doc_status: status }),
      });
      onToast('success', 'อัปเดตสถานะเอกสารเรียบร้อยแล้ว');
      onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'ไม่สามารถอัปเดตสถานะเอกสารได้');
    }
  };

  const openSignedFile = async (doc: ApplicationDocument, inline: boolean) => {
    try {
      const res = await apiFetch<{ url: string }>(`/api/documents/${doc.id}/signed-url`, {
        method: 'POST',
      });
      if (inline && (doc.mime_type === 'application/pdf' || doc.mime_type.startsWith('image/'))) {
        setPreviewDoc({ doc, signedUrl: `${res.url}&inline=1` });
      } else {
        const link = document.createElement('a');
        link.href = res.url;
        link.download = doc.file_name;
        document.body.appendChild(link);
        link.click();
        link.remove();
      }
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'ไม่สามารถสร้างลิงก์ดาวน์โหลดปลอดภัยได้');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/documents/${deleteTarget.id}`, { method: 'DELETE' });
      onToast('success', 'ลบเอกสารเรียบร้อยแล้ว');
      setDeleteTarget(null);
      onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'ไม่สามารถลบเอกสารได้');
    } finally {
      setDeleting(false);
    }
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาชื่อไฟล์ หรือชื่อบุคลากร..."
              className="w-full rounded-lg border border-slate-200 py-2 pr-3 pl-9 text-sm focus:border-[#0F2547] focus:outline-none"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700"
          >
            <option value="ALL">ทุกประเภทเอกสาร</option>
            {Object.entries(DOC_CATEGORY_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700"
          >
            <option value="ALL">ทุกสถานะ</option>
            {Object.entries(DOC_STATUS_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>

        {(user.role !== 'executive' && (personnel.length > 0 || Boolean(user.personnel_id))) && (
          <button
            type="button"
            onClick={() => {
              setTargetPersonnelId(
                user.personnel_id ? String(user.personnel_id) : personnel[0] ? String(personnel[0].id) : ''
              );
              setUploadOpen(true);
            }}
            className="flex items-center gap-1.5 rounded-lg bg-[#0F2547] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173668] whitespace-nowrap"
          >
            <Upload className="h-4 w-4 text-[#D4AF37]" />
            อัปโหลดเอกสารประกอบ
          </button>
        )}
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">ชื่อไฟล์เอกสาร</th>
                <th className="px-4 py-3 font-semibold">เจ้าของเอกสาร</th>
                <th className="px-4 py-3 font-semibold">ประเภทเอกสาร</th>
                <th className="px-4 py-3 font-semibold">สถานะ</th>
                <th className="px-4 py-3 font-semibold">วันที่อัปโหลด</th>
                <th className="px-4 py-3 text-right font-semibold">จัดการ (Signed URL)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-14 text-center text-sm text-slate-500">
                    ยังไม่มีไฟล์เอกสารในคลังจัดเก็บปลอดภัย
                  </td>
                </tr>
              ) : (
                filtered.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2 font-medium text-slate-900">
                        <FileText className="h-4 w-4 shrink-0 text-[#0F2547]" />
                        <span className="max-w-xs truncate">{d.file_name}</span>
                      </div>
                      <div className="font-mono-num text-xs text-slate-400">
                        {formatSize(d.file_size)}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="font-medium text-slate-900">
                        {d.prefix}
                        {d.first_name} {d.last_name}
                      </div>
                      <div className="font-mono-num text-slate-500">{d.personnel_code}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      {DOC_CATEGORY_LABELS[d.doc_category]}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {canVerify ? (
                        <select
                          value={d.doc_status}
                          onChange={(e) => handleUpdateStatus(d.id, e.target.value as DocStatus)}
                          className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-800"
                        >
                          {Object.entries(DOC_STATUS_LABELS).map(([k, v]) => (
                            <option key={k} value={k}>
                              {v}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span
                          className={`font-semibold ${
                            d.doc_status === 'verified'
                              ? 'text-emerald-700'
                              : d.doc_status === 'needs_revision'
                                ? 'text-red-700'
                                : 'text-amber-700'
                          }`}
                        >
                          {DOC_STATUS_LABELS[d.doc_status]}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono-num text-xs text-slate-500">
                      {formatThaiDateTime(d.created_at)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        {(d.mime_type === 'application/pdf' || d.mime_type.startsWith('image/')) && (
                          <button
                            type="button"
                            onClick={() => openSignedFile(d, true)}
                            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#0F2547]"
                            title="ดูตัวอย่างผ่าน Signed URL"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openSignedFile(d, false)}
                          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#0F2547]"
                          title="ดาวน์โหลดผ่าน Signed URL"
                        >
                          <Download className="h-4 w-4" />
                        </button>
                        {(user.role === 'super_admin' ||
                          user.role === 'admin' ||
                          (user.role === 'staff' && d.doc_status !== 'verified')) && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(d)}
                            className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"
                            title="ลบเอกสาร"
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

      {/* Upload Modal */}
      {uploadOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-[#0F2547]">อัปโหลดเอกสารเข้า Private Storage</h3>
              <button
                type="button"
                onClick={() => setUploadOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleUpload} className="space-y-4">
              {user.role !== 'staff' && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">บุคลากรเจ้าของเอกสาร *</label>
                  <select
                    required
                    value={targetPersonnelId}
                    onChange={(e) => setTargetPersonnelId(e.target.value)}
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
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">ประเภทเอกสาร *</label>
                <select
                  value={docCategory}
                  onChange={(e) => setDocCategory(e.target.value as DocCategory)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  {Object.entries(DOC_CATEGORY_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  เลือกไฟล์ (รองรับ PDF, JPG, PNG, DOCX, XLSX ขนาดไม่เกิน 15 MB) *
                </label>
                <input
                  ref={fileRef}
                  type="file"
                  required
                  accept=".pdf,.jpg,.jpeg,.png,.docx,.xlsx"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">หมายเหตุ</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setUploadOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  className="rounded-lg bg-[#0F2547] px-5 py-2 text-sm font-semibold text-white hover:bg-[#173668]"
                >
                  {uploading ? 'กำลังอัปโหลด...' : 'อัปโหลดไฟล์'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Signed URL Preview Modal */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4">
          <div className="flex h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
              <div>
                <h3 className="text-sm font-bold text-[#0F2547]">{previewDoc.doc.file_name}</h3>
                <p className="text-xs text-slate-500">เปิดดูผ่าน Signed URL ชั่วคราว (อายุ 5 นาที)</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 bg-slate-100 p-4">
              {previewDoc.doc.mime_type.startsWith('image/') ? (
                <img
                  src={previewDoc.signedUrl}
                  alt={previewDoc.doc.file_name}
                  className="mx-auto max-h-full rounded-lg object-contain shadow-sm"
                />
              ) : (
                <iframe
                  src={previewDoc.signedUrl}
                  title={previewDoc.doc.file_name}
                  className="h-full w-full rounded-lg border border-slate-200 bg-white"
                />
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="ยืนยันการลบเอกสาร"
        description={deleteTarget ? `ต้องการลบไฟล์ "${deleteTarget.file_name}" ออกจากระบบใช่หรือไม่?` : ''}
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
