// src/components/admin/FirebaseDiagnosticsPanel.tsx
// Live Firebase Sync & Rules Diagnostics console inside /admin.
// Adheres to single-elevation hairline surfaces, tabular numerals, and explicit status labels.

import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Copy,
  Check,
  Database,
  ShieldCheck,
  Globe,
  Loader2,
} from 'lucide-react';
import {
  BootstrapSummary,
  DiagnosticStatus,
  FirebaseDiagnosticsReport,
  ensureAdminBootstrap,
  runFirebaseHealthDiagnostics,
} from '../../services/firebaseSyncService';

interface FirebaseDiagnosticsPanelProps {
  adminUser: User;
  bootstrapSummary: BootstrapSummary | null;
  onBootstrapComplete: (summary: BootstrapSummary) => void;
  showToast: (msg: string) => void;
}

function getStatusBadge(status: DiagnosticStatus) {
  if (status === 'pass') {
    return {
      label: 'Connected',
      textClass: 'text-emerald-700 dark:text-emerald-400',
      Icon: CheckCircle2,
    };
  }
  if (status === 'warn') {
    return {
      label: 'Needs Sync',
      textClass: 'text-amber-700 dark:text-amber-400',
      Icon: AlertTriangle,
    };
  }
  return {
    label: 'Blocked',
    textClass: 'text-rose-700 dark:text-rose-400',
    Icon: XCircle,
  };
}

export const FirebaseDiagnosticsPanel: React.FC<FirebaseDiagnosticsPanelProps> = ({
  adminUser,
  bootstrapSummary,
  onBootstrapComplete,
  showToast,
}) => {
  const [report, setReport] = useState<FirebaseDiagnosticsReport | null>(null);
  const [isRunningChecks, setIsRunningChecks] = useState(true);
  const [isSyncingDefaults, setIsSyncingDefaults] = useState(false);
  const [copiedField, setCopiedField] = useState<'uid' | 'host' | null>(null);

  const runChecks = async () => {
    setIsRunningChecks(true);
    try {
      const nextReport = await runFirebaseHealthDiagnostics(adminUser);
      setReport(nextReport);
    } finally {
      setIsRunningChecks(false);
    }
  };

  useEffect(() => {
    runChecks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminUser.uid]);

  const handleInitializeDefaults = async () => {
    setIsSyncingDefaults(true);
    try {
      const summary = await ensureAdminBootstrap(adminUser, { force: true });
      onBootstrapComplete(summary);
      if (summary.errors.length > 0) {
        showToast(summary.errors[0]);
      } else if (summary.seededProductsCount > 0 || summary.seededStoreConfig) {
        const parts: string[] = [];
        if (summary.seededProductsCount > 0) {
          parts.push(`${summary.seededProductsCount} starter products`);
        }
        if (summary.seededStoreConfig) {
          parts.push('default store settings');
        }
        showToast(`Initialized ${parts.join(' and ')}`);
      } else {
        showToast('Admin binding verified — all store defaults already present');
      }
      await runChecks();
    } finally {
      setIsSyncingDefaults(false);
    }
  };

  const handleCopy = async (value: string, field: 'uid' | 'host', label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      showToast(`${label} copied`);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      showToast(value);
    }
  };

  const hostname =
    report?.hostname || (typeof window !== 'undefined' ? window.location.hostname : 'localhost');

  const overallMeta = report ? getStatusBadge(report.overallStatus) : null;

  return (
    <section className="space-y-6">
      {/* Action Toolbar */}
      <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-white">
            <span>Cloudflare Edge, D1 &amp; Firebase Auth Audit</span>
            {overallMeta && (
              <>
                <span className="text-zinc-300 dark:text-zinc-700" aria-hidden="true">
                  ·
                </span>
                <span className={`inline-flex items-center gap-1 text-xs font-medium ${overallMeta.textClass}`}>
                  <overallMeta.Icon className="w-3.5 h-3.5 shrink-0" />
                  {overallMeta.label}
                </span>
              </>
            )}
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Storefront catalog and orders run on Cloudflare D1 with R2 image delivery; Firebase is strictly scoped to Authentication.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={isSyncingDefaults || isRunningChecks}
            onClick={handleInitializeDefaults}
            className="min-h-[42px] px-3.5 py-2 border border-zinc-300 dark:border-zinc-700 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors inline-flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            {isSyncingDefaults ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Database className="w-3.5 h-3.5" />
            )}
            Verify Session &amp; Defaults
          </button>

          <button
            type="button"
            disabled={isRunningChecks}
            onClick={runChecks}
            className="min-h-[42px] px-4 py-2 bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-semibold hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-colors inline-flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRunningChecks ? 'animate-spin' : ''}`} />
            Run Live Check
          </button>
        </div>
      </div>

      {/* 3-Column Identity & Environment Strip (Single Elevation) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
            <span>Bound Admin Account</span>
            <ShieldCheck className="w-4 h-4 text-zinc-400" />
          </div>
          <p className="text-sm font-semibold text-zinc-900 dark:text-white truncate">
            {adminUser.email || 'UID Session'}
          </p>
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800/80 text-xs">
            <code className="font-mono text-[11px] text-zinc-600 dark:text-zinc-400 truncate">
              {adminUser.uid}
            </code>
            <button
              type="button"
              onClick={() => handleCopy(adminUser.uid, 'uid', 'Admin UID')}
              className="min-h-[32px] px-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 inline-flex items-center gap-1 shrink-0 cursor-pointer"
            >
              {copiedField === 'uid' ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              Copy UID
            </button>
          </div>
        </div>

        <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
            <span>Active Deployment Host</span>
            <Globe className="w-4 h-4 text-zinc-400" />
          </div>
          <p className="text-sm font-mono font-semibold text-zinc-900 dark:text-white truncate">
            {hostname}
          </p>
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800/80 text-xs">
            <span className="text-zinc-500 dark:text-zinc-400 truncate">
              Firebase Authorized Domain
            </span>
            <button
              type="button"
              onClick={() => handleCopy(hostname, 'host', 'Hostname')}
              className="min-h-[32px] px-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 inline-flex items-center gap-1 shrink-0 cursor-pointer"
            >
              {copiedField === 'host' ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              Copy Host
            </button>
          </div>
        </div>

        <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
            <span>Auth &amp; Edge Database</span>
            <Database className="w-4 h-4 text-zinc-400" />
          </div>
          <p className="text-sm font-mono font-semibold text-zinc-900 dark:text-white truncate">
            {report?.projectId || 'Connecting...'}
          </p>
          <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800/80 text-xs text-zinc-500 dark:text-zinc-400 truncate">
            <span className="font-mono text-[11px]">{report?.databaseId || 'cloudflare-d1 (streetthreadx-db)'}</span>
          </div>
        </div>
      </div>

      {/* Rules & Operations Matrix Table */}
      <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
            Cloudflare Edge API &amp; Firebase Auth Verification
          </h2>
          {report?.checkedAt && (
            <span className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
              Checked {new Date(report.checkedAt).toLocaleTimeString()}
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                <th className="py-2.5 px-4 sm:px-5">Operation Check</th>
                <th className="py-2.5 px-4">Path</th>
                <th className="py-2.5 px-4">Result</th>
                <th className="py-2.5 px-4 text-right">Latency</th>
                <th className="py-2.5 px-4 sm:px-5">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800 text-xs">
              {isRunningChecks && !report
                ? Array.from({ length: 5 }).map((_, idx) => (
                    <tr key={`skeleton-${idx}`} className="h-11">
                      <td className="py-3 px-4 sm:px-5">
                        <div className="h-3.5 w-40 bg-zinc-200 dark:bg-zinc-800 animate-pulse" />
                      </td>
                      <td className="py-3 px-4">
                        <div className="h-3.5 w-28 bg-zinc-200 dark:bg-zinc-800 animate-pulse" />
                      </td>
                      <td className="py-3 px-4">
                        <div className="h-3.5 w-20 bg-zinc-200 dark:bg-zinc-800 animate-pulse" />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="h-3.5 w-12 ml-auto bg-zinc-200 dark:bg-zinc-800 animate-pulse" />
                      </td>
                      <td className="py-3 px-4 sm:px-5">
                        <div className="h-3.5 w-56 bg-zinc-200 dark:bg-zinc-800 animate-pulse" />
                      </td>
                    </tr>
                  ))
                : report?.checks.map((check) => {
                    const meta = getStatusBadge(check.status);
                    return (
                      <tr
                        key={check.id}
                        className="hover:bg-zinc-50/80 dark:hover:bg-zinc-900/40 transition-colors"
                      >
                        <td className="py-3 px-4 sm:px-5 font-medium text-zinc-900 dark:text-white whitespace-nowrap">
                          {check.label}
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                          {check.path}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1.5 font-medium ${meta.textClass}`}>
                            <meta.Icon className="w-3.5 h-3.5 shrink-0" />
                            {meta.label}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                          {check.latencyMs} ms
                        </td>
                        <td className="py-3 px-4 sm:px-5 text-zinc-600 dark:text-zinc-300">
                          <p>{check.detail}</p>
                          {check.remediation && (
                            <p className="mt-0.5 text-[11px] text-amber-700 dark:text-amber-400">
                              {check.remediation}
                            </p>
                          )}
                        </td>
                      </tr>
                    );
                  })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Auto-Bootstrap Session Summary */}
      {bootstrapSummary && (
        <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-600 dark:text-zinc-400">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-zinc-900 dark:text-white">Session Auto-Sync</span>
            <span aria-hidden="true">·</span>
            <span>
              Admin UID {bootstrapSummary.adminBound ? 'bound' : 'pending'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {bootstrapSummary.seededProductsCount > 0
                ? `Seeded ${bootstrapSummary.seededProductsCount} starter products`
                : 'Catalog already populated'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {bootstrapSummary.seededStoreConfig
                ? 'Initialized default storeConfig'
                : 'storeConfig synced'}
            </span>
          </div>
          <span className="font-mono tabular-nums text-[11px]">
            {new Date(bootstrapSummary.checkedAt).toLocaleTimeString()}
          </span>
        </div>
      )}
    </section>
  );
};

export default FirebaseDiagnosticsPanel;
