import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import {
  Award,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileWarning,
  Send,
  Users,
  ArrowRight,
} from 'lucide-react';
import type { AuthUser, DashboardData } from '../client/types.ts';
import {
  ELIGIBILITY_LABELS,
  formatThaiDate,
  WORKFLOW_STEPS,
} from '../shared/constants.ts';
import type { NavKey } from '../components/LayoutShell.tsx';

const NAVY_GOLD_PALETTE = [
  '#0F2547',
  '#C59B27',
  '#1E40AF',
  '#334155',
  '#0D9488',
  '#B45309',
  '#475569',
  '#64748B',
];

interface DashboardViewProps {
  user: AuthUser;
  data: DashboardData | null;
  yearBe: number;
  onChangeYearBe: (y: number) => void;
  onNavigate: (nav: NavKey) => void;
}

export function DashboardView({
  user,
  data,
  yearBe,
  onChangeYearBe,
  onNavigate,
}: DashboardViewProps) {
  if (!data) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white p-5" />
        ))}
      </div>
    );
  }

  // Staff personal overview
  if (user.role === 'staff' && data.staffOverview) {
    const ov = data.staffOverview;
    const stepDef = ov.currentApplication
      ? WORKFLOW_STEPS.find((s) => s.step === ov.currentApplication?.workflow_step)
      : null;

    return (
      <div className="space-y-6">
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[#B8860B]">ข้อมูลส่วนบุคคล (บุคลากร)</p>
              <h2 className="mt-1 text-xl font-bold text-[#0F2547]">
                {ov.personnel
                  ? `${ov.personnel.prefix}${ov.personnel.first_name} ${ov.personnel.last_name}`
                  : user.full_name}
              </h2>
              {ov.personnel ? (
                <p className="mt-1 text-sm text-slate-600">
                  รหัส {ov.personnel.personnel_code} · {ov.personnel.position}{' '}
                  {ov.personnel.academic_standing ? `(${ov.personnel.academic_standing})` : ''} · บรรจุ{' '}
                  {formatThaiDate(ov.personnel.appointment_date)}
                </p>
              ) : (
                <p className="mt-1 text-sm text-amber-700">
                  บัญชีของท่านยังไม่ได้เชื่อมโยงกับทะเบียนบุคลากร กรุณาติดต่อผู้ดูแลระบบ
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('documents')}
              className="rounded-lg bg-[#0F2547] px-4 py-2 text-sm font-medium text-white hover:bg-[#173668]"
            >
              ส่งเอกสารประกอบของฉัน
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">เครื่องราชฯ ที่เคยได้รับ</p>
            <p className="mt-2 font-mono-num text-3xl font-bold text-[#0F2547]">{ov.awardsCount}</p>
            <p className="mt-1 text-xs text-slate-500">
              ล่าสุด: {ov.latestAward ? `${ov.latestAward.award_class} (พ.ศ. ${ov.latestAward.received_year_be})` : 'ยังไม่มีประวัติ'}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">การเสนอขอปี พ.ศ. {yearBe}</p>
            <p className="mt-2 text-lg font-bold text-[#0F2547]">
              {ov.currentApplication ? ov.currentApplication.target_award_class : 'ยังไม่มีรายการเสนอขอ'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {ov.currentApplication
                ? ELIGIBILITY_LABELS[ov.currentApplication.eligibility_status]
                : 'รอการสำรวจรายชื่อประจำปี'}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">ขั้นตอนการดำเนินงาน</p>
            <p className="mt-2 font-mono-num text-2xl font-bold text-[#B8860B]">
              {ov.currentApplication ? `${ov.currentApplication.workflow_step} / 10` : '-'}
            </p>
            <p className="mt-1 text-xs text-slate-500">{stepDef ? stepDef.name : 'ยังไม่เข้าสู่กระบวนการ'}</p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">เอกสารประกอบในระบบ</p>
            <p className="mt-2 font-mono-num text-3xl font-bold text-emerald-700">
              {ov.verifiedDocsCount}/{ov.docsCount}
            </p>
            <p className="mt-1 text-xs text-slate-500">ฉบับที่ตรวจถูกต้องแล้ว / ทั้งหมด</p>
          </div>
        </div>
      </div>
    );
  }

  const kpis = data.kpis!;
  const kpiCards = [
    { label: 'บุคลากรทั้งหมด', value: kpis.totalPersonnel, icon: Users, accent: 'text-[#0F2547]' },
    { label: 'เข้าเงื่อนไขเบื้องต้น', value: kpis.eligiblePrelimCount, icon: ClipboardCheck, accent: 'text-emerald-700' },
    { label: 'รอตรวจคุณสมบัติ', value: kpis.pendingReviewCount, icon: Clock, accent: 'text-amber-700' },
    { label: 'เอกสารไม่ครบ', value: kpis.incompleteDocsCount, icon: FileWarning, accent: 'text-red-700' },
    { label: 'อยู่ระหว่างดำเนินการ', value: kpis.inProgressCount, icon: ArrowRight, accent: 'text-blue-700' },
    { label: 'เสนอขอแล้ว', value: kpis.submittedCount, icon: Send, accent: 'text-[#0F2547]' },
    { label: `ได้รับพระราชทานปี ${yearBe}`, value: kpis.awardedThisYearCount, icon: Award, accent: 'text-[#B8860B]' },
    { label: 'สถิติเครื่องราชฯ สะสม', value: kpis.totalAwardedHistoryCount, icon: CheckCircle2, accent: 'text-emerald-800' },
  ];

  return (
    <div className="space-y-6">
      {/* Top Year Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-5 py-4">
        <div>
          <h2 className="text-base font-bold text-[#0F2547]">
            ภาพรวมการบริหารจัดการขอพระราชทานเครื่องราชอิสริยาภรณ์ ประจำปี พ.ศ. {yearBe}
          </h2>
          <p className="text-xs text-slate-500">
            ข้อมูลสรุปแบบเรียลไทม์จากฐานข้อมูลสถานศึกษา · แสดงผลเป็นปีพุทธศักราช (พ.ศ.)
          </p>
        </div>
        <div className="flex items-center gap-3">
          <label className="text-xs font-medium text-slate-600">ปีที่เสนอขอ (พ.ศ.)</label>
          <select
            value={yearBe}
            onChange={(e) => onChangeYearBe(Number(e.target.value))}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono-num text-sm font-medium text-slate-900 focus:border-[#0F2547] focus:outline-none"
          >
            {[2566, 2567, 2568, 2569, 2570, 2571].map((y) => (
              <option key={y} value={y}>
                พ.ศ. {y}
              </option>
            ))}
          </select>
          {(user.role === 'super_admin' || user.role === 'admin') && (
            <button
              type="button"
              onClick={() => onNavigate('eligibility')}
              className="rounded-lg bg-[#0F2547] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#173668] whitespace-nowrap"
            >
              ตรวจสอบคุณสมบัติประจำปี
            </button>
          )}
        </div>
      </div>

      {/* 8 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">{card.label}</span>
                <Icon className={`h-4 w-4 ${card.accent}`} />
              </div>
              <p className={`mt-3 font-mono-num text-3xl font-bold ${card.accent}`}>{card.value}</p>
            </div>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#0F2547]">สถิติการได้รับพระราชทานแยกตามปี (พ.ศ.)</h3>
              <p className="text-xs text-slate-500">จำนวนบุคลากรที่ได้รับพระราชทานเครื่องราชฯ ย้อนหลัง</p>
            </div>
          </div>
          {data.byYearStats && data.byYearStats.length > 0 ? (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.byYearStats} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="year_be" tick={{ fontSize: 12, fill: '#475569' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} />
                  <Tooltip
                    formatter={(val) => [`${val} ราย`, 'จำนวนที่ได้รับพระราชทาน']}
                    labelFormatter={(lbl) => `ปี พ.ศ. ${lbl}`}
                  />
                  <Bar dataKey="count" fill="#0F2547" radius={[6, 6, 0, 0]} barSize={34} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-72 items-center justify-center rounded-lg border border-dashed border-slate-200 text-sm text-slate-500">
              ยังไม่มีข้อมูลประวัติเครื่องราชฯ ในฐานข้อมูล
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
          <div className="mb-4">
            <h3 className="text-sm font-bold text-[#0F2547]">สัดส่วนแยกตามชั้นเครื่องราชอิสริยาภรณ์</h3>
            <p className="text-xs text-slate-500">จำแนกตามชั้นตราที่บันทึกไว้ในระบบ</p>
          </div>
          {data.byClassStats && data.byClassStats.length > 0 ? (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.byClassStats}
                    dataKey="count"
                    nameKey="award_class"
                    cx="50%"
                    cy="46%"
                    innerRadius={52}
                    outerRadius={86}
                    paddingAngle={2}
                  >
                    {data.byClassStats.map((entry, idx) => (
                      <Cell key={entry.award_class} fill={NAVY_GOLD_PALETTE[idx % NAVY_GOLD_PALETTE.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val) => [`${val} ราย`, 'จำนวน']} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-72 items-center justify-center rounded-lg border border-dashed border-slate-200 text-sm text-slate-500">
              ยังไม่มีข้อมูลชั้นเครื่องราชฯ
            </div>
          )}
        </div>
      </div>

      {/* Summary Tables Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
          <h3 className="mb-4 text-sm font-bold text-[#0F2547]">จำนวนบุคลากรแยกตามตำแหน่ง</h3>
          {data.positionBreakdown && data.positionBreakdown.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2 font-medium">ตำแหน่ง</th>
                    <th className="py-2 text-right font-medium">จำนวน (คน)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.positionBreakdown.map((row) => (
                    <tr key={row.position} className="hover:bg-slate-50">
                      <td className="py-2.5 text-slate-800">{row.position}</td>
                      <td className="py-2.5 text-right font-mono-num font-semibold text-[#0F2547]">
                        {row.count}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="py-10 text-center text-sm text-slate-500">
              ยังไม่มีรายชื่อบุคลากร สามารถเพิ่มหรือนำเข้าจาก Excel ได้ที่เมนูทะเบียนบุคลากร
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#0F2547]">สรุปสถานะการดำเนินงาน 10 ขั้นตอน (ปี พ.ศ. {yearBe})</h3>
            <button
              type="button"
              onClick={() => onNavigate('workflow')}
              className="text-xs font-medium text-[#0F2547] hover:underline"
            >
              ดูรายละเอียดทั้งหมด
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2 font-medium">ขั้นตอน</th>
                  <th className="py-2 font-medium">รายการดำเนินงาน</th>
                  <th className="py-2 text-right font-medium">จำนวน (ราย)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data.workflowSummary || []).map((step) => (
                  <tr key={step.step} className="hover:bg-slate-50">
                    <td className="py-2 font-mono-num text-xs font-semibold text-slate-500">
                      {String(step.step).padStart(2, '0')}
                    </td>
                    <td className="py-2 text-slate-800">{step.name}</td>
                    <td className="py-2 text-right font-mono-num font-semibold text-[#0F2547]">
                      {step.count}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
