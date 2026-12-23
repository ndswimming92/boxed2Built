import { useEffect, useState } from 'react';
import {
  FileText,
  Upload,
  Search,
  Filter,
  X,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  CheckCircle,
  AlertTriangle,
  User,
  Calendar,
  Activity,
  RefreshCw,
} from 'lucide-react';
import {
  getAuditLogs,
  exportAuditLogs,
  downloadCSV,
  getAuditLogStats,
  getSecurityAlerts,
  logAction,
  type AuditLog,
  type AuditLogFilters,
  type ActionType,
  type LogStatus,
  type AuditLogStats,
  type AuditAlert,
} from '../../services/auditLogService';

const ACTION_TYPES: ActionType[] = [
  'CREATE',
  'UPDATE',
  'DELETE',
  'ARCHIVE',
  'RESTORE',
  'LOGIN',
  'LOGOUT',
  'EXPORT',
  'IMPORT',
  'SEND_EMAIL',
  'UPLOAD',
  'DOWNLOAD',
];

const TABLE_NAMES = [
  'business_info',
  'services',
  'service_areas',
  'reviews',
  'gallery_items',
  'jobs',
  'invoices',
  'business_goals',
  'form_inquiries',
  'notification_bar',
  'tax_settings',
];

const DATE_PRESETS = [
  { label: 'Today', value: 'today' },
  { label: 'Last 7 days', value: '7days' },
  { label: 'Last 30 days', value: '30days' },
  { label: 'Last 90 days', value: '90days' },
  { label: 'All time', value: 'all' },
];

const DEFAULT_DATE_PRESET = '30days';

const getDateFromPreset = (preset: string): string | null => {
  const now = new Date();
  switch (preset) {
    case 'today':
      return new Date(now.setHours(0, 0, 0, 0)).toISOString();
    case '7days':
      return new Date(now.setDate(now.getDate() - 7)).toISOString();
    case '30days':
      return new Date(now.setDate(now.getDate() - 30)).toISOString();
    case '90days':
      return new Date(now.setDate(now.getDate() - 90)).toISOString();
    case 'all':
      return null;
    default:
      return null;
  }
};

const getEffectiveDateFilters = (datePreset: string, pendingFilters: AuditLogFilters) => {
  const presetDateFrom = getDateFromPreset(datePreset) || undefined;
  const hasCustomDateSelection =
    Boolean(pendingFilters.dateTo) ||
    (pendingFilters.dateFrom !== undefined && pendingFilters.dateFrom !== presetDateFrom);

  if (hasCustomDateSelection) {
    return {
      dateFrom: pendingFilters.dateFrom,
      dateTo: pendingFilters.dateTo,
    };
  }

  return {
    dateFrom: presetDateFrom,
    dateTo: undefined,
  };
};

export default function ActivityLogsPage() {
  const initialDateFrom = getDateFromPreset(DEFAULT_DATE_PRESET) || undefined;

  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [stats, setStats] = useState<AuditLogStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [total, setTotal] = useState(0);
  const [alerts, setAlerts] = useState<AuditAlert[]>([]);
  const [page, setPage] = useState(0);
  const [expandedLog, setExpandedLog] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);

  const [filters, setFilters] = useState<AuditLogFilters>({
    limit: 50,
    offset: 0,
    dateFrom: initialDateFrom,
  });

  const [tempFilters, setTempFilters] = useState<AuditLogFilters>({
    dateFrom: initialDateFrom,
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [datePreset, setDatePreset] = useState(DEFAULT_DATE_PRESET);

  const loadLogs = async () => {
    try {
      setLoading(true);
      const result = await getAuditLogs(filters);
      setLogs(result.logs);
      setTotal(result.total);

      await logAction({
        actionType: 'VIEW',
        tableName: 'admin_audit_logs',
        status: 'success',
        metadata: {
          operation: 'audit_logs_read',
          returned_count: result.logs.length,
          filter_summary: {
            actionType: filters.actionType,
            tableName: filters.tableName,
            status: filters.status,
            hasSearchQuery: Boolean(filters.searchQuery),
          },
        },
      });
    } catch (error) {
      console.error('Error loading logs:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadStats = async () => {
    try {
      const statsData = await getAuditLogStats(filters.dateFrom, filters.dateTo);
      setStats(statsData);
    } catch (error) {
      console.error('Error loading stats:', error);
    }
  };

  const loadAlerts = async () => {
    const securityAlerts = await getSecurityAlerts();
    setAlerts(securityAlerts);
  };

  useEffect(() => {
    void (async () => {
      await Promise.all([loadLogs(), loadStats(), loadAlerts()]);
    })();
  }, [filters]);

  const handleSearch = () => {
    const effectiveDateFilters = getEffectiveDateFilters(datePreset, tempFilters);

    setFilters({
      ...filters,
      ...tempFilters,
      ...effectiveDateFilters,
      searchQuery,
      offset: 0,
    });
    setPage(0);
  };

  const handleClearFilters = () => {
    setSearchQuery('');
    setDatePreset(DEFAULT_DATE_PRESET);
    const dateFrom = getDateFromPreset(DEFAULT_DATE_PRESET);
    setFilters({
      limit: 50,
      offset: 0,
      dateFrom: dateFrom || undefined,
    });
    setTempFilters({
      dateFrom: dateFrom || undefined,
    });
    setPage(0);
  };

  const handleDatePresetChange = (preset: string) => {
    setDatePreset(preset);
    const dateFrom = getDateFromPreset(preset);
    setTempFilters((prev) => ({
      ...prev,
      dateFrom: dateFrom || undefined,
      dateTo: undefined,
    }));
  };

  const handleExport = async () => {
    try {
      setExporting(true);
      const csvContent = await exportAuditLogs(filters);
      const filename = `audit-logs-${new Date().toISOString().split('T')[0]}.csv`;
      downloadCSV(csvContent, filename);
      await logAction({
        actionType: 'EXPORT',
        tableName: 'admin_audit_logs',
        recordIdentifier: filename,
        status: 'success',
        metadata: {
          operation: 'audit_logs_export',
          filters,
        },
      });
    } catch (error) {
      console.error('Error exporting logs:', error);
      alert('Failed to export logs');
    } finally {
      setExporting(false);
    }
  };

  const handleNextPage = () => {
    const newPage = page + 1;
    setPage(newPage);
    setFilters({
      ...filters,
      offset: newPage * (filters.limit || 50),
    });
  };

  const handlePrevPage = () => {
    const newPage = Math.max(0, page - 1);
    setPage(newPage);
    setFilters({
      ...filters,
      offset: newPage * (filters.limit || 50),
    });
  };

  const toggleLogExpansion = (logId: string) => {
    setExpandedLog(expandedLog === logId ? null : logId);
  };

  const getStatusIcon = (status: LogStatus) => {
    switch (status) {
      case 'success':
        return <CheckCircle className="w-4 h-4 text-green-600" />;
      case 'error':
        return <AlertCircle className="w-4 h-4 text-red-600" />;
      case 'warning':
        return <AlertTriangle className="w-4 h-4 text-yellow-600" />;
    }
  };

  const getStatusBadgeColor = (status: LogStatus) => {
    switch (status) {
      case 'success':
        return 'bg-green-100 text-green-800';
      case 'error':
        return 'bg-red-100 text-red-800';
      case 'warning':
        return 'bg-yellow-100 text-yellow-800';
    }
  };

  const getActionBadgeColor = (action: ActionType) => {
    switch (action) {
      case 'CREATE':
        return 'bg-blue-100 text-blue-800';
      case 'UPDATE':
        return 'bg-purple-100 text-purple-800';
      case 'DELETE':
        return 'bg-red-100 text-red-800';
      case 'ARCHIVE':
        return 'bg-gray-100 text-gray-800';
      case 'LOGIN':
        return 'bg-green-100 text-green-800';
      case 'LOGOUT':
        return 'bg-gray-100 text-gray-800';
      case 'EXPORT':
        return 'bg-cyan-100 text-cyan-800';
      case 'IMPORT':
        return 'bg-indigo-100 text-indigo-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const formatRelativeTime = (timestamp: string) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins} minute${diffMins > 1 ? 's' : ''} ago`;
    if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
    if (diffDays < 7) return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
    return date.toLocaleDateString();
  };

  const totalPages = Math.ceil(total / (filters.limit || 50));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Activity Logs</h1>
          <p className="mt-1 text-sm text-gray-500">
            Complete audit trail of all administrative actions
          </p>
        </div>
        <button
          onClick={handleExport}
          disabled={exporting}
          className="inline-flex items-center px-4 py-2 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50 self-start sm:self-auto"
        >
          <Upload className="w-4 h-4 mr-2" />
          {exporting ? 'Exporting...' : 'Export CSV'}
        </button>
      </div>

      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-white p-3 sm:p-4 rounded-lg shadow-sm border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs sm:text-sm text-gray-600">Total Logs</p>
                <p className="text-xl sm:text-2xl font-bold text-gray-900">{stats.totalLogs}</p>
              </div>
              <Activity className="w-6 h-6 sm:w-8 sm:h-8 text-blue-600" />
            </div>
          </div>
          <div className="bg-white p-3 sm:p-4 rounded-lg shadow-sm border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs sm:text-sm text-gray-600">Successful</p>
                <p className="text-xl sm:text-2xl font-bold text-green-600">{stats.successCount}</p>
              </div>
              <CheckCircle className="w-6 h-6 sm:w-8 sm:h-8 text-green-600" />
            </div>
          </div>
          <div className="bg-white p-3 sm:p-4 rounded-lg shadow-sm border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs sm:text-sm text-gray-600">Errors</p>
                <p className="text-xl sm:text-2xl font-bold text-red-600">{stats.errorCount}</p>
              </div>
              <AlertCircle className="w-6 h-6 sm:w-8 sm:h-8 text-red-600" />
            </div>
          </div>
          <div className="bg-white p-3 sm:p-4 rounded-lg shadow-sm border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs sm:text-sm text-gray-600">Warnings</p>
                <p className="text-xl sm:text-2xl font-bold text-yellow-600">{stats.warningCount}</p>
              </div>
              <AlertTriangle className="w-6 h-6 sm:w-8 sm:h-8 text-yellow-600" />
            </div>
          </div>
        </div>
      )}

      {alerts.length > 0 && (
        <div className="space-y-2">
          {alerts.map((alertItem) => (
            <div
              key={alertItem.id}
              className="rounded-lg border border-amber-300 bg-amber-50 p-4"
            >
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 text-amber-600" />
                <div>
                  <p className="font-semibold text-amber-900">{alertItem.title}</p>
                  <p className="text-sm text-amber-800">{alertItem.description}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="bg-white rounded-lg shadow-sm border border-gray-200">
        <div className="p-4 border-b border-gray-200">
          <div className="flex flex-col md:flex-row gap-4">
            <div className="flex-1 flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input name="searchQuery"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                  placeholder="Search by user, record, or summary..."
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
              <button
                onClick={handleSearch}
                className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
              >
                Search
              </button>
            </div>
            <button
              onClick={() => setShowFilters(!showFilters)}
              className="inline-flex items-center px-4 py-2 border border-gray-300 rounded-md text-sm font-medium text-gray-700 bg-white hover:bg-gray-50"
            >
              <Filter className="w-4 h-4 mr-2" />
              Filters
              {showFilters ? (
                <ChevronUp className="w-4 h-4 ml-2" />
              ) : (
                <ChevronDown className="w-4 h-4 ml-2" />
              )}
            </button>
            <button
              onClick={loadLogs}
              className="inline-flex items-center px-4 py-2 border border-gray-300 rounded-md text-sm font-medium text-gray-700 bg-white hover:bg-gray-50"
            >
              <RefreshCw className="w-4 h-4 mr-2" />
              Refresh
            </button>
          </div>

          {showFilters && (
            <div className="mt-4 pt-4 border-t border-gray-200 grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Date Range
                </label>
                <select name="datePreset"
                  value={datePreset}
                  onChange={(e) => handleDatePresetChange(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  {DATE_PRESETS.map((preset) => (
                    <option key={preset.value} value={preset.value}>
                      {preset.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Action Type
                </label>
                <select name="actionType"
                  value={tempFilters.actionType || ''}
                  onChange={(e) =>
                    setTempFilters({
                      ...tempFilters,
                      actionType: e.target.value as ActionType | undefined,
                    })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  <option value="">All Actions</option>
                  {ACTION_TYPES.map((action) => (
                    <option key={action} value={action}>
                      {action}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Resource
                </label>
                <select name="tableName"
                  value={tempFilters.tableName || ''}
                  onChange={(e) =>
                    setTempFilters({
                      ...tempFilters,
                      tableName: e.target.value || undefined,
                    })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  <option value="">All Resources</option>
                  {TABLE_NAMES.map((table) => (
                    <option key={table} value={table}>
                      {table.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Status
                </label>
                <select name="status"
                  value={tempFilters.status || ''}
                  onChange={(e) =>
                    setTempFilters({
                      ...tempFilters,
                      status: e.target.value as LogStatus | undefined,
                    })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  <option value="">All Status</option>
                  <option value="success">Success</option>
                  <option value="error">Error</option>
                  <option value="warning">Warning</option>
                </select>
              </div>
              <div className="md:col-span-2 flex items-end gap-2">
                <button
                  onClick={handleSearch}
                  className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
                >
                  Apply Filters
                </button>
                <button
                  onClick={handleClearFilters}
                  className="inline-flex items-center px-4 py-2 border border-gray-300 rounded-md text-sm font-medium text-gray-700 bg-white hover:bg-gray-50"
                >
                  <X className="w-4 h-4 mr-2" />
                  Clear
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          {loading ? (
            <div className="flex justify-center items-center py-12">
              <RefreshCw className="w-8 h-8 text-gray-400 animate-spin" />
            </div>
          ) : logs.length === 0 ? (
            <div className="text-center py-12">
              <FileText className="w-12 h-12 text-gray-400 mx-auto mb-4" />
              <p className="text-gray-500">No activity logs found</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-200">
              {logs.map((log) => (
                <div key={log.id} className="hover:bg-gray-50">
                  <div
                    className="p-4 cursor-pointer"
                    onClick={() => toggleLogExpansion(log.id)}
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex items-start space-x-3 flex-1">
                        <div className="shrink-0 pt-1">
                          {getStatusIcon(log.status)}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <span
                              className={`inline-flex items-center px-2 py-1 rounded text-xs font-medium ${getActionBadgeColor(
                                log.action_type
                              )}`}
                            >
                              {log.action_type}
                            </span>
                            <span className="text-xs text-gray-500">
                              {log.table_name.replace(/_/g, ' ')}
                            </span>
                          </div>
                          <p className="text-sm text-gray-900">{log.changes_summary}</p>
                          <div className="flex items-center gap-4 mt-2 text-xs text-gray-500">
                            <span className="flex items-center gap-1">
                              <User className="w-3 h-3" />
                              {log.user_email}
                            </span>
                            <span className="flex items-center gap-1">
                              <Calendar className="w-3 h-3" />
                              {formatRelativeTime(log.created_at)}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex items-center px-2 py-1 rounded text-xs font-medium ${getStatusBadgeColor(
                            log.status
                          )}`}
                        >
                          {log.status}
                        </span>
                        {expandedLog === log.id ? (
                          <ChevronUp className="w-5 h-5 text-gray-400" />
                        ) : (
                          <ChevronDown className="w-5 h-5 text-gray-400" />
                        )}
                      </div>
                    </div>

                    {expandedLog === log.id && (
                      <div className="mt-4 pt-4 border-t border-gray-200 space-y-3">
                        {log.record_identifier && (
                          <div>
                            <p className="text-xs font-medium text-gray-700">Record</p>
                            <p className="text-sm text-gray-900 mt-1">{log.record_identifier}</p>
                          </div>
                        )}
                        {log.error_message && (
                          <div>
                            <p className="text-xs font-medium text-red-700">Error Message</p>
                            <p className="text-sm text-red-600 mt-1">{log.error_message}</p>
                          </div>
                        )}
                        {(log.old_values || log.new_values) && (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {log.old_values && (
                              <div>
                                <p className="text-xs font-medium text-gray-700 mb-2">
                                  Previous Values
                                </p>
                                <pre className="text-xs bg-gray-50 p-3 rounded border border-gray-200 overflow-auto max-h-64">
                                  {JSON.stringify(log.old_values, null, 2)}
                                </pre>
                              </div>
                            )}
                            {log.new_values && (
                              <div>
                                <p className="text-xs font-medium text-gray-700 mb-2">
                                  New Values
                                </p>
                                <pre className="text-xs bg-gray-50 p-3 rounded border border-gray-200 overflow-auto max-h-64">
                                  {JSON.stringify(log.new_values, null, 2)}
                                </pre>
                              </div>
                            )}
                          </div>
                        )}
                        <div>
                          <p className="text-xs font-medium text-gray-700">Metadata</p>
                          <pre className="text-xs bg-gray-50 p-3 rounded border border-gray-200 mt-1 overflow-auto">
                            {JSON.stringify(
                              {
                                id: log.id,
                                record_id: log.record_id,
                                ip_address: log.ip_address,
                                user_agent: log.user_agent,
                                ...log.metadata,
                              },
                              null,
                              2
                            )}
                          </pre>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {!loading && logs.length > 0 && (
          <div className="px-4 py-3 border-t border-gray-200 flex items-center justify-between">
            <div className="text-sm text-gray-700">
              Showing {page * (filters.limit || 50) + 1} to{' '}
              {Math.min((page + 1) * (filters.limit || 50), total)} of {total} results
            </div>
            <div className="flex gap-2">
              <button
                onClick={handlePrevPage}
                disabled={page === 0}
                className="px-3 py-1 border border-gray-300 rounded text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Previous
              </button>
              <button
                onClick={handleNextPage}
                disabled={page >= totalPages - 1}
                className="px-3 py-1 border border-gray-300 rounded text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
