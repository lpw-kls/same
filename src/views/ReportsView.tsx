import { useMemo } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { Download, FileSpreadsheet, Printer } from 'lucide-react';
import { exportRowsToCsv, exportRowsToExcel } from '../client/exportUtils.ts';
import type { AnnualApplication, AwardHistory, Personnel, School } from '../client/types.ts';
import {
  calculateYearsSince,
  ELIGIBILITY_LABELS,
  EXECUTIVE_DECISION_LABELS,
  formatThaiDate,
  WORKFLOW_STEPS,
} from '../shared/constants.ts';

interface ReportsViewProps {
  school: School | null;
  personnel: Personnel[];
  awards: AwardHistory[];
  applications: AnnualApplication[];
  yearBe: number;
  onToast: (type: 'success' | 'error', message: string) => void;
}

export function ReportsView({
  school,
  personnel,
  awards,
  applications,
  yearBe,
  onToast,
}: ReportsViewProps) {
  const yearApps = useMemo(
    () => applications.filter((a) => a.budget_year_be === yearBe),
    [applications, yearBe]
  );

  const classDistribution = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of yearApps) {
      map.set(a.target_award_class, (map.get(a.target_award_class) || 0) + 1);
    }
    return Array.from(map.entries()).map(([award_class, count]) => ({ award_class, count }));
  }, [yearApps]);

  const buildReportRows = () =>
    yearApps.map((a, idx) => ({
      'ลำดับ': idx + 1,
      'รหัสบุคลากร': a.personnel_code,
      'ชื่อ - สกุล': `${a.prefix}${a.first_name} ${a.last_name}`,
      'ตำแหน่ง': a.position,
      'บัญชีอ้างอิง': a.eligibility_account,
      'อายุราชการ (ปี)': calculateYearsSince(a.appointment_date, yearBe),
      'ชั้นตราที่เสนอขอ': a.target_award_class,
      'ผลตรวจคุณสมบัติ': ELIGIBILITY_LABELS[a.eligibility_status],
      'ผลการรับรองผู้บริหาร': EXECUTIVE_DECISION_LABELS[a.executive_decision],
      'ขั้นตอนปัจจุบัน': `${a.workflow_step}. ${WORKFLOW_STEPS.find((w) => w.step === a.workflow_step)?.name || ''}`,
      'เอกสารตรวจแล้ว': `${a.verified_doc_count}/${a.doc_count}`,
    }));

  const handleExportExcel = () => {
    const rows = buildReportRows();
    if (rows.length === 0) {
      onToast('error', 'ไม่มีข้อมูลสำหรับส่งออกรายงาน');
      return;
    }
    exportRowsToExcel(rows, `รายงานเสนอขอ_${yearBe}`, `SAMS_รายงานเสนอขอ_${yearBe}.xlsx`);
    onToast('success', 'ส่งออกรายงาน Excel เรียบร้อยแล้ว');
  };

  const handleExportCsv = () => {
    const rows = buildReportRows();
    if (rows.length === 0) {
      onToast('error', 'ไม่มีข้อมูลสำหรับส่งออกรายงาน');
      return;
    }
    exportRowsToCsv(rows, `SAMS_รายงานเสนอขอ_${yearBe}.csv`);
    onToast('success', 'ส่งออกรายงาน CSV (UTF-8) เรียบร้อยแล้ว');
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div>
          <h2 className="text-base font-bold text-[#0F2547]">
            รายงานสรุปและสถิติการขอพระราชทานเครื่องราชอิสริยาภรณ์ ปี พ.ศ. {yearBe}
          </h2>
          <p className="text-xs text-slate-500">
            บุคลากรทั้งหมด {personnel.length} ราย · ประวัติสะสม {awards.length} รายการ · เสนอขอปี {yearBe} จำนวน {yearApps.length} ราย
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
            ส่งออก Excel (.xlsx)
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4 text-[#0F2547]" />
            ส่งออก CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="flex items-center gap-1.5 rounded-lg bg-[#0F2547] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173668]"
          >
            <Printer className="h-4 w-4 text-[#D4AF37]" />
            พิมพ์ / บันทึก PDF
          </button>
        </div>
      </div>

      {/* Chart */}
      <div className="no-print rounded-xl border border-slate-200 bg-white p-6">
        <h3 className="mb-4 text-sm font-bold text-[#0F2547]">
          จำนวนผู้เสนอขอประจำปี พ.ศ. {yearBe} แยกตามชั้นเครื่องราชอิสริยาภรณ์
        </h3>
        {classDistribution.length > 0 ? (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={classDistribution}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="award_class" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip formatter={(val) => [`${val} ราย`, 'จำนวนผู้เสนอขอ']} />
                <Bar dataKey="count" fill="#C59B27" radius={[6, 6, 0, 0]} barSize={40} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="py-10 text-center text-sm text-slate-500">ไม่มีข้อมูลผู้เสนอขอในปี พ.ศ. {yearBe}</p>
        )}
      </div>

      {/* Printable Summary Table */}
      <div className="print-sheet rounded-xl border border-slate-200 bg-white p-6">
        <div className="mb-4 border-b border-slate-200 pb-3">
          <h3 className="text-base font-bold text-[#0F2547]">
            บัญชีสรุปผลการตรวจสอบและติดตามการเสนอขอ ประจำปี พ.ศ. {yearBe}
          </h3>
          <p className="text-xs text-slate-500">
            {school?.name} · วันที่ออกรายงาน {formatThaiDate(new Date().toISOString().slice(0, 10))}
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-700">
              <tr>
                <th className="px-3 py-2.5 font-semibold">ลำดับ</th>
                <th className="px-3 py-2.5 font-semibold">รหัส</th>
                <th className="px-3 py-2.5 font-semibold">ชื่อ - สกุล</th>
                <th className="px-3 py-2.5 font-semibold">ตำแหน่ง</th>
                <th className="px-3 py-2.5 font-semibold">ชั้นตรา</th>
                <th className="px-3 py-2.5 font-semibold">ผลตรวจคุณสมบัติ</th>
                <th className="px-3 py-2.5 font-semibold">การรับรองผู้บริหาร</th>
                <th className="px-3 py-2.5 font-semibold">ขั้นตอน</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {yearApps.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-3 py-10 text-center text-sm text-slate-500">
                    ไม่พบรายการในปี พ.ศ. {yearBe}
                  </td>
                </tr>
              ) : (
                yearApps.map((a, idx) => (
                  <tr key={a.id}>
                    <td className="px-3 py-2.5 font-mono-num">{idx + 1}</td>
                    <td className="px-3 py-2.5 font-mono-num">{a.personnel_code}</td>
                    <td className="px-3 py-2.5 font-medium text-slate-900">
                      {a.prefix}
                      {a.first_name} {a.last_name}
                    </td>
                    <td className="px-3 py-2.5">{a.position}</td>
                    <td className="px-3 py-2.5 font-mono-num font-bold text-[#0F2547]">
                      {a.target_award_class}
                    </td>
                    <td className="px-3 py-2.5">{ELIGIBILITY_LABELS[a.eligibility_status]}</td>
                    <td className="px-3 py-2.5">{EXECUTIVE_DECISION_LABELS[a.executive_decision]}</td>
                    <td className="px-3 py-2.5 font-mono-num">
                      {a.workflow_step}/10
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
