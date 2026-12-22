import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, AlertTriangle, CheckCircle2, ExternalLink, RefreshCw, XCircle } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { getComplianceFacts, getComplianceItems, saveComplianceItem } from '../../services/complianceService';
import {
  AUDIT_QUESTION,
  CHECKLIST,
  HIPAA_QUESTION,
  STANDARD_LABELS,
  answerTo,
  buildLiveChecks,
  formatDay,
  itemState,
  nextReview,
  summarizeStandard,
  type ItemState,
} from '../../utils/compliance';
import type { ChecklistItem, ComplianceFacts, ItemRecord, ItemStatus, LiveCheck, Standard } from '../../types/compliance';

const STANDARDS: Standard[] = ['hipaa', 'soc2', 'iso27001'];

const RESULT_STYLES = {
  pass: { Icon: CheckCircle2, color: 'text-emerald-600', label: 'OK' },
  warn: { Icon: AlertTriangle, color: 'text-amber-600', label: 'Needs a look' },
  fail: { Icon: XCircle, color: 'text-red-600', label: 'Fix now' },
} as const;

const STATE_STYLES: Record<ItemState, { label: string; badge: string }> = {
  done: { label: 'Done', badge: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  due: { label: 'Check again', badge: 'bg-amber-50 text-amber-800 border-amber-200' },
  in_progress: { label: 'In progress', badge: 'bg-sky-50 text-sky-800 border-sky-200' },
  not_started: { label: 'Not started', badge: 'bg-slate-100 text-slate-700 border-slate-200' },
  not_applicable: { label: "Doesn't apply", badge: 'bg-slate-100 text-slate-600 border-slate-200' },
};

const STATUS_CHOICES: Array<{ value: ItemStatus; label: string }> = [
  { value: 'not_started', label: 'Not started' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'done', label: 'Done' },
  { value: 'not_applicable', label: "Doesn't apply" },
];

const buttonClass =
  'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-semibold border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50';

function StandardTags({ standards }: { standards: Standard[] }) {
  return (
    <span className="flex flex-wrap gap-1.5">
      {standards.map((standard) => (
        <span key={standard} className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-medium">
          {STANDARD_LABELS[standard]}
        </span>
      ))}
    </span>
  );
}

function LiveCheckRow({ check }: { check: LiveCheck }) {
  const { Icon, color, label } = RESULT_STYLES[check.result];
  return (
    <li className="p-4 sm:p-5 flex gap-3" aria-label={check.title}>
      <Icon className={`w-5 h-5 mt-0.5 shrink-0 ${color}`} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <h3 className="font-semibold text-slate-900">{check.title}</h3>
          <span className={`text-sm font-semibold ${color}`}>{label}</span>
        </div>
        <p className="mt-1 text-sm text-slate-700">{check.detail}</p>
        {check.fix && (
          <p className="mt-1 text-sm text-slate-700">
            <span className="font-semibold">What to do: </span>
            {check.fix}
          </p>
        )}
        {check.link && (
          <Link
            to={check.link.to}
            className="mt-2 inline-block text-sm font-semibold text-emerald-700 underline underline-offset-2 hover:text-emerald-900"
          >
            {check.link.label}
          </Link>
        )}
      </div>
    </li>
  );
}

type Save = (item: ChecklistItem, changes: { status?: ItemStatus; note?: string | null }) => Promise<boolean>;

interface ItemProps {
  item: ChecklistItem;
  record: ItemRecord | undefined;
  saving: boolean;
  onSave: Save;
}

function NoteField({ item, record, saving, onSave }: ItemProps) {
  const saved = record?.note ?? '';
  const [note, setNote] = useState(saved);
  const [open, setOpen] = useState(Boolean(saved));
  const [base, setBase] = useState(saved);
  const [replaced, setReplaced] = useState(false);
  const changed = note.trim() !== saved.trim();

  // The saved note changed: by this page's own save, or by someone else and
  // picked up by "Check again". Show it, unless that would lose unsaved typing.
  if (saved !== base) {
    setBase(saved);
    if (note.trim() === base.trim()) {
      setNote(saved);
      setOpen(Boolean(saved));
      setReplaced(false);
    } else {
      setReplaced(changed);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-3 text-sm font-medium text-slate-600 hover:text-slate-900 underline underline-offset-2"
      >
        Add a note
      </button>
    );
  }
  return (
    <div className="mt-3">
      <label htmlFor={`note-${item.key}`} className="block text-xs font-semibold text-slate-600 mb-1">
        Note: what you checked, or where the proof is. Never put passwords here.
      </label>
      <textarea
        id={`note-${item.key}`}
        value={note}
        maxLength={2000}
        rows={2}
        onChange={(event) => setNote(event.target.value)}
        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500"
      />
      {changed && replaced && (
        <div role="status" className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <p>
            {saved
              ? 'This note was changed somewhere else while you were typing. Saving yours replaces it. It now says:'
              : 'This note was removed somewhere else while you were typing. Saving yours puts a note back.'}
          </p>
          {saved && <p className="mt-1 whitespace-pre-wrap break-words font-medium">{saved}</p>}
          <button
            type="button"
            onClick={() => {
              setNote(saved);
              setReplaced(false);
            }}
            className="mt-2 font-semibold underline underline-offset-2"
          >
            {saved ? 'Use the newer note' : 'Discard mine'}
          </button>
        </div>
      )}
      {changed && (
        <button
          type="button"
          disabled={saving}
          onClick={() => onSave(item, { note: note.trim() || null })}
          className="mt-2 px-3 py-1.5 rounded-lg text-sm font-semibold bg-slate-800 text-white hover:bg-slate-900 disabled:opacity-50"
        >
          Save note
        </button>
      )}
    </div>
  );
}

function QuestionCard(props: ItemProps) {
  const { item, record, saving, onSave } = props;
  const state = itemState(item, record);
  const answer = record?.status === 'done' ? 'yes' : record?.status === 'not_applicable' ? 'no' : null;
  const choices: Array<{ value: 'yes' | 'no'; status: ItemStatus; label: string }> = [
    { value: 'no', status: 'not_applicable', label: 'No' },
    { value: 'yes', status: 'done', label: 'Yes' },
  ];
  return (
    <li className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5" aria-label={item.title}>
      <h3 className="font-semibold text-slate-900">{item.title}</h3>
      <p className="mt-1 text-sm text-slate-700">{item.why}</p>
      <p className="mt-1 text-sm text-slate-700">{item.how}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label={`Answer: ${item.title}`}>
        {choices.map((choice) => (
          <button
            key={choice.value}
            type="button"
            disabled={saving}
            aria-pressed={answer === choice.value}
            onClick={() => onSave(item, { status: choice.status })}
            className={
              answer === choice.value
                ? 'px-5 py-2 rounded-lg text-sm font-semibold border border-emerald-600 bg-emerald-600 text-white disabled:opacity-50'
                : `${buttonClass} px-5`
            }
          >
            {choice.label}
          </button>
        ))}
        {record?.confirmed_at && (
          <span className={`text-sm ${state === 'due' ? 'font-semibold text-amber-800' : 'text-slate-600'}`}>
            Answered {formatDay(record.confirmed_at)}
            {state === 'due' && '. Is this still right?'}
          </span>
        )}
      </div>
      <NoteField {...props} />
    </li>
  );
}

function ChecklistCard(props: ItemProps) {
  const { item, record, saving, onSave } = props;
  const state = itemState(item, record);
  const due = nextReview(item, record);
  const style = STATE_STYLES[state];
  return (
    <li className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5" aria-label={item.title}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="font-semibold text-slate-900">{item.title}</h3>
        <span className={`shrink-0 px-2.5 py-0.5 rounded-full border text-xs font-semibold ${style.badge}`}>
          {style.label}
        </span>
      </div>
      <p className="mt-1 text-sm text-slate-700">{item.why}</p>
      <p className="mt-2 text-sm text-slate-700">
        <span className="font-semibold">How: </span>
        {item.how}
      </p>
      {item.link && (
        <a
          href={item.link.href}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-emerald-700 underline underline-offset-2 hover:text-emerald-900"
        >
          {item.link.label}
          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
        </a>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <label htmlFor={`status-${item.key}`} className="sr-only">
          Status of: {item.title}
        </label>
        <select
          id={`status-${item.key}`}
          value={record?.status ?? 'not_started'}
          disabled={saving}
          onChange={(event) => onSave(item, { status: event.target.value as ItemStatus })}
          className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500 disabled:opacity-50"
        >
          {STATUS_CHOICES.map((choice) => (
            <option key={choice.value} value={choice.value}>
              {choice.label}
            </option>
          ))}
        </select>
        {record && record.status !== 'not_started' && record.status !== 'in_progress' && (
          <>
            <button
              type="button"
              disabled={saving}
              onClick={() => onSave(item, { status: record.status })}
              className={buttonClass}
            >
              I checked this today
            </button>
            {record.confirmed_at && (
              <span className="text-sm text-slate-600">
                Checked {formatDay(record.confirmed_at)}
                {due && `. ${state === 'due' ? 'Was due' : 'Next check'} ${formatDay(due)}`}
              </span>
            )}
          </>
        )}
      </div>
      <NoteField {...props} />
      <div className="mt-3">
        <StandardTags standards={item.standards} />
      </div>
    </li>
  );
}

interface Loaded {
  organizationId: string;
  facts: ComplianceFacts | null;
  factsError: string | null;
  records: ItemRecord[];
  recordsError: string | null;
}

const messageOf = (cause: unknown, fallback: string) => (cause instanceof Error ? cause.message : fallback);

// The two halves load separately so one failing does not hide the other.
async function loadAll(organizationId: string): Promise<Loaded> {
  const [facts, records] = await Promise.allSettled([
    getComplianceFacts(organizationId),
    getComplianceItems(organizationId),
  ]);
  return {
    organizationId,
    facts: facts.status === 'fulfilled' ? facts.value : null,
    factsError: facts.status === 'rejected' ? messageOf(facts.reason, 'Failed to run the live checks') : null,
    records: records.status === 'fulfilled' ? records.value : [],
    recordsError: records.status === 'rejected' ? messageOf(records.reason, 'Failed to load the checklist') : null,
  };
}

function ErrorBox({ children }: { children: React.ReactNode }) {
  return (
    <div role="alert" className="mb-6 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
      <AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
      <p>{children}</p>
    </div>
  );
}

export function ComplianceView({ organizationId }: { organizationId: string | null }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [checking, setChecking] = useState(false);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (!organizationId) return;
    let cancelled = false;
    loadAll(organizationId).then((next) => {
      if (!cancelled) setLoaded(next);
    });
    return () => {
      cancelled = true;
    };
  }, [organizationId]);

  const current = loaded && loaded.organizationId === organizationId ? loaded : null;
  const checks = useMemo(() => (current?.facts ? buildLiveChecks(current.facts) : null), [current]);
  const records = useMemo(
    () => new Map((current?.records ?? []).map((record) => [record.item_key, record])),
    [current],
  );

  const recheck = async () => {
    if (!organizationId) return;
    setChecking(true);
    const next = await loadAll(organizationId);
    setLoaded(next);
    setChecking(false);
  };

  const save = useCallback<Save>(
    async (item, changes) => {
      if (!organizationId) return false;
      const previous = records.get(item.key);
      const status = changes.status ?? previous?.status ?? 'not_started';
      // Only picking a status counts as checking it. Editing a note does not.
      const confirmed_at =
        changes.status === undefined
          ? previous?.confirmed_at ?? null
          : status === 'done' || status === 'not_applicable'
            ? new Date().toISOString()
            : null;
      setSavingKey(item.key);
      setSaveError(null);
      try {
        const saved = await saveComplianceItem(
          organizationId,
          item,
          { status, note: changes.note === undefined ? previous?.note ?? null : changes.note, confirmed_at },
          previous,
        );
        setLoaded((state) =>
          state && state.organizationId === organizationId
            ? { ...state, records: [...state.records.filter((row) => row.item_key !== saved.item_key), saved] }
            : state,
        );
        return true;
      } catch (cause) {
        setSaveError(messageOf(cause, 'Failed to save'));
        return false;
      } finally {
        setSavingKey(null);
      }
    },
    [organizationId, records],
  );

  const hipaa = answerTo(HIPAA_QUESTION, records);
  const audit = answerTo(AUDIT_QUESTION, records);
  const problems = checks?.filter((check) => check.result !== 'pass').length ?? 0;

  const renderItems = (group: ChecklistItem['group']) => (
    <ul className="space-y-4">
      {CHECKLIST.filter((item) => item.group === group).map((item) => {
        const Card = group === 'decide' ? QuestionCard : ChecklistCard;
        return (
          <Card
            key={item.key}
            item={item}
            record={records.get(item.key)}
            saving={savingKey !== null}
            onSave={save}
          />
        );
      })}
    </ul>
  );

  return (
    <div className="max-w-5xl">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-2xl">
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 mb-1">Compliance</h1>
          <p className="text-sm sm:text-base text-slate-600">
            How ready you are for HIPAA, SOC 2 and ISO 27001. This page does not certify anything, so don&rsquo;t tell
            customers you are compliant because of it.
          </p>
        </div>
        <button type="button" onClick={recheck} disabled={!current || checking} className={buttonClass}>
          <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} aria-hidden="true" />
          {checking ? 'Checking…' : 'Check again'}
        </button>
      </div>

      {!current ? (
        <p role="status" className="py-12 text-center text-slate-500">
          {organizationId ? 'Running the checks…' : 'No organization is selected.'}
        </p>
      ) : (
        <>
          <ul className="grid gap-4 sm:grid-cols-3 mb-8" aria-label="Standards">
            {STANDARDS.map((standard) => {
              // An unanswered question and an answer that failed to load are not the same thing.
              const summary = current.recordsError ? null : summarizeStandard(standard, checks, records);
              return (
                <li key={standard} className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5">
                  <h2 className="text-sm font-semibold text-slate-600">{STANDARD_LABELS[standard]}</h2>
                  <p className="mt-1 text-lg font-bold text-slate-900">{summary?.headline ?? 'Could not load'}</p>
                  {summary && <p className="mt-1 text-sm text-slate-600">{summary.detail}</p>}
                  {summary?.progress && (
                    <p className="mt-3 text-sm font-semibold text-slate-800">
                      {summary.progress.inPlace} of {summary.progress.total} items in place
                    </p>
                  )}
                </li>
              );
            })}
          </ul>

          <section aria-labelledby="live-checks" className="mb-10">
            <h2 id="live-checks" className="text-xl font-bold text-slate-900">
              Live checks
            </h2>
            {current.factsError ? (
              <div className="mt-4">
                <ErrorBox>{current.factsError}</ErrorBox>
              </div>
            ) : (
              checks && (
                <>
                  <p className="mt-1 mb-4 text-sm text-slate-600">
                    {problems === 0 ? 'Everything here is OK.' : `${problems} of ${checks.length} need attention.`} Read
                    from your database {formatDay(current.facts?.checked_at ?? null)}.
                  </p>
                  <ul className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-200">
                    {checks.map((check) => (
                      <LiveCheckRow key={check.key} check={check} />
                    ))}
                  </ul>
                </>
              )
            )}
          </section>

          {saveError && <ErrorBox>{saveError}</ErrorBox>}

          {current.recordsError ? (
            <ErrorBox>{current.recordsError}</ErrorBox>
          ) : (
            <>
              <section aria-labelledby="decide" className="mb-10">
                <h2 id="decide" className="text-xl font-bold text-slate-900 mb-4">
                  Answer these first
                </h2>
                {renderItems('decide')}
              </section>

              {hipaa === 'yes' && (
                <section aria-labelledby="hipaa-items" className="mb-10">
                  <h2 id="hipaa-items" className="text-xl font-bold text-slate-900 mb-4">
                    Needed for HIPAA
                  </h2>
                  {renderItems('hipaa')}
                </section>
              )}

              <section aria-labelledby="security-items" className="mb-10">
                <h2 id="security-items" className="text-xl font-bold text-slate-900">
                  Security basics
                </h2>
                <p className="mt-1 mb-4 text-sm text-slate-600">
                  Worth doing whether or not you are ever audited. The site can&rsquo;t check these, so update them
                  yourself. Each change is saved in the activity log.
                </p>
                {renderItems('security')}
              </section>

              <section aria-labelledby="audit-items" className="mb-6">
                <h2 id="audit-items" className="text-xl font-bold text-slate-900">
                  For a SOC 2 or ISO 27001 audit
                </h2>
                {audit === 'yes' ? (
                  <div className="mt-4">{renderItems('audit')}</div>
                ) : (
                  <details className="mt-1">
                    <summary className="cursor-pointer text-sm font-semibold text-slate-700 hover:text-slate-900">
                      You only need these if someone requires an audit. Show them anyway
                    </summary>
                    <div className="mt-4">{renderItems('audit')}</div>
                  </details>
                )}
              </section>
            </>
          )}
        </>
      )}
    </div>
  );
}

export default function CompliancePage() {
  const { currentOrganization, currentRole } = useAuth();

  if (currentRole !== 'owner') {
    return (
      <div className="text-center py-12 text-slate-500 bg-white rounded-lg border border-slate-200">
        {currentRole === null ? 'Loading…' : 'This page is only available to the business owner.'}
      </div>
    );
  }
  return <ComplianceView organizationId={currentOrganization?.id ?? null} />;
}
