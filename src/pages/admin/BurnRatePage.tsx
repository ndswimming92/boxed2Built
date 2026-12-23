import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase';
import {
  Wallet,
  CalendarClock,
  TrendingDown,
  Plus,
  CreditCard as Edit,
  Trash2,
  Repeat,
  AlertTriangle,
  PieChart as PieChartIcon,
  BarChart3,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
} from 'recharts';
import {
  getSubscriptions,
  createSubscription,
  updateSubscription,
  deleteSubscription,
  getLatestBalance,
  recordBalance,
  computeBurnMetrics,
  fundingProgress,
  FUNDING_CUSHION_MONTHS,
  type FundingPeriod,
  projectBurndown,
  upcomingPayments,
  chargesInMonth,
  subscriptionCostBreakdown,
  monthlyAmount,
  annualAmount,
  cycleLabel,
  getNextDueDate,
  dailyToCover,
  steadyDaily,
  type Subscription,
  type BalanceSnapshot,
} from '../../services/burnRateService';
import SubscriptionFormModal from '../../components/admin/SubscriptionFormModal';
import BalanceUpdateModal from '../../components/admin/BalanceUpdateModal';
import { usePrivacyMode } from '../../contexts/PrivacyModeContext';

// Categorical palette (matches the app's chart colors).
const COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#8b5cf6', '#14b8a6', '#ef4444', '#06b6d4', '#f97316'];

export default function BurnRatePage() {
  const { maskFinancialValue } = usePrivacyMode();
  const [businessId, setBusinessId] = useState<string | null>(null);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  // What-if toggles: ids switched off for simulation only (never saved).
  const [excludedIds, setExcludedIds] = useState<Set<string>>(new Set());
  const [latestBalance, setLatestBalance] = useState<BalanceSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [showSubModal, setShowSubModal] = useState(false);
  const [editingSub, setEditingSub] = useState<Subscription | null>(null);
  const [showBalanceModal, setShowBalanceModal] = useState(false);
  const [fundingPeriod, setFundingPeriod] = useState<FundingPeriod>('next-12-months');

  useEffect(() => {
    const fetchBusinessId = async () => {
      const { data } = await supabase
        .from('business_info')
        .select('id')
        .eq('is_active', true)
        .maybeSingle();
      if (data) setBusinessId(data.id);
      else setLoading(false);
    };
    fetchBusinessId();
  }, []);

  const fetchData = async () => {
    if (!businessId) return;
    setLoading(true);
    try {
      const [subs, balance] = await Promise.all([
        getSubscriptions(businessId),
        getLatestBalance(businessId),
      ]);
      setSubscriptions(subs);
      setLatestBalance(balance);
    } catch (error) {
      console.error('Error loading burn rate data:', error);
      setMessage({ type: 'error', text: 'Failed to load burn rate data' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!businessId) return;
    void (async () => {
      await fetchData();
    })();
  }, [businessId]);

  const currentBalance = latestBalance?.balance ?? 0;

  const scenarioSubs = useMemo(
    () => subscriptions.filter((s) => !excludedIds.has(s.id)),
    [subscriptions, excludedIds]
  );
  const excludedCount = subscriptions.length - scenarioSubs.length;

  const toggleSub = (id: string) =>
    setExcludedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  // Metrics for the real (all-on) setup, used to show the what-if difference.
  const baseline = useMemo(
    () => computeBurnMetrics(subscriptions, currentBalance),
    [subscriptions, currentBalance]
  );

  const metrics = useMemo(
    () => computeBurnMetrics(scenarioSubs, currentBalance),
    [scenarioSubs, currentBalance]
  );

  // Progress of the current balance toward covering every charge still due.
  const funding = useMemo(
    () => fundingProgress(scenarioSubs, currentBalance, fundingPeriod),
    [scenarioSubs, currentBalance, fundingPeriod]
  );

  const burndown = useMemo(
    () => projectBurndown(scenarioSubs, currentBalance),
    [scenarioSubs, currentBalance]
  );

  const upcoming = useMemo(() => upcomingPayments(scenarioSubs, 12), [scenarioSubs]);

  // Month selected on the Upcoming Payments chart; its list follows the what-if toggles.
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
  const selectedCharges = useMemo(
    () => (selectedMonth ? chargesInMonth(scenarioSubs, selectedMonth) : []),
    [scenarioSubs, selectedMonth]
  );
  const selectedMonthLabel = selectedMonth
    ? (() => {
        const [y, m] = selectedMonth.split('-').map(Number);
        return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-US', {
          month: 'long',
          year: 'numeric',
          timeZone: 'UTC',
        });
      })()
    : '';

  const costBreakdown = useMemo(() => subscriptionCostBreakdown(scenarioSubs), [scenarioSubs]);

  const formatCurrency = (value: number, opts?: { decimals?: boolean }) => {
    const formatted = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: opts?.decimals ? 2 : 0,
      maximumFractionDigits: opts?.decimals ? 2 : 0,
    }).format(value);
    return maskFinancialValue(formatted);
  };

  const formatDate = (d: Date | null) =>
    d
      ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
      : '—';

  const runwayLabel = useMemo(() => {
    if (metrics.monthlyBurn <= 0) return 'No burn';
    if (metrics.runwayMonths == null) return '∞';
    if (metrics.runwayMonths >= 24) {
      return `${(metrics.runwayMonths / 12).toFixed(1)} yrs`;
    }
    return `${metrics.runwayMonths.toFixed(1)} mo`;
  }, [metrics]);

  const runwaySeverity = useMemo(() => {
    if (metrics.monthlyBurn <= 0 || metrics.runwayMonths == null) return 'ok';
    if (metrics.runwayMonths < 3) return 'critical';
    if (metrics.runwayMonths < 6) return 'warning';
    return 'ok';
  }, [metrics]);

  const handleSaveSubscription = async (data: Partial<Subscription>) => {
    if (!businessId) return;
    const saved = editingSub
      ? await updateSubscription(editingSub.id, data)
      : await createSubscription(data);
    // The form stays open and says so when this throws.
    if (!saved) throw new Error('The subscription was not saved');
    setShowSubModal(false);
    setEditingSub(null);
    setMessage({ type: 'success', text: 'Subscription saved.' });
    setTimeout(() => setMessage(null), 3000);
    fetchData();
  };

  const handleDeleteSubscription = async (id: string) => {
    if (!confirm('Remove this subscription from your burn rate?')) return;
    const ok = await deleteSubscription(id);
    if (ok) {
      setMessage({ type: 'success', text: 'Subscription removed.' });
      setTimeout(() => setMessage(null), 3000);
      fetchData();
    } else {
      setMessage({ type: 'error', text: 'Failed to remove subscription.' });
    }
  };

  const handleSaveBalance = async (snapshot: Partial<BalanceSnapshot>) => {
    if (!(await recordBalance(snapshot))) throw new Error('The balance was not saved');
    setShowBalanceModal(false);
    setMessage({ type: 'success', text: 'Balance updated.' });
    setTimeout(() => setMessage(null), 3000);
    fetchData();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-600"></div>
      </div>
    );
  }

  const hasBalance = latestBalance != null;
  const hasSubscriptions = subscriptions.length > 0;

  return (
    <div className="max-w-[1600px] mx-auto px-4 sm:px-6">
      {/* Header */}
      <div className="mb-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 mb-1 sm:mb-2">
            Burn Rate &amp; Runway
          </h1>
          <p className="text-sm sm:text-base text-slate-600">
            See how fast your subscriptions burn through your cash — and when it runs out.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowBalanceModal(true)}
            className="px-4 py-2 bg-white text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors flex items-center gap-2"
          >
            <Wallet className="w-5 h-5" />
            <span className="hidden sm:inline">Update Balance</span>
          </button>
          <button
            onClick={() => {
              setEditingSub(null);
              setShowSubModal(true);
            }}
            className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors flex items-center gap-2"
          >
            <Plus className="w-5 h-5" />
            <span className="hidden sm:inline">Add Subscription</span>
          </button>
        </div>
      </div>

      {message && (
        <div
          className={`mb-6 p-4 rounded-lg text-sm ${
            message.type === 'success'
              ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
              : 'bg-red-50 border border-red-200 text-red-800'
          }`}
        >
          {message.text}
        </div>
      )}

      {!hasBalance && (
        <div className="mb-6 p-4 rounded-lg bg-amber-50 border border-amber-200 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-medium text-amber-900">Set your starting balance</p>
            <p className="text-sm text-amber-800">
              Add your total cash on hand with{' '}
              <button
                onClick={() => setShowBalanceModal(true)}
                className="font-semibold underline hover:no-underline"
              >
                Update Balance
              </button>{' '}
              to calculate how long your money will last.
            </p>
          </div>
        </div>
      )}

      {/* Pinned summary: what-if banner + compact stat tiles */}
      <div className="sm:sticky sm:top-[73px] z-20 bg-slate-50 pb-3 mb-3 sm:mb-5 -mx-1 px-1 pt-1">
        {excludedCount > 0 && (
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs sm:text-sm text-amber-900">
            <div>
              <strong>What-if mode:</strong> {excludedCount} subscription
              {excludedCount === 1 ? '' : 's'} off. You'd save{' '}
              <strong>
                {formatCurrency(baseline.monthlyBurn - metrics.monthlyBurn, { decimals: true })}/mo
              </strong>{' '}
              ({formatCurrency(baseline.annualBurn - metrics.annualBurn)}/yr,{' '}
              {formatCurrency(baseline.dailyBurn - metrics.dailyBurn, { decimals: true })}/day).
              {baseline.runwayDays != null && (
                <>
                  {' '}Runway: {baseline.runwayDays} days →{' '}
                  {metrics.runwayDays != null ? `${metrics.runwayDays} days` : 'stable'}.
                </>
              )}
              <span className="text-amber-700"> Simulation only — nothing is saved.</span>
            </div>
            <button
              onClick={() => setExcludedIds(new Set())}
              className="px-3 py-1 bg-white border border-amber-300 rounded-lg hover:bg-amber-100 transition-colors text-xs font-medium"
            >
              Reset
            </button>
          </div>
        )}

        {/* Stat tiles */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 sm:gap-3">
          <div className="bg-white rounded-lg border border-slate-200 px-3 py-2 shadow-sm">
            <p className="text-[11px] text-slate-500">Costs Funded</p>
            <p className={`text-base font-bold leading-tight ${funding.fullyFunded ? 'text-emerald-600' : funding.fraction >= 0.5 ? 'text-amber-600' : 'text-red-600'}`}>
              {maskFinancialValue(`${Math.floor(funding.fraction * 100)}%`)}
            </p>
            <p className="text-[11px] text-slate-400 truncate">
              {funding.period === 'year-end' ? 'thru Dec 31' : 'next 12 mo'} + cushion
            </p>
          </div>
          <div className="bg-white rounded-lg border border-slate-200 px-3 py-2 shadow-sm">
            <p className="text-[11px] text-slate-500">Current Balance</p>
            <p className="text-base font-bold text-slate-900 leading-tight">
              {formatCurrency(currentBalance)}
            </p>
            <p className="text-[11px] text-slate-400 truncate">
              {latestBalance
                ? `as of ${new Date(latestBalance.recorded_at).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    timeZone: 'UTC',
                  })}`
                : 'not set'}
            </p>
          </div>

          <div className="bg-white rounded-lg border border-slate-200 px-3 py-2 shadow-sm">
            <p className="text-[11px] text-slate-500">Monthly Burn</p>
            <p className="text-base font-bold text-slate-900 leading-tight">
              {formatCurrency(metrics.monthlyBurn)}
            </p>
            <p className="text-[11px] text-slate-400 truncate">
              {formatCurrency(metrics.annualBurn)}/yr
            </p>
          </div>

          <div className="bg-white rounded-lg border border-slate-200 px-3 py-2 shadow-sm">
            <p className="text-[11px] text-slate-500">Daily to Cover</p>
            <p className="text-base font-bold text-slate-900 leading-tight">
              {formatCurrency(metrics.dailyToCoverTotal, { decimals: true })}/day
            </p>
            <p className="text-[11px] text-slate-400 truncate">
              avg {formatCurrency(metrics.dailyBurn, { decimals: true })}/day
            </p>
          </div>

          <div
            className={`rounded-lg border px-3 py-2 shadow-sm ${
              runwaySeverity === 'critical'
                ? 'bg-red-50 border-red-200'
                : runwaySeverity === 'warning'
                  ? 'bg-amber-50 border-amber-200'
                  : 'bg-white border-slate-200'
            }`}
          >
            <p className="text-[11px] text-slate-500">Runway</p>
            <p
              className={`text-base font-bold leading-tight ${
                runwaySeverity === 'critical'
                  ? 'text-red-700'
                  : runwaySeverity === 'warning'
                    ? 'text-amber-700'
                    : 'text-slate-900'
              }`}
            >
              {runwayLabel}
            </p>
            <p className="text-[11px] text-slate-400 truncate">
              {metrics.runwayDays != null ? `${metrics.runwayDays} days left` : 'balance stable'}
            </p>
          </div>

          <div className="bg-white rounded-lg border border-slate-200 px-3 py-2 shadow-sm">
            <p className="text-[11px] text-slate-500">Projected Empty</p>
            <p className="text-base font-bold text-slate-900 leading-tight">
              {metrics.zeroDate ? formatDate(metrics.zeroDate) : '—'}
            </p>
            <p className="text-[11px] text-slate-400 truncate">
              {metrics.activeCount} active subscription{metrics.activeCount === 1 ? '' : 's'}
            </p>
          </div>
        </div>
      </div>

      {/* Funding progress — is the balance enough to cover the costs still ahead? */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-6 mb-6 sm:mb-8">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Operating Cost Funding</h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Balance vs. every charge due from today through{' '}
              {funding.period === 'year-end' ? 'Dec 31' : formatDate(funding.periodEnd)}
              {' '}({funding.chargeCount} payment{funding.chargeCount === 1 ? '' : 's'}) plus a{' '}
              {FUNDING_CUSHION_MONTHS}-month cushion.
            </p>
          </div>
          <div className="inline-flex rounded-lg border border-slate-200 p-0.5 text-xs font-medium" role="group" aria-label="Funding period">
            {([
              ['next-12-months', 'Next 12 months'],
              ['year-end', 'Rest of year'],
            ] as const).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setFundingPeriod(value)}
                aria-pressed={fundingPeriod === value}
                className={`px-3 py-1.5 rounded-md transition-colors ${
                  fundingPeriod === value ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-baseline justify-between gap-3 mb-2">
          <span className="text-2xl font-bold text-slate-900">
            {maskFinancialValue(`${Math.floor(funding.fraction * 100)}%`)}
          </span>
          <span className="text-sm text-slate-600 text-right">
            {formatCurrency(funding.balance)} of {formatCurrency(funding.required)}
          </span>
        </div>
        <div
          className="h-4 w-full rounded-full bg-slate-100 overflow-hidden"
          role="progressbar"
          aria-label="Balance as a share of remaining operating costs"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.floor(funding.fraction * 100)}
        >
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              funding.fullyFunded
                ? 'bg-emerald-500'
                : funding.fraction >= 0.5
                  ? 'bg-amber-500'
                  : 'bg-red-500'
            }`}
            style={{ width: `${funding.fraction * 100}%` }}
          />
        </div>
        <p className="text-xs text-slate-500 mt-2">
          Scheduled payments {formatCurrency(funding.scheduled, { decimals: true })} + cushion{' '}
          {formatCurrency(funding.cushion, { decimals: true })} = {formatCurrency(funding.required, { decimals: true })}
        </p>
        <p className="text-sm text-slate-600 mt-2">
          {funding.required <= 0
            ? 'No charges are scheduled in this period.'
            : funding.fullyFunded
              ? `Fully funded. After these payments you'd have ${formatCurrency(funding.surplus, { decimals: true })} left.`
              : `You need ${formatCurrency(funding.shortfall, { decimals: true })} more to cover these costs.`}
        </p>
      </div>

      {/* Burndown projection — headline chart */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 mb-6 sm:mb-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Cash Burndown Projection</h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Balance over time as each subscription comes due
            </p>
          </div>
          <TrendingDown className="w-5 h-5 text-slate-400" />
        </div>
        {hasBalance && hasSubscriptions ? (
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={burndown.points} margin={{ top: 10, right: 16, left: 8, bottom: 0 }}>
                <defs>
                  <linearGradient id="burndownFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10b981" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#10b981" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="label" stroke="#64748b" style={{ fontSize: '12px' }} minTickGap={16} />
                <YAxis
                  stroke="#64748b"
                  style={{ fontSize: '12px' }}
                  tickFormatter={(v: number) => formatCurrency(v)}
                  width={70}
                />
                <Tooltip
                  contentStyle={{ backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: '8px' }}
                  formatter={(value) => [formatCurrency(Number(value), { decimals: true }), 'Balance']}
                />
                <ReferenceLine y={0} stroke="#ef4444" strokeDasharray="4 4" />
                <Area
                  type="monotone"
                  dataKey="balance"
                  stroke="#10b981"
                  strokeWidth={2}
                  fill="url(#burndownFill)"
                  name="Balance"
                  dot={false}
                  activeDot={{ r: 5, strokeWidth: 2, stroke: '#fff' }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="h-80 flex flex-col items-center justify-center text-slate-400 gap-2">
            <TrendingDown className="w-8 h-8" />
            <p>
              {!hasBalance
                ? 'Set your balance to see the projection'
                : 'Add subscriptions to project your burn'}
            </p>
          </div>
        )}
        {metrics.zeroDate && (
          <div className="mt-4 flex items-center gap-2 text-sm text-slate-600">
            <CalendarClock className="w-4 h-4 text-violet-500" />
            At your current burn, your balance reaches{' '}
            <strong className="text-slate-900">$0 around {formatDate(metrics.zeroDate)}</strong>.
          </div>
        )}
      </div>

      {/* Two-up: upcoming payments + cost breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 items-start gap-6 mb-6 sm:mb-8">
        <div className="bg-white rounded-xl border border-slate-200 p-6">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-lg font-semibold text-slate-900">Upcoming Payments (12 mo)</h2>
            <BarChart3 className="w-5 h-5 text-slate-400" />
          </div>
          {hasSubscriptions ? (
            <>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={upcoming}
                  margin={{ top: 10, right: 8, left: 8, bottom: 0 }}
                  style={{ cursor: 'pointer' }}
                  onClick={(state) => {
                    const point = upcoming.find((p) => p.label === state?.activeLabel);
                    if (!point) return;
                    setSelectedMonth((prev) => (prev === point.month ? null : point.month));
                  }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="label" stroke="#64748b" style={{ fontSize: '12px' }} minTickGap={8} />
                  <YAxis
                    stroke="#64748b"
                    style={{ fontSize: '12px' }}
                    tickFormatter={(v: number) => formatCurrency(v)}
                    width={60}
                  />
                  <Tooltip
                    cursor={{ fill: '#f1f5f9' }}
                    contentStyle={{ backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: '8px' }}
                    formatter={(value) => [formatCurrency(Number(value), { decimals: true }), 'Due']}
                  />
                  <Bar dataKey="amount" fill="#3b82f6" radius={[4, 4, 0, 0]} name="Amount due">
                    {upcoming.map((point) => (
                      <Cell
                        key={point.month}
                        fill={
                          selectedMonth == null || point.month === selectedMonth
                            ? '#3b82f6'
                            : '#bfdbfe'
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            {selectedMonth ? (
              <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-semibold text-slate-900">
                    {selectedMonthLabel} ·{' '}
                    {formatCurrency(
                      selectedCharges.reduce((sum, c) => sum + c.amount, 0),
                      { decimals: true }
                    )}{' '}
                    · {selectedCharges.length} payment{selectedCharges.length === 1 ? '' : 's'}
                  </h3>
                  <button
                    onClick={() => setSelectedMonth(null)}
                    className="text-xs text-slate-500 hover:text-slate-700"
                  >
                    Close
                  </button>
                </div>
                {selectedCharges.length > 0 ? (
                  <ul className="divide-y divide-slate-200">
                    {selectedCharges.map((c) => (
                      <li
                        key={`${c.subscriptionId}-${c.date.toISOString()}`}
                        className="flex items-center justify-between py-2 text-sm"
                      >
                        <span className="text-slate-900">
                          <span className="inline-block w-16 text-slate-500">
                            {c.date.toLocaleDateString('en-US', {
                              month: 'short',
                              day: 'numeric',
                              timeZone: 'UTC',
                            })}
                          </span>
                          {c.name}
                        </span>
                        <span className="font-medium text-slate-900">
                          {formatCurrency(c.amount, { decimals: true })}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-slate-500">No payments due this month.</p>
                )}
              </div>
            ) : (
              <p className="mt-3 text-xs text-slate-400">Click a month to see its payments.</p>
            )}
            </>
          ) : (
            <div className="h-72 flex items-center justify-center text-slate-400">
              <p>No subscriptions yet</p>
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-6">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-lg font-semibold text-slate-900">Monthly Cost Breakdown</h2>
            <PieChartIcon className="w-5 h-5 text-slate-400" />
          </div>
          {costBreakdown.length > 0 ? (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={costBreakdown}
                    dataKey="monthly"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={95}
                    paddingAngle={2}
                    label={({ name, percent }) =>
                      Number(percent ?? 0) > 0.06 ? `${name}` : ''
                    }
                    labelLine={false}
                  >
                    {costBreakdown.map((_slice, index) => (
                      <Cell key={index} fill={COLORS[index % COLORS.length]} stroke="#fff" strokeWidth={2} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{ backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: '8px' }}
                    formatter={(value, _n, item) => {
                      const entry = item as { payload?: { billing_cycle?: string } };
                      return [
                        `${formatCurrency(Number(value), { decimals: true })}/mo`,
                        entry?.payload?.billing_cycle
                          ? cycleLabel(entry.payload.billing_cycle as Subscription['billing_cycle'])
                          : 'Monthly',
                      ];
                    }}
                  />
                  <Legend
                    verticalAlign="bottom"
                    height={36}
                    iconType="circle"
                    formatter={(value: string) => (
                      <span style={{ color: '#475569', fontSize: '12px' }}>{value}</span>
                    )}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-72 flex items-center justify-center text-slate-400">
              <p>No subscriptions yet</p>
            </div>
          )}
        </div>
      </div>

      {/* Subscriptions table */}
      <div className="bg-white rounded-xl border border-slate-200 p-6">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Subscriptions</h2>
            <p className="text-sm text-slate-500 mt-0.5">
              {metrics.activeCount} active
              {excludedCount > 0 ? ` of ${subscriptions.length}` : ''} ·{' '}
              {formatCurrency(metrics.monthlyBurn)}/mo · {formatCurrency(metrics.annualBurn)}/yr
            </p>
          </div>
          <button
            onClick={() => {
              setEditingSub(null);
              setShowSubModal(true);
            }}
            className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors flex items-center gap-2 text-sm"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">Add</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-600 uppercase tracking-wider">
                  On
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-600 uppercase tracking-wider">
                  Subscription
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-600 uppercase tracking-wider">
                  Category
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-600 uppercase tracking-wider">
                  Billing
                </th>
                <th className="px-4 py-3 text-right text-xs font-medium text-slate-600 uppercase tracking-wider">
                  Amount
                </th>
                <th className="px-4 py-3 text-right text-xs font-medium text-slate-600 uppercase tracking-wider">
                  Monthly
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-600 uppercase tracking-wider">
                  Next Due
                </th>
                <th className="px-4 py-3 text-right text-xs font-medium text-slate-600 uppercase tracking-wider">
                  Daily
                </th>
                <th className="px-4 py-3 text-right text-xs font-medium text-slate-600 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-200">
              {subscriptions.length > 0 ? (
                subscriptions.map((sub) => (
                  <tr
                    key={sub.id}
                    className={`hover:bg-slate-50 ${excludedIds.has(sub.id) ? 'opacity-50' : ''}`}
                  >
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={!excludedIds.has(sub.id)}
                        aria-label={`Include ${sub.name} in totals`}
                        onClick={() => toggleSub(sub.id)}
                        className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                          excludedIds.has(sub.id) ? 'bg-slate-300' : 'bg-emerald-600'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                            excludedIds.has(sub.id) ? 'translate-x-0.5' : 'translate-x-4'
                          }`}
                        />
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-sm font-medium text-slate-900">{sub.name}</div>
                      {sub.description && (
                        <div className="text-xs text-slate-500">{sub.description}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-600">
                      {sub.category ? (
                        <span className="px-2 py-1 bg-slate-100 rounded text-xs">{sub.category}</span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <Repeat className="w-3.5 h-3.5 text-slate-400" />
                        {cycleLabel(sub.billing_cycle)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-900 text-right font-medium">
                      {formatCurrency(sub.amount, { decimals: true })}
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-600 text-right">
                      {formatCurrency(monthlyAmount(sub), { decimals: true })}
                      <span className="block text-xs text-slate-400">
                        {formatCurrency(annualAmount(sub))}/yr
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-600 whitespace-nowrap">
                      {(() => {
                        const next = getNextDueDate(sub);
                        return next
                          ? next.toLocaleDateString('en-US', {
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric',
                              timeZone: 'UTC',
                            })
                          : '—';
                      })()}
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-900 text-right whitespace-nowrap">
                      {(() => {
                        const toCover = dailyToCover(sub);
                        return toCover != null ? formatCurrency(toCover, { decimals: true }) : '—';
                      })()}
                      <span className="block text-xs text-slate-400">
                        avg {formatCurrency(steadyDaily(sub), { decimals: true })}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => {
                            setEditingSub(sub);
                            setShowSubModal(true);
                          }}
                          className="p-1 text-blue-600 hover:bg-blue-50 rounded transition-colors"
                          title="Edit"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteSubscription(sub.id)}
                          className="p-1 text-red-600 hover:bg-red-50 rounded transition-colors"
                          title="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-slate-500">
                    No subscriptions yet. Click "Add Subscription" to start tracking your burn rate.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {businessId && (
        <SubscriptionFormModal
          isOpen={showSubModal}
          onClose={() => {
            setShowSubModal(false);
            setEditingSub(null);
          }}
          onSave={handleSaveSubscription}
          subscription={editingSub}
          businessId={businessId}
        />
      )}

      {businessId && (
        <BalanceUpdateModal
          isOpen={showBalanceModal}
          onClose={() => setShowBalanceModal(false)}
          onSave={handleSaveBalance}
          businessId={businessId}
          currentBalance={latestBalance?.balance ?? null}
        />
      )}
    </div>
  );
}
