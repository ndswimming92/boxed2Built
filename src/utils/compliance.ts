import type {
  ChecklistItem,
  ComplianceFacts,
  ItemRecord,
  LiveCheck,
  Standard,
} from '../types/compliance';

export const STANDARD_LABELS: Record<Standard, string> = {
  hipaa: 'HIPAA',
  soc2: 'SOC 2',
  iso27001: 'ISO 27001',
};

const ALL: Standard[] = ['hipaa', 'soc2', 'iso27001'];
const AUDITED: Standard[] = ['soc2', 'iso27001'];

/** The two questions whose answers decide what else applies. */
export const HIPAA_QUESTION = 'hipaa-applies';
export const AUDIT_QUESTION = 'audit-required';

const SUPABASE_DASHBOARD = 'https://supabase.com/dashboard/project/nlqzjzxkqteihffptkah';

export const CHECKLIST: ChecklistItem[] = [
  {
    key: HIPAA_QUESTION,
    group: 'decide',
    title: 'Do you handle patient information for a healthcare organization?',
    why: 'HIPAA covers healthcare organizations and the vendors that handle patient information for them. Assembling furniture in a clinic or senior community usually does not count.',
    how: 'Answer yes if a clinic, hospital or care facility sends you names, room numbers or health details of patients, or asks you to sign a Business Associate Agreement. Not sure? Ask a lawyer before you answer.',
    standards: ['hipaa'],
    reviewMonths: 12,
  },
  {
    key: AUDIT_QUESTION,
    group: 'decide',
    title: 'Does a customer, contract or insurer require SOC 2 or ISO 27001?',
    why: 'Both are optional and both cost money. They are worth it when someone who pays you asks for one.',
    how: 'Check the exact wording of the request. Many customers accept a completed security questionnaire instead.',
    standards: AUDITED,
    reviewMonths: 12,
  },
  {
    key: 'vendor-two-step',
    group: 'security',
    title: 'Two-step verification is on for every business login',
    why: 'These accounts can reach all of your customer data. A stolen password should not be enough to get in.',
    how: 'Check Google, GitHub, Supabase, Cloudflare, Stripe and Resend, for every person who has a login.',
    standards: ALL,
    reviewMonths: 6,
  },
  {
    key: 'access-review',
    group: 'security',
    title: 'Everyone with access still needs it',
    why: 'Old accounts for people who have moved on are an easy way in.',
    how: 'List who can sign in to the admin area, Google, GitHub, Supabase, Cloudflare, Stripe and Resend. Remove anyone who no longer needs it, and write the names in the note.',
    standards: ALL,
    reviewMonths: 3,
  },
  {
    key: 'leaked-passwords',
    group: 'security',
    title: 'Leaked passwords are blocked',
    why: 'Supabase can refuse passwords that have shown up in known data breaches.',
    how: 'In Supabase, open Authentication and turn on leaked password protection. It needs a paid plan.',
    standards: ALL,
    reviewMonths: 12,
    link: { label: 'Open Supabase', href: SUPABASE_DASHBOARD },
  },
  {
    key: 'backups',
    group: 'security',
    title: 'The database is backed up automatically',
    why: 'Without a backup, a mistake or an attack could erase every customer, job and invoice for good.',
    how: 'Paid Supabase plans include daily backups. On the free plan, set up a scheduled export to somewhere private.',
    standards: ALL,
    reviewMonths: 6,
    link: { label: 'Open Supabase', href: SUPABASE_DASHBOARD },
  },
  {
    key: 'restore-test',
    group: 'security',
    title: 'A backup has been restored as a test',
    why: 'A backup you have never restored might not work.',
    how: 'Restore the latest backup into a separate test project and check that customers, jobs and invoices are there.',
    standards: ALL,
    reviewMonths: 12,
  },
  {
    key: 'software-updates',
    group: 'security',
    title: 'Known software vulnerabilities are fixed',
    why: 'The website uses other people\'s code. When a security hole is found in it, the fix has to be installed.',
    how: 'Open the security alerts on GitHub and clear anything marked high or critical.',
    standards: ALL,
    reviewMonths: 1,
    link: { label: 'Open GitHub alerts', href: 'https://github.com/ndswimming92/boxed2built/security/dependabot' },
  },
  {
    key: 'privacy-policy',
    group: 'security',
    title: 'The privacy policy matches what really happens',
    why: 'A policy that promises something you do not do is a legal risk by itself.',
    how: 'Check how long you keep records, who can see photos, and that it names the companies that handle customer data, such as Supabase, Resend and Anthropic.',
    standards: ALL,
    reviewMonths: 12,
    link: { label: 'Read the policy', href: 'https://boxed2built.com/privacy-policy' },
  },
  {
    key: 'devices',
    group: 'security',
    title: 'Phones and computers used for work are locked and encrypted',
    why: 'A lost phone that is signed in to the admin area is a data breach.',
    how: 'Use a passcode, automatic updates, disk encryption (FileVault or BitLocker) and remote wipe on each device.',
    standards: ALL,
    reviewMonths: 12,
  },
  {
    key: 'incident-plan',
    group: 'security',
    title: 'There is a written plan for a data breach',
    why: 'You may have to tell customers quickly, and the rules differ by state. That is hard to work out on the day.',
    how: 'One page is enough: who decides, how to shut off access, who to call, and how customers are told.',
    standards: ALL,
    reviewMonths: 12,
  },
  {
    key: 'vendor-list',
    group: 'security',
    title: 'There is a list of vendors that hold customer data',
    why: 'You are responsible for the companies you share customer data with.',
    how: 'For each vendor, note what data it holds and whether it has its own SOC 2 or ISO 27001 report.',
    standards: ALL,
    reviewMonths: 12,
  },
  {
    key: 'security-policies',
    group: 'audit',
    title: 'Written security policies are approved',
    why: 'Auditors compare what you do with what you wrote down.',
    how: 'Cover access, acceptable use, data handling, changes, vendors and incidents. The owner approves them each year.',
    standards: AUDITED,
    reviewMonths: 12,
  },
  {
    key: 'risk-register',
    group: 'audit',
    title: 'Risks are written down and ranked',
    why: 'Both standards are built around knowing your risks and deciding what to do about each one.',
    how: 'List what could go wrong, how likely and how bad it is, and what you are doing about it.',
    standards: AUDITED,
    reviewMonths: 12,
  },
  {
    key: 'change-approval',
    group: 'audit',
    title: 'Website and database changes are approved and recorded',
    why: 'Auditors want proof that nobody can change the live site unchecked.',
    how: 'Require an approval on GitHub for everyone, admins included, and keep the database change history in step with the code (see docs/DEPLOYMENT.md).',
    standards: AUDITED,
    reviewMonths: 12,
  },
  {
    key: 'training',
    group: 'audit',
    title: 'Staff and contractors have had security training',
    why: 'Both standards expect training and signed confidentiality terms.',
    how: 'Keep the date each person was trained and a signed agreement for each one.',
    standards: AUDITED,
    reviewMonths: 12,
  },
  {
    key: 'soc2-auditor',
    group: 'audit',
    title: 'A CPA firm is hired for the SOC 2 report',
    why: 'Only a licensed CPA firm can issue one.',
    how: 'Get two or three quotes and agree on scope. A Type 2 report also needs several months of evidence.',
    standards: ['soc2'],
    reviewMonths: 12,
  },
  {
    key: 'iso-program',
    group: 'audit',
    title: 'The ISO 27001 program is running',
    why: 'The certificate covers how you manage security, not just the website.',
    how: 'Define the scope, write the Statement of Applicability, run an internal audit and hold a management review.',
    standards: ['iso27001'],
    reviewMonths: 12,
  },
  {
    key: 'iso-certifier',
    group: 'audit',
    title: 'An accredited certifier is booked for ISO 27001',
    why: 'Only a certificate from an accredited body will be accepted.',
    how: 'Ask for proof of accreditation (ANAB in the US) before you sign.',
    standards: ['iso27001'],
    reviewMonths: 12,
  },
  {
    key: 'hipaa-baas',
    group: 'hipaa',
    title: 'Agreements are signed with everyone who touches patient information',
    why: 'HIPAA requires a Business Associate Agreement with each healthcare client and each vendor that stores the data.',
    how: 'Supabase signs one only on its Team plan or higher with a paid add-on. Keep patient details out of the site until every agreement is signed.',
    standards: ['hipaa'],
    reviewMonths: 12,
  },
  {
    key: 'hipaa-risk-analysis',
    group: 'hipaa',
    title: 'A HIPAA risk analysis is written',
    why: 'It is required by the Security Rule, and a missing one is a common reason for fines.',
    how: 'List everywhere patient information is stored or sent, and how each place is protected. HHS offers a free tool for this.',
    standards: ['hipaa'],
    reviewMonths: 12,
  },
  {
    key: 'hipaa-breach-training',
    group: 'hipaa',
    title: 'HIPAA training and breach notices are in place',
    why: 'Anyone who sees patient information must be trained, and breaches have reporting deadlines.',
    how: 'Train each person and record the date. Add the HIPAA deadlines to your breach plan.',
    standards: ['hipaa'],
    reviewMonths: 12,
  },
];

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Turns the raw facts from the database into pass, warn or fail with plain-word advice. */
export function buildLiveChecks(facts: ComplianceFacts, now: Date = new Date()): LiveCheck[] {
  const checks: LiveCheck[] = [];

  const photosOpen = facts.photos_public || facts.photos_listable;
  checks.push({
    key: 'photos',
    title: 'Customer photos are private',
    result: photosOpen ? 'fail' : 'pass',
    detail: photosOpen
      ? `${plural(facts.photos_total, 'customer photo')} can be opened by anyone on the internet${
          facts.photos_listable ? ', who can also list them all' : ''
        }. Your privacy policy says they are not public.`
      : `${plural(facts.photos_total, 'customer photo')} can only be opened by people you allow.`,
    fix: photosOpen
      ? 'Make the photo storage private and switch the pages and emails that show photos to links that expire.'
      : null,
    standards: ALL,
  });

  checks.push({
    key: 'documents',
    title: 'Customer documents are private',
    result: facts.documents_public ? 'fail' : 'pass',
    detail: facts.documents_public
      ? 'The document storage is open to anyone on the internet.'
      : 'Documents in the customer portal are not open to the public.',
    fix: facts.documents_public ? 'Make the portal-document-vault storage private in Supabase.' : null,
    standards: ALL,
  });

  checks.push({
    key: 'table-rules',
    title: 'Every database table has access rules',
    result: facts.tables_without_rls > 0 ? 'fail' : 'pass',
    detail:
      facts.tables_without_rls > 0
        ? `${plural(facts.tables_without_rls, 'table')} out of ${facts.tables_total} can be read without any rule.`
        : `All ${facts.tables_total} tables have access rules turned on.`,
    fix: facts.tables_without_rls > 0 ? 'Turn on row level security for the open tables in Supabase.' : null,
    standards: ALL,
  });

  const { total, password_only: passwordOnly, with_passkey: withPasskey } = facts.admins;
  checks.push({
    key: 'admin-sign-in',
    title: 'No admin can sign in with just a password',
    result: passwordOnly > 0 ? 'fail' : 'pass',
    detail:
      passwordOnly > 0
        ? `${passwordOnly} of ${plural(total, 'admin account')} can sign in with only a password. ${withPasskey} ${
            withPasskey === 1 ? 'has' : 'have'
          } a passkey.`
        : `None of your ${plural(total, 'admin account')} can sign in with only a password.`,
    fix:
      passwordOnly > 0
        ? 'Sign in with Google or a passkey, then have the password removed from the account.'
        : null,
    link: passwordOnly > 0 ? { label: 'Set up a passkey', to: '/admin/security' } : undefined,
    standards: ALL,
  });

  const old = facts.past_retention;
  const oldParts = [
    old.jobs > 0 && plural(old.jobs, 'job'),
    old.customers > 0 && plural(old.customers, 'customer'),
    old.inquiries > 0 && plural(old.inquiries, 'inquiry', 'inquiries'),
    old.invoices > 0 && plural(old.invoices, 'invoice'),
    old.photos > 0 && plural(old.photos, 'photo'),
  ].filter((part): part is string => Boolean(part));
  checks.push({
    key: 'retention',
    title: 'Old records are deleted when you said they would be',
    result: oldParts.length > 0 ? 'warn' : 'pass',
    detail:
      oldParts.length > 0
        ? `Your privacy policy says one year. Older than that: ${oldParts.join(', ')}.`
        : 'Nothing is older than the one year your privacy policy promises.',
    fix:
      oldParts.length > 0
        ? 'Ask your accountant how long to keep job and invoice records for taxes before deleting any. It may be better to change the policy than to delete the records.'
        : null,
    standards: ALL,
  });

  const { open, late } = facts.privacy_requests;
  checks.push({
    key: 'privacy-requests',
    title: 'Customer privacy requests are answered',
    result: late > 0 ? 'fail' : open > 0 ? 'warn' : 'pass',
    detail:
      late > 0
        ? `${plural(late, 'request')} to download or delete data ${late === 1 ? 'has' : 'have'} waited more than 30 days.`
        : open > 0
          ? `${plural(open, 'request')} to download or delete data ${open === 1 ? 'is' : 'are'} waiting.`
          : 'No customer is waiting for their data to be sent or deleted.',
    fix: open > 0 ? 'Open the request and finish it.' : null,
    link: open > 0 ? { label: 'See the requests', to: '/admin/privacy-requests' } : undefined,
    standards: ALL,
  });

  const last = facts.last_audit_entry_at ? new Date(facts.last_audit_entry_at) : null;
  const logIsQuiet = !last || now.getTime() - last.getTime() > 14 * DAY_MS;
  checks.push({
    key: 'activity-log',
    title: 'Admin activity is being recorded',
    result: logIsQuiet ? 'warn' : 'pass',
    detail: !last
      ? 'No admin activity has ever been recorded.'
      : logIsQuiet
        ? 'Nothing has been recorded for more than two weeks.'
        : `Last recorded ${formatDay(facts.last_audit_entry_at)}.`,
    fix: logIsQuiet ? 'If you have used the admin area in that time, the log has stopped working.' : null,
    link: { label: 'Open the activity log', to: '/admin/activity-logs' },
    standards: ALL,
  });

  const order = { fail: 0, warn: 1, pass: 2 };
  return checks.sort((a, b) => order[a.result] - order[b.result]);
}

/** `due` = it was done, but it is time to check it again. */
export type ItemState = 'not_started' | 'in_progress' | 'done' | 'due' | 'not_applicable';

/** When a confirmed item needs checking again, or null if it never does. */
export function nextReview(item: ChecklistItem, record: ItemRecord | undefined): Date | null {
  if (!record?.confirmed_at || item.reviewMonths === null) return null;
  const from = new Date(record.confirmed_at);
  const due = new Date(from);
  due.setUTCMonth(due.getUTCMonth() + item.reviewMonths);
  // Jan 31 plus one month would roll into March; use the last day of February.
  if (due.getUTCDate() !== from.getUTCDate()) due.setUTCDate(0);
  return due;
}

export function itemState(item: ChecklistItem, record: ItemRecord | undefined, now: Date = new Date()): ItemState {
  if (!record || record.status === 'not_started') return 'not_started';
  if (record.status === 'in_progress') return 'in_progress';
  // Without a date there is nothing to show an auditor, so it counts as due.
  if (record.status === 'done' && !record.confirmed_at) return 'due';
  const due = nextReview(item, record);
  if (due && due.getTime() <= now.getTime()) return 'due';
  return record.status;
}

export type Answer = 'yes' | 'no' | 'unknown';

/** Yes is saved as `done` and no as `not_applicable`. An answer past its yearly check still counts. */
export function answerTo(questionKey: string, records: ReadonlyMap<string, ItemRecord>): Answer {
  const status = records.get(questionKey)?.status;
  if (status === 'done') return 'yes';
  if (status === 'not_applicable') return 'no';
  return 'unknown';
}

export interface StandardSummary {
  standard: Standard;
  headline: string;
  detail: string;
  /** Null when counting would be misleading because the standard does not apply. */
  progress: { inPlace: number; total: number } | null;
}

/**
 * Deliberately never says "compliant". This page can show what is ready; only
 * an auditor (SOC 2, ISO 27001) or a lawyer (HIPAA) can say more than that.
 */
export function summarizeStandard(
  standard: Standard,
  checks: LiveCheck[] | null,
  records: ReadonlyMap<string, ItemRecord>,
  now: Date = new Date(),
): StandardSummary {
  const answer = answerTo(standard === 'hipaa' ? HIPAA_QUESTION : AUDIT_QUESTION, records);

  if (standard === 'hipaa' && answer !== 'yes') {
    return {
      standard,
      headline: answer === 'no' ? 'Does not apply' : 'Probably does not apply',
      detail:
        answer === 'no'
          ? 'You answered that you do not handle patient information.'
          : 'Answer the first question below to confirm.',
      progress: null,
    };
  }

  const items = CHECKLIST.filter((item) => item.group !== 'decide' && item.standards.includes(standard));
  const states = items
    .map((item) => itemState(item, records.get(item.key), now))
    .filter((state) => state !== 'not_applicable');
  const live = (checks ?? []).filter((check) => check.standards.includes(standard));

  return {
    standard,
    headline: standard === 'hipaa' ? 'Applies to you' : answer === 'no' ? 'Not required' : 'Not certified',
    detail:
      standard === 'hipaa'
        ? 'Have a lawyer review this before you accept patient information.'
        : answer === 'no'
          ? 'You answered that nobody asks for it. The security basics are still worth doing.'
          : standard === 'soc2'
            ? 'Only a CPA firm can issue a SOC 2 report.'
            : 'Only an accredited certifier can issue a certificate.',
    // If the live checks did not load, a count without them would look better than it is.
    progress: checks
      ? {
          inPlace:
            states.filter((state) => state === 'done').length + live.filter((check) => check.result === 'pass').length,
          total: states.length + live.length,
        }
      : null,
  };
}

export function formatDay(value: string | Date | null): string {
  if (!value) return '';
  return new Date(value).toLocaleDateString('en-US', {
    timeZone: 'America/Chicago',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}
