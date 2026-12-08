import { useState, type FormEvent } from 'react';
import { Award, Lock, Mail, ShieldCheck, Building2, User } from 'lucide-react';
import { apiFetch, setAuthToken } from '../client/api.ts';
import type { AuthUser } from '../client/types.ts';

interface LoginViewProps {
  bootstrapRequired: boolean;
  onAuthenticated: (user: AuthUser) => void;
}

export function LoginView({ bootstrapRequired, onAuthenticated }: LoginViewProps) {
  const [isBootstrapMode, setIsBootstrapMode] = useState(bootstrapRequired);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [schoolName, setSchoolName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password }),
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'เข้าสู่ระบบไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  };

  const handleBootstrap = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/bootstrap', {
        method: 'POST',
        body: JSON.stringify({
          fullName,
          email,
          password,
          schoolName,
        }),
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ตั้งค่าผู้ดูแลระบบไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 lg:grid lg:grid-cols-12">
      {/* Left Institutional Brand Showcase */}
      <div className="relative hidden flex-col justify-between overflow-hidden bg-[#0A1931] p-12 text-white lg:col-span-7 lg:flex">
        <img
          src="/src/assets/images/thai_school_campus_1796706323122.jpg"
          alt="อาคารบริหารสถานศึกษา"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover opacity-25"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).style.display = 'none';
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0A1931] via-[#0A1931]/80 to-[#0A1931]/70" />

        <div className="relative z-10 flex items-center gap-4">
          <div className="h-14 w-14 overflow-hidden rounded-xl border border-[#D4AF37]/40 bg-[#0F2547] shadow-lg">
            <img
              src="/src/assets/images/sams_institutional_crest_1796706322128.jpg"
              alt="ตราสัญลักษณ์ระบบ SAMS"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
            />
          </div>
          <div>
            <p className="text-xs font-medium tracking-wider text-[#D4AF37]">
              SCHOOL AWARD MANAGEMENT SYSTEM
            </p>
            <h1 className="text-xl font-bold text-white">SAMS | ระบบเครื่องราชฯ ระดับโรงเรียน</h1>
          </div>
        </div>

        <div className="relative z-10 max-w-xl">
          <h2 className="text-3xl font-bold leading-tight text-white">
            ระบบบริหารจัดการการขอพระราชทานเครื่องราชอิสริยาภรณ์ระดับโรงเรียน
          </h2>
          <p className="mt-4 text-base leading-relaxed text-slate-300">
            ศูนย์กลางข้อมูลทะเบียนประวัติข้าราชการครูและบุคลากรทางการศึกษา การตรวจสอบคุณสมบัติตามหลักเกณฑ์ราชการ
            การจัดเก็บเอกสารประกอบอย่างปลอดภัย และการติดตามสถานะการเสนอขอแบบครบวงจร
          </p>

          <div className="mt-8 grid grid-cols-3 gap-6 border-t border-white/15 pt-8">
            <div>
              <p className="text-xs text-[#D4AF37]">มาตรฐานระเบียบฯ</p>
              <p className="mt-1 text-sm font-semibold text-white">สำนักนายกรัฐมนตรี พ.ศ. 2564</p>
            </div>
            <div>
              <p className="text-xs text-[#D4AF37]">ความปลอดภัยข้อมูล</p>
              <p className="mt-1 text-sm font-semibold text-white">RBAC 4 ระดับ · PDPA</p>
            </div>
            <div>
              <p className="text-xs text-[#D4AF37]">การจัดเก็บหลักฐาน</p>
              <p className="mt-1 text-sm font-semibold text-white">Private Storage · Signed URL</p>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-3 text-xs text-slate-400">
          <span>ระบบสารสนเทศงานบริหารบุคคลสถานศึกษา</span>
          <span aria-hidden="true">·</span>
          <span>รองรับการแสดงผลปฏิทินพุทธศักราช (พ.ศ.)</span>
        </div>
      </div>

      {/* Right Authentication Form */}
      <div className="flex min-h-screen items-center justify-center p-6 sm:p-10 lg:col-span-5">
        <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
          <div className="mb-6 flex items-center gap-3 lg:hidden">
            <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#0F2547] text-[#D4AF37]">
              <Award className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-[#0F2547]">SAMS | ระบบเครื่องราชฯ</h1>
              <p className="text-xs text-slate-500">School Award Management System</p>
            </div>
          </div>

          {bootstrapRequired && (
            <div className="mb-6 flex rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setIsBootstrapMode(true);
                  setError('');
                }}
                className={`flex-1 rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  isBootstrapMode ? 'bg-white text-[#0F2547] shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                ตั้งค่าผู้ดูแลระบบครั้งแรก
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsBootstrapMode(false);
                  setError('');
                }}
                className={`flex-1 rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  !isBootstrapMode ? 'bg-white text-[#0F2547] shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                เข้าสู่ระบบ
              </button>
            </div>
          )}

          {isBootstrapMode && bootstrapRequired ? (
            <form onSubmit={handleBootstrap} className="space-y-4">
              <div>
                <h2 className="text-xl font-bold text-slate-900">เริ่มต้นใช้งานระบบ (Super Admin)</h2>
                <p className="mt-1 text-sm text-slate-600">
                  กำหนดบัญชีผู้ดูแลระบบสูงสุดของโรงเรียนเพื่อเริ่มต้นบริหารจัดการข้อมูลและกำหนดสิทธิ์ผู้ใช้งาน
                </p>
              </div>

              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                  {error}
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">ชื่อสถานศึกษา</label>
                <div className="relative">
                  <Building2 className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={schoolName}
                    onChange={(e) => setSchoolName(e.target.value)}
                    placeholder="เช่น โรงเรียนมัธยมศึกษาตัวอย่าง"
                    className="w-full rounded-lg border border-slate-200 py-2.5 pr-3 pl-9 text-sm focus:border-[#0F2547] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  ชื่อ - นามสกุล ผู้ดูแลระบบ <span className="text-red-600">*</span>
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="เช่น นางสาวสมหญิง ใจดี"
                    className="w-full rounded-lg border border-slate-200 py-2.5 pr-3 pl-9 text-sm focus:border-[#0F2547] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  อีเมลสำหรับเข้าสู่ระบบ <span className="text-red-600">*</span>
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@school.ac.th"
                    className="w-full rounded-lg border border-slate-200 py-2.5 pr-3 pl-9 text-sm focus:border-[#0F2547] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  ตั้งรหัสผ่าน (อย่างน้อย 8 ตัวอักษร) <span className="text-red-600">*</span>
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-lg border border-slate-200 py-2.5 pr-3 pl-9 text-sm focus:border-[#0F2547] focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F2547] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#173668] disabled:opacity-60"
              >
                <ShieldCheck className="h-4 w-4 text-[#D4AF37]" />
                {loading ? 'กำลังสร้างบัญชีผู้ดูแลระบบ...' : 'สร้างบัญชี Super Admin และเข้าใช้งาน'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <h2 className="text-xl font-bold text-slate-900">เข้าสู่ระบบ SAMS</h2>
                <p className="mt-1 text-sm text-slate-600">
                  ลงชื่อเข้าใช้งานตามสิทธิ์หน้าที่ (Super Admin / งานบุคคล / ผู้บริหาร / บุคลากร)
                </p>
              </div>

              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                  {error}
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  ชื่อผู้ใช้ หรือ อีเมล
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="username หรือ email@school.ac.th"
                    className="w-full rounded-lg border border-slate-200 py-2.5 pr-3 pl-9 text-sm focus:border-[#0F2547] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">รหัสผ่าน</label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-lg border border-slate-200 py-2.5 pr-3 pl-9 text-sm focus:border-[#0F2547] focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F2547] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#173668] disabled:opacity-60"
              >
                <ShieldCheck className="h-4 w-4 text-[#D4AF37]" />
                {loading ? 'กำลังตรวจสอบสิทธิ์...' : 'เข้าสู่ระบบ'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
