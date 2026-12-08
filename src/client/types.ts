import type {
  DocCategory,
  DocStatus,
  EligibilityStatus,
  ExecutiveDecision,
  UserRole,
} from '../shared/constants.ts';

export interface AuthUser {
  id: number;
  school_id: number;
  username: string;
  email: string;
  full_name: string;
  role: UserRole;
  personnel_id: number | null;
  is_active: number;
}

export interface School {
  id: number;
  school_code: string;
  name: string;
  affiliation: string;
  province: string;
  district: string;
  address: string;
  phone: string;
  director_name: string;
  created_at: string;
  updated_at: string;
}

export interface UserAccount {
  id: number;
  school_id: number;
  username: string;
  email: string;
  full_name: string;
  role: UserRole;
  personnel_id: number | null;
  is_active: number;
  last_login_at: string | null;
  created_at: string;
  personnel_code?: string;
  prefix?: string;
  first_name?: string;
  last_name?: string;
}

export interface Personnel {
  id: number;
  school_id: number;
  personnel_code: string;
  prefix: string;
  first_name: string;
  last_name: string;
  position: string;
  academic_standing: string;
  personnel_type: string;
  eligibility_account: string;
  appointment_date: string;
  birth_date: string | null;
  work_status: string;
  work_phone: string;
  email: string;
  notes: string;
  created_at: string;
  updated_at: string;
  latest_award?: {
    award_class: string;
    award_name: string;
    received_year_be: number;
  } | null;
}

export interface AwardHistory {
  id: number;
  personnel_id: number;
  award_name: string;
  award_class: string;
  award_rank_order: number;
  proposed_year_be: number | null;
  received_year_be: number;
  gazette_date: string | null;
  gazette_volume: string;
  gazette_part: string;
  gazette_page: string;
  gazette_order: string;
  evidence_doc_id: number | null;
  notes: string;
  personnel_code?: string;
  prefix?: string;
  first_name?: string;
  last_name?: string;
  position?: string;
}

export interface AwardCriteria {
  id: number;
  criteria_code: string;
  title: string;
  effective_year_be: number;
  reference_source: string;
  effective_date: string;
  personnel_type: string;
  account_name: string;
  position_level: string;
  target_award_class: string;
  required_previous_class: string;
  min_service_years: number;
  min_years_since_last_award: number;
  circular_conditions: string;
  is_active: number;
}

export interface AnnualApplication {
  id: number;
  school_id: number;
  personnel_id: number;
  budget_year_be: number;
  criteria_id: number | null;
  target_award_class: string;
  eligibility_status: EligibilityStatus;
  eligibility_reason: string;
  checked_by: number | null;
  checked_at: string | null;
  workflow_step: number;
  executive_decision: ExecutiveDecision;
  executive_note: string;
  executive_id: number | null;
  executive_decided_at: string | null;
  submission_deadline: string | null;
  is_awarded: number;
  notes: string;
  personnel_code: string;
  prefix: string;
  first_name: string;
  last_name: string;
  position: string;
  academic_standing: string;
  personnel_type: string;
  eligibility_account: string;
  appointment_date: string;
  criteria_title?: string;
  criteria_source?: string;
  checker_name?: string;
  executive_name?: string;
  doc_count: number;
  verified_doc_count: number;
}

export interface ApplicationDocument {
  id: number;
  personnel_id: number;
  application_id: number | null;
  doc_category: DocCategory;
  doc_status: DocStatus;
  file_name: string;
  mime_type: string;
  file_size: number;
  notes: string;
  verified_at: string | null;
  created_at: string;
  personnel_code?: string;
  prefix?: string;
  first_name?: string;
  last_name?: string;
  uploaded_by_name?: string;
  verified_by_name?: string;
}

export interface WorkflowLog {
  id: number;
  application_id: number;
  step_number: number;
  step_name: string;
  action_date: string;
  responsible_person: string;
  official_doc_no: string;
  evidence_note: string;
  recorded_by_name?: string;
  created_at: string;
}

export interface NotificationItem {
  id: number;
  notif_type: string;
  title: string;
  message: string;
  is_read: number;
  email_sent: number;
  created_at: string;
}

export interface OfficialLetter {
  id: number;
  budget_year_be: number;
  letter_type: string;
  is_template: number;
  template_file_name: string;
  doc_number: string;
  letter_date: string | null;
  subject: string;
  recipient: string;
  content_json: string;
  created_by_name?: string;
  created_at: string;
}

export interface AuditLog {
  id: number;
  user_email: string;
  user_role: string;
  action: string;
  entity_type: string;
  entity_id: string;
  summary: string;
  ip_address: string;
  created_at: string;
}

export interface SystemSetting {
  setting_key: string;
  setting_value: string;
  description: string;
  updated_at: string;
}

export interface DashboardData {
  role: UserRole;
  yearBe: number;
  kpis?: {
    totalPersonnel: number;
    eligiblePrelimCount: number;
    pendingReviewCount: number;
    incompleteDocsCount: number;
    inProgressCount: number;
    submittedCount: number;
    awardedThisYearCount: number;
    totalAwardedHistoryCount: number;
  };
  positionBreakdown?: Array<{ position: string; count: number }>;
  byYearStats?: Array<{ year_be: number; count: number }>;
  byClassStats?: Array<{ award_class: string; count: number }>;
  workflowSummary?: Array<{ step: number; name: string; count: number }>;
  staffOverview?: {
    personnel: Personnel | null;
    awardsCount: number;
    latestAward: AwardHistory | null;
    currentApplication: AnnualApplication | null;
    docsCount: number;
    verifiedDocsCount: number;
  };
}
