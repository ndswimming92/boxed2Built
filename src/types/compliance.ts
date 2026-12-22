export type Standard = 'hipaa' | 'soc2' | 'iso27001';

export type ItemStatus = 'not_started' | 'in_progress' | 'done' | 'not_applicable';

/** What the database function get_compliance_facts returns: counts and yes/no answers only. */
export interface ComplianceFacts {
  checked_at: string;
  tables_total: number;
  tables_without_rls: number;
  photos_public: boolean;
  photos_listable: boolean;
  photos_total: number;
  documents_public: boolean;
  past_retention: {
    inquiries: number;
    customers: number;
    jobs: number;
    invoices: number;
    photos: number;
  };
  admins: { total: number; password_only: number; with_passkey: number };
  privacy_requests: { open: number; late: number };
  last_audit_entry_at: string | null;
}

export interface LiveCheck {
  key: string;
  title: string;
  /** fail = needs fixing now; warn = needs a look. */
  result: 'pass' | 'warn' | 'fail';
  detail: string;
  /** What to do about it. Null when it passes. */
  fix: string | null;
  link?: { label: string; to: string };
  standards: Standard[];
}

export type ItemGroup = 'decide' | 'security' | 'audit' | 'hipaa';

export interface ChecklistItem {
  key: string;
  group: ItemGroup;
  title: string;
  why: string;
  how: string;
  standards: Standard[];
  /** How often to check it again, in months. Null when once is enough. */
  reviewMonths: number | null;
  link?: { label: string; href: string };
}

export interface ItemRecord {
  id: string;
  organization_id: string;
  item_key: string;
  status: ItemStatus;
  note: string | null;
  confirmed_at: string | null;
  updated_at: string;
}
