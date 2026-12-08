import { useCallback, useEffect, useState } from 'react';
import { apiFetch, setAuthToken } from './client/api.ts';
import type {
  AnnualApplication,
  ApplicationDocument,
  AuthUser,
  AwardCriteria,
  AwardHistory,
  DashboardData,
  NotificationItem,
  OfficialLetter,
  Personnel,
  School,
  SystemSetting,
  UserAccount,
} from './client/types.ts';
import { LayoutShell, type NavKey } from './components/LayoutShell.tsx';
import { LoginView } from './components/LoginView.tsx';
import { ToastBanner, type ToastMessage } from './components/ToastBanner.tsx';
import { AwardHistoryView } from './views/AwardHistoryView.tsx';
import { DashboardView } from './views/DashboardView.tsx';
import { DocumentsView } from './views/DocumentsView.tsx';
import { EligibilityView } from './views/EligibilityView.tsx';
import { NomineesView } from './views/NomineesView.tsx';
import { OfficialLettersView } from './views/OfficialLettersView.tsx';
import { PersonnelView } from './views/PersonnelView.tsx';
import { ReportsView } from './views/ReportsView.tsx';
import { SettingsView } from './views/SettingsView.tsx';
import { UsersView } from './views/UsersView.tsx';
import { WorkflowView } from './views/WorkflowView.tsx';

export default function App() {
  const [authChecking, setAuthChecking] = useState(true);
  const [bootstrapRequired, setBootstrapRequired] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [activeNav, setActiveNav] = useState<NavKey>('dashboard');
  const [yearBe, setYearBe] = useState<number>(2569);

  const [school, setSchool] = useState<School | null>(null);
  const [settings, setSettings] = useState<SystemSetting[]>([]);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [personnel, setPersonnel] = useState<Personnel[]>([]);
  const [awards, setAwards] = useState<AwardHistory[]>([]);
  const [criteria, setCriteria] = useState<AwardCriteria[]>([]);
  const [applications, setApplications] = useState<AnnualApplication[]>([]);
  const [documents, setDocuments] = useState<ApplicationDocument[]>([]);
  const [templates, setTemplates] = useState<OfficialLetter[]>([]);
  const [letters, setLetters] = useState<OfficialLetter[]>([]);
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback((type: 'success' | 'error', message: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  useEffect(() => {
    apiFetch<{ bootstrapRequired: boolean }>('/api/auth/status')
      .then((res) => setBootstrapRequired(res.bootstrapRequired))
      .catch(() => setBootstrapRequired(false))
      .finally(() => setAuthChecking(false));
  }, []);

  const refreshAll = useCallback(async () => {
    if (!user) return;
    try {
      const [schoolRes, settingsRes, dashRes, persRes, awardsRes, appsRes, docsRes, notifRes] =
        await Promise.all([
          apiFetch<{ school: School }>('/api/school'),
          apiFetch<{ settings: SystemSetting[] }>('/api/settings'),
          apiFetch<DashboardData>(`/api/dashboard?yearBe=${yearBe}`),
          apiFetch<{ personnel: Personnel[] }>('/api/personnel'),
          apiFetch<{ awards: AwardHistory[] }>('/api/awards'),
          apiFetch<{ applications: AnnualApplication[] }>('/api/applications'),
          apiFetch<{ documents: ApplicationDocument[] }>('/api/documents'),
          apiFetch<{ notifications: NotificationItem[] }>('/api/notifications'),
        ]);

      setSchool(schoolRes.school);
      setSettings(settingsRes.settings);
      setDashboard(dashRes);
      setPersonnel(persRes.personnel);
      setAwards(awardsRes.awards);
      setApplications(appsRes.applications);
      setDocuments(docsRes.documents);
      setNotifications(notifRes.notifications);

      if (user.role === 'super_admin' || user.role === 'admin' || user.role === 'executive') {
        const [critRes, lettersRes] = await Promise.all([
          apiFetch<{ criteria: AwardCriteria[] }>('/api/criteria'),
          apiFetch<{ templates: OfficialLetter[]; letters: OfficialLetter[] }>('/api/official-letters'),
        ]);
        setCriteria(critRes.criteria);
        setTemplates(lettersRes.templates);
        setLetters(lettersRes.letters);
      }

      if (user.role === 'super_admin') {
        const usersRes = await apiFetch<{ users: UserAccount[] }>('/api/users');
        setUsers(usersRes.users);
      }
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'ไม่สามารถโหลดข้อมูลระบบได้');
    }
  }, [user, yearBe, pushToast]);

  useEffect(() => {
    if (user) {
      refreshAll();
    }
  }, [user, refreshAll]);

  const handleLogout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setAuthToken(null);
    setUser(null);
    setActiveNav('dashboard');
    const statusRes = await apiFetch<{ bootstrapRequired: boolean }>('/api/auth/status').catch(() => ({
      bootstrapRequired: false,
    }));
    setBootstrapRequired(statusRes.bootstrapRequired);
  };

  const handleMarkNotifRead = async (id: number) => {
    try {
      await apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n)));
    } catch {
      // ignore
    }
  };

  const handleMarkAllNotifRead = async () => {
    try {
      await apiFetch('/api/notifications/read-all', { method: 'POST' });
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
    } catch {
      // ignore
    }
  };

  const handleScanNotifications = async () => {
    try {
      const res = await apiFetch<{ createdCount: number }>('/api/notifications/scan', { method: 'POST' });
      pushToast('success', `ตรวจสอบรอบแจ้งเตือนเรียบร้อย (เพิ่มใหม่ ${res.createdCount} รายการ)`);
      refreshAll();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'ตรวจสอบการแจ้งเตือนไม่สำเร็จ');
    }
  };

  if (authChecking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-600">
        กำลังตรวจสอบสถานะระบบ SAMS...
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <LoginView
          bootstrapRequired={bootstrapRequired}
          onAuthenticated={(authUser) => {
            setBootstrapRequired(false);
            setUser(authUser);
            setActiveNav('dashboard');
          }}
        />
        <ToastBanner
          toasts={toasts}
          onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
        />
      </>
    );
  }

  return (
    <>
      <LayoutShell
        user={user}
        school={school}
        activeNav={activeNav}
        onSelectNav={setActiveNav}
        onLogout={handleLogout}
        notifications={notifications}
        onMarkNotifRead={handleMarkNotifRead}
        onMarkAllNotifRead={handleMarkAllNotifRead}
        onScanNotifications={handleScanNotifications}
      >
        {activeNav === 'dashboard' && (
          <DashboardView
            user={user}
            data={dashboard}
            yearBe={yearBe}
            onChangeYearBe={setYearBe}
            onNavigate={setActiveNav}
          />
        )}

        {activeNav === 'personnel' && (
          <PersonnelView
            user={user}
            personnel={personnel}
            onRefresh={refreshAll}
            onToast={pushToast}
          />
        )}

        {activeNav === 'awards' && (
          <AwardHistoryView
            user={user}
            awards={awards}
            personnel={personnel}
            onRefresh={refreshAll}
            onToast={pushToast}
          />
        )}

        {activeNav === 'eligibility' && (user.role === 'super_admin' || user.role === 'admin') && (
          <EligibilityView
            criteria={criteria}
            personnel={personnel}
            applications={applications}
            yearBe={yearBe}
            onRefresh={refreshAll}
            onToast={pushToast}
          />
        )}

        {activeNav === 'nominees' &&
          (user.role === 'super_admin' || user.role === 'admin' || user.role === 'executive') && (
            <NomineesView
              user={user}
              applications={applications}
              personnel={personnel}
              yearBe={yearBe}
              onChangeYearBe={setYearBe}
              onRefresh={refreshAll}
              onToast={pushToast}
            />
          )}

        {activeNav === 'documents' && (
          <DocumentsView
            user={user}
            documents={documents}
            personnel={personnel}
            onRefresh={refreshAll}
            onToast={pushToast}
          />
        )}

        {activeNav === 'workflow' && (
          <WorkflowView
            user={user}
            applications={applications}
            yearBe={yearBe}
            onRefresh={refreshAll}
            onToast={pushToast}
          />
        )}

        {activeNav === 'letters' &&
          (user.role === 'super_admin' || user.role === 'admin' || user.role === 'executive') && (
            <OfficialLettersView
              user={user}
              school={school}
              templates={templates}
              letters={letters}
              applications={applications}
              yearBe={yearBe}
              onRefresh={refreshAll}
              onToast={pushToast}
            />
          )}

        {activeNav === 'reports' &&
          (user.role === 'super_admin' || user.role === 'admin' || user.role === 'executive') && (
            <ReportsView
              school={school}
              personnel={personnel}
              awards={awards}
              applications={applications}
              yearBe={yearBe}
              onToast={pushToast}
            />
          )}

        {activeNav === 'users' && user.role === 'super_admin' && (
          <UsersView
            currentUser={user}
            users={users}
            personnel={personnel}
            onRefresh={refreshAll}
            onToast={pushToast}
          />
        )}

        {activeNav === 'settings' && (
          <SettingsView
            user={user}
            school={school}
            settings={settings}
            onRefresh={refreshAll}
            onToast={pushToast}
          />
        )}
      </LayoutShell>

      <ToastBanner
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </>
  );
}
