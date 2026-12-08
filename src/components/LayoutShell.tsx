import { useState, type ReactNode } from 'react';
import {
  Award,
  BarChart3,
  Bell,
  CheckSquare,
  ClipboardList,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  GitBranch,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Shield,
  Users,
  X,
} from 'lucide-react';
import { ROLE_SHORT_LABELS, formatThaiDateTime, type UserRole } from '../shared/constants.ts';
import type { AuthUser, NotificationItem, School } from '../client/types.ts';

export type NavKey =
  | 'dashboard'
  | 'personnel'
  | 'awards'
  | 'eligibility'
  | 'nominees'
  | 'documents'
  | 'workflow'
  | 'letters'
  | 'reports'
  | 'users'
  | 'settings';

export interface NavItem {
  key: NavKey;
  label: string;
  icon: typeof LayoutDashboard;
  roles: UserRole[];
}

export const NAV_ITEMS: NavItem[] = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['super_admin', 'admin', 'executive', 'staff'] },
  { key: 'personnel', label: 'ทะเบียนบุคลากร', icon: Users, roles: ['super_admin', 'admin', 'executive', 'staff'] },
  { key: 'awards', label: 'ประวัติเครื่องราชอิสริยาภรณ์', icon: Award, roles: ['super_admin', 'admin', 'executive', 'staff'] },
  { key: 'eligibility', label: 'ตรวจสอบคุณสมบัติ', icon: CheckSquare, roles: ['super_admin', 'admin'] },
  { key: 'nominees', label: 'รายชื่อผู้มีสิทธิเสนอขอประจำปี', icon: ClipboardList, roles: ['super_admin', 'admin', 'executive'] },
  { key: 'documents', label: 'จัดการเอกสาร', icon: FileCheck2, roles: ['super_admin', 'admin', 'executive', 'staff'] },
  { key: 'workflow', label: 'ติดตามสถานะการเสนอขอ', icon: GitBranch, roles: ['super_admin', 'admin', 'executive', 'staff'] },
  { key: 'letters', label: 'จัดทำหนังสือราชการ', icon: FileText, roles: ['super_admin', 'admin', 'executive'] },
  { key: 'reports', label: 'รายงานและสถิติ', icon: BarChart3, roles: ['super_admin', 'admin', 'executive'] },
  { key: 'users', label: 'จัดการผู้ใช้งาน', icon: Shield, roles: ['super_admin'] },
  { key: 'settings', label: 'ตั้งค่าระบบ', icon: Settings, roles: ['super_admin', 'admin', 'executive', 'staff'] },
];

interface LayoutShellProps {
  user: AuthUser;
  school: School | null;
  activeNav: NavKey;
  onSelectNav: (key: NavKey) => void;
  onLogout: () => void;
  notifications: NotificationItem[];
  onMarkNotifRead: (id: number) => void;
  onMarkAllNotifRead: () => void;
  onScanNotifications: () => void;
  children: ReactNode;
}

export function LayoutShell({
  user,
  school,
  activeNav,
  onSelectNav,
  onLogout,
  notifications,
  onMarkNotifRead,
  onMarkAllNotifRead,
  onScanNotifications,
  children,
}: LayoutShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const visibleNavItems = NAV_ITEMS.filter((item) => item.roles.includes(user.role));
  const activeItem = NAV_ITEMS.find((item) => item.key === activeNav) || visibleNavItems[0];
  const unreadCount = notifications.filter((n) => n.is_read === 0).length;

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col bg-[#0A1931] text-white">
      <div className="flex items-center gap-3 border-b border-white/10 px-5 py-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#D4AF37]/40 bg-[#0F2547]">
          <img
            src="/src/assets/images/sams_institutional_crest_1796706322128.jpg"
            alt="ตราสัญลักษณ์ SAMS"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = 'none';
            }}
          />
        </div>
        <div className="min-w-0">
          <div className="truncate text-sm font-bold tracking-tight text-white">SAMS | ระบบเครื่องราชฯ</div>
          <div className="truncate text-xs text-[#D4AF37]">School Award System</div>
        </div>
      </div>

      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-4" aria-label="เมนูหลัก">
        {visibleNavItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeNav === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                onSelectNav(item.key);
                setMobileMenuOpen(false);
              }}
              className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-[#163360] text-[#F5D77F]'
                  : 'text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-[#D4AF37]' : 'text-slate-400'}`} />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-4">
        <div className="mb-3 min-w-0">
          <div className="truncate text-sm font-medium text-white">{user.full_name}</div>
          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-400">
            <span className="truncate">{ROLE_SHORT_LABELS[user.role]}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{user.username}</span>
          </div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-white/10 hover:text-white"
        >
          <LogOut className="h-3.5 w-3.5" />
          ออกจากระบบ
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 lg:flex">
      {/* Desktop Fixed Sidebar */}
      <aside className="no-print hidden w-64 shrink-0 lg:sticky lg:top-0 lg:block lg:h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 w-72 max-w-[85vw]">{renderSidebarContent()}</div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="relative z-10 m-3 flex h-10 w-10 items-center justify-center rounded-lg bg-white text-slate-900 shadow-lg"
            aria-label="ปิดเมนู"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Clean 3-Zone Topbar */}
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 lg:hidden"
              aria-label="เปิดเมนูนำทาง"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold text-[#0F2547] sm:text-lg">
                {activeItem?.label || 'Dashboard'}
              </h1>
              <div className="hidden items-center gap-2 text-xs text-slate-500 sm:flex">
                <span className="truncate">{school?.name || 'สถานศึกษา'}</span>
                {school?.affiliation && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{school.affiliation}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              className="relative flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
              aria-label="การแจ้งเตือน"
            >
              <Bell className="h-4 w-4 text-[#0F2547]" />
              <span className="hidden sm:inline">แจ้งเตือน</span>
              {unreadCount > 0 && (
                <span className="font-mono-num text-xs font-semibold text-red-700">
                  ({unreadCount})
                </span>
              )}
            </button>

            <div className="hidden items-center gap-2 border-l border-slate-200 pl-3 text-right sm:flex">
              <div>
                <div className="text-xs font-semibold text-slate-900">{user.full_name}</div>
                <div className="text-xs text-slate-500">{ROLE_SHORT_LABELS[user.role]}</div>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>

      {/* Notifications Drawer */}
      {notifOpen && (
        <div className="no-print fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setNotifOpen(false)} />
          <div className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">ศูนย์แจ้งเตือนระบบ</h2>
                <p className="text-xs text-slate-500">
                  แจ้งเตือนหน้าเว็บและคิวส่งอีเมล (ป้องกันการแจ้งเตือนซ้ำอัตโนมัติ)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNotifOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-5 py-2.5">
              {(user.role === 'super_admin' || user.role === 'admin') ? (
                <button
                  type="button"
                  onClick={onScanNotifications}
                  className="rounded-md bg-[#0F2547] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#173668]"
                >
                  ตรวจสอบรอบแจ้งเตือนล่าสุด
                </button>
              ) : (
                <span className="text-xs text-slate-500">รายการแจ้งเตือนของคุณ</span>
              )}
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={onMarkAllNotifRead}
                  className="text-xs font-medium text-[#0F2547] hover:underline"
                >
                  ทำเครื่องหมายอ่านทั้งหมด
                </button>
              )}
            </div>

            <div className="flex-1 divide-y divide-slate-100 overflow-y-auto">
              {notifications.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
                  <FileSpreadsheet className="h-10 w-10 text-slate-300" />
                  <p className="mt-3 text-sm font-medium text-slate-700">ยังไม่มีรายการแจ้งเตือน</p>
                  <p className="mt-1 text-xs text-slate-500">
                    ระบบจะแจ้งเตือนเมื่อถึงรอบประจำปี เอกสารไม่ครบ หรือใกล้ถึงกำหนดส่ง
                  </p>
                </div>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`px-5 py-4 transition-colors ${
                      n.is_read === 0 ? 'bg-amber-50/40' : 'bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-900">{n.title}</h3>
                      {n.is_read === 0 && (
                        <button
                          type="button"
                          onClick={() => onMarkNotifRead(n.id)}
                          className="shrink-0 text-xs font-medium text-[#0F2547] hover:underline"
                        >
                          อ่านแล้ว
                        </button>
                      )}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">{n.message}</p>
                    <div className="mt-2 flex items-center gap-2 text-[11px] text-slate-400">
                      <span>{formatThaiDateTime(n.created_at)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{n.email_sent ? 'ส่งคิวอีเมลแล้ว' : 'แจ้งเตือนหน้าเว็บ'}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
