import { useState, type FormEvent } from 'react';
import { Pencil, Plus, Shield, Trash2, X } from 'lucide-react';
import { apiFetch } from '../client/api.ts';
import type { AuthUser, Personnel, UserAccount } from '../client/types.ts';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { formatThaiDateTime, ROLE_LABELS, type UserRole } from '../shared/constants.ts';

interface UsersViewProps {
  currentUser: AuthUser;
  users: UserAccount[];
  personnel: Personnel[];
  onRefresh: () => void;
  onToast: (type: 'success' | 'error', message: string) => void;
}

export function UsersView({
  currentUser,
  users,
  personnel,
  onRefresh,
  onToast,
}: UsersViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<UserAccount | null>(null);
  const [form, setForm] = useState({
    username: '',
    email: '',
    password: '',
    full_name: '',
    role: 'admin' as UserRole,
    personnel_id: '',
    is_active: true,
  });
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<UserAccount | null>(null);
  const [deleting, setDeleting] = useState(false);

  const openAdd = () => {
    setEditing(null);
    setForm({
      username: '',
      email: '',
      password: '',
      full_name: '',
      role: 'admin',
      personnel_id: '',
      is_active: true,
    });
    setModalOpen(true);
  };

  const openEdit = (u: UserAccount) => {
    setEditing(u);
    setForm({
      username: u.username,
      email: u.email,
      password: '',
      full_name: u.full_name,
      role: u.role,
      personnel_id: u.personnel_id ? String(u.personnel_id) : '',
      is_active: u.is_active === 1,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiFetch(`/api/users/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            full_name: form.full_name,
            role: form.role,
            personnel_id: form.personnel_id ? Number(form.personnel_id) : null,
            is_active: form.is_active,
            ...(form.password ? { password: form.password } : {}),
          }),
        });
        onToast('success', 'แก้ไขสิทธิ์และข้อมูลผู้ใช้งานเรียบร้อยแล้ว');
      } else {
        await apiFetch('/api/users', {
          method: 'POST',
          body: JSON.stringify({
            username: form.username,
            email: form.email,
            password: form.password,
            full_name: form.full_name,
            role: form.role,
            personnel_id: form.personnel_id ? Number(form.personnel_id) : null,
          }),
        });
        onToast('success', 'สร้างบัญชีผู้ใช้งานใหม่เรียบร้อยแล้ว');
      }
      setModalOpen(false);
      onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'ไม่สามารถบันทึกข้อมูลผู้ใช้ได้');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/users/${deleteTarget.id}`, { method: 'DELETE' });
      onToast('success', 'ลบบัญชีผู้ใช้เรียบร้อยแล้ว');
      setDeleteTarget(null);
      onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'ไม่สามารถลบบัญชีผู้ใช้ได้');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div>
          <h2 className="text-base font-bold text-[#0F2547]">จัดการผู้ใช้งานและกำหนดสิทธิ์ 4 ระดับ (RBAC)</h2>
          <p className="text-xs text-slate-500">
            Super Admin · เจ้าหน้าที่งานบุคคล (Admin) · ผู้บริหารสถานศึกษา · บุคลากร
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="flex items-center gap-1.5 rounded-lg bg-[#0F2547] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173668]"
        >
          <Plus className="h-4 w-4 text-[#D4AF37]" />
          เพิ่มผู้ใช้งาน
        </button>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">ชื่อผู้ใช้ / อีเมล</th>
                <th className="px-4 py-3 font-semibold">ชื่อ - สกุล</th>
                <th className="px-4 py-3 font-semibold">ระดับสิทธิ์</th>
                <th className="px-4 py-3 font-semibold">เชื่อมโยงบุคลากร</th>
                <th className="px-4 py-3 font-semibold">สถานะ / เข้าระบบล่าสุด</th>
                <th className="px-4 py-3 text-right font-semibold">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="font-mono-num text-xs font-semibold text-[#0F2547]">{u.username}</div>
                    <div className="text-xs text-slate-500">{u.email}</div>
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-900">{u.full_name}</td>
                  <td className="px-4 py-3 text-xs font-medium text-slate-800">
                    <Shield className="mr-1 inline h-3.5 w-3.5 text-[#B8860B]" />
                    {ROLE_LABELS[u.role]}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {u.personnel_id
                      ? `${u.personnel_code || ''} ${u.prefix || ''}${u.first_name || ''} ${u.last_name || ''}`
                      : '-'}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <div className={u.is_active ? 'font-semibold text-emerald-700' : 'font-semibold text-red-700'}>
                      {u.is_active ? 'เปิดใช้งาน' : 'ระงับการใช้งาน'}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {u.last_login_at ? formatThaiDateTime(u.last_login_at) : 'ยังไม่เคยเข้าระบบ'}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(u)}
                        className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#0F2547]"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      {u.id !== currentUser.id && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(u)}
                          className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-[#0F2547]">
                {editing ? 'แก้ไขผู้ใช้งานและสิทธิ์' : 'เพิ่มบัญชีผู้ใช้งานใหม่'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg p-1.5 text-slate-400">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-4">
              {!editing && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">ชื่อผู้ใช้ (Username) *</label>
                    <input
                      type="text"
                      required
                      value={form.username}
                      onChange={(e) => setForm({ ...form, username: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">อีเมล *</label>
                    <input
                      type="email"
                      required
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">ชื่อ - นามสกุล *</label>
                <input
                  type="text"
                  required
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">ระดับสิทธิ์ *</label>
                  <select
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                  >
                    {Object.entries(ROLE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {editing ? 'เปลี่ยนรหัสผ่าน (เว้นว่างถ้าไม่เปลี่ยน)' : 'รหัสผ่าน (≥ 6 ตัว) *'}
                  </label>
                  <input
                    type="password"
                    required={!editing}
                    minLength={6}
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  เชื่อมโยงกับทะเบียนบุคลากร (จำเป็นสำหรับสิทธิ์ &ldquo;บุคลากร&rdquo;)
                </label>
                <select
                  value={form.personnel_id}
                  onChange={(e) => setForm({ ...form, personnel_id: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  <option value="">ไม่เชื่อมโยง</option>
                  {personnel.map((p) => (
                    <option key={p.id} value={String(p.id)}>
                      {p.personnel_code} · {p.prefix}
                      {p.first_name} {p.last_name}
                    </option>
                  ))}
                </select>
              </div>

              {editing && (
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.is_active}
                    onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                  />
                  เปิดใช้งานบัญชีนี้
                </label>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#0F2547] px-5 py-2 text-sm font-semibold text-white"
                >
                  {saving ? 'กำลังบันทึก...' : 'บันทึกผู้ใช้งาน'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="ยืนยันการลบบัญชีผู้ใช้"
        description={deleteTarget ? `ต้องการลบบัญชี "${deleteTarget.username}" ใช่หรือไม่?` : ''}
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
