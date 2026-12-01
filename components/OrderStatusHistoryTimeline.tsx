import React, { useMemo, useState } from 'react';
import {
  ClipboardList,
  Settings,
  Truck,
  CheckCircle2,
  XCircle,
  Clock,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { Order, OrderStatusHistoryEntry } from '../types';

interface OrderStatusHistoryTimelineProps {
  order: Order;
}

type StageKey = 'PENDING' | 'PROCESSING' | 'DISPATCHED' | 'DELIVERED' | 'CANCELLED';
type StageState = 'completed' | 'current' | 'upcoming' | 'cancelled';

interface ResolvedStage {
  key: StageKey;
  label: string;
  description: string;
  state: StageState;
  timestamp: string;
  timestampSource: 'recorded' | 'order_date' | 'estimated' | 'pending';
  actor?: string;
  location?: string;
  notes?: string;
}

const STAGE_ORDER: Record<Exclude<StageKey, 'CANCELLED'>, number> = {
  PENDING: 0,
  PROCESSING: 1,
  DISPATCHED: 2,
  DELIVERED: 3,
};

function normalizeToStageKey(rawStatus?: string): StageKey {
  const s = (rawStatus || 'PENDING').trim().toUpperCase();
  if (s === 'CANCELLED' || s === 'CANCELED') return 'CANCELLED';
  if (s === 'DELIVERED' || s === 'COMPLETED') return 'DELIVERED';
  if (
    s === 'SHIPPED' ||
    s === 'DISPATCHED' ||
    s === 'IN_TRANSIT' ||
    s === 'PICKED_UP' ||
    s === 'OUT_FOR_DELIVERY'
  ) {
    return 'DISPATCHED';
  }
  if (s === 'PROCESSING' || s === 'PACKED' || s === 'PACKAGED' || s === 'PREPARING') {
    return 'PROCESSING';
  }
  return 'PENDING';
}

function parseOrderAnchorDate(order: Order): Date | null {
  if (!order.date) return null;
  const candidate = `${order.date} ${order.time || '09:00'}`.trim();
  const parsed = new Date(candidate);
  if (!isNaN(parsed.getTime())) return parsed;

  const isoCandidate = `${order.date}T${order.time || '09:00'}`;
  const isoParsed = new Date(isoCandidate);
  if (!isNaN(isoParsed.getTime())) return isoParsed;

  const dateOnly = new Date(order.date);
  if (!isNaN(dateOnly.getTime())) return dateOnly;

  return null;
}

function formatReadableTimestamp(d: Date): string {
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function parseEntryTimestampMs(ts?: string): number {
  if (!ts) return 0;
  const d = new Date(ts);
  if (!isNaN(d.getTime())) return d.getTime();
  return 0;
}

export const OrderStatusHistoryTimeline: React.FC<OrderStatusHistoryTimelineProps> = ({
  order,
}) => {
  const [showRawLogs, setShowRawLogs] = useState(false);

  const normalizedOrderStatus = normalizeToStageKey(order.status);
  const isCancelled = normalizedOrderStatus === 'CANCELLED';

  const recordedEntriesChronological = useMemo(() => {
    const raw = Array.isArray(order.statusHistory) ? [...order.statusHistory] : [];
    return raw.sort((a, b) => {
      const aMs = parseEntryTimestampMs(a.timestamp);
      const bMs = parseEntryTimestampMs(b.timestamp);
      if (aMs && bMs && aMs !== bMs) return aMs - bMs;
      return 0;
    });
  }, [order.statusHistory]);

  const stages = useMemo<ResolvedStage[]>(() => {
    const anchorDate = parseOrderAnchorDate(order);

    // Map recorded statusHistory entries by canonical stage (keep the latest or first matching transition)
    const entryByStage = new Map<StageKey, OrderStatusHistoryEntry>();
    recordedEntriesChronological.forEach((entry) => {
      const key = normalizeToStageKey(entry.status);
      entryByStage.set(key, entry);
    });

    // Also inspect carrier checkpoints on the Order record as secondary real evidence for Dispatched/Delivered
    const checkpoints = order.carrierData?.checkpoints || [];
    const dispatchCheckpoint = checkpoints.find((cp) => {
      const s = (cp.status || '').toUpperCase();
      return s === 'PICKED_UP' || s === 'IN_TRANSIT' || s === 'OUT_FOR_DELIVERY' || s === 'SHIPPED';
    });
    const deliveredCheckpoint = checkpoints.find(
      (cp) => (cp.status || '').toUpperCase() === 'DELIVERED'
    );

    // Determine highest non-cancelled progress reached
    let highestProgressIdx = isCancelled ? 0 : STAGE_ORDER[normalizedOrderStatus];
    if (isCancelled) {
      // Infer how far the order got before cancellation from recorded history / carrier data
      if (entryByStage.has('DISPATCHED') || order.trackingNumber || dispatchCheckpoint) {
        highestProgressIdx = STAGE_ORDER.DISPATCHED;
      } else if (entryByStage.has('PROCESSING')) {
        highestProgressIdx = STAGE_ORDER.PROCESSING;
      } else {
        highestProgressIdx = STAGE_ORDER.PENDING;
      }
    }

    const baseDefinitions: Array<{
      key: Exclude<StageKey, 'CANCELLED'>;
      label: string;
      defaultDesc: string;
      defaultLocation: string;
      offsetHours: number;
    }> = [
      {
        key: 'PENDING',
        label: 'Pending',
        defaultDesc: 'Order received and payment/inventory verification logged.',
        defaultLocation: 'Dhaka Checkout Gateway',
        offsetHours: 0,
      },
      {
        key: 'PROCESSING',
        label: 'Processing',
        defaultDesc: 'Garment sizing inspected, quality checked, and prepared for dispatch.',
        defaultLocation: 'StreetThreadX Fulfillment Hub',
        offsetHours: 3,
      },
      {
        key: 'DISPATCHED',
        label: 'Dispatched',
        defaultDesc: order.trackingNumber
          ? `Handed over to ${order.trackingProvider || order.carrierData?.carrierName || 'courier'} (${order.trackingNumber}).`
          : `Handed over to ${order.trackingProvider || order.carrierData?.carrierName || 'courier partner'} for transit.`,
        defaultLocation:
          order.carrierCurrentLocation ||
          order.carrierData?.currentLocation ||
          dispatchCheckpoint?.location ||
          'Tejgaon Logistics Hub',
        offsetHours: 8,
      },
      {
        key: 'DELIVERED',
        label: 'Delivered',
        defaultDesc: 'Parcel delivered and confirmed at recipient destination.',
        defaultLocation: order.shippingAddress || 'Customer Destination',
        offsetHours: 26,
      },
    ];

    const resolved: ResolvedStage[] = baseDefinitions.map((def) => {
      const stepIdx = STAGE_ORDER[def.key];
      const historyEntry = entryByStage.get(def.key);

      let state: StageState = 'upcoming';
      if (isCancelled) {
        state = stepIdx <= highestProgressIdx ? 'completed' : 'upcoming';
      } else if (normalizedOrderStatus === 'DELIVERED') {
        state = 'completed';
      } else if (stepIdx < highestProgressIdx) {
        state = 'completed';
      } else if (stepIdx === highestProgressIdx) {
        state = 'current';
      } else {
        state = 'upcoming';
      }

      let timestamp = 'Awaiting stage';
      let timestampSource: ResolvedStage['timestampSource'] = 'pending';
      let actor = historyEntry?.updatedBy;
      let location: string | undefined = def.defaultLocation;
      let notes = historyEntry?.notes;

      if (historyEntry?.timestamp) {
        timestamp = historyEntry.timestamp;
        timestampSource = 'recorded';
      } else if (def.key === 'PENDING' && anchorDate) {
        timestamp = formatReadableTimestamp(anchorDate);
        timestampSource = 'order_date';
        if (!actor && order.customerName) {
          actor = order.customerName;
        }
      } else if (def.key === 'PENDING' && order.date) {
        timestamp = `${order.date}${order.time ? ` · ${order.time}` : ''}`;
        timestampSource = 'order_date';
      } else if (def.key === 'DISPATCHED' && dispatchCheckpoint?.timestamp) {
        timestamp = dispatchCheckpoint.timestamp;
        timestampSource = 'recorded';
        location = dispatchCheckpoint.location || dispatchCheckpoint.hub || location;
        notes = notes || dispatchCheckpoint.description;
      } else if (def.key === 'DELIVERED' && deliveredCheckpoint?.timestamp) {
        timestamp = deliveredCheckpoint.timestamp;
        timestampSource = 'recorded';
        location = deliveredCheckpoint.location || deliveredCheckpoint.hub || location;
        notes = notes || deliveredCheckpoint.description;
      } else if (state !== 'upcoming') {
        if (def.key === 'DISPATCHED' && order.lastCarrierSync) {
          timestamp = order.lastCarrierSync;
          timestampSource = 'recorded';
        } else if (anchorDate) {
          const derived = new Date(anchorDate.getTime() + def.offsetHours * 3600 * 1000);
          const now = new Date();
          const clamped = derived.getTime() > now.getTime() ? now : derived;
          timestamp = formatReadableTimestamp(clamped);
          timestampSource = 'estimated';
        } else {
          timestamp = order.date || 'Recorded on order';
          timestampSource = 'order_date';
        }
      } else if (def.key === 'DELIVERED' && order.carrierEta) {
        timestamp = `Est. ${order.carrierEta}`;
        timestampSource = 'pending';
      }

      return {
        key: def.key,
        label: def.label,
        description: def.defaultDesc,
        state,
        timestamp,
        timestampSource,
        actor,
        location: state === 'upcoming' ? undefined : location,
        notes,
      };
    });

    if (isCancelled) {
      const cancelEntry = entryByStage.get('CANCELLED');
      resolved.push({
        key: 'CANCELLED',
        label: 'Cancelled',
        description: 'Order was cancelled before final delivery.',
        state: 'cancelled',
        timestamp:
          cancelEntry?.timestamp ||
          (anchorDate ? formatReadableTimestamp(anchorDate) : order.date || 'Recorded'),
        timestampSource: cancelEntry?.timestamp ? 'recorded' : 'order_date',
        actor: cancelEntry?.updatedBy,
        notes: cancelEntry?.notes,
      });
    }

    return resolved;
  }, [order, recordedEntriesChronological, isCancelled, normalizedOrderStatus]);

  const completedStagesCount = stages.filter(
    (s) => s.key !== 'CANCELLED' && (s.state === 'completed' || s.state === 'current')
  ).length;

  const renderStageIcon = (key: StageKey, state: StageState) => {
    const iconSize = 15;
    if (key === 'CANCELLED' || state === 'cancelled') {
      return <XCircle size={iconSize} />;
    }
    if (key === 'PENDING') return <ClipboardList size={iconSize} />;
    if (key === 'PROCESSING') return <Settings size={iconSize} />;
    if (key === 'DISPATCHED') return <Truck size={iconSize} />;
    return <CheckCircle2 size={iconSize} />;
  };

  return (
    <section
      id="order-status-history-timeline"
      data-testid="order-status-history-timeline"
      className="border border-zinc-200 dark:border-slate-800 bg-white dark:bg-slate-950/80 p-5 sm:p-6 mb-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-zinc-200 dark:border-slate-800">
        <div>
          <h3 className="text-sm font-bold uppercase tracking-wider text-zinc-900 dark:text-white">
            Order Status History
          </h3>
          <p className="text-xs text-zinc-500 dark:text-slate-400 mt-0.5">
            Stage-by-stage fulfillment progression and recorded timestamps for #{order.id}
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
          <span className={isCancelled ? 'text-rose-600 dark:text-rose-400 font-semibold' : 'text-zinc-600 dark:text-slate-300'}>
            {isCancelled
              ? 'Order Cancelled'
              : `${completedStagesCount} of 4 stages reached`}
          </span>
          {recordedEntriesChronological.length > 0 && (
            <button
              type="button"
              onClick={() => setShowRawLogs((prev) => !prev)}
              className="inline-flex items-center gap-1 text-zinc-900 dark:text-[#4da6ff] hover:underline transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>
                {showRawLogs
                  ? 'Hide Activity Log'
                  : `Activity Log (${recordedEntriesChronological.length})`}
              </span>
              {showRawLogs ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </button>
          )}
        </div>
      </div>

      {/* Stage Timeline */}
      <ol className="mt-5 space-y-0" aria-label="Order fulfillment status timeline">
        {stages.map((stage, index) => {
          const isLast = index === stages.length - 1;

          const nodeClasses =
            stage.state === 'cancelled'
              ? 'border-rose-500/60 bg-rose-500/10 text-rose-600 dark:text-rose-400'
              : stage.state === 'completed'
              ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
              : stage.state === 'current'
              ? 'border-zinc-900 dark:border-[#0055ff] bg-[#FAEDEB] dark:bg-[#0055ff]/20 text-zinc-900 dark:text-[#4da6ff]'
              : 'border-zinc-200 dark:border-slate-800 bg-zinc-50 dark:bg-slate-900 text-zinc-400 dark:text-slate-500';

          const lineClasses =
            stage.state === 'completed'
              ? 'bg-emerald-500/40'
              : stage.state === 'current'
              ? 'bg-zinc-900/30 dark:bg-[#0055ff]/40'
              : 'bg-zinc-200 dark:bg-slate-800';

          const stateLabel =
            stage.state === 'cancelled'
              ? 'Cancelled'
              : stage.state === 'completed'
              ? 'Completed'
              : stage.state === 'current'
              ? 'Current Stage'
              : 'Upcoming';

          const stateTextClass =
            stage.state === 'cancelled'
              ? 'text-rose-600 dark:text-rose-400'
              : stage.state === 'completed'
              ? 'text-emerald-600 dark:text-emerald-400'
              : stage.state === 'current'
              ? 'text-zinc-900 dark:text-[#4da6ff]'
              : 'text-zinc-400 dark:text-slate-500';

          return (
            <li
              key={stage.key}
              data-testid={`status-history-stage-${stage.key.toLowerCase()}`}
              className="relative flex gap-4"
            >
              {/* Rail Column */}
              <div className="flex flex-col items-center shrink-0">
                <div
                  className={`w-8 h-8 border flex items-center justify-center shrink-0 transition-colors ${nodeClasses}`}
                >
                  {renderStageIcon(stage.key, stage.state)}
                </div>
                {!isLast && <div className={`w-px flex-1 my-1 min-h-[24px] ${lineClasses}`} />}
              </div>

              {/* Content Column */}
              <div className={`flex-1 min-w-0 ${isLast ? 'pb-1' : 'pb-6'}`}>
                <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 sm:gap-4">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span
                      className={`text-sm font-bold tracking-tight ${
                        stage.state === 'upcoming' ? 'text-zinc-400 dark:text-slate-400' : 'text-zinc-900 dark:text-white'
                      }`}
                    >
                      {stage.label}
                    </span>
                    <span className="text-zinc-300 dark:text-slate-600" aria-hidden="true">
                      ·
                    </span>
                    <span className={`text-xs font-semibold uppercase tracking-wider ${stateTextClass}`}>
                      {stateLabel}
                    </span>
                  </div>

                  <div className="inline-flex items-center gap-1.5 text-xs font-mono tabular-nums shrink-0">
                    <Clock
                      size={12}
                      className={stage.state === 'upcoming' ? 'text-zinc-400 dark:text-slate-600' : 'text-zinc-500 dark:text-slate-400'}
                      aria-hidden="true"
                    />
                    <span
                      className={
                        stage.state === 'upcoming' ? 'text-zinc-400 dark:text-slate-500' : 'text-zinc-700 dark:text-slate-200 font-medium'
                      }
                    >
                      {stage.timestamp}
                    </span>
                  </div>
                </div>

                <p
                  className={`text-xs mt-1 leading-relaxed ${
                    stage.state === 'upcoming' ? 'text-zinc-400 dark:text-slate-500' : 'text-zinc-600 dark:text-slate-300'
                  }`}
                >
                  {stage.notes || stage.description}
                </p>

                {(stage.location || stage.actor || stage.timestampSource === 'estimated') && (
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-zinc-500 dark:text-slate-400 font-mono mt-1.5">
                    {stage.location && <span>{stage.location}</span>}
                    {stage.location && stage.actor && (
                      <span className="text-zinc-300 dark:text-slate-600" aria-hidden="true">
                        ·
                      </span>
                    )}
                    {stage.actor && <span>Updated by {stage.actor}</span>}
                    {stage.timestampSource === 'estimated' && (
                      <>
                        {(stage.location || stage.actor) && (
                          <span className="text-zinc-300 dark:text-slate-600" aria-hidden="true">
                            ·
                          </span>
                        )}
                        <span className="text-zinc-400 dark:text-slate-500">Derived from order timestamp</span>
                      </>
                    )}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      {/* Expandable Raw Recorded Status Audit Entries from Firestore */}
      {showRawLogs && recordedEntriesChronological.length > 0 && (
        <div className="mt-5 pt-4 border-t border-zinc-200 dark:border-slate-800 space-y-2.5">
          <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-slate-400">
            Recorded Transition Audit Log ({recordedEntriesChronological.length})
          </div>
          <div className="divide-y divide-zinc-200 dark:divide-slate-800/80 border border-zinc-200 dark:border-slate-800 bg-zinc-50 dark:bg-slate-900/40">
            {recordedEntriesChronological.map((entry) => (
              <div
                key={entry.id}
                className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap font-mono">
                    {entry.previousStatus && (
                      <>
                        <span className="text-zinc-400 dark:text-slate-500">{entry.previousStatus}</span>
                        <span className="text-zinc-400 dark:text-slate-600">→</span>
                      </>
                    )}
                    <span className="font-bold text-zinc-900 dark:text-white">{entry.status}</span>
                    <span className="text-zinc-400 dark:text-slate-600">·</span>
                    <span className="text-zinc-500 dark:text-slate-400">{entry.updatedBy}</span>
                  </div>
                  {entry.notes && (
                    <p className="text-zinc-500 dark:text-slate-400 text-[11px] mt-0.5">{entry.notes}</p>
                  )}
                </div>
                <div className="text-[11px] font-mono text-zinc-600 dark:text-slate-300 tabular-nums shrink-0">
                  {entry.timestamp}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
