import { useMemo, useState, type FormEvent } from 'react';
import { Award, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { apiFetch } from '../client/api.ts';
import type { AuthUser, AwardHistory, Personnel } from '../client/types.ts';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { AWARD_CATALOG, formatThaiDate } from '../shared/constants.ts';

interface AwardHistoryViewProps {
  user: AuthUser;
  awards: AwardHistory[];
  personnel: Personnel[];
  onRefresh: () => void;
  onToast: (type: 'success' | 'error', message: string) => void;
}

const EMPTY_AWARD_FORM = {
  personnel_id: '',
  award_class: 'บ.ม.',
  award_name: 'เบญจมาภรณ์มงกุฎไทย',
  proposed_year_be: '2566',
  received_year_be: '2567',
  gazette_date: '',
  gazette_volume: '',
  gazette_part: '',
  gazette_page: '',
  gazette_order: '',
  notes: '',
};

export function AwardHistoryView({
  user,
  awards,
  personnel,
  onRefresh,
  onToast,
}: AwardHistoryViewProps) {
  const canEdit = user.role === 'super_admin' || user.role === 'admin';
  const [search, setSearch] = useState('');
  const [selectedPersonId, setSelectedPersonId] = useState<string>('ALL');
  const [viewMode, setViewMode] = useState<'table' | 'timeline'>('table');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(EMPTY_AWARD_FORM);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AwardHistory | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return awards.filter((a) => {
      if (selectedPersonId !== 'ALL' && String(a.personnel_id) !== selectedPersonId) return false;
      if (!q) return true;
      const fullName = `${a.prefix || ''}${a.first_name || ''} ${a.last_name || ''}`.toLowerCase();
      return (
        fullName.includes(q) ||
        a.award_class.toLowerCase().includes(q) ||
        a.award_name.toLowerCase().includes(q) ||
        String(a.received_year_be).includes(q)
      );
    });
  }, [awards, search, selectedPersonId]);

  const timelineByPerson = useMemo(() => {
    const map = new Map<number, { name: string; code: string; position: string; items: AwardHistory[] }>();
    for (const a of filtered) {
      const existing = map.get(a.personnel_id);
      if (existing) {
        existing.items.push(a);
      } else {
        map.set(a.personnel_id, {
          name: `${a.prefix || ''}${a.first_name || ''} ${a.last_name || ''}`.trim(),
          code: a.personnel_code || '',
          position: a.position || '',
          items: [a],
        });
      }
    }
    return Array.from(map.entries());
  }, [filtered]);

  const openAdd = () => {
    setEditingId(null);
    setForm({
      ...EMPTY_AWARD_FORM,
      personnel_id: personnel[0] ? String(personnel[0].id) : '',
    });
    setModalOpen(true);
  };

  const openEdit = (a: AwardHistory) => {
    setEditingId(a.id);
    setForm({
      personnel_id: String(a.personnel_id),
      award_class: a.award_class,
      award_name: a.award_name,
      proposed_year_be: a.proposed_year_be ? String(a.proposed_year_be) : '',
      received_year_be: String(a.received_year_be),
      gazette_date: a.gazette_date || '',
      gazette_volume: a.gazette_volume || '',
      gazette_part: a.gazette_part || '',
      gazette_page: a.gazette_page || '',
      gazette_order: a.gazette_order || '',
      notes: a.notes || '',
    });
    setModalOpen(true);
  };

  const handleClassChange = (code: string) => {
    const match = AWARD_CATALOG.find((c) => c.code === code);
    setForm({ ...form, award_class: code, award_name: match ? match.name : code });
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        personnel_id: Number(form.personnel_id),
        proposed_year_be: form.proposed_year_be ? Number(form.proposed_year_be) : null,
        received_year_be: Number(form.received_year_be),
      };
      if (editingId) {
        await apiFetch(`/api/awards/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        onToast('success', 'แก้ไขประวัติเครื่องราชอิสริยาภรณ์เรียบร้อยแล้ว');
      } else {
        await apiFetch('/api/awards', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        onToast('success', 'บันทึกประวัติเครื่องราชอิสริยาภรณ์เรียบร้อยแล้ว');
      }
      setModalOpen(false);
      onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'ไม่สามารถบันทึกประวัติได้');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/awards/${deleteTarget.id}`, { method: 'DELETE' });
      onToast('success', 'ลบประวัติเครื่องราชฯ เรียบร้อยแล้ว');
      setDeleteTarget(null);
      onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'ไม่สามารถลบประวัติได้');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาชื่อ ชั้นตรา หรือปี พ.ศ...."
              className="w-full rounded-lg border border-slate-200 py-2 pr-3 pl-9 text-sm focus:border-[#0F2547] focus:outline-none"
            />
          </div>

          {user.role !== 'staff' && (
            <select
              value={selectedPersonId}
              onChange={(e) => setSelectedPersonId(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-[#0F2547] focus:outline-none"
            >
              <option value="ALL">บุคลากรทั้งหมด</option>
              {personnel.map((p) => (
                <option key={p.id} value={String(p.id)}>
                  {p.personnel_code} · {p.prefix}
                  {p.first_name} {p.last_name}
                </option>
              ))}
            </select>
          )}

          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                viewMode === 'table' ? 'bg-white text-[#0F2547] shadow-xs' : 'text-slate-600'
              }`}
            >
              ตารางข้อมูล
            </button>
            <button
              type="button"
              onClick={() => setViewMode('timeline')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                viewMode === 'timeline' ? 'bg-white text-[#0F2547] shadow-xs' : 'text-slate-600'
              }`}
            >
              Timeline ย้อนหลัง
            </button>
          </div>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={openAdd}
            disabled={personnel.length === 0}
            className="flex items-center gap-1.5 rounded-lg bg-[#0F2547] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173668] disabled:opacity-50 whitespace-nowrap"
          >
            <Plus className="h-4 w-4 text-[#D4AF37]" />
            บันทึกประวัติเครื่องราชฯ
          </button>
        )}
      </div>

      {viewMode === 'table' ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">บุคลากร</th>
                  <th className="px-4 py-3 font-semibold">ชื่อเครื่องราชฯ (ชั้นตรา)</th>
                  <th className="px-4 py-3 font-semibold">ปีที่เสนอขอ / ได้รับ</th>
                  <th className="px-4 py-3 font-semibold">ราชกิจจานุเบกษา</th>
                  <th className="px-4 py-3 font-semibold">วันที่ประกาศ</th>
                  {canEdit && <th className="px-4 py-3 text-right font-semibold">จัดการ</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={canEdit ? 6 : 5} className="px-4 py-14 text-center text-sm text-slate-500">
                      ยังไม่มีประวัติการได้รับพระราชทานเครื่องราชอิสริยาภรณ์
                    </td>
                  </tr>
                ) : (
                  filtered.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">
                          {a.prefix}
                          {a.first_name} {a.last_name}
                        </div>
                        <div className="font-mono-num text-xs text-slate-500">
                          {a.personnel_code} · {a.position}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#0F2547]">{a.award_name}</div>
                        <div className="font-mono-num text-xs font-semibold text-[#B8860B]">
                          ชั้นตรา {a.award_class}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono-num text-xs">
                        <div>เสนอขอ: {a.proposed_year_be || '-'}</div>
                        <div className="font-semibold text-slate-900">ได้รับ: พ.ศ. {a.received_year_be}</div>
                      </td>
                      <td className="px-4 py-3 font-mono-num text-xs text-slate-700">
                        เล่ม {a.gazette_volume || '-'} ตอน {a.gazette_part || '-'} หน้า{' '}
                        {a.gazette_page || '-'} ลำดับ {a.gazette_order || '-'}
                      </td>
                      <td className="px-4 py-3 font-mono-num text-xs text-slate-700">
                        {formatThaiDate(a.gazette_date)}
                      </td>
                      {canEdit && (
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => openEdit(a)}
                              className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#0F2547]"
                              title="แก้ไข"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(a)}
                              className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"
                              title="ลบ"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {timelineByPerson.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
              ยังไม่มีข้อมูลประวัติเครื่องราชฯ สำหรับแสดง Timeline
            </div>
          ) : (
            timelineByPerson.map(([pid, group]) => (
              <div key={pid} className="rounded-xl border border-slate-200 bg-white p-6">
                <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-base font-bold text-[#0F2547]">{group.name}</h3>
                    <p className="text-xs text-slate-500">
                      รหัส {group.code} · {group.position}
                    </p>
                  </div>
                  <span className="font-mono-num text-xs font-semibold text-[#B8860B]">
                    ได้รับแล้ว {group.items.length} ชั้นตรา
                  </span>
                </div>

                <div className="relative space-y-4 pl-6 before:absolute before:top-2 before:bottom-2 before:left-2 before:w-px before:bg-slate-200">
                  {group.items.map((item) => (
                    <div key={item.id} className="relative rounded-lg border border-slate-200 bg-slate-50/50 p-4">
                      <span className="absolute top-4 -left-6 flex h-4 w-4 items-center justify-center rounded-full border-2 border-[#D4AF37] bg-[#0F2547]" />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Award className="h-4 w-4 text-[#B8860B]" />
                          <span className="font-bold text-[#0F2547]">
                            {item.award_name} ({item.award_class})
                          </span>
                        </div>
                        <span className="font-mono-num text-xs font-semibold text-[#0F2547]">
                          ได้รับพระราชทาน พ.ศ. {item.received_year_be}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs text-slate-600">
                        ราชกิจจานุเบกษา เล่ม {item.gazette_volume || '-'} ตอน {item.gazette_part || '-'} หน้า{' '}
                        {item.gazette_page || '-'} ลำดับที่ {item.gazette_order || '-'} · วันที่ประกาศ{' '}
                        {formatThaiDate(item.gazette_date)}
                      </p>
                      {item.notes && <p className="mt-1 text-xs text-slate-500">หมายเหตุ: {item.notes}</p>}
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-[#0F2547]">
                {editingId ? 'แก้ไขประวัติเครื่องราชอิสริยาภรณ์' : 'บันทึกประวัติเครื่องราชอิสริยาภรณ์'}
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
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">บุคลากร *</label>
                <select
                  required
                  disabled={Boolean(editingId)}
                  value={form.personnel_id}
                  onChange={(e) => setForm({ ...form, personnel_id: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#0F2547] focus:outline-none disabled:bg-slate-50"
                >
                  {personnel.map((p) => (
                    <option key={p.id} value={String(p.id)}>
                      {p.personnel_code} · {p.prefix}
                      {p.first_name} {p.last_name} ({p.position})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">ชั้นตรา *</label>
                <select
                  value={form.award_class}
                  onChange={(e) => handleClassChange(e.target.value)}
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
                <label className="mb-1 block text-xs font-medium text-slate-700">ชื่อเต็มเครื่องราชฯ *</label>
                <input
                  type="text"
                  required
                  value={form.award_name}
                  onChange={(e) => setForm({ ...form, award_name: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2547] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">ปีที่เสนอขอ (พ.ศ.)</label>
                <input
                  type="number"
                  value={form.proposed_year_be}
                  onChange={(e) => setForm({ ...form, proposed_year_be: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2547] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">ปีที่ได้รับพระราชทาน (พ.ศ.) *</label>
                <input
                  type="number"
                  required
                  value={form.received_year_be}
                  onChange={(e) => setForm({ ...form, received_year_be: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2547] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">วันที่ประกาศราชกิจจานุเบกษา</label>
                <input
                  type="date"
                  value={form.gazette_date}
                  onChange={(e) => setForm({ ...form, gazette_date: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2547] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">เล่ม</label>
                <input
                  type="text"
                  value={form.gazette_volume}
                  onChange={(e) => setForm({ ...form, gazette_volume: e.target.value })}
                  placeholder="เช่น 141"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2547] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">ตอน</label>
                <input
                  type="text"
                  value={form.gazette_part}
                  onChange={(e) => setForm({ ...form, gazette_part: e.target.value })}
                  placeholder="เช่น 3 ข"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2547] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">หน้า / ลำดับที่</label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={form.gazette_page}
                    onChange={(e) => setForm({ ...form, gazette_page: e.target.value })}
                    placeholder="หน้า"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2547] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={form.gazette_order}
                    onChange={(e) => setForm({ ...form, gazette_order: e.target.value })}
                    placeholder="ลำดับที่"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0F2547] focus:outline-none"
                  />
                </div>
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
                  {saving ? 'กำลังบันทึก...' : 'บันทึกประวัติ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="ยืนยันการลบประวัติเครื่องราชฯ"
        description={
          deleteTarget
            ? `ต้องการลบประวัติชั้นตรา ${deleteTarget.award_class} (พ.ศ. ${deleteTarget.received_year_be}) ใช่หรือไม่?`
            : ''
        }
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
