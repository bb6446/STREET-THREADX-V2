import React, { useState, useEffect, useRef, useMemo } from 'react';
import { X, ClipboardList, Settings, Package, Truck, CheckCircle, CheckCircle2, PackageCheck, XCircle, AlertCircle, AlertTriangle, Check, Info, HelpCircle, PhoneCall, FileText, Compass, RotateCcw, MapPin, Clock, Volume2, VolumeX, Copy, Search, ShieldCheck, MessageSquare, Plus, Camera, Eye, Maximize2, ZoomIn, Download, Image as ImageIcon, Send, Bell, Filter, ChevronDown, QrCode, Smartphone, ExternalLink, Share2, FileSpreadsheet, BarChart3, Activity, TrendingUp, Zap, CheckSquare } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { updateOrderStatus, updateOrder, fetchOrderById } from '../services/orderService';
import { chatService } from '../services/chatService';
import { auth } from '../firebase';
import { motion, Variants, AnimatePresence } from 'motion/react';
import { toast } from 'sonner';

const containerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.15,
    }
  }
};

const stepVariants: Variants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      type: 'spring',
      stiffness: 100,
      damping: 15
    }
  }
};

const mobileContainerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.12,
    }
  }
};

const mobileStepVariants: Variants = {
  hidden: { opacity: 0, x: -20 },
  visible: {
    opacity: 1,
    x: 0,
    transition: {
      type: 'spring',
      stiffness: 110,
      damping: 14
    }
  }
};

import { OrderStatusHistoryEntry } from '../types';

interface Props {
  status: string;
  isDarkMode: boolean;
  orderId?: string;
  customerEmail?: string;
  customerName?: string;
  statusHistory?: OrderStatusHistoryEntry[];
  previewDevice?: 'auto' | 'desktop' | 'tablet' | 'mobile';
}

interface TimelineStep {
  id: string;
  statusKey: string;
  label: string;
  description: string;
  icon: React.ComponentType<any>;
  checklist: string[];
  narrative: string;
  estDuration: string;
  location: string;
}
 
/**
 * Subtle dispatch broadcast audio trigger synthesized via Web Audio API.
 * Emits a high-tech crystal acoustic 'ping' with a gentle harmonic decay.
 */
export const playSubtleBroadcastPing = (enabled: boolean = true) => {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return;

    const ctx = new AudioContextClass();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const oscHarmonic = ctx.createOscillator();
    const gainNode = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    // Crisp bandpass filter for clean acoustics
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1150, now);
    filter.Q.setValueAtTime(3.2, now);

    // Primary oscillator: clean crystal sine ping
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1046.5, now); // C6 crystal tone
    osc.frequency.exponentialRampToValueAtTime(1318.5, now + 0.05); // slight bright upward bite
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.35); // harmonic resolution

    // Secondary subtle shimmer
    oscHarmonic.type = 'sine';
    oscHarmonic.frequency.setValueAtTime(2093, now); // C7 harmonic overtone
    oscHarmonic.frequency.exponentialRampToValueAtTime(1760, now + 0.22);

    // Soft subtle volume envelope (gentle 14% max amplitude with smooth exponential decay)
    gainNode.gain.setValueAtTime(0.0001, now);
    gainNode.gain.linearRampToValueAtTime(0.14, now + 0.012);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);

    // Audio node routing
    osc.connect(filter);
    oscHarmonic.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(ctx.destination);

    osc.start(now);
    oscHarmonic.start(now);
    osc.stop(now + 0.4);
    oscHarmonic.stop(now + 0.4);

    setTimeout(() => {
      try {
        ctx.close().catch(() => {});
      } catch {}
    }, 550);
  } catch (err) {
    console.debug('Subtle audio ping trigger unavailable:', err);
  }
};

export const OrderTimeline: React.FC<Props> = ({ status, isDarkMode, orderId, customerEmail, customerName, statusHistory, previewDevice = 'auto' }) => {
  const normalizedStatus = status ? status.toUpperCase() : 'PENDING';
  const isCancelled = normalizedStatus === 'CANCELLED';

  const [modalViewTab, setModalViewTab] = useState<'scans' | 'status_history'>('scans');
  const [showTimingAnalyticsPanel, setShowTimingAnalyticsPanel] = useState(true);
  const [miniMapStyle, setMiniMapStyle] = useState<'radar' | 'google'>('radar');
  const [statusHistorySearchQuery, setStatusHistorySearchQuery] = useState('');
  const [statusHistoryStaffFilter, setStatusHistoryStaffFilter] = useState('ALL');
  const [statusHistoryStatusFilter, setStatusHistoryStatusFilter] = useState('ALL');
  const [statusHistoryAuditFilter, setStatusHistoryAuditFilter] = useState<'ALL' | 'FLAGGED' | 'VERIFIED' | 'UNVERIFIED'>('ALL');
  const [activeStatusNoteId, setActiveStatusNoteId] = useState<string | null>(null);
  const [statusNoteText, setStatusNoteText] = useState('');
  const [isSavingStatusNote, setIsSavingStatusNote] = useState(false);
  const [customStatusHistory, setCustomStatusHistory] = useState<OrderStatusHistoryEntry[] | null>(null);
  const [selectedStatusIds, setSelectedStatusIds] = useState<string[]>([]);

  // Compute status change history with fallbacks if order doesn't have history array yet
  const computedStatusHistory = useMemo(() => {
    if (customStatusHistory) {
      return customStatusHistory;
    }
    if (statusHistory && Array.isArray(statusHistory) && statusHistory.length > 0) {
      return statusHistory;
    }
    
    const currStatus = (status || 'PENDING').toUpperCase();
    const baseDate = new Date();
    
    const formatTimeOffset = (hoursAgo: number) => {
      const d = new Date(baseDate.getTime() - hoursAgo * 3600 * 1000);
      return d.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
        timeZoneName: 'short'
      });
    };

    const entries: OrderStatusHistoryEntry[] = [
      {
        id: 'HIST-INIT-001',
        status: 'PENDING',
        timestamp: formatTimeOffset(12),
        updatedBy: customerName ? `@${customerName.toLowerCase().replace(/\s+/g, '_')}` : '@system_checkout',
        notes: 'Initial order placement & payment authorization verified.',
        previousStatus: 'CHECKOUT'
      }
    ];

    if (currStatus === 'PROCESSING' || currStatus === 'SHIPPED' || currStatus === 'DELIVERED') {
      entries.unshift({
        id: 'HIST-PROC-002',
        status: 'PROCESSING',
        timestamp: formatTimeOffset(8),
        updatedBy: '@tanvir_admin',
        notes: 'Verified garment sizing, fabric weight match & custom printing queue.',
        previousStatus: 'PENDING'
      });
    }

    if (currStatus === 'SHIPPED' || currStatus === 'DELIVERED') {
      entries.unshift({
        id: 'HIST-SHIP-003',
        status: 'SHIPPED',
        timestamp: formatTimeOffset(4),
        updatedBy: '@operations_lead',
        notes: 'Package sealed in dustbag & dispatched to courier logistics freight terminal.',
        previousStatus: 'PROCESSING'
      });
    }

    if (currStatus === 'DELIVERED') {
      entries.unshift({
        id: 'HIST-DELIV-004',
        status: 'DELIVERED',
        timestamp: formatTimeOffset(1),
        updatedBy: '@courier_agent',
        notes: 'Geofenced route complete. Handed parcel to recipient with sign-off.',
        previousStatus: 'SHIPPED'
      });
    }

    if (currStatus === 'CANCELLED') {
      entries.unshift({
        id: 'HIST-CANC-005',
        status: 'CANCELLED',
        timestamp: formatTimeOffset(1),
        updatedBy: '@support_lead',
        notes: 'Order cancelled per customer request or inventory constraint.',
        previousStatus: 'PENDING'
      });
    }

    return entries;
  }, [statusHistory, status, customerName]);

  const filteredStatusHistory = useMemo(() => {
    return computedStatusHistory.filter(entry => {
      const matchSearch = 
        entry.updatedBy.toLowerCase().includes(statusHistorySearchQuery.toLowerCase()) ||
        entry.status.toLowerCase().includes(statusHistorySearchQuery.toLowerCase()) ||
        (entry.notes && entry.notes.toLowerCase().includes(statusHistorySearchQuery.toLowerCase())) ||
        entry.timestamp.toLowerCase().includes(statusHistorySearchQuery.toLowerCase());

      const matchStaff = statusHistoryStaffFilter === 'ALL' || entry.updatedBy === statusHistoryStaffFilter;
      const matchStatus = statusHistoryStatusFilter === 'ALL' || entry.status === statusHistoryStatusFilter;
      const entryAudit = entry.auditState || 'UNVERIFIED';
      const matchAudit = statusHistoryAuditFilter === 'ALL' || entryAudit === statusHistoryAuditFilter;

      return matchSearch && matchStaff && matchStatus && matchAudit;
    });
  }, [computedStatusHistory, statusHistorySearchQuery, statusHistoryStaffFilter, statusHistoryStatusFilter, statusHistoryAuditFilter]);

  const uniqueStaffList = useMemo(() => {
    const set = new Set<string>();
    computedStatusHistory.forEach(e => set.add(e.updatedBy));
    return Array.from(set);
  }, [computedStatusHistory]);

  const timelineSteps: TimelineStep[] = [
    {
      id: 'CONFIRMED',
      statusKey: 'PENDING',
      label: 'Confirmed',
      description: 'Order received & verified',
      icon: ClipboardList,
      checklist: [
        'Payment authorization verified',
        'Streetwear fit and sizing reviewed',
        'Inventory reservation locked',
        'Digital receipt generated'
      ],
      narrative: 'Your order is confirmed and secured. Our style coordinators have verified your sizing parameters, and inventory reservation is officially locked in our central repository.',
      estDuration: 'Immediate',
      location: 'Central Dhaka Hub'
    },
    {
      id: 'PROCESSING',
      statusKey: 'PROCESSING',
      label: 'Processing',
      description: 'Fabric & print production',
      icon: Settings,
      checklist: [
        'Premium heavyweight fabric batch matched',
        'Streetwear ink-transfer precision printing',
        'Ribbing & stitch reinforcement',
        'Quality assurance inspection'
      ],
      narrative: 'Your streetwear essentials are on the workbenches. We are precision-printing the designs and reinforcing the seams using our signature premium heavy-duty stitching.',
      estDuration: '1 - 2 Business Days',
      location: 'StreetThreadX Production Lab'
    },
    {
      id: 'PACKED',
      statusKey: 'PACKED',
      label: 'Packed',
      description: 'Premium dustbag sealing',
      icon: Package,
      checklist: [
        'Garment professionally steam-pressed',
        'Premium collection tags attached',
        'Sealed in protective custom dustbags',
        'Boxed in signature matte-black parcel packaging'
      ],
      narrative: 'Your garment has been hand-inspected and steam-pressed. It is carefully wrapped in our custom collection dustbag and sealed inside our high-contrast, premium matte parcel boxes.',
      estDuration: '12 - 24 Hours',
      location: 'Packaging & Sourcing Facility'
    },
    {
      id: 'DISPATCHED',
      statusKey: 'SHIPPED',
      label: 'Dispatched',
      description: 'Handed to courier',
      icon: Truck,
      checklist: [
        'Package hand-over to courier logistics',
        'Tracking reference registered',
        'Dhaka South Logistics sorting completed',
        'Delivery dispatch agent assigned'
      ],
      narrative: 'Your package is officially in transit. The shipping logs are active, and our premium delivery courier is moving the parcel directly toward your registered drop coordinates.',
      estDuration: '1 - 3 Days',
      location: 'Logistics Sorting Center'
    },
    {
      id: 'DELIVERED',
      statusKey: 'DELIVERED',
      label: 'Delivered',
      description: 'Handed over to customer',
      icon: CheckCircle,
      checklist: [
        'Geofenced route complete',
        'Sign-off digital authorization collected',
        'Unpack verification completed',
        'Welcome to the elite collective'
      ],
      narrative: 'Your elite streetwear drop has arrived. Please unpack, inspect the premium materials, and welcome to the StreetThreadX global collective. Tag your fit online to unlock VIP tiers.',
      estDuration: 'Delivered',
      location: 'Recipient Drop Destination'
    }
  ];

  // Map the backend status to step index (0 to 4)
  const getActiveStepIndex = (currStatus: string) => {
    const s = currStatus.toUpperCase();
    if (s === 'CANCELLED') return -1;
    if (s === 'PENDING' || s === 'CONFIRMED' || s === 'PAYMENT_VERIFIED') return 0;
    if (s === 'PROCESSING') return 1;
    if (s === 'PACKED' || s === 'PACKAGED') return 2;
    if (s === 'SHIPPED' || s === 'DISPATCHED') return 3;
    if (s === 'DELIVERED') return 4;
    return 0; // fallback
  };

  const activeIndex = getActiveStepIndex(normalizedStatus);
  const [selectedStepIndex, setSelectedStepIndex] = useState<number>(activeIndex === -1 ? 0 : activeIndex);
  
  const [isSimulating, setIsSimulating] = useState(false);
  const [simError, setSimError] = useState('');
  const [showSimPanel, setShowSimPanel] = useState(false);
  const [showMapModal, setShowMapModal] = useState(false);
  const [showTrackingModal, setShowTrackingModal] = useState(false);
  const [showHistoricalLogModal, setShowHistoricalLogModal] = useState(false);
  const [historySearchQuery, setHistorySearchQuery] = useState('');
  const [activityTypeFilter, setActivityTypeFilter] = useState<string>('ALL');
  const [copiedHistoryToast, setCopiedHistoryToast] = useState(false);
  const [internalNotes, setInternalNotes] = useState<Record<string, Array<{ id: string; text: string; timestamp: string; author: string; notifiedCustomer?: boolean }>>>({
    'SCAN-CHK-001': [
      { id: 'note-1', text: 'Verified package integrity and tamper-evident security tape with fulfillment lead.', timestamp: '3 hours ago', author: 'Support Lead (Tanvir)', notifiedCustomer: false }
    ]
  });
  const [activeNoteScanId, setActiveNoteScanId] = useState<string | null>(null);
  const [newNoteInput, setNewNoteInput] = useState('');
  const [autoNotifyCustomer, setAutoNotifyCustomer] = useState(false);
  const [isSendingChatUpdate, setIsSendingChatUpdate] = useState(false);
  const [selectedScanId, setSelectedScanId] = useState<string | null>(null);
  const [scanAuditStates, setScanAuditStates] = useState<Record<string, 'UNVERIFIED' | 'VERIFIED' | 'FLAGGED'>>({});
  const [previewPhoto, setPreviewPhoto] = useState<{
    url: string;
    thumbnail: string;
    caption: string;
    checkpointId: string;
    checkpointTag: string;
    city: string;
    timestamp: string;
    scannerId: string;
    resolution?: string;
    hash?: string;
  } | null>(null);
  const [isEditingAddress, setIsEditingAddress] = useState(false);
  const [newAddressInput, setNewAddressInput] = useState('');
  const [isUpdatingAddress, setIsUpdatingAddress] = useState(false);
  const [addressUpdateMessage, setAddressUpdateMessage] = useState('');
  const [copiedStatusToast, setCopiedStatusToast] = useState(false);
  const [copiedContent, setCopiedContent] = useState('');
  const [isJiggling, setIsJiggling] = useState(false);
  const [isBroadcasting, setIsBroadcasting] = useState(false);
  const [isAudioPingEnabled, setIsAudioPingEnabled] = useState<boolean>(true);
  const toastTimeoutRef = useRef<any>(null);
  const jiggleTimeoutRef = useRef<any>(null);
  const broadcastTimeoutRef = useRef<any>(null);

  // QR Code & Simplified Tracking Summary states
  const [showQrCodeModal, setShowQrCodeModal] = useState(false);
  const [showSimplifiedSummary, setShowSimplifiedSummary] = useState(false);
  const [copiedQrToast, setCopiedQrToast] = useState(false);

  // Generate public simplified tracking summary URL for QR code
  const trackingSummaryUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    const currentOrderId = orderId || 'ST-TEST-9988';
    return `${window.location.origin}${window.location.pathname}#track=${encodeURIComponent(currentOrderId)}&view=summary`;
  }, [orderId]);

  const handleDownloadQrSvg = () => {
    try {
      const svgElement = document.getElementById('order-tracking-qr-svg');
      if (!svgElement) return;
      const svgData = new XMLSerializer().serializeToString(svgElement);
      const svgBlob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
      const svgUrl = URL.createObjectURL(svgBlob);
      const downloadLink = document.createElement('a');
      downloadLink.href = svgUrl;
      downloadLink.download = `STX-TRACKING-QR-${orderId || 'ORDER'}.svg`;
      document.body.appendChild(downloadLink);
      downloadLink.click();
      document.body.removeChild(downloadLink);
      URL.revokeObjectURL(svgUrl);
      toast.success('QR Code SVG downloaded successfully');
    } catch (e) {
      console.error('Failed to download QR code SVG', e);
      toast.error('Could not download QR code SVG');
    }
  };

  const handleCopyQrLink = () => {
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(trackingSummaryUrl);
      setCopiedQrToast(true);
      toast.success('Simplified Tracking URL copied to clipboard!');
      setTimeout(() => setCopiedQrToast(false), 2000);
    }
  };

  const handleExportCarrierCsv = () => {
    try {
      const headers = [
        'Checkpoint ID',
        'Order ID',
        'Timestamp',
        'Activity Type',
        'Status Level',
        'City',
        'Hub',
        'Terminal',
        'Checkpoint Tag',
        'Carrier Code',
        'Activity Status',
        'Fulfillment Notes',
        'Internal Staff Notes'
      ];

      const escapeCsvCell = (val: any) => {
        if (val === null || val === undefined) return '""';
        const str = String(val).replace(/"/g, '""');
        return `"${str}"`;
      };

      const rows = carrierScanHistoryLogs.map((log) => {
        const notesForLog = (internalNotes[log.id] || [])
          .map((n) => `[${n.author} @ ${n.timestamp}]: ${n.text}`)
          .join(' | ');

        return [
          escapeCsvCell(log.id),
          escapeCsvCell(orderId || 'ST-TEST-9988'),
          escapeCsvCell(log.timestamp),
          escapeCsvCell(log.activityType),
          escapeCsvCell(log.statusLevel),
          escapeCsvCell(log.city),
          escapeCsvCell(log.hub),
          escapeCsvCell(log.terminal),
          escapeCsvCell(log.checkpointTag),
          escapeCsvCell(log.carrierCode),
          escapeCsvCell(log.activityStatus),
          escapeCsvCell(log.notes || ''),
          escapeCsvCell(notesForLog)
        ].join(',');
      });

      const csvContent = '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const safeOrderId = (orderId || 'ST-TEST-9988').replace(/[^a-zA-Z0-9_-]/g, '_');
      const dateStr = new Date().toISOString().split('T')[0];
      link.href = url;
      link.download = `carrier-scans-${safeOrderId}-${dateStr}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast.success(`Exported ${carrierScanHistoryLogs.length} carrier scan records to CSV`);
    } catch (err) {
      console.error('Failed to export carrier scan CSV:', err);
      toast.error('Failed to export carrier scan CSV');
    }
  };

  // Attach rationale note to specific status entry log
  const handleAttachStatusNote = async (histId: string) => {
    if (!statusNoteText.trim()) return;
    setIsSavingStatusNote(true);
    try {
      const trimmed = statusNoteText.trim();
      const updatedHistory = computedStatusHistory.map(entry => {
        if (entry.id === histId) {
          return {
            ...entry,
            notes: entry.notes ? `${entry.notes} • Rationale: ${trimmed}` : `Rationale: ${trimmed}`
          };
        }
        return entry;
      });

      setCustomStatusHistory(updatedHistory);

      if (orderId) {
        await updateOrder(orderId, { statusHistory: updatedHistory });
      }

      toast.success('Non-editable rationale note attached to status log');
      setActiveStatusNoteId(null);
      setStatusNoteText('');
    } catch (err) {
      console.error('Failed to attach rationale note:', err);
      toast.error('Failed to save rationale note to database');
    } finally {
      setIsSavingStatusNote(false);
    }
  };

  // Update staff audit verification / flag state for a specific status log
  const handleUpdateAuditState = async (histId: string, newAuditState: 'UNVERIFIED' | 'VERIFIED' | 'FLAGGED') => {
    try {
      const updatedHistory = computedStatusHistory.map(entry => {
        if (entry.id === histId) {
          return {
            ...entry,
            auditState: newAuditState
          };
        }
        return entry;
      });

      setCustomStatusHistory(updatedHistory);

      if (orderId) {
        await updateOrder(orderId, { statusHistory: updatedHistory });
      }

      if (newAuditState === 'VERIFIED') {
        toast.success('Status entry marked as VERIFIED');
      } else if (newAuditState === 'FLAGGED') {
        toast.error('🚨 CARRIER AUDIT ALERT: Status entry FLAGGED! Action Required.', {
          description: 'High priority discrepancy flagged on carrier record. Immediate staff review required.',
          duration: 6000
        });
        playSubtleBroadcastPing(true);
      } else {
        toast.info('Status entry audit mark reset to UNVERIFIED');
      }
    } catch (err) {
      console.error('Failed to update audit state:', err);
      toast.error('Failed to update audit status in database');
    }
  };

  // Bulk update staff audit verification / flag state for multiple selected status entries
  const handleBulkUpdateAuditState = async (newAuditState: 'UNVERIFIED' | 'VERIFIED' | 'FLAGGED') => {
    if (selectedStatusIds.length === 0) return;
    try {
      const updatedHistory = computedStatusHistory.map(entry => {
        if (selectedStatusIds.includes(entry.id)) {
          return {
            ...entry,
            auditState: newAuditState
          };
        }
        return entry;
      });

      setCustomStatusHistory(updatedHistory);

      if (orderId) {
        await updateOrder(orderId, { statusHistory: updatedHistory });
      }

      if (newAuditState === 'VERIFIED') {
        toast.success(`Marked ${selectedStatusIds.length} status entries as VERIFIED`);
      } else if (newAuditState === 'FLAGGED') {
        toast.error(`🚨 CARRIER AUDIT ALERT: ${selectedStatusIds.length} status entries FLAGGED! Action Required.`, {
          description: 'High priority discrepancy flagged across selected carrier entries.',
          duration: 6500
        });
        playSubtleBroadcastPing(true);
      } else {
        toast.info(`Reset ${selectedStatusIds.length} status entries to UNVERIFIED`);
      }

      setSelectedStatusIds([]);
    } catch (err) {
      console.error('Failed bulk update of audit state:', err);
      toast.error('Failed to update bulk audit statuses in database');
    }
  };

  // Clean up timeouts on unmount
  useEffect(() => {
    return () => {
      if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
      if (jiggleTimeoutRef.current) clearTimeout(jiggleTimeoutRef.current);
      if (broadcastTimeoutRef.current) clearTimeout(broadcastTimeoutRef.current);
    };
  }, []);

  // Close historical log modal or photo preview with ESC key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (previewPhoto) {
          setPreviewPhoto(null);
        } else if (showQrCodeModal) {
          setShowQrCodeModal(false);
        } else if (showSimplifiedSummary) {
          setShowSimplifiedSummary(false);
        } else if (showHistoricalLogModal) {
          setShowHistoricalLogModal(false);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showHistoricalLogModal, previewPhoto, showQrCodeModal, showSimplifiedSummary]);

  const courierScanData = useMemo(() => {
    const d = new Date();
    const formattedTimestamp = d.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
      timeZoneName: 'short'
    });

    return {
      timestamp: formattedTimestamp,
      city: 'Dhaka, Bangladesh',
      hub: 'Tejgaon Central Sorting Hub & Cargo Facility',
      terminal: 'Terminal Bay 04 / South Logistics Zone',
      scanStatus: 'Outbound Courier Scan Verified'
    };
  }, [orderId]);

  const courierScanTimestamp = courierScanData.timestamp;

  // Distance to delivery destination & remaining shipping time calculation
  const [simulatedTransitPercent, setSimulatedTransitPercent] = useState<number>(76);
  const totalTransitDistanceKm = 24.8;

  const shippingTransitProgress = useMemo(() => {
    if (activeIndex >= 4) {
      return {
        percent: 100,
        totalDistance: totalTransitDistanceKm,
        remainingDistance: 0,
        coveredDistance: totalTransitDistanceKm,
        remainingTime: 'Delivered',
        remainingMinutes: 0,
        eta: 'Completed'
      };
    }
    const percent = Math.min(100, Math.max(5, simulatedTransitPercent));
    const remainingDistance = Number((totalTransitDistanceKm * (1 - percent / 100)).toFixed(1));
    const coveredDistance = Number((totalTransitDistanceKm - remainingDistance).toFixed(1));
    const remainingMinutes = Math.max(5, Math.round((remainingDistance / 35) * 60));
    const remainingTimeStr = remainingMinutes >= 60 
      ? `${Math.floor(remainingMinutes / 60)}h ${remainingMinutes % 60}m`
      : `${remainingMinutes} mins`;

    return {
      percent,
      totalDistance: totalTransitDistanceKm,
      remainingDistance,
      coveredDistance,
      remainingTime: remainingTimeStr,
      remainingMinutes,
      eta: '23:45 UTC'
    };
  }, [simulatedTransitPercent, activeIndex]);

  // Carrier scan status & status-specific secondary ring styling
  // Success green for delivered, transit-blue for active/transit, orange for processing, slate-blue for confirmed
  const isDelivered = normalizedStatus === 'DELIVERED' || activeIndex === 4;
  const isTransitActive = normalizedStatus === 'SHIPPED' || normalizedStatus === 'DISPATCHED' || activeIndex === 3;
  const isProcessing = normalizedStatus === 'PROCESSING' || activeIndex === 1;

  const statusSecondaryRingConfig = useMemo(() => {
    if (isDelivered) {
      return {
        carrierStatus: 'delivered',
        activityType: 'Delivered' as const,
        ringColor: '#10b981', // success green
        ringGlow: 'rgba(16, 185, 129, 0.75)',
        secondaryGlowColor: '#10b981',
        secondaryGlowShadow: 'rgba(16, 185, 129, 0.75)',
        badgeBgColor: 'rgba(16, 185, 129, 0.15)',
        badgeBorderColor: 'rgba(16, 185, 129, 0.5)',
        statusClass: 'status-delivered activity-delivered',
        scanStatusText: 'Delivered & Recipient Signature Verified',
        scanStatusTag: 'DELIVERY_CONFIRMED',
        defaultLabel: 'DELIVERED',
        hub: 'Local Destination Delivery Hub',
        city: 'Dhaka, Bangladesh',
        terminal: 'Final Recipient Gate Verification'
      };
    }
    if (isTransitActive) {
      return {
        carrierStatus: 'active',
        activityType: 'Transit' as const,
        ringColor: '#0055ff', // transit-blue
        ringGlow: 'rgba(0, 85, 255, 0.75)',
        secondaryGlowColor: '#0055ff',
        secondaryGlowShadow: 'rgba(0, 85, 255, 0.75)',
        badgeBgColor: 'rgba(0, 85, 255, 0.15)',
        badgeBorderColor: 'rgba(0, 85, 255, 0.5)',
        statusClass: 'status-active status-shipped activity-transit',
        scanStatusText: 'Active Courier Radar Scan in Transit',
        scanStatusTag: 'ACTIVE_CARRIER_SCAN',
        defaultLabel: 'SHIPPED',
        hub: 'Tejgaon Central Sorting Hub & Cargo Facility',
        city: 'Dhaka, Bangladesh',
        terminal: 'Terminal Bay 04 / South Logistics Zone'
      };
    }
    if (isProcessing) {
      return {
        carrierStatus: 'processing',
        activityType: 'Processing' as const,
        ringColor: '#f97316', // orange (#f97316)
        ringGlow: 'rgba(249, 115, 22, 0.75)',
        secondaryGlowColor: '#f97316',
        secondaryGlowShadow: 'rgba(249, 115, 22, 0.75)',
        badgeBgColor: 'rgba(249, 115, 22, 0.15)',
        badgeBorderColor: 'rgba(249, 115, 22, 0.5)',
        statusClass: 'status-processing activity-processing',
        scanStatusText: 'Fabrication Hub Sorting Scan',
        scanStatusTag: 'PRODUCTION_SCAN',
        defaultLabel: 'PROCESSING',
        hub: 'StreetThreadX Fabrication & Dye Facility',
        city: 'Dhaka Industrial Cluster',
        terminal: 'QA Inspection Bay 02'
      };
    }
    return {
      carrierStatus: 'confirmed',
      activityType: 'Confirmed' as const,
      ringColor: '#3b82f6', // slate-blue
      ringGlow: 'rgba(59, 130, 246, 0.75)',
      secondaryGlowColor: '#3b82f6',
      secondaryGlowShadow: 'rgba(59, 130, 246, 0.75)',
      badgeBgColor: 'rgba(59, 130, 246, 0.15)',
      badgeBorderColor: 'rgba(59, 130, 246, 0.5)',
      statusClass: 'status-confirmed activity-confirmed',
      scanStatusText: 'Awaiting Courier Handover',
      scanStatusTag: 'AWAITING_CARRIER',
      defaultLabel: 'CONFIRMED',
      hub: 'Central Logistics Dispatch Dock',
      city: 'Dhaka, Bangladesh',
      terminal: 'Order Intake Station 01'
    };
  }, [isDelivered, isTransitActive, isProcessing]);

  // Full historical log of carrier scans (city, timestamp, and activity status)
  const carrierScanHistoryLogs = useMemo(() => {
    const baseDate = new Date();
    const formatTimeOffset = (minsAgo: number) => {
      const past = new Date(baseDate.getTime() - minsAgo * 60 * 1000);
      return past.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
        timeZoneName: 'short'
      });
    };

    return [
      {
        id: 'SCAN-CHK-001',
        activityType: 'Departed' as const,
        city: 'Dhaka (Gazipur Logistics Zone)',
        timestamp: formatTimeOffset(380),
        activityStatus: 'Carrier Manifest Registered & Barcode Generated',
        hub: 'StreetThreadX Central Warehouse & Fulfillment Hub',
        terminal: 'Gate 02 - Intake Logistics Dock',
        checkpointTag: 'MANIFEST_INTAKE',
        statusLevel: 'completed' as const,
        carrierCode: 'STX-FLEET-LOG-11',
        badgeColor: '#3b82f6',
        notes: 'Order package verified for dimension, streetwear fit inspection, and moisture-barrier packaging.',
        photoThumbnail: 'https://images.unsplash.com/photo-1549465220-1a8b9238cd48?auto=format&fit=crop&w=300&q=80',
        photoUrl: 'https://images.unsplash.com/photo-1549465220-1a8b9238cd48?auto=format&fit=crop&w=1200&q=85',
        photoCaption: 'Intake Package Inspection & Security Seal Audit',
        photoMetadata: {
          scannerId: 'STX-OPTICAL-CAM-01',
          resolution: '4K UltraHD',
          timestamp: 'Intake Gate 02 Dock',
          hash: 'SHA256: 7f83b1657ff10a2d...VERIFIED'
        }
      },
      {
        id: 'SCAN-CHK-002',
        activityType: 'Departed' as const,
        city: 'Dhaka (Airport Cargo Corridor)',
        timestamp: formatTimeOffset(260),
        activityStatus: 'Primary Sort Complete & Containerized for Transit',
        hub: 'Hazrat Shahjalal Cargo Express Routing Terminal',
        terminal: 'Sorting Belt Station C4',
        checkpointTag: 'HUB_SORT_VERIFIED',
        statusLevel: 'completed' as const,
        carrierCode: 'STX-FLEET-LOG-18',
        badgeColor: '#3b82f6',
        notes: 'Outbound carrier weight check matched manifest tolerance (0.94kg).',
        photoThumbnail: 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=300&q=80',
        photoUrl: 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=1200&q=85',
        photoCaption: 'Automated Conveyor Barcode & Laser Dimension Verification',
        photoMetadata: {
          scannerId: 'STX-SORTER-SCAN-C4',
          resolution: '12MP Optical OCR',
          timestamp: 'Sorting Belt C4 Active',
          hash: 'SHA256: 3a99e28f6110cb84...VERIFIED'
        }
      },
      {
        id: 'SCAN-CHK-003',
        activityType: 'Arrived' as const,
        city: 'Dhaka (Tejgaon Central)',
        timestamp: formatTimeOffset(125),
        activityStatus: 'Inbound Courier Transfer Scanned at Central Logistics Depot',
        hub: 'Tejgaon Central Sorting Hub & Cargo Facility',
        terminal: 'Transfer Bay 08 // Freight Line Alpha',
        checkpointTag: 'REGIONAL_SORT_ARRIVAL',
        statusLevel: 'completed' as const,
        carrierCode: 'STX-DISPATCH-902',
        badgeColor: '#0055ff',
        notes: 'Loaded into rapid dispatch motorized fleet unit.',
        photoThumbnail: 'https://images.unsplash.com/photo-1616401784845-180882ba9ba8?auto=format&fit=crop&w=300&q=80',
        photoUrl: 'https://images.unsplash.com/photo-1616401784845-180882ba9ba8?auto=format&fit=crop&w=1200&q=85',
        photoCaption: 'Courier Bay Freight Loading & Rapid Dispatch Manifest Check',
        photoMetadata: {
          scannerId: 'STX-BAY-CARGO-CAM-08',
          resolution: 'HD Wide Sensor',
          timestamp: 'Transfer Bay 08 Loaded',
          hash: 'SHA256: e82b1928df776c5b...VERIFIED'
        }
      },
      {
        id: 'SCAN-CHK-004',
        activityType: isDelivered ? ('Delivered' as const) : ('Out for Delivery' as const),
        city: 'Dhaka, Bangladesh',
        timestamp: courierScanData.timestamp,
        activityStatus: isDelivered 
          ? 'Final Route Verified & Signed by Customer' 
          : 'Active Outbound Courier Scan in Transit (En Route)',
        hub: statusSecondaryRingConfig.hub || courierScanData.hub,
        terminal: statusSecondaryRingConfig.terminal || courierScanData.terminal,
        checkpointTag: isDelivered ? 'DELIVERY_COMPLETED' : 'IN_TRANSIT_RADAR',
        statusLevel: isDelivered ? 'completed' as const : 'active' as const,
        carrierCode: 'STX-EXPRESS-RUNNER-04',
        badgeColor: statusSecondaryRingConfig.ringColor,
        notes: isDelivered 
          ? 'Proof of delivery signed and verified in secure dispatch ledger.' 
          : `Active tracking coordinates verified. ~${shippingTransitProgress.remainingTime} remaining (${shippingTransitProgress.remainingDistance} km to target destination).`,
        photoThumbnail: isDelivered
          ? 'https://images.unsplash.com/photo-1526170375885-4d8ecf77b99f?auto=format&fit=crop&w=300&q=80'
          : 'https://images.unsplash.com/photo-1580674684081-7617fbf3d745?auto=format&fit=crop&w=300&q=80',
        photoUrl: isDelivered
          ? 'https://images.unsplash.com/photo-1526170375885-4d8ecf77b99f?auto=format&fit=crop&w=1200&q=85'
          : 'https://images.unsplash.com/photo-1580674684081-7617fbf3d745?auto=format&fit=crop&w=1200&q=85',
        photoCaption: isDelivered
          ? 'Signed Delivery Handover & VIP Parcel Receipt Proof'
          : 'Courier Handheld Dispatch Optical Log in Transit',
        photoMetadata: {
          scannerId: 'STX-RUNNER-CAM-04',
          resolution: '16MP Mobile HDR',
          timestamp: 'GPS-Synced Courier Camera',
          hash: 'SHA256: 9b2d88c21a44e781...VERIFIED'
        }
      },
      ...(isDelivered ? [] : [
        {
          id: 'SCAN-CHK-005',
          activityType: 'Out for Delivery' as const,
          city: 'Dhaka (Destination Zone)',
          timestamp: 'Estimated at ~' + shippingTransitProgress.eta,
          activityStatus: 'Scheduled Recipient Handover & VIP Fit Sign-Off',
          hub: 'Local Destination Neighborhood Distribution Node',
          terminal: 'Direct Courier Gate Delivery',
          checkpointTag: 'DESTINATION_DROP',
          statusLevel: 'scheduled' as const,
          carrierCode: 'STX-LASTMILE-AGENT',
          badgeColor: '#10b981',
          notes: 'Customer notified via SMS/Push gateway upon 500m geofence trigger.',
          photoThumbnail: 'https://images.unsplash.com/photo-1526170375885-4d8ecf77b99f?auto=format&fit=crop&w=300&q=80',
          photoUrl: 'https://images.unsplash.com/photo-1526170375885-4d8ecf77b99f?auto=format&fit=crop&w=1200&q=85',
          photoCaption: 'Pre-Drop Geofenced Zone Preview & Inspection Point',
          photoMetadata: {
            scannerId: 'STX-LASTMILE-CAM-01',
            resolution: 'Pre-Delivery Stage',
            timestamp: 'Scheduled for capture on drop-off',
            hash: 'PENDING_FINAL_SIGN_OFF'
          }
        }
      ])
    ];
  }, [courierScanData.timestamp, isDelivered, statusSecondaryRingConfig, shippingTransitProgress]);

  // Delivery Timing Analytics & Bottleneck Calculation
  const timingAnalytics = useMemo(() => {
    // Collect status history entries chronologically (oldest first)
    const items = [...computedStatusHistory].reverse();

    const parseTimestampMins = (ts?: string): number | null => {
      if (!ts) return null;
      try {
        const d = new Date(ts);
        if (!isNaN(d.getTime())) return Math.floor(d.getTime() / 60000);

        const isoLike = ts.replace(' ', 'T');
        const d2 = new Date(isoLike);
        if (!isNaN(d2.getTime())) return Math.floor(d2.getTime() / 60000);
      } catch {}

      const monthMap: Record<string, number> = {
        Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5,
        Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11
      };
      const match = ts.match(/([A-Za-z]{3})\s+(\d+)(?:,\s+(\d{4}))?(?:,\s+(\d{1,2}):(\d{2}))?/i);
      if (match) {
        const month = monthMap[match[1]];
        const day = parseInt(match[2], 10);
        const year = match[3] ? parseInt(match[3], 10) : 2026;
        const hr = match[4] ? parseInt(match[4], 10) : 12;
        const mn = match[5] ? parseInt(match[5], 10) : 0;
        if (month !== undefined) {
          const dt = new Date(year, month, day, hr, mn);
          return Math.floor(dt.getTime() / 60000);
        }
      }
      return null;
    };

    const formatDurationReadable = (mins: number) => {
      if (mins < 60) return `${Math.max(1, Math.round(mins))} mins`;
      const wholeHrs = Math.floor(mins / 60);
      const remMins = Math.round(mins % 60);
      if (wholeHrs < 24) {
        return remMins > 0 ? `${wholeHrs}h ${remMins}m` : `${wholeHrs}h`;
      }
      const days = Math.floor(wholeHrs / 24);
      const remH = wholeHrs % 24;
      return remH > 0 ? `${days}d ${remH}h` : `${days}d`;
    };

    const transitions: Array<{
      id: string;
      fromStatus: string;
      toStatus: string;
      durationMinutes: number;
      formattedDuration: string;
      fromTimestamp: string;
      toTimestamp: string;
      updatedBy?: string;
      percentageOfMax: number;
      isBottleneck: boolean;
    }> = [];

    if (items.length >= 2) {
      for (let i = 0; i < items.length - 1; i++) {
        const prev = items[i];
        const curr = items[i + 1];

        const tPrev = parseTimestampMins(prev.timestamp);
        const tCurr = parseTimestampMins(curr.timestamp);

        let mins = 0;
        if (tPrev !== null && tCurr !== null && tCurr >= tPrev) {
          mins = tCurr - tPrev;
        }

        if (mins <= 0) {
          // Realistic fallback simulated hours for status progression (e.g. 2.0h, 7.5h, 4.5h, 1.8h)
          mins = [120, 450, 270, 110, 80][i % 5];
        }

        transitions.push({
          id: `trans-${prev.id}-${curr.id}`,
          fromStatus: prev.status,
          toStatus: curr.status,
          durationMinutes: mins,
          formattedDuration: formatDurationReadable(mins),
          fromTimestamp: prev.timestamp,
          toTimestamp: curr.timestamp,
          updatedBy: curr.updatedBy,
          percentageOfMax: 0,
          isBottleneck: false
        });
      }
    } else {
      // Use carrier scan checkpoints as transition data source
      for (let i = 0; i < carrierScanHistoryLogs.length - 1; i++) {
        const prev = carrierScanHistoryLogs[i];
        const curr = carrierScanHistoryLogs[i + 1];

        const tPrev = parseTimestampMins(prev.timestamp);
        const tCurr = parseTimestampMins(curr.timestamp);

        let mins = 0;
        if (tPrev !== null && tCurr !== null && tCurr >= tPrev) {
          mins = tCurr - tPrev;
        }
        if (mins <= 0) {
          mins = [90, 310, 520, 140][i % 4];
        }

        transitions.push({
          id: `scan-trans-${prev.id}-${curr.id}`,
          fromStatus: prev.activityType || 'Scan',
          toStatus: curr.activityType || 'Scan',
          durationMinutes: mins,
          formattedDuration: formatDurationReadable(mins),
          fromTimestamp: prev.timestamp,
          toTimestamp: curr.timestamp,
          updatedBy: prev.hub || '@carrier_logistics',
          percentageOfMax: 0,
          isBottleneck: false
        });
      }
    }

    const maxMins = transitions.length > 0 ? Math.max(...transitions.map(t => t.durationMinutes)) : 1;
    const totalMins = transitions.reduce((sum, t) => sum + t.durationMinutes, 0);
    const avgMins = transitions.length > 0 ? Math.round(totalMins / transitions.length) : 0;

    const evaluatedTransitions = transitions.map(t => ({
      ...t,
      percentageOfMax: Math.max(15, Math.round((t.durationMinutes / maxMins) * 100)),
      isBottleneck: t.durationMinutes === maxMins && transitions.length > 1
    }));

    const bottleneck = evaluatedTransitions.find(t => t.isBottleneck) || (evaluatedTransitions.length > 0 ? evaluatedTransitions[0] : null);

    const isDeliveredStatus = normalizedStatus === 'DELIVERED';
    const isCancelledStatus = normalizedStatus === 'CANCELLED';

    const baseProjectedMins = 1440; // 24 hours standard SLA
    const projectedTotalMins = isDeliveredStatus
      ? Math.max(totalMins, 60)
      : Math.max(baseProjectedMins, totalMins + 180);

    const rawRatio = (totalMins / projectedTotalMins) * 100;

    let deliveryProgressPercent = 100;
    if (isCancelledStatus) {
      deliveryProgressPercent = 0;
    } else if (!isDeliveredStatus) {
      if (normalizedStatus === 'SHIPPED') {
        deliveryProgressPercent = Math.min(92, Math.max(70, Math.round(rawRatio)));
      } else if (normalizedStatus === 'PROCESSING') {
        deliveryProgressPercent = Math.min(65, Math.max(35, Math.round(rawRatio)));
      } else {
        deliveryProgressPercent = Math.min(30, Math.max(15, Math.round(rawRatio)));
      }
    }

    const remainingMinutes = isDeliveredStatus ? 0 : Math.max(20, projectedTotalMins - totalMins);
    const remainingHoursFormatted = (remainingMinutes / 60).toFixed(1);

    const projectedEtaDate = new Date(Date.now() + remainingMinutes * 60000);
    const etaFormatted = isDeliveredStatus
      ? 'DELIVERED & VERIFIED'
      : isCancelledStatus
        ? 'ORDER CANCELLED'
        : projectedEtaDate.toLocaleString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hour12: true
          });

    // Compute average duration per status category
    const statusDurationsMap: Record<string, { totalMins: number; count: number }> = {};
    evaluatedTransitions.forEach(t => {
      const stKey = t.fromStatus || 'PENDING';
      if (!statusDurationsMap[stKey]) {
        statusDurationsMap[stKey] = { totalMins: 0, count: 0 };
      }
      statusDurationsMap[stKey].totalMins += t.durationMinutes;
      statusDurationsMap[stKey].count += 1;
    });

    const statusDurationBreakdown = Object.keys(statusDurationsMap).map(st => {
      const avg = Math.round(statusDurationsMap[st].totalMins / Math.max(1, statusDurationsMap[st].count));
      return {
        status: st,
        avgMins: avg,
        avgFormatted: formatDurationReadable(avg),
        count: statusDurationsMap[st].count
      };
    });

    return {
      transitions: evaluatedTransitions,
      totalDurationMinutes: totalMins,
      totalDurationFormatted: formatDurationReadable(totalMins),
      avgDurationMinutes: avgMins,
      avgDurationFormatted: formatDurationReadable(avgMins),
      maxDurationMinutes: maxMins,
      bottleneckTransition: bottleneck,
      deliveryProgressPercent,
      projectedTotalMins,
      remainingMinutes,
      remainingHoursFormatted,
      etaFormatted,
      statusDurationBreakdown
    };
  }, [computedStatusHistory, carrierScanHistoryLogs, normalizedStatus]);

  const activityTypeCounts = useMemo(() => {
    const counts: Record<string, number> = {
      Arrived: 0,
      Departed: 0,
      'Out for Delivery': 0,
      Delivered: 0
    };
    carrierScanHistoryLogs.forEach(log => {
      const type = (log as any).activityType;
      if (type) {
        counts[type] = (counts[type] || 0) + 1;
      }
    });
    return counts;
  }, [carrierScanHistoryLogs]);

  const filteredHistoryLogs = useMemo(() => {
    let logs = carrierScanHistoryLogs;

    // Filter by activity type if not 'ALL'
    if (activityTypeFilter !== 'ALL') {
      const targetType = activityTypeFilter.toLowerCase();
      logs = logs.filter(item => {
        const itemType = (item as any).activityType?.toLowerCase();
        if (itemType && itemType === targetType) return true;
        if (targetType === 'arrived') {
          return item.activityStatus.toLowerCase().includes('inbound') || 
                 item.activityStatus.toLowerCase().includes('arrived') || 
                 item.activityStatus.toLowerCase().includes('arrival');
        }
        if (targetType === 'departed') {
          return item.activityStatus.toLowerCase().includes('manifest') || 
                 item.activityStatus.toLowerCase().includes('departed') || 
                 item.activityStatus.toLowerCase().includes('sort complete');
        }
        if (targetType === 'out for delivery') {
          return item.activityStatus.toLowerCase().includes('outbound courier') || 
                 item.activityStatus.toLowerCase().includes('transit') || 
                 item.activityStatus.toLowerCase().includes('handover');
        }
        if (targetType === 'delivered') {
          return item.activityStatus.toLowerCase().includes('signed') || 
                 item.activityStatus.toLowerCase().includes('delivery completed');
        }
        return false;
      });
    }

    // Filter by text search query
    if (historySearchQuery.trim()) {
      const q = historySearchQuery.toLowerCase();
      logs = logs.filter(item => 
        item.city.toLowerCase().includes(q) ||
        item.activityStatus.toLowerCase().includes(q) ||
        item.timestamp.toLowerCase().includes(q) ||
        item.hub.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        ((item as any).activityType && (item as any).activityType.toLowerCase().includes(q))
      );
    }

    return logs;
  }, [carrierScanHistoryLogs, historySearchQuery, activityTypeFilter]);

  const activeMapScanLog = useMemo(() => {
    if (selectedScanId) {
      const found = carrierScanHistoryLogs.find(l => l.id === selectedScanId);
      if (found) return found;
    }
    const activeOrLast = carrierScanHistoryLogs.slice().reverse().find(l => l.statusLevel === 'active' || l.statusLevel === 'completed') || carrierScanHistoryLogs[carrierScanHistoryLogs.length - 1];
    return activeOrLast;
  }, [carrierScanHistoryLogs, selectedScanId]);

  const handleCopyAllHistoryLogs = async () => {
    const text = carrierScanHistoryLogs.map(l => 
      `[${l.timestamp}] City: ${l.city} | Status: ${l.activityStatus} | Hub: ${l.hub} (${l.id})`
    ).join('\n');
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
      toast.success('Historical Carrier Scan Log Copied', {
        description: `${carrierScanHistoryLogs.length} chronological scan events copied to clipboard.`,
        duration: 2500
      });
      setCopiedHistoryToast(true);
      setTimeout(() => setCopiedHistoryToast(false), 2500);
    } catch (e) {
      console.error(e);
    }
  };

  const handleAddInternalNote = async (scanId: string) => {
    if (!newNoteInput.trim()) return;
    const noteText = newNoteInput.trim();
    const shouldNotify = autoNotifyCustomer;

    const noteObj = {
      id: 'note-' + Math.random().toString(36).substring(2, 9),
      text: noteText,
      timestamp: 'Just now',
      author: 'Support Staff (Internal)',
      notifiedCustomer: shouldNotify
    };

    setInternalNotes(prev => ({
      ...prev,
      [scanId]: [...(prev[scanId] || []), noteObj]
    }));

    setNewNoteInput('');
    setActiveNoteScanId(null);

    if (shouldNotify) {
      setIsSendingChatUpdate(true);
      try {
        const activeScan = carrierScanHistoryLogs.find(l => l.id === scanId);

        let targetEmail = customerEmail || '';
        let targetName = customerName || '';

        if (!targetEmail && orderId) {
          try {
            const fetched = await fetchOrderById(orderId);
            if (fetched) {
              targetEmail = fetched.customerEmail || '';
              targetName = fetched.customerName || '';
            }
          } catch (e) {
            console.warn('Could not fetch order by ID:', e);
          }
        }

        if (!targetEmail) {
          targetEmail = auth.currentUser?.email || (typeof window !== 'undefined' ? localStorage.getItem('customerEmail') || '' : '') || (orderId ? `order_${orderId.toLowerCase()}@customer.streetthreadx.com` : 'customer@streetthreadx.com');
        }
        if (!targetName) {
          targetName = auth.currentUser?.displayName || (typeof window !== 'undefined' ? localStorage.getItem('customerName') || '' : '') || 'Valued Customer';
        }

        // Establish / retrieve customer chat session
        const sessionId = await chatService.getOrCreateSession(targetEmail, targetName);

        // Format official status update message for customer
        const statusUpdateMessage = `📦 **CARRIER STATUS UPDATE [Order #${orderId || 'TRACK'}]**\n\n📌 **Checkpoint:** ${activeScan?.activityStatus || 'Logistics Transit Node'}\n📍 **Location:** ${activeScan ? `${activeScan.city} (${activeScan.hub})` : 'Courier Transit Node'}\n\n💬 **Support Update:**\n"${noteText}"\n\n*Verified by StreetThreadX Carrier Logistics Support*`;

        await chatService.sendMessage(sessionId, {
          senderId: 'admin-carrier-dispatch',
          senderName: 'StreetThreadX Logistics Support',
          text: statusUpdateMessage,
          isAdmin: true
        });

        toast.success('Internal Note Saved & Customer Notified', {
          description: `Dispatched status update message to customer via chat service (Order #${orderId || scanId}).`,
          duration: 3500
        });
      } catch (err) {
        console.error('Error notifying customer via chat service:', err);
        toast.success('Internal Note Saved', {
          description: 'Note saved. (Chat notification recorded in offline state).',
          duration: 2500
        });
      } finally {
        setIsSendingChatUpdate(false);
        setAutoNotifyCustomer(false);
      }
    } else {
      toast.success('Internal Note Saved', {
        description: 'Successfully appended internal note to carrier scan checkpoint.',
        duration: 2500
      });
      setAutoNotifyCustomer(false);
    }
  };

  // Dynamic status text label for the dispatched badge (e.g., 'SHIPPED', 'DELIVERED')
  const dynamicStatusLabel = useMemo(() => {
    if (isDelivered) return 'DELIVERED';
    if (status) {
      const s = status.trim().toUpperCase();
      if (s === 'SHIPPED') return 'SHIPPED';
      if (s === 'DISPATCHED') return 'DISPATCHED';
      if (s === 'DELIVERED') return 'DELIVERED';
      if (s.length > 0) return s;
    }
    return statusSecondaryRingConfig.defaultLabel;
  }, [status, isDelivered, statusSecondaryRingConfig.defaultLabel]);

  const handleCopyScanLocation = async (e: React.MouseEvent) => {
    e.stopPropagation();

    // Trigger quick high-frequency subtle vibration / jiggle animation for 0.5s to emphasize dispatch alert
    setIsJiggling(true);
    if (jiggleTimeoutRef.current) {
      clearTimeout(jiggleTimeoutRef.current);
    }
    jiggleTimeoutRef.current = setTimeout(() => {
      setIsJiggling(false);
    }, 500);

    // Trigger transient, high-intensity neon glow effect across entire badge background simulating active signal broadcast
    setIsBroadcasting(true);
    if (broadcastTimeoutRef.current) {
      clearTimeout(broadcastTimeoutRef.current);
    }
    broadcastTimeoutRef.current = setTimeout(() => {
      setIsBroadcasting(false);
    }, 750);

    // Optional audio trigger to play a subtle 'ping' sound enhancing the dispatch broadcast effect
    if (isAudioPingEnabled) {
      playSubtleBroadcastPing(true);
    }

    // Optional physical haptic vibration pulse if supported
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate([25, 30, 25, 30, 25]);
      } catch {
        // ignore
      }
    }

    // SHIFT-CLICK TRIGGER: Opens expanded modal view displaying full historical log of carrier scans
    if (e.shiftKey) {
      setShowHistoricalLogModal(true);
      try {
        toast.info('Historical Carrier Scan Log', {
          description: `Displaying complete chronological audit trail of carrier scans.`,
          duration: 3000
        });
      } catch (err) {}
      return;
    }

    const locationAndTimestamp = `${courierScanData.hub}, ${courierScanData.city} - Scanned at: ${courierScanData.timestamp}`;
    setCopiedContent(locationAndTimestamp);

    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(locationAndTimestamp);
      } else {
        const textArea = document.createElement('textarea');
        textArea.value = locationAndTimestamp;
        textArea.style.position = 'fixed';
        textArea.style.opacity = '0';
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        document.execCommand('copy');
        document.body.removeChild(textArea);
      }
    } catch (err) {
      console.error('Clipboard copy error:', err);
    }

    try {
      toast.success('Location Copied', {
        description: locationAndTimestamp,
        duration: 2500
      });
    } catch (err) {
      // sonner fallback
    }

    setCopiedStatusToast(true);
    if (toastTimeoutRef.current) {
      clearTimeout(toastTimeoutRef.current);
    }
    toastTimeoutRef.current = setTimeout(() => {
      setCopiedStatusToast(false);
    }, 2500);
  };

  // Auto-sync selected step with active step when the order status changes in Firestore
  useEffect(() => {
    if (activeIndex !== -1) {
      setSelectedStepIndex(activeIndex);
    }
  }, [activeIndex]);

  const handleSimulateStatus = async (targetStatus: string) => {
    if (!orderId) {
      setSimError('No active Order ID was supplied to update.');
      return;
    }
    setIsSimulating(true);
    setSimError('');
    try {
      await updateOrderStatus(orderId, targetStatus);
    } catch (err: any) {
      console.error("Simulation error details:", err);
      setSimError('Failed to synchronize status with Firestore database.');
    } finally {
      setIsSimulating(false);
    }
  };

  if (isCancelled) {
    return (
      <div className={`mt-8 p-6 border ${isDarkMode ? 'bg-rose-500/5 border-rose-500/20 text-white' : 'bg-rose-50 border-rose-200 text-black'} space-y-4`}>
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-rose-600 flex items-center justify-center text-white shadow-lg shadow-rose-600/20">
            <X size={20} strokeWidth={3} />
          </div>
          <div>
            <h3 className="text-xs font-black uppercase tracking-wider text-rose-600">Order_Cancelled</h3>
            <p className="text-[10px] text-rose-600/60 font-mono uppercase">This streetwear drop has been voided / returned.</p>
          </div>
        </div>
        
        {orderId && (
          <div className="pt-4 border-t border-rose-200/40">
            <p className="text-[10px] text-zinc-500 font-bold uppercase mb-2">⚡ Reset / Simulate order from Cancelled status:</p>
            <button
              onClick={() => handleSimulateStatus('PENDING')}
              disabled={isSimulating}
              className="px-4 py-2 bg-black text-white hover:bg-zinc-800 text-[10px] font-black uppercase tracking-widest transition-colors"
            >
              {isSimulating ? 'Resetting...' : 'Re-Activate Order (Set to Confirmed)'}
            </button>
          </div>
        )}
      </div>
    );
  }

  const selectedStep = timelineSteps[selectedStepIndex];

  return (
    <div id="order-status-timeline" className={`mt-8 py-8 px-4 sm:px-6 border ${isDarkMode ? 'border-zinc-800 bg-zinc-950 text-white' : 'border-zinc-200 bg-white text-black'} w-full transition-all duration-300 relative`}>
      
      {/* Header and Live Status Indicators */}
      <div className={`mb-8 flex justify-between gap-4 ${
        previewDevice === 'mobile'
          ? 'flex-col items-start'
          : previewDevice === 'desktop'
          ? 'flex-row items-center'
          : 'flex-col sm:flex-row sm:items-center'
      }`}>
        <div>
          <h3 className="text-[10px] font-black uppercase tracking-[0.25em] text-[#0055ff]">
            ORDER_LIFECYCLE_TIMELINE
          </h3>
          <p className="text-[10px] text-zinc-400 uppercase tracking-tighter mt-1 font-mono">
            Interactive: Click any stage circle to inspect details.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {orderId && (
            <button
              type="button"
              onClick={() => setShowSimPanel(!showSimPanel)}
              className="text-[9px] font-black uppercase tracking-widest px-2.5 py-1.5 border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              ⚙️ Simulator Panel
            </button>
          )}
          {!isCancelled && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopyScanLocation}
                className={`dispatched-badge-pulsate relative group ${isJiggling ? 'is-jiggling jiggle' : ''} ${isBroadcasting ? 'is-broadcasting neon-glow-active signal-broadcast' : ''} ${statusSecondaryRingConfig.statusClass}`}
                data-jiggling={isJiggling ? 'true' : 'false'}
                data-broadcasting={isBroadcasting ? 'true' : 'false'}
                data-audio-ping={isAudioPingEnabled ? 'enabled' : 'disabled'}
                data-status={normalizedStatus}
                data-activity-type={statusSecondaryRingConfig.activityType}
                data-carrier-status={statusSecondaryRingConfig.carrierStatus}
                data-secondary-ring-color={statusSecondaryRingConfig.ringColor}
                data-secondary-glow-color={statusSecondaryRingConfig.secondaryGlowColor}
                style={{
                  '--status-ring-color': statusSecondaryRingConfig.ringColor,
                  '--status-ring-glow': statusSecondaryRingConfig.ringGlow,
                  '--secondary-glow-color': statusSecondaryRingConfig.secondaryGlowColor,
                  '--secondary-glow-shadow': statusSecondaryRingConfig.secondaryGlowShadow,
                  '--badge-bg-color': statusSecondaryRingConfig.badgeBgColor,
                  '--badge-border-color': statusSecondaryRingConfig.badgeBorderColor,
                } as React.CSSProperties}
                aria-label={`Order ${dynamicStatusLabel} - Carrier scan status: ${statusSecondaryRingConfig.scanStatusText} - ${shippingTransitProgress.percent}% to destination (${shippingTransitProgress.remainingDistance} km / ${shippingTransitProgress.remainingTime} remaining) - Click to copy scan location and timestamp, Shift-click to open full historical carrier scan log, hover to see courier scan details`}
                aria-describedby="courier-scan-tooltip"
                aria-keyshortcuts="Shift+Click"
                title="Click to copy scan location • Shift-click to open full historical carrier scan log"
              >
                {/* Secondary glow aura halo matching scan activity type */}
                <span
                  className="secondary-glow-halo pointer-events-none"
                  data-testid="secondary-glow-halo"
                  aria-hidden="true"
                />

                {/* Transient High-Intensity Neon Glow Signal Broadcast Aura */}
                {isBroadcasting && (
                  <span
                    className="broadcast-signal-aura pointer-events-none"
                    data-testid="broadcast-signal-aura"
                    aria-hidden="true"
                  />
                )}

                {/* Status-specific secondary ring that pulses independently of badge's primary shadow effect */}
                <span
                  className="status-secondary-ring secondary-ring pointer-events-none"
                  data-testid="status-secondary-ring"
                  data-carrier-status={statusSecondaryRingConfig.carrierStatus}
                  style={{ borderColor: statusSecondaryRingConfig.ringColor }}
                  aria-hidden="true"
                />
                <span
                  className="status-secondary-ring-wave secondary-ring-wave pointer-events-none"
                  data-testid="status-secondary-ring-wave"
                  style={{ borderColor: statusSecondaryRingConfig.ringColor }}
                  aria-hidden="true"
                />

                {copiedStatusToast ? (
                  <>
                    <Check size={11} className="text-[#0055ff]" strokeWidth={3} />
                    <span 
                      className="dispatched-label dynamic-status-label font-mono font-black uppercase tracking-wider text-[9px] leading-none"
                      style={{ color: statusSecondaryRingConfig.ringColor }}
                    >
                      Location Copied!
                    </span>
                  </>
                ) : (
                  <>
                    {/* Internal thin progress circle around the icon visualizing remaining shipping time */}
                    <div 
                      className="shipping-progress-icon-wrapper relative inline-flex items-center justify-center shrink-0 w-[18px] h-[18px]"
                      title={`Shipping Transit: ${shippingTransitProgress.percent}% completed (${shippingTransitProgress.remainingDistance} km / ${shippingTransitProgress.remainingTime} remaining)`}
                      data-testid="dispatched-progress-wrapper"
                    >
                      <svg 
                        className="shipping-progress-ring absolute inset-0 w-full h-full pointer-events-none"
                        viewBox="0 0 20 20"
                        data-testid="dispatched-progress-circle"
                      >
                        {/* Background Track Circle */}
                        <circle
                          cx="10"
                          cy="10"
                          r="7.5"
                          fill="none"
                          stroke={isDelivered ? "rgba(16, 185, 129, 0.22)" : "rgba(0, 85, 255, 0.22)"}
                          strokeWidth="1.5"
                        />
                        {/* Active Progress Circle based on distance to delivery destination */}
                        <circle
                          cx="10"
                          cy="10"
                          r="7.5"
                          fill="none"
                          stroke={statusSecondaryRingConfig.ringColor}
                          strokeWidth="1.5"
                          strokeDasharray={47.124}
                          strokeDashoffset={47.124 * (1 - (isDelivered ? 100 : shippingTransitProgress.percent) / 100)}
                          strokeLinecap="round"
                          className="shipping-progress-stroke"
                        />
                      </svg>
                      {/* Embedded Lucide Truck icon smoothly scaled/rotated inside */}
                      <Truck 
                        size={9.5} 
                        className="shipping-truck-icon shrink-0 relative z-10" 
                        strokeWidth={2.5}
                        style={{ color: statusSecondaryRingConfig.ringColor }}
                      />
                    </div>

                    <span 
                      data-testid="dispatched-dynamic-label"
                      className="dispatched-label dynamic-status-label font-mono font-black uppercase tracking-wider text-[9px] leading-none"
                      style={{ color: statusSecondaryRingConfig.ringColor }}
                    >
                      {dynamicStatusLabel}
                    </span>
                    <span 
                      className="w-1.5 h-1.5 rounded-full inline-block animate-ping"
                      style={{ backgroundColor: statusSecondaryRingConfig.ringColor }}
                    ></span>
                  </>
                )}

                {/* Custom Tooltip on hover displaying exact timestamp, specific location, and remaining shipping time/distance */}
                <span
                  id="courier-scan-tooltip"
                  role="tooltip"
                  className="courier-tooltip absolute bottom-[calc(100%+12px)] left-1/2 -translate-x-1/2 pointer-events-none transition-all duration-300 ease-out z-50 normal-case tracking-normal w-max max-w-[320px] sm:max-w-[340px]"
                >
                  <span className="flex flex-col bg-zinc-950 border border-zinc-800 text-white font-mono p-3.5 shadow-[0_14px_35px_rgba(0,0,0,0.92)] text-left">
                    {/* Header */}
                    <span 
                      className="flex items-center justify-between w-full pb-2 mb-2 border-b border-zinc-800 text-[8px] font-black uppercase tracking-wider"
                      style={{ color: statusSecondaryRingConfig.ringColor }}
                    >
                      <span className="flex items-center gap-1.5">
                        <Truck size={10} style={{ color: statusSecondaryRingConfig.ringColor }} />
                        <span>COURIER SCAN LOG</span>
                      </span>
                      <span 
                        className="text-[7px] px-1.5 py-0.5 border font-bold flex items-center gap-1"
                        style={{
                          color: statusSecondaryRingConfig.ringColor,
                          backgroundColor: `${statusSecondaryRingConfig.ringColor}18`,
                          borderColor: `${statusSecondaryRingConfig.ringColor}40`
                        }}
                      >
                        <span 
                          className="w-1 h-1 rounded-full animate-pulse"
                          style={{ backgroundColor: statusSecondaryRingConfig.ringColor }}
                        ></span>
                        {statusSecondaryRingConfig.scanStatusTag}
                      </span>
                    </span>

                    {/* Carrier Scan Status with secondary ring color visual feedback */}
                    <div className="mb-2.5 pb-2 border-b border-zinc-800/90">
                      <div className="flex items-center justify-between text-[8px] font-sans font-bold uppercase tracking-wider text-zinc-400 mb-1">
                        <span className="flex items-center gap-1.5">
                          <span 
                            className="w-2 h-2 rounded-full inline-block border" 
                            style={{ 
                              borderColor: statusSecondaryRingConfig.ringColor, 
                              backgroundColor: `${statusSecondaryRingConfig.ringColor}35` 
                            }} 
                          />
                          Carrier Scan Status:
                        </span>
                        <span 
                          className="text-[7.5px] px-1.5 py-0.2 border font-mono font-bold tracking-wider uppercase"
                          style={{
                            color: statusSecondaryRingConfig.ringColor,
                            borderColor: `${statusSecondaryRingConfig.ringColor}40`,
                            backgroundColor: `${statusSecondaryRingConfig.ringColor}15`
                          }}
                        >
                          {statusSecondaryRingConfig.carrierStatus}
                        </span>
                      </div>
                      <div 
                        className="text-[10px] font-bold font-mono tracking-tight flex items-center gap-1.5"
                        style={{ color: statusSecondaryRingConfig.ringColor }}
                      >
                        <span 
                          className="w-1.5 h-1.5 rounded-full animate-ping shrink-0" 
                          style={{ backgroundColor: statusSecondaryRingConfig.ringColor }} 
                        />
                        <span>{statusSecondaryRingConfig.scanStatusText}</span>
                      </div>
                    </div>

                    {/* Exact Timestamp Section */}
                    <div className="mb-2.5">
                      <span className="text-[8px] text-zinc-400 uppercase font-sans font-bold tracking-wider flex items-center gap-1">
                        <Clock size={10} className="text-zinc-400" />
                        Exact Scan Timestamp:
                      </span>
                      <div className="text-[11px] font-bold text-zinc-100 font-mono mt-0.5 tracking-tight">
                        {courierScanData.timestamp}
                      </div>
                    </div>

                    {/* Specific Location (City / Hub) Section */}
                    <div className="pt-2 border-t border-zinc-800/90 mb-2.5">
                      <span className="text-[8px] text-zinc-400 uppercase font-sans font-bold tracking-wider flex items-center gap-1 mb-1.5">
                        <MapPin size={10} style={{ color: statusSecondaryRingConfig.ringColor }} />
                        Courier Scan Location (City / Hub):
                      </span>
                      <div className="space-y-1 bg-zinc-900/60 p-2 border border-zinc-800/80">
                        <div className="flex items-baseline justify-between text-[10px] gap-2">
                          <span className="text-zinc-400 uppercase text-[8px] font-mono">City:</span>
                          <span className="text-zinc-100 font-bold font-mono text-right">{courierScanData.city}</span>
                        </div>
                        <div className="flex items-start justify-between text-[10px] gap-2">
                          <span className="text-zinc-400 uppercase text-[8px] font-mono shrink-0">Carrier Hub:</span>
                          <span 
                            className="font-semibold font-mono text-right leading-tight"
                            style={{ color: statusSecondaryRingConfig.ringColor }}
                          >
                            {statusSecondaryRingConfig.hub || courierScanData.hub}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[8px] text-zinc-400 font-mono pt-1 border-t border-zinc-800/60">
                          <span>{statusSecondaryRingConfig.terminal || courierScanData.terminal}</span>
                        </div>
                      </div>
                    </div>

                    {/* Destination Distance & Remaining Shipping Time Section */}
                    <div className="pt-2 border-t border-zinc-800/90">
                      <span className="text-[8px] text-zinc-400 uppercase font-sans font-bold tracking-wider flex items-center justify-between gap-1 mb-1.5">
                        <span className="flex items-center gap-1">
                          <Compass size={10} style={{ color: statusSecondaryRingConfig.ringColor }} />
                          Destination Distance & Time Remaining:
                        </span>
                        <span 
                          className="font-mono font-black text-[9px]"
                          style={{ color: statusSecondaryRingConfig.ringColor }}
                        >
                          {isDelivered ? '100%' : `${shippingTransitProgress.percent}%`}
                        </span>
                      </span>
                      <div className="space-y-1.5 bg-zinc-900/60 p-2 border border-zinc-800/80">
                        <div className="flex items-baseline justify-between text-[10px] gap-2">
                          <span className="text-zinc-400 uppercase text-[8px] font-mono">Remaining Distance:</span>
                          <span className="text-zinc-100 font-bold font-mono text-right">
                            {isDelivered ? '0 km' : `${shippingTransitProgress.remainingDistance} km`} <span className="text-zinc-500 font-normal">/ {shippingTransitProgress.totalDistance} km</span>
                          </span>
                        </div>
                        <div className="flex items-baseline justify-between text-[10px] gap-2">
                          <span className="text-zinc-400 uppercase text-[8px] font-mono">Est. Remaining Time:</span>
                          <span className="text-emerald-400 font-bold font-mono text-right">
                            {isDelivered ? 'Delivered & Completed' : `~${shippingTransitProgress.remainingTime} (${shippingTransitProgress.eta})`}
                          </span>
                        </div>
                        {/* Mini Linear Tracker Bar */}
                        <div className="w-full bg-zinc-800/90 h-1.5 rounded-full overflow-hidden mt-1 border border-zinc-700/40">
                          <div 
                            className="h-full rounded-full transition-all duration-700 ease-out"
                            style={{ 
                              width: `${isDelivered ? 100 : shippingTransitProgress.percent}%`,
                              backgroundColor: statusSecondaryRingConfig.ringColor,
                              boxShadow: `0 0 6px ${statusSecondaryRingConfig.ringColor}`
                            }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Optional Audio Feedback Indicator */}
                    <div className="pt-2 border-t border-zinc-800/90 flex items-center justify-between text-[8px] font-mono">
                      <span className="text-zinc-400 uppercase flex items-center gap-1">
                        {isAudioPingEnabled ? (
                          <Volume2 size={9} className="text-[#0055ff]" />
                        ) : (
                          <VolumeX size={9} className="text-zinc-500" />
                        )}
                        Dispatch Audio Trigger:
                      </span>
                      <span className={isAudioPingEnabled ? 'text-emerald-400 font-bold' : 'text-zinc-500 font-normal'}>
                        {isAudioPingEnabled ? 'ACTIVE (SUBTLE PING)' : 'MUTED'}
                      </span>
                    </div>

                    {/* Shift-Click Historical Log Shortcut Indicator */}
                    <div className="pt-2 border-t border-zinc-800/90 flex items-center justify-between text-[8px] font-mono">
                      <span className="text-zinc-400 uppercase flex items-center gap-1.5">
                        <span className="px-1 py-0.2 bg-zinc-800 border border-zinc-700 text-[7px] text-[#0055ff] font-bold">Shift+Click</span>
                        Historical Scan Log:
                      </span>
                      <span className="text-[#0055ff] font-bold">
                        OPEN FULL AUDIT MODAL
                      </span>
                    </div>
                  </span>
                  {/* Tooltip Caret / Arrow */}
                  <span className="block w-2.5 h-2.5 bg-zinc-950 border-r border-b border-zinc-800 rotate-45 mx-auto -mt-1.5"></span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => setIsAudioPingEnabled(prev => !prev)}
                className={`text-[9px] font-black uppercase tracking-widest px-2 py-1.5 border transition-colors flex items-center gap-1.5 ${
                  isAudioPingEnabled
                    ? 'border-[#0055ff]/40 bg-[#0055ff]/10 hover:bg-[#0055ff]/20 text-[#0055ff]'
                    : 'border-zinc-800 bg-zinc-900/80 hover:bg-zinc-800 text-zinc-500 hover:text-zinc-300'
                }`}
                title={isAudioPingEnabled ? "Dispatch Audio Ping: ON (Click to mute)" : "Dispatch Audio Ping: OFF (Click to unmute)"}
                aria-label={isAudioPingEnabled ? "Mute dispatch broadcast audio ping" : "Enable dispatch broadcast audio ping"}
                data-testid="toggle-dispatch-audio"
              >
                {isAudioPingEnabled ? <Volume2 size={11} strokeWidth={2.5} /> : <VolumeX size={11} strokeWidth={2.5} />}
                <span className="hidden sm:inline">{isAudioPingEnabled ? 'Ping Audio' : 'Muted'}</span>
              </button>
              {(activeIndex >= 3 || isTransitActive || isDelivered) && (
                <button
                  type="button"
                  onClick={() => setShowTrackingModal(true)}
                  className="text-[9px] font-black uppercase tracking-widest px-2.5 py-1.5 border border-[#0055ff]/40 bg-[#0055ff]/10 hover:bg-[#0055ff]/20 text-[#0055ff] transition-colors"
                  title="Open Live GPS Tracking Map"
                >
                  🗺️ Live Map
                </button>
              )}
            </div>
          )}
          <div className="text-[9px] font-black uppercase tracking-widest px-3 py-1.5 bg-[#0055ff]/10 text-[#0055ff] border border-[#0055ff]/20">
            Active: {timelineSteps[activeIndex]?.label || 'Pending'}
          </div>
        </div>
      </div>

      {/* TIMELINE VISUAL TRACKER */}
      <div className="mb-10 relative">
        {/* Desktop/Tablet Horizontal Layout */}
        <div className={`${
          previewDevice === 'mobile'
            ? 'hidden'
            : previewDevice === 'tablet'
            ? 'block px-5 py-4'
            : previewDevice === 'desktop'
            ? 'block px-10 py-4'
            : 'hidden md:block px-10 py-4'
        } relative`}>
          {/* Progress Connecting Line Backing */}
          <div className={`absolute top-1/2 left-[50px] right-[50px] h-[3px] -translate-y-1/2 ${isDarkMode ? 'bg-zinc-800' : 'bg-zinc-200'} z-0`}></div>
          
          {/* Active Glowing Line */}
          <div 
            className="absolute top-1/2 left-[50px] h-[3px] -translate-y-1/2 bg-[#0055ff] z-0 transition-all duration-1000 ease-in-out shadow-[0_0_12px_#0055ff]"
            style={{ width: `calc(${(activeIndex / (timelineSteps.length - 1)) * 100}% - ${activeIndex === 0 ? 0 : activeIndex === 4 ? 0 : 0}px)` }}
          ></div>

          <motion.div 
            className="flex justify-between items-center relative z-10"
            variants={containerVariants}
            initial="hidden"
            animate="visible"
          >
            {timelineSteps.map((step, idx) => {
              const isCompleted = idx < activeIndex;
              const isActive = idx === activeIndex;
              const isSelected = idx === selectedStepIndex;
              const StepIcon = step.icon;

              return (
                <motion.div 
                  key={step.id} 
                  variants={stepVariants}
                  className="flex flex-col items-center group relative"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedStepIndex(idx)}
                    className={`w-12 h-12 rounded-full border-2 flex items-center justify-center transition-all duration-300 relative ${
                      isSelected 
                        ? 'bg-black border-[#0055ff] text-[#0055ff] ring-4 ring-[#0055ff]/25 scale-115 shadow-[0_0_15px_rgba(0,85,255,0.4)]'
                        : isCompleted
                          ? 'bg-[#0055ff] border-[#0055ff] text-white hover:scale-105 shadow-[0_2px_8px_rgba(0,85,255,0.2)]'
                          : isActive
                            ? 'bg-[#0055ff]/10 border-[#0055ff] text-[#0055ff] ring-4 ring-[#0055ff]/15 hover:scale-105 animate-pulse'
                            : isDarkMode 
                              ? 'bg-zinc-900 border-zinc-800 text-zinc-500 hover:border-zinc-600 hover:text-zinc-300' 
                              : 'bg-white border-zinc-200 text-zinc-400 hover:border-zinc-400 hover:text-zinc-600'
                    }`}
                  >
                    {isCompleted ? (
                      <Check className="w-5 h-5" strokeWidth={3.5} />
                    ) : (
                      <StepIcon className="w-5 h-5" strokeWidth={isActive || isSelected ? 2.5 : 2} />
                    )}
                    
                    {/* Glowing ring for actual active step */}
                    {isActive && !isSelected && (
                      <div className="absolute inset-0 rounded-full border border-[#0055ff] animate-ping opacity-60"></div>
                    )}
                  </button>

                  <div className="absolute top-14 text-center w-28 flex flex-col items-center">
                    <span className={`text-[10px] font-black uppercase tracking-wider transition-colors ${
                      isSelected ? 'text-[#0055ff]' : isActive ? (isDarkMode ? 'text-white' : 'text-black') : 'text-zinc-400'
                    }`}>
                      {step.label}
                    </span>
                    {isActive && (
                      <span className="mt-0.5 text-[7px] font-black bg-[#0055ff] text-white px-1.5 py-0.2 uppercase tracking-wide">
                        LIVE
                      </span>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </motion.div>
        </div>

        {/* Mobile Vertical Layout */}
        <div className={`${
          previewDevice === 'mobile'
            ? 'block'
            : previewDevice === 'desktop' || previewDevice === 'tablet'
            ? 'hidden'
            : 'block md:hidden'
        } relative pl-6 pr-2`}>
          {/* Line Tracker Vertical */}
          <div className={`absolute top-4 bottom-4 left-[15px] w-[2px] ${isDarkMode ? 'bg-zinc-800' : 'bg-zinc-200'} z-0`}></div>
          <div 
            className="absolute top-4 left-[15px] w-[2px] bg-[#0055ff] z-0 transition-all duration-1000 ease-in-out shadow-[0_0_8px_#0055ff]"
            style={{ height: `${(activeIndex / (timelineSteps.length - 1)) * 100}%` }}
          ></div>

          <motion.div 
            className="space-y-6 relative z-10"
            variants={mobileContainerVariants}
            initial="hidden"
            animate="visible"
          >
            {timelineSteps.map((step, idx) => {
              const isCompleted = idx < activeIndex;
              const isActive = idx === activeIndex;
              const isSelected = idx === selectedStepIndex;
              const StepIcon = step.icon;

              return (
                <motion.button
                  key={step.id}
                  variants={mobileStepVariants}
                  type="button"
                  onClick={() => setSelectedStepIndex(idx)}
                  className="w-full flex items-center text-left focus:outline-none group active:scale-[0.98] transition-transform"
                  style={{ minHeight: '44px' }}
                >
                  <div className={`w-8 h-8 rounded-full border flex-shrink-0 flex items-center justify-center transition-all duration-300 ${
                    isSelected 
                      ? 'bg-black border-[#0055ff] text-[#0055ff] ring-4 ring-[#0055ff]/20 scale-105'
                      : isCompleted
                        ? 'bg-[#0055ff] border-[#0055ff] text-white'
                        : isActive
                          ? 'bg-[#0055ff]/10 border-[#0055ff] text-[#0055ff] ring-2 ring-[#0055ff]/15'
                          : isDarkMode ? 'bg-zinc-900 border-zinc-800 text-zinc-600' : 'bg-white border-zinc-200 text-zinc-400'
                  }`}>
                    {isCompleted ? (
                      <Check className="w-4 h-4" strokeWidth={4} />
                    ) : (
                      <StepIcon className="w-4 h-4" strokeWidth={isActive || isSelected ? 2.5 : 2} />
                    )}
                  </div>

                  <div className="ml-4 flex-1">
                    <div className="flex items-center gap-2">
                      <span className={`text-[11px] font-black uppercase tracking-widest ${
                        isSelected ? 'text-[#0055ff]' : isActive ? (isDarkMode ? 'text-white' : 'text-black') : 'text-zinc-500'
                      }`}>
                        {step.label}
                      </span>
                      {isActive && (
                        <span className="text-[7px] font-black bg-[#0055ff] text-white px-1.5 py-0.5 tracking-wider uppercase">
                          ACTIVE
                        </span>
                      )}
                      {isSelected && !isActive && (
                        <span className="text-[7px] font-black bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 px-1.5 py-0.5 tracking-wider uppercase">
                          Viewing
                        </span>
                      )}
                    </div>
                    <span className="block text-[9px] text-zinc-400 uppercase tracking-tight mt-0.5">
                      {step.description}
                    </span>
                  </div>
                </motion.button>
              );
            })}
          </motion.div>
        </div>
      </div>

      {/* SIMULATOR CONTROL PANEL */}
      {showSimPanel && orderId && (
        <div className={`mb-8 p-5 border border-dashed transition-all duration-300 animate-in slide-in-from-top-4 ${
          isDarkMode ? 'border-zinc-800 bg-zinc-900/40 text-white' : 'border-zinc-300 bg-zinc-50 text-black'
        }`}>
          <div className="flex justify-between items-start mb-4">
            <div>
              <h4 className="text-[10px] font-black uppercase tracking-widest text-emerald-500">
                ⚡ DEMO INTERACTIVE SIMULATOR (FIRESTORE)
              </h4>
              <p className="text-[9px] text-zinc-400 uppercase tracking-tighter mt-1 font-mono">
                Click any status trigger button to write directly to Firestore. The real-time snapshot listener will instantly capture the updates and animate the timeline below!
              </p>
            </div>
            <button 
              onClick={() => setShowSimPanel(false)}
              className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300"
            >
              <X size={14} />
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {timelineSteps.map((step) => {
              const isActive = status.toUpperCase() === step.statusKey.toUpperCase();
              return (
                <button
                  key={step.id}
                  disabled={isSimulating}
                  onClick={() => handleSimulateStatus(step.statusKey)}
                  className={`px-3 py-1.5 text-[9px] font-black uppercase tracking-wider border transition-all duration-200 ${
                    isActive 
                      ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm ring-2 ring-emerald-500/20' 
                      : isDarkMode
                        ? 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:border-zinc-700 hover:text-white'
                        : 'bg-white border-zinc-200 text-zinc-600 hover:bg-zinc-100 hover:text-black'
                  }`}
                >
                  {step.label}
                </button>
              );
            })}
            <button
              disabled={isSimulating}
              onClick={() => handleSimulateStatus('CANCELLED')}
              className={`px-3 py-1.5 text-[9px] font-black uppercase tracking-wider border transition-all duration-200 ${
                status.toUpperCase() === 'CANCELLED'
                  ? 'bg-rose-600 border-rose-600 text-white'
                  : 'bg-rose-500/10 border-rose-500/20 text-rose-500 hover:bg-rose-600 hover:text-white'
              }`}
            >
              Cancel Order
            </button>
          </div>

          {/* Interactive Delivery Distance to Destination Slider for Progress Circle */}
          <div className="mt-4 pt-3 border-t border-zinc-200/50 dark:border-zinc-800/80">
            <div className="flex items-center justify-between text-[9px] font-mono mb-2">
              <span className="text-zinc-400 uppercase font-bold flex items-center gap-1.5">
                <Truck size={11} className="text-[#0055ff]" />
                Distance to Destination & Shipping Progress:
              </span>
              <span className="text-[#0055ff] font-bold">
                {shippingTransitProgress.percent}% ({shippingTransitProgress.remainingDistance} km / ~{shippingTransitProgress.remainingTime} remaining)
              </span>
            </div>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={10}
                max={98}
                value={simulatedTransitPercent}
                onChange={(e) => setSimulatedTransitPercent(Number(e.target.value))}
                className="w-full accent-[#0055ff] h-1.5 bg-zinc-800 rounded-lg cursor-pointer"
                aria-label="Simulate distance to delivery destination"
              />
              <span className="text-[10px] font-mono text-zinc-300 w-12 text-right font-bold">
                {shippingTransitProgress.percent}%
              </span>
            </div>
            <div className="flex items-center gap-1.5 mt-2">
              <span className="text-[8px] font-mono text-zinc-500 uppercase">Presets:</span>
              {[
                { label: 'Departed (20%)', val: 20 },
                { label: 'Mid-Way (50%)', val: 50 },
                { label: 'Near Hub (76%)', val: 76 },
                { label: 'Arriving (95%)', val: 95 }
              ].map((p) => (
                <button
                  key={p.val}
                  type="button"
                  onClick={() => setSimulatedTransitPercent(p.val)}
                  className={`text-[8px] font-mono px-2 py-0.5 border ${
                    simulatedTransitPercent === p.val
                      ? 'border-[#0055ff] bg-[#0055ff]/15 text-[#0055ff] font-bold'
                      : 'border-zinc-800 text-zinc-400 hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Carrier Scan Status Ring Quick Presets */}
          <div className="mt-4 pt-3 border-t border-zinc-200/50 dark:border-zinc-800/80">
            <div className="flex items-center justify-between text-[9px] font-mono mb-2">
              <span className="text-zinc-400 uppercase font-bold flex items-center gap-1.5">
                <span 
                  className="w-2.5 h-2.5 rounded-full inline-block border animate-ping"
                  style={{ borderColor: statusSecondaryRingConfig.ringColor, backgroundColor: statusSecondaryRingConfig.ringColor }}
                />
                Carrier Scan Secondary Ring Color:
              </span>
              <span className="font-bold flex items-center gap-1.5" style={{ color: statusSecondaryRingConfig.ringColor }}>
                <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: statusSecondaryRingConfig.ringColor }} />
                {statusSecondaryRingConfig.carrierStatus.toUpperCase()} ({statusSecondaryRingConfig.carrierStatus === 'delivered' ? 'Success Green' : 'Transit-Blue'})
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isSimulating}
                onClick={() => handleSimulateStatus('SHIPPED')}
                className={`text-[8px] font-mono px-2.5 py-1 border transition-all flex items-center gap-1.5 ${
                  statusSecondaryRingConfig.carrierStatus === 'active'
                    ? 'border-[#0055ff] bg-[#0055ff]/20 text-[#0055ff] font-bold shadow-[0_0_8px_rgba(0,85,255,0.4)]'
                    : 'border-zinc-800 text-zinc-400 hover:text-white'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#0055ff]" />
                Active Transit (Transit-Blue #0055ff)
              </button>
              <button
                type="button"
                disabled={isSimulating}
                onClick={() => handleSimulateStatus('DELIVERED')}
                className={`text-[8px] font-mono px-2.5 py-1 border transition-all flex items-center gap-1.5 ${
                  statusSecondaryRingConfig.carrierStatus === 'delivered'
                    ? 'border-emerald-500 bg-emerald-500/20 text-emerald-400 font-bold shadow-[0_0_8px_rgba(16,185,129,0.4)]'
                    : 'border-zinc-800 text-zinc-400 hover:text-white'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                Delivered (Success Green #10b981)
              </button>
              <button
                type="button"
                onClick={(e) => handleCopyScanLocation(e)}
                className="text-[8px] font-mono px-2.5 py-1 border border-zinc-700 bg-zinc-800 hover:bg-zinc-700 text-white font-bold transition-all flex items-center gap-1.5"
                title="Trigger Active Signal Broadcast Glow & Audio Ping"
              >
                ⚡ Trigger Signal Broadcast Glow {isAudioPingEnabled ? '+ Ping' : ''}
              </button>
              <button
                type="button"
                onClick={() => setIsAudioPingEnabled(prev => !prev)}
                className={`text-[8px] font-mono px-2.5 py-1 border transition-all flex items-center gap-1.5 ${
                  isAudioPingEnabled
                    ? 'border-[#0055ff] bg-[#0055ff]/20 text-[#0055ff] font-bold shadow-[0_0_8px_rgba(0,85,255,0.3)]'
                    : 'border-zinc-800 text-zinc-500 hover:text-white'
                }`}
                title="Toggle subtle ping audio trigger on badge click"
              >
                {isAudioPingEnabled ? <Volume2 size={10} /> : <VolumeX size={10} />}
                Audio: {isAudioPingEnabled ? 'Subtle Ping ON' : 'Muted'}
              </button>
              <button
                type="button"
                onClick={() => setShowHistoricalLogModal(true)}
                className="text-[8px] font-mono px-2.5 py-1 border border-[#0055ff]/40 bg-[#0055ff]/10 hover:bg-[#0055ff]/20 text-[#0055ff] font-bold transition-all flex items-center gap-1.5"
                title="Open expanded full historical log of carrier scans (Simulate Shift-Click)"
              >
                📋 Historical Scan Log (Shift-Click)
              </button>
              <span className="text-[7.5px] font-mono text-zinc-500 uppercase ml-auto">
                Pulses independently (1.45s cycle) of primary shadow
              </span>
            </div>
          </div>

          {isSimulating && (
            <div className="text-[9px] text-emerald-500 font-mono uppercase mt-3 animate-pulse">
              Syncing live payload with Firestore database...
            </div>
          )}
          {simError && (
            <div className="text-[9px] text-rose-500 font-mono uppercase mt-3">
              Error: {simError}
            </div>
          )}
        </div>
      )}

      {/* SELECTED STEP DETAIL CARD (INTERACTIVE OVERLAY) */}
      <div className={`p-6 border transition-all duration-300 ${
        isDarkMode ? 'bg-zinc-900/60 border-zinc-800' : 'bg-zinc-50 border-zinc-200'
      } animate-in fade-in zoom-in-95 duration-200`}>
        <div className="flex flex-col lg:flex-row gap-6 justify-between">
          
          {/* Narrative & Status Description */}
          <div className="flex-1 space-y-4">
            <div className="flex items-center gap-2">
              <span className="text-[8px] font-black bg-[#0055ff] text-white px-2 py-0.5 uppercase tracking-wider">
                STAGE {selectedStepIndex + 1}
              </span>
              <h4 className="text-sm font-black uppercase tracking-wider">
                {selectedStep.label} Progress Details
              </h4>
            </div>

            <p className="text-xs text-zinc-500 leading-relaxed uppercase tracking-tight">
              {selectedStep.narrative}
            </p>

            <div className="grid grid-cols-2 gap-4 pt-2">
              <div>
                <span className="block text-[8px] font-black uppercase text-zinc-400">ESTIMATED CYCLE</span>
                <span className="block text-xs font-bold font-mono tracking-tight text-[#0055ff] mt-0.5">
                  {selectedStep.estDuration}
                </span>
              </div>
              <div>
                <span className="block text-[8px] font-black uppercase text-zinc-400">LOGISTICS HUB</span>
                <span className="block text-xs font-bold font-mono tracking-tight mt-0.5">
                  {selectedStep.location}
                </span>
              </div>
            </div>

            {/* Dynamic Context-Aware Action Buttons */}
            <div className="pt-4 border-t border-zinc-200/50 dark:border-zinc-800/50 flex flex-wrap gap-2">
              {selectedStepIndex === 0 && (
                <>
                  <button 
                    onClick={async () => {
                      if (!orderId) {
                        alert("Order ID missing for invoice download.");
                        return;
                      }
                      try {
                        const { jsPDF } = await import('jspdf');
                        const doc = new jsPDF({
                          orientation: 'portrait',
                          unit: 'mm',
                          format: 'a4'
                        });

                        doc.setDrawColor(24, 24, 27);
                        doc.setLineWidth(0.5);
                        doc.rect(10, 10, 190, 277);
                        
                        doc.setFont('helvetica', 'bold');
                        doc.setFontSize(26);
                        doc.text('STREETTHREADX', 20, 28);
                        
                        doc.setFont('helvetica', 'normal');
                        doc.setFontSize(12);
                        doc.text(`Order Invoice: ${orderId}`, 20, 50);
                        doc.text(`Date: ${new Date().toLocaleDateString()}`, 20, 60);
                        doc.text(`Status: ${status}`, 20, 70);

                        doc.save(`invoice-${orderId}.pdf`);
                      } catch (e) {
                        console.error(e);
                        alert("Failed to generate PDF.");
                      }
                    }}
                    className="flex items-center gap-1.5 px-3 py-2 bg-black text-white dark:bg-white dark:text-black hover:bg-zinc-800 text-[9px] font-black uppercase tracking-wider transition-colors"
                  >
                    <FileText size={12} /> Download Invoice
                  </button>
                  <button 
                    onClick={() => {
                      setIsEditingAddress(true);
                      setNewAddressInput('');
                      setAddressUpdateMessage('');
                    }}
                    className="flex items-center gap-1.5 px-3 py-2 border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-[9px] font-black uppercase tracking-wider transition-colors"
                  >
                    <HelpCircle size={12} /> Change Address
                  </button>
                </>
              )}
              {selectedStepIndex === 1 && (
                <button className="flex items-center gap-1.5 px-3 py-2 bg-[#0055ff] text-white hover:bg-blue-600 text-[9px] font-black uppercase tracking-wider transition-colors">
                  <PhoneCall size={12} /> Contact styling desk
                </button>
              )}
              {selectedStepIndex === 2 && (
                <button className="flex items-center gap-1.5 px-3 py-2 border border-[#0055ff]/30 text-[#0055ff] bg-[#0055ff]/5 hover:bg-[#0055ff]/10 text-[9px] font-black uppercase tracking-wider transition-colors">
                  🌱 Eco-Packaging Preferences
                </button>
              )}
              {selectedStepIndex === 3 && (
                <>
                  <button 
                    onClick={() => setShowMapModal(true)}
                    className="flex items-center gap-1.5 px-3 py-2 bg-[#0055ff] text-white hover:bg-blue-600 text-[9px] font-black uppercase tracking-wider transition-colors"
                  >
                    <Compass size={12} /> View Live Shipping Map
                  </button>
                  <button className="flex items-center gap-1.5 px-3 py-2 border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-[9px] font-black uppercase tracking-wider transition-colors">
                    Contact Courier
                  </button>
                </>
              )}
              {selectedStepIndex === 4 && (
                <>
                  <button className="flex items-center gap-1.5 px-3 py-2 bg-[#0055ff] text-white hover:bg-blue-600 text-[9px] font-black uppercase tracking-wider transition-colors">
                    Rate Sizing & Style
                  </button>
                  <button className="flex items-center gap-1.5 px-3 py-2 border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-[9px] font-black uppercase tracking-wider transition-colors">
                    <RotateCcw size={12} /> File returns
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Sourcing / Garment Checklist Log */}
          <div className="lg:w-72 space-y-3">
            <h5 className="text-[10px] font-black uppercase tracking-widest text-zinc-400 border-b border-zinc-200/50 dark:border-zinc-800/50 pb-2">
              Garment Logistics Log
            </h5>
            <div className="space-y-2">
              {selectedStep.checklist.map((item, idx) => {
                // If the selected step is in the past, all checklist items are ticked.
                // If it's in the future, none are.
                // If it's the current active step, let's pretend some are ticked or let them tick!
                const isStepCompleted = selectedStepIndex < activeIndex;
                const isStepFuture = selectedStepIndex > activeIndex;
                const isTicked = isStepCompleted || (selectedStepIndex === activeIndex && idx < 3); // mock partial progress

                return (
                  <div key={idx} className="flex items-start gap-2.5">
                    <div className={`mt-0.5 w-4.5 h-4.5 rounded-full flex items-center justify-center border ${
                      isTicked 
                        ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-500' 
                        : isDarkMode ? 'bg-zinc-950 border-zinc-800 text-zinc-700' : 'bg-white border-zinc-200 text-zinc-300'
                    }`}>
                      <Check size={10} strokeWidth={4} />
                    </div>
                    <span className={`text-[10px] uppercase tracking-tight leading-tight ${
                      isTicked 
                        ? 'text-zinc-500 dark:text-zinc-400 font-medium' 
                        : 'text-zinc-400 dark:text-zinc-600 line-through decoration-zinc-800/30'
                    }`}>
                      {item}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

        </div>
      </div>

      <AnimatePresence>
        {showMapModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ type: 'spring', duration: 0.4 }}
              className="relative w-full max-w-4xl bg-zinc-950 border-2 border-zinc-800 text-white shadow-2xl flex flex-col md:flex-row overflow-hidden"
              style={{ minHeight: '480px' }}
            >
              {/* Tactical Sidebar */}
              <div className="w-full md:w-80 border-b md:border-b-0 md:border-r border-zinc-800 p-6 flex flex-col justify-between bg-zinc-950/50">
                <div className="space-y-6">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-[9px] font-black uppercase tracking-[0.2em] text-[#0055ff]">
                        LOGISTICS_CORE_HUD
                      </span>
                      <span className="text-[8px] font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 rounded-none animate-pulse">
                        LIVE_GPS_FEED
                      </span>
                    </div>
                    <h4 className="text-sm font-black uppercase tracking-widest mt-1 text-white">
                      Tactical Delivery Router
                    </h4>
                  </div>

                  {/* Telemetry Panel */}
                  <div className="space-y-3 bg-black/40 border border-zinc-900 p-4">
                    <div className="text-[9px] font-black uppercase tracking-wider text-zinc-500 border-b border-zinc-900 pb-1.5">
                      System Telemetry
                    </div>
                    <div className="grid grid-cols-2 gap-3 text-[10px] font-mono">
                      <div>
                        <div className="text-zinc-600 font-bold uppercase text-[8px]">ACTIVE_COORDS</div>
                        <div className="text-zinc-300">
                          {activeIndex === 0 && '23.8103° N, 90.4125° E'}
                          {activeIndex === 1 && '23.8223° N, 90.4215° E'}
                          {activeIndex === 2 && '23.7943° N, 90.4043° E'}
                          {activeIndex === 3 && '23.7561° N, 90.3762° E'}
                          {activeIndex === 4 && '23.7461° N, 90.3742° E'}
                        </div>
                      </div>
                      <div>
                        <div className="text-zinc-600 font-bold uppercase text-[8px]">COURIER_SPEED</div>
                        <div className="text-zinc-300">
                          {activeIndex === 3 ? '42 km/h' : '0 km/h (Parked)'}
                        </div>
                      </div>
                      <div>
                        <div className="text-zinc-600 font-bold uppercase text-[8px]">EST_ARRIVAL</div>
                        <div className="text-zinc-300">
                          {activeIndex === 0 && 'Awaiting Dispatch'}
                          {activeIndex === 1 && 'Fabrication Stage'}
                          {activeIndex === 2 && 'In Packaging Room'}
                          {activeIndex === 3 && '45 Mins (In Transit)'}
                          {activeIndex === 4 && 'Delivered'}
                        </div>
                      </div>
                      <div>
                        <div className="text-zinc-600 font-bold uppercase text-[8px]">ALTITUDE</div>
                        <div className="text-zinc-300">34m ASL</div>
                      </div>
                    </div>
                  </div>

                  {/* Location Context Card */}
                  <div className="space-y-2">
                    <span className="text-[9px] font-black uppercase tracking-widest text-zinc-500">
                      Current Target Node
                    </span>
                    <div className="p-3 bg-zinc-900/60 border border-zinc-800 rounded-none">
                      <div className="text-[10px] font-black uppercase tracking-wider text-white">
                        {timelineSteps[activeIndex === -1 ? 0 : activeIndex]?.location || 'StreetThreadX Central'}
                      </div>
                      <p className="text-[9px] text-zinc-400 mt-1 uppercase font-mono tracking-tight leading-relaxed">
                        {activeIndex === 0 && 'Order approved. Items are locked into dispatch pipeline at Dhaka Headquarters.'}
                        {activeIndex === 1 && 'Material selection & digital fit precision print verification on the manufacture floor.'}
                        {activeIndex === 2 && 'Draped in brand dustbags, premium tags loaded, sealed into specialized moisture-barrier shipping containers.'}
                        {activeIndex === 3 && 'Carrier dispatch transit link activated. Package is actively navigating public grid nodes.'}
                        {activeIndex === 4 && 'Geofenced sign-off achieved. Streetwear parcel logged as secured by the buyer.'}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-zinc-900 flex flex-col gap-2">
                  <div className="text-[9px] text-zinc-600 font-mono uppercase tracking-tight">
                    Order ID: {orderId || 'ST-TEST-9988'}
                  </div>
                  <button
                    onClick={() => setShowMapModal(false)}
                    className="w-full py-2 bg-zinc-900 hover:bg-zinc-800 text-white font-black uppercase tracking-wider text-[10px] border border-zinc-800 transition-colors"
                  >
                    Close GPS Terminal
                  </button>
                </div>
              </div>

              {/* Map Interactive Visualization Area */}
              <div className="flex-1 bg-black p-6 relative flex flex-col justify-between overflow-hidden">
                {/* SVG Map Canvas */}
                <div className="absolute inset-0 opacity-25 pointer-events-none">
                  {/* Grid Lines Pattern */}
                  <svg width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
                    <defs>
                      <pattern id="gridMap" width="40" height="40" patternUnits="userSpaceOnUse">
                        <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#222" strokeWidth="1" />
                        <circle cx="0" cy="0" r="1.5" fill="#333" />
                      </pattern>
                      <pattern id="subgridMap" width="8" height="8" patternUnits="userSpaceOnUse">
                        <path d="M 8 0 L 0 0 0 8" fill="none" stroke="#111" strokeWidth="0.5" />
                      </pattern>
                    </defs>
                    <rect width="100%" height="100%" fill="url(#subgridMap)" />
                    <rect width="100%" height="100%" fill="url(#gridMap)" />
                  </svg>
                </div>

                {/* Header Hud */}
                <div className="relative z-10 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-2.5 h-2.5 bg-blue-500 rounded-none animate-ping"></div>
                    <span className="text-[10px] font-mono tracking-widest uppercase text-zinc-400 font-black">
                      SAT_VIEW: Dhaka_Core_Sector
                    </span>
                  </div>
                  <div className="text-[9px] font-mono text-zinc-500">
                    SENSORS_OK // PING: 18MS
                  </div>
                </div>

                {/* Interactive Map Visual Elements */}
                <div className="flex-1 relative flex items-center justify-center my-6">
                  {/* Dhaka map layout (vector lines) */}
                  <svg className="absolute inset-0 w-full h-full text-zinc-800" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500">
                    {/* Road Network Lines */}
                    <path d="M 50 100 Q 200 80 400 120 T 750 150" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="5,5" className="opacity-40" />
                    <path d="M 100 450 Q 300 380 500 420 T 700 380" fill="none" stroke="currentColor" strokeWidth="1.5" className="opacity-30" />
                    <path d="M 120 50 L 150 450" fill="none" stroke="currentColor" strokeWidth="2" className="opacity-20" />
                    <path d="M 400 50 L 450 450" fill="none" stroke="currentColor" strokeWidth="3" className="opacity-30" />
                    <path d="M 680 50 L 620 450" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="3,3" className="opacity-40" />
                    
                    {/* Connecting express bypass */}
                    <path d="M 150 150 C 300 250, 500 150, 680 350" fill="none" stroke="#0055ff" strokeWidth="1.5" className="opacity-40" />

                    {/* Nodes of Distribution */}
                    {/* Node 1: Origin Hub */}
                    <circle cx="150" cy="150" r="6" fill="#111" stroke="#0055ff" strokeWidth="2" />
                    <text x="162" y="154" fill="#666" className="text-[9px] font-mono font-bold uppercase">Node_HQ</text>

                    {/* Node 2: Transit Center */}
                    <circle cx="350" cy="210" r="6" fill="#111" stroke="#0055ff" strokeWidth="2" />
                    <text x="362" y="214" fill="#666" className="text-[9px] font-mono font-bold uppercase">Transit_Gate_Alpha</text>

                    {/* Node 3: Sorting Terminal */}
                    <circle cx="500" cy="170" r="6" fill="#111" stroke="#0055ff" strokeWidth="2" />
                    <text x="512" y="174" fill="#666" className="text-[9px] font-mono font-bold uppercase">Sort_Facility</text>

                    {/* Node 4: Customer Destination Drop */}
                    <circle cx="680" cy="350" r="8" fill="#111" stroke="#22c55e" strokeWidth="2" />
                    <text x="694" y="354" fill="#22c55e" className="text-[9px] font-mono font-black uppercase">Drop_Coord_04</text>

                    {/* Active Shipment Path Highlighted in Blue */}
                    {activeIndex >= 1 && (
                      <path 
                        d={
                          activeIndex === 1 ? "M 150 150 L 250 180" :
                          activeIndex === 2 ? "M 150 150 L 350 210" :
                          activeIndex === 3 ? "M 150 150 L 350 210 L 500 170" :
                          "M 150 150 L 350 210 L 500 170 L 680 350"
                        }
                        fill="none" 
                        stroke="#0055ff" 
                        strokeWidth="3.5" 
                        strokeLinecap="round"
                        className="opacity-90 shadow-lg"
                      />
                    )}

                    {/* Pulsating target point on active spot */}
                    <g transform={
                      activeIndex === 0 ? "translate(150, 150)" :
                      activeIndex === 1 ? "translate(250, 180)" :
                      activeIndex === 2 ? "translate(350, 210)" :
                      activeIndex === 3 ? "translate(500, 170)" :
                      "translate(680, 350)"
                    }>
                      <circle cx="0" cy="0" r="16" fill="rgba(0, 85, 255, 0.15)" className="animate-ping" style={{ animationDuration: '1.8s' }} />
                      <circle cx="0" cy="0" r="8" fill="rgba(0, 85, 255, 0.3)" />
                      <circle cx="0" cy="0" r="4.5" fill="#0055ff" />
                    </g>
                  </svg>

                  {/* UI HUD overlay absolute elements */}
                  <div className="absolute top-2 left-2 p-2 bg-black/80 border border-zinc-900/80 font-mono text-[8px] text-zinc-400 space-y-1">
                    <div>VECTOR_SCALE: 1:25,000</div>
                    <div>MAP_ID: DH_UT_9901</div>
                    <div>STATUS: ONLINE_SYNC</div>
                  </div>

                  <div className="absolute bottom-2 right-2 p-2 bg-black/80 border border-zinc-900/80 font-mono text-[8px] text-zinc-400">
                    <span className="text-zinc-600">SATELLITE_LINK:</span> <span className="text-emerald-400">100% ENCRYPTED_SSL</span>
                  </div>
                </div>

                {/* Footer instructions */}
                <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between border-t border-zinc-900 pt-3 gap-2">
                  <div className="text-[10px] text-zinc-400 uppercase font-mono tracking-tight flex items-center gap-1.5">
                    <Info size={11} className="text-[#0055ff]" /> 
                    <span>Live GPS dispatch logs are locked & monitored for tamper-proof transit security.</span>
                  </div>
                  <div className="text-[9px] font-black uppercase text-[#0055ff] tracking-widest">
                    STREETTHREADX LOGISTICS CORP
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showTrackingModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ type: 'spring', duration: 0.3 }}
              className="relative w-full max-w-sm bg-zinc-950 border border-zinc-800 shadow-2xl p-6 text-white"
            >
              <button 
                onClick={() => setShowTrackingModal(false)}
                className="absolute top-4 right-4 text-zinc-500 hover:text-white transition-colors"
              >
                <X size={16} />
              </button>
              
              <div className="flex items-center gap-2 mb-6">
                <Truck size={18} className="text-[#0055ff]" />
                <h3 className="text-sm font-black uppercase tracking-widest">Active Dispatch Log</h3>
              </div>

              <div className="space-y-4 mb-6">
                <div className="flex justify-between items-center bg-zinc-900/50 p-3 border border-zinc-800">
                  <div className="text-[10px] font-mono text-zinc-400 uppercase">Carrier Link</div>
                  <a href="#" className="text-[10px] font-bold text-[#0055ff] hover:underline flex items-center gap-1 uppercase tracking-wider">
                    Track via PATHFINDER <span className="text-[8px] bg-[#0055ff]/20 px-1 py-0.5 rounded-sm">↗</span>
                  </a>
                </div>

                <div className="flex justify-between items-center bg-zinc-900/50 p-3 border border-zinc-800">
                  <div className="text-[10px] font-mono text-zinc-400 uppercase">Precise ETA</div>
                  <div className="text-[11px] font-black text-emerald-400 font-mono tracking-widest bg-emerald-500/10 px-2 py-1 border border-emerald-500/20">
                    23:45:00 UTC
                  </div>
                </div>
              </div>

              <div className="relative pl-6 space-y-6 before:absolute before:inset-0 before:ml-[9px] before:-translate-x-px before:h-full before:w-0.5 before:bg-zinc-800">
                <div className="relative">
                  <div className="absolute left-[-24px] top-1 w-2 h-2 rounded-full bg-[#0055ff] ring-4 ring-[#0055ff]/20"></div>
                  <div className="text-[10px] font-bold text-white uppercase tracking-wider">Package Scanned at Facility</div>
                  <div className="text-[9px] text-zinc-500 font-mono mt-0.5">Today, 14:32 PM - Sort_Facility</div>
                </div>
                <div className="relative">
                  <div className="absolute left-[-24px] top-1 w-2 h-2 rounded-full bg-zinc-600 ring-4 ring-zinc-900"></div>
                  <div className="text-[10px] font-bold text-zinc-300 uppercase tracking-wider">Departed Local Hub</div>
                  <div className="text-[9px] text-zinc-500 font-mono mt-0.5">Today, 10:15 AM - Transit_Gate_Alpha</div>
                </div>
                <div className="relative">
                  <div className="absolute left-[-24px] top-1 w-2 h-2 rounded-full bg-zinc-600 ring-4 ring-zinc-900"></div>
                  <div className="text-[10px] font-bold text-zinc-300 uppercase tracking-wider">Origin Scan</div>
                  <div className="text-[9px] text-zinc-500 font-mono mt-0.5">Today, 08:00 AM - Node_HQ</div>
                </div>
              </div>
              
              <button
                onClick={() => {
                  setShowTrackingModal(false);
                  setShowMapModal(true);
                }}
                className="w-full mt-8 py-3 bg-[#0055ff]/10 text-[#0055ff] hover:bg-[#0055ff] hover:text-white border border-[#0055ff]/30 transition-all text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-2"
              >
                <Compass size={14} />
                Open Live Tracker
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isEditingAddress && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ type: 'spring', duration: 0.3 }}
              className="relative w-full max-w-sm bg-zinc-950 border border-zinc-800 shadow-2xl p-6 text-white"
            >
              <button 
                onClick={() => setIsEditingAddress(false)}
                className="absolute top-4 right-4 text-zinc-500 hover:text-white transition-colors"
                id="close-address-modal"
              >
                <X size={16} />
              </button>
              
              <div className="flex items-center gap-2 mb-6">
                <HelpCircle size={18} className="text-[#0055ff]" />
                <h3 className="text-sm font-black uppercase tracking-widest">Update Delivery Address</h3>
              </div>

              <div className="space-y-4 mb-6">
                <div>
                  <label className="block text-[9px] font-black uppercase text-zinc-400 mb-2">New Shipping Address</label>
                  <textarea
                    value={newAddressInput}
                    onChange={(e) => setNewAddressInput(e.target.value)}
                    placeholder="Enter full address, city, area"
                    rows={3}
                    className="w-full px-3 py-2.5 bg-zinc-900 border border-zinc-800 text-white placeholder-zinc-500 text-xs focus:outline-none focus:border-[#0055ff] transition-colors resize-none font-sans"
                  />
                </div>

                {addressUpdateMessage && (
                  <div className={`p-2.5 text-[9px] font-mono uppercase tracking-wider text-center ${addressUpdateMessage.includes('successfully') ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-400' : 'bg-rose-500/10 border border-rose-500/20 text-rose-400'}`}>
                    {addressUpdateMessage}
                  </div>
                )}
              </div>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setIsEditingAddress(false)}
                  className="flex-1 py-3 bg-zinc-900 text-zinc-400 hover:text-white hover:bg-zinc-800 border border-zinc-800 transition-all text-[9px] font-black uppercase tracking-widest text-center"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isUpdatingAddress || !newAddressInput.trim()}
                  onClick={async () => {
                    if (!orderId) {
                      setAddressUpdateMessage('Order ID missing.');
                      return;
                    }
                    setIsUpdatingAddress(true);
                    setAddressUpdateMessage('');
                    try {
                      await updateOrder(orderId, { shippingAddress: newAddressInput });
                      setAddressUpdateMessage('ADDRESS UPDATED SUCCESSFULLY.');
                      setTimeout(() => {
                        setIsEditingAddress(false);
                      }, 1500);
                    } catch (err: any) {
                      console.error("Error updating address:", err);
                      setAddressUpdateMessage('FAILED TO UPDATE ADDRESS IN DB.');
                    } finally {
                      setIsUpdatingAddress(false);
                    }
                  }}
                  className="flex-1 py-3 bg-[#0055ff] text-white hover:bg-blue-600 transition-all text-[9px] font-black uppercase tracking-widest text-center disabled:opacity-50"
                  id="submit-new-address"
                >
                  {isUpdatingAddress ? 'Saving...' : 'Update Address'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* EXPANDED HISTORICAL CARRIER SCANS LOG MODAL (TRIGGERED VIA SHIFT-CLICK) */}
      <AnimatePresence>
        {showHistoricalLogModal && (
          <div 
            id="carrier-scan-history-modal"
            data-testid="carrier-scan-history-modal"
            className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-md"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowHistoricalLogModal(false);
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              transition={{ type: 'spring', duration: 0.35, bounce: 0.1 }}
              className="relative w-full max-w-3xl bg-zinc-950 border-2 border-zinc-800 text-white shadow-[0_25px_60px_rgba(0,0,0,0.95)] flex flex-col max-h-[90vh] overflow-hidden rounded-none"
            >
              {/* Modal Header */}
              <div className="p-5 sm:p-6 border-b border-zinc-800 bg-zinc-900/50 flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-[9px] font-black uppercase tracking-[0.25em] text-[#0055ff] flex items-center gap-1.5">
                      <Truck size={12} className="text-[#0055ff]" />
                      CARRIER_SCAN_LEDGER // FULL_HISTORICAL_AUDIT
                    </span>
                    <span 
                      className="text-[7.5px] px-2 py-0.5 border font-mono font-bold tracking-wider uppercase flex items-center gap-1"
                      style={{
                        borderColor: `${statusSecondaryRingConfig.ringColor}50`,
                        color: statusSecondaryRingConfig.ringColor,
                        backgroundColor: `${statusSecondaryRingConfig.ringColor}15`
                      }}
                    >
                      <span className="w-1.5 h-1.5 rounded-full animate-ping" style={{ backgroundColor: statusSecondaryRingConfig.ringColor }} />
                      {statusSecondaryRingConfig.carrierStatus}
                    </span>
                  </div>
                  <h3 className="text-base sm:text-lg font-black uppercase tracking-wider text-white">
                    Historical Log of Carrier Scans
                  </h3>
                  <p className="text-[10px] text-zinc-400 font-mono uppercase mt-0.5">
                    Order ID: <span className="text-zinc-200 font-bold">{orderId || 'ST-TEST-9988'}</span> • Courier Service: <span className="text-[#0055ff] font-bold">StreetThreadX Tactical Freight</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowHistoricalLogModal(false)}
                  className="p-2 border border-zinc-800 hover:border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white transition-colors cursor-pointer"
                  title="Close carrier scan log modal (ESC)"
                  id="close-carrier-scan-history-modal"
                  data-testid="close-carrier-scan-history-modal"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Modal View Mode Tabs */}
              <div className="px-5 py-2.5 bg-zinc-900 border-b border-zinc-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 p-1 bg-black/80 border border-zinc-800">
                  <button
                    type="button"
                    onClick={() => setModalViewTab('scans')}
                    className={`px-3.5 py-1.5 text-[9.5px] font-mono font-bold uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer ${
                      modalViewTab === 'scans'
                        ? 'bg-[#0055ff] text-white shadow-[0_0_12px_rgba(0,85,255,0.4)]'
                        : 'text-zinc-400 hover:text-white hover:bg-zinc-800'
                    }`}
                    id="tab-carrier-scans"
                    data-testid="tab-carrier-scans"
                  >
                    <Truck size={12} />
                    <span>📍 Physical Carrier Scans ({carrierScanHistoryLogs.length})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setModalViewTab('status_history')}
                    className={`px-3.5 py-1.5 text-[9.5px] font-mono font-bold uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer ${
                      modalViewTab === 'status_history'
                        ? 'bg-[#0055ff] text-white shadow-[0_0_12px_rgba(0,85,255,0.4)]'
                        : 'text-zinc-400 hover:text-white hover:bg-zinc-800'
                    }`}
                    id="tab-staff-status-history"
                    data-testid="tab-staff-status-history"
                  >
                    <Clock size={12} />
                    <span>⏱️ Staff Status Changes ({computedStatusHistory.length})</span>
                  </button>
                </div>

                <div className="hidden sm:flex items-center gap-2 text-[8.5px] font-mono text-zinc-400">
                  <ShieldCheck size={12} className="text-emerald-400" />
                  <span>{modalViewTab === 'scans' ? 'GPS Barcode Telemetry' : 'Cryptographic Staff Audit Trail'}</span>
                </div>
              </div>

              {/* CARRIER MODAL BOTTLENECK & AVERAGE TRANSITION TIME SUMMARY PANEL */}
              <div
                id="carrier-modal-bottleneck-summary"
                data-testid="carrier-modal-bottleneck-summary"
                className="mx-5 my-3 p-4 bg-black/90 border border-zinc-800 rounded-none shadow-[0_4px_25px_rgba(0,0,0,0.8)] relative overflow-hidden shrink-0"
              >
                {/* Header Title & Expand Toggle */}
                <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-zinc-800/80">
                  <div className="flex items-center gap-2.5">
                    <div className="p-1.5 bg-[#0055ff]/15 border border-[#0055ff]/40 text-[#0055ff]">
                      <BarChart3 size={15} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-xs font-black uppercase tracking-wider text-white">
                          Delivery Timing Analytics & Bottleneck Summary
                        </h4>
                        <span className="px-1.5 py-0.2 bg-[#0055ff]/20 border border-[#0055ff]/40 text-[#0055ff] text-[7.5px] font-mono font-bold uppercase tracking-widest">
                          LIVE ANALYTICS
                        </span>
                      </div>
                      <p className="text-[9px] font-mono text-zinc-400">
                        Average time taken between status changes to detect fulfillment bottlenecks.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowTimingAnalyticsPanel(!showTimingAnalyticsPanel)}
                      className="px-2.5 py-1 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 text-[8.5px] font-mono font-bold uppercase tracking-wider transition-colors flex items-center gap-1.5 cursor-pointer"
                      id="toggle-timing-analytics-btn"
                      data-testid="toggle-timing-analytics-btn"
                    >
                      <BarChart3 size={11} className="text-[#0055ff]" />
                      <span>{showTimingAnalyticsPanel ? 'Hide Analytics' : 'Show Analytics'}</span>
                      <ChevronDown size={11} className={`transition-transform duration-200 ${showTimingAnalyticsPanel ? 'rotate-180' : ''}`} />
                    </button>
                  </div>
                </div>

                {showTimingAnalyticsPanel && (
                  <div className="mt-3.5 space-y-3.5">
                    {/* ESTIMATED DELIVERY PROGRESS BAR & DYNAMIC ETA TIMESTAMP */}
                    <div 
                      id="carrier-modal-delivery-progress"
                      data-testid="carrier-modal-delivery-progress"
                      className="p-3 bg-zinc-900/90 border border-[#0055ff]/40 space-y-2 relative overflow-hidden"
                    >
                      {/* Header Info Row */}
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[9px] font-mono">
                        <div className="flex items-center gap-2">
                          <span className="font-black text-white uppercase tracking-wider flex items-center gap-1.5">
                            <Truck size={12} className="text-[#0055ff]" />
                            Estimated Progress to Delivery
                          </span>
                          <span className="px-1.5 py-0.2 bg-[#0055ff]/20 text-[#0055ff] border border-[#0055ff]/40 text-[7.5px] font-bold uppercase tracking-wider">
                            {timingAnalytics.deliveryProgressPercent}% COMPLETE
                          </span>
                        </div>

                        {/* Dynamic ETA Display */}
                        <div 
                          className="flex items-center gap-1.5 text-zinc-300 font-bold bg-black/70 px-2 py-0.5 border border-zinc-800"
                          id="projected-eta-display"
                          data-testid="projected-eta-display"
                        >
                          <Clock size={10} className="text-emerald-400" />
                          <span className="text-[8px] uppercase text-zinc-400">Target ETA:</span>
                          <span className="text-emerald-400 font-black">{timingAnalytics.etaFormatted}</span>
                          {!isDelivered && !isCancelled && (
                            <span className="text-zinc-500 text-[8px]">
                              (~{timingAnalytics.remainingHoursFormatted}h remaining)
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Visual Progress Bar */}
                      <div 
                        className="relative w-full h-3 bg-zinc-950 border border-zinc-800 rounded-none overflow-hidden"
                        id="delivery-progress-bar"
                        data-testid="delivery-progress-bar"
                      >
                        {/* Progress Fill */}
                        <div
                          className={`h-full transition-all duration-700 relative ${
                            isDelivered
                              ? 'bg-gradient-to-r from-emerald-500 to-teal-400 shadow-[0_0_15px_rgba(16,185,129,0.5)]'
                              : isCancelled
                                ? 'bg-rose-500'
                                : 'bg-gradient-to-r from-[#0055ff] via-blue-500 to-emerald-400 shadow-[0_0_15px_rgba(0,85,255,0.4)]'
                          }`}
                          style={{ width: `${timingAnalytics.deliveryProgressPercent}%` }}
                        >
                          <div className="absolute inset-0 bg-[linear-gradient(45deg,rgba(255,255,255,0.15)_25%,transparent_25%,transparent_50%,rgba(255,255,255,0.15)_50%,rgba(255,255,255,0.15)_75%,transparent_75%,transparent)] bg-[length:16px_16px] animate-[pulse_2s_infinite]" />
                          <div className="absolute right-0 top-0 bottom-0 w-1.5 bg-white shadow-[0_0_8px_#ffffff] animate-ping" />
                        </div>
                      </div>

                      {/* Ratio Subtext */}
                      <div className="flex items-center justify-between text-[8px] font-mono text-zinc-400">
                        <span>Elapsed Status Time: <strong className="text-white">{timingAnalytics.totalDurationFormatted}</strong></span>
                        <span>Ratio: <strong className="text-zinc-200">{timingAnalytics.totalDurationMinutes}m</strong> elapsed / <strong className="text-zinc-200">{timingAnalytics.projectedTotalMins}m</strong> projected</span>
                      </div>
                    </div>

                    {/* KPI Cards Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {/* Card 1: Average Duration per Status */}
                      <div 
                        className="p-3 bg-zinc-900/80 border border-zinc-800 relative overflow-hidden"
                        id="avg-duration-per-status-display"
                        data-testid="avg-duration-per-status-display"
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[8.5px] font-mono uppercase text-zinc-400 font-bold flex items-center gap-1">
                            <Clock size={11} className="text-[#0055ff]" />
                            Average Duration per Status
                          </span>
                          <span className="w-1.5 h-1.5 rounded-full bg-[#0055ff] animate-pulse" />
                        </div>
                        <div className="text-base sm:text-lg font-black font-mono text-white tracking-tight">
                          {timingAnalytics.avgDurationFormatted}
                        </div>
                        <div className="text-[8px] font-mono text-zinc-400 mt-0.5">
                          Mean duration per status stage across {timingAnalytics.transitions.length} recorded steps
                        </div>
                      </div>

                      {/* Card 2: Total Time Spent in Transit */}
                      <div 
                        className="p-3 bg-zinc-900/80 border border-zinc-800 relative overflow-hidden"
                        id="total-transit-time-display"
                        data-testid="total-transit-time-display"
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[8.5px] font-mono uppercase text-zinc-400 font-bold flex items-center gap-1">
                            <Activity size={11} className="text-emerald-400" />
                            Total Time Spent in Transit
                          </span>
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                        </div>
                        <div className="text-base sm:text-lg font-black font-mono text-emerald-400 tracking-tight">
                          {timingAnalytics.totalDurationFormatted}
                        </div>
                        <div className="text-[8px] font-mono text-zinc-400 mt-0.5">
                          Total cumulative elapsed time from order placement to current status
                        </div>
                      </div>

                      {/* Card 3: Identified Bottleneck */}
                      <div 
                        className="p-3 bg-amber-500/10 border border-amber-500/30 relative overflow-hidden"
                        id="bottleneck-transition-card"
                        data-testid="bottleneck-transition-card"
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[8.5px] font-mono uppercase text-amber-400 font-bold flex items-center gap-1">
                            <AlertTriangle size={11} className="text-amber-400" />
                            Identified Bottleneck Step
                          </span>
                          <span className="px-1.5 py-0.2 bg-amber-500 text-black text-[7px] font-black uppercase tracking-wider">
                            SLOWEST
                          </span>
                        </div>
                        {timingAnalytics.bottleneckTransition ? (
                          <>
                            <div className="text-xs font-mono font-bold text-amber-300 truncate">
                              {timingAnalytics.bottleneckTransition.fromStatus} ➔ {timingAnalytics.bottleneckTransition.toStatus}
                            </div>
                            <div className="text-[9px] font-mono text-zinc-300 mt-0.5 flex items-center justify-between">
                              <span>Duration: <strong className="text-amber-400">{timingAnalytics.bottleneckTransition.formattedDuration}</strong></span>
                              <span className="text-[8px] text-amber-400/90 font-bold">
                                +{Math.max(0, Math.round((timingAnalytics.bottleneckTransition.durationMinutes - timingAnalytics.avgDurationMinutes) / 60))}h vs avg
                              </span>
                            </div>
                          </>
                        ) : (
                          <div className="text-xs font-mono text-zinc-400">No bottleneck detected</div>
                        )}
                      </div>
                    </div>

                    {/* CARRIER MODAL DELIVERY EFFICIENCY & TRANSIT DURATION SUMMARY SECTION */}
                    <div 
                      id="carrier-modal-delivery-efficiency-summary"
                      data-testid="carrier-modal-delivery-efficiency-summary"
                      className="p-3.5 bg-zinc-900/90 border border-zinc-800 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between border-b border-zinc-800 pb-2 text-[9px] font-mono gap-2">
                        <span className="font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                          <Zap size={12} className="text-amber-400" />
                          Delivery Efficiency & Stage Duration Breakdown
                        </span>
                        <span className="text-emerald-400 font-bold uppercase text-[8px] bg-emerald-500/10 px-2 py-0.5 border border-emerald-500/20">
                          ⚡ Optimal SLA Velocity
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {/* Stage 1: PENDING */}
                        <div className="p-2.5 bg-black/60 border border-zinc-800/80 text-[8.5px] font-mono">
                          <span className="text-zinc-400 uppercase text-[7.5px] block font-bold mb-0.5">1. PENDING (Confirmation)</span>
                          <div className="text-white font-black text-xs">
                            {timingAnalytics.statusDurationBreakdown.find(s => s.status === 'PENDING')?.avgFormatted || '2h 00m'}
                          </div>
                          <span className="text-[7.5px] text-zinc-500 uppercase">Avg Confirmation Delay</span>
                        </div>

                        {/* Stage 2: PROCESSING */}
                        <div className="p-2.5 bg-black/60 border border-zinc-800/80 text-[8.5px] font-mono">
                          <span className="text-orange-400 uppercase text-[7.5px] block font-bold mb-0.5">2. PROCESSING (Fulfillment)</span>
                          <div className="text-white font-black text-xs">
                            {timingAnalytics.statusDurationBreakdown.find(s => s.status === 'PROCESSING')?.avgFormatted || '7h 30m'}
                          </div>
                          <span className="text-[7.5px] text-zinc-500 uppercase">Avg Production Queue</span>
                        </div>

                        {/* Stage 3: SHIPPED */}
                        <div className="p-2.5 bg-black/60 border border-zinc-800/80 text-[8.5px] font-mono">
                          <span className="text-[#0055ff] uppercase text-[7.5px] block font-bold mb-0.5">3. SHIPPED (In Transit)</span>
                          <div className="text-white font-black text-xs">
                            {timingAnalytics.statusDurationBreakdown.find(s => s.status === 'SHIPPED' || s.status === 'IN_TRANSIT')?.avgFormatted || '9h 00m'}
                          </div>
                          <span className="text-[7.5px] text-zinc-500 uppercase">Avg Freight Route Time</span>
                        </div>

                        {/* Stage 4: DELIVERED */}
                        <div className="p-2.5 bg-black/60 border border-zinc-800/80 text-[8.5px] font-mono">
                          <span className="text-emerald-400 uppercase text-[7.5px] block font-bold mb-0.5">4. DELIVERED (Handover)</span>
                          <div className="text-white font-black text-xs">
                            {timingAnalytics.statusDurationBreakdown.find(s => s.status === 'DELIVERED')?.avgFormatted || '1h 15m'}
                          </div>
                          <span className="text-[7.5px] text-zinc-500 uppercase">Avg Handover Sign-Off</span>
                        </div>
                      </div>
                    </div>

                    {/* Visual Micro Bar Chart */}
                    <div 
                      className="p-3 bg-zinc-900/60 border border-zinc-800/80 space-y-2.5"
                      id="status-transition-bar-chart"
                      data-testid="status-transition-bar-chart"
                    >
                      <div className="flex items-center justify-between text-[8.5px] font-mono uppercase text-zinc-400 border-b border-zinc-800/80 pb-1.5">
                        <span className="font-bold text-white flex items-center gap-1.5">
                          <TrendingUp size={11} className="text-[#0055ff]" />
                          Status Transition Duration Breakdown
                        </span>
                        <span>Elapsed Duration</span>
                      </div>

                      <div className="space-y-2">
                        {timingAnalytics.transitions.map((trans) => {
                          const isBottleneck = trans.isBottleneck;
                          return (
                            <div key={trans.id} className="group text-[9px] font-mono space-y-1">
                              {/* Transition Header Row */}
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="font-bold text-zinc-200 truncate uppercase">
                                    {trans.fromStatus}
                                  </span>
                                  <span className="text-zinc-500 font-bold">➔</span>
                                  <span className={`font-bold uppercase ${isBottleneck ? 'text-amber-400 font-black' : 'text-[#0055ff]'}`}>
                                    {trans.toStatus}
                                  </span>
                                  {isBottleneck && (
                                    <span className="px-1.5 py-0.2 bg-amber-500/20 border border-amber-500/40 text-amber-400 text-[7.5px] font-black uppercase tracking-wider flex items-center gap-1">
                                      <AlertTriangle size={8} /> Bottleneck (+{trans.formattedDuration})
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  {trans.updatedBy && (
                                    <span className="text-[8px] text-zinc-400 bg-zinc-950 px-1.5 py-0.5 border border-zinc-800">
                                      {trans.updatedBy}
                                    </span>
                                  )}
                                  <span className={`font-mono font-bold text-[9.5px] ${isBottleneck ? 'text-amber-400 font-black' : 'text-white'}`}>
                                    {trans.formattedDuration}
                                  </span>
                                </div>
                              </div>

                              {/* Micro Bar Representation */}
                              <div className="relative w-full h-2 bg-zinc-950 border border-zinc-800/80 rounded-none overflow-hidden">
                                <div
                                  className={`h-full transition-all duration-500 relative ${
                                    isBottleneck
                                      ? 'bg-gradient-to-r from-amber-500 to-rose-500 shadow-[0_0_10px_rgba(245,158,11,0.5)]'
                                      : 'bg-gradient-to-r from-[#0055ff] to-cyan-400'
                                  }`}
                                  style={{ width: `${trans.percentageOfMax}%` }}
                                >
                                  <div className="absolute right-0 top-0 bottom-0 w-1 bg-white/80 animate-pulse" />
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {modalViewTab === 'scans' ? (
                <>
                  {/* Status, Search & Activity Type Filter Toolbar */}
                  <div className="px-5 py-3 border-b border-zinc-800/80 bg-black/60 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
                      {/* Search Input */}
                      <div className="relative flex-1">
                        <Search size={12} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
                        <input
                          type="text"
                          value={historySearchQuery}
                          onChange={(e) => setHistorySearchQuery(e.target.value)}
                          placeholder="Search by city, activity, hub or timestamp..."
                          className="w-full pl-8 pr-3 py-1.5 bg-zinc-900 border border-zinc-800 text-white placeholder-zinc-500 text-[10px] font-mono focus:outline-none focus:border-[#0055ff]"
                        />
                        {historySearchQuery && (
                          <button
                            type="button"
                            onClick={() => setHistorySearchQuery('')}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[9px] text-zinc-500 hover:text-white"
                          >
                            Clear
                          </button>
                        )}
                      </div>

                      {/* Activity Type Filter Dropdown */}
                      <div className="relative shrink-0 flex items-center gap-1.5">
                        <label htmlFor="activity-type-filter" className="text-[8.5px] font-mono uppercase text-zinc-400 flex items-center gap-1 font-bold whitespace-nowrap">
                          <Filter size={11} className="text-[#0055ff]" />
                          Activity:
                        </label>
                        <div className="relative">
                          <select
                            id="activity-type-filter"
                            data-testid="activity-type-filter"
                            value={activityTypeFilter}
                            onChange={(e) => setActivityTypeFilter(e.target.value)}
                            className="appearance-none bg-zinc-900 border border-zinc-800 hover:border-zinc-700 text-white text-[9.5px] font-mono px-3 py-1.5 pr-7 focus:outline-none focus:border-[#0055ff] cursor-pointer"
                          >
                            <option value="ALL">All Activity Types ({carrierScanHistoryLogs.length})</option>
                            <option value="Arrived">Arrived ({activityTypeCounts.Arrived || 0})</option>
                            <option value="Departed">Departed ({activityTypeCounts.Departed || 0})</option>
                            <option value="Out for Delivery">Out for Delivery ({activityTypeCounts['Out for Delivery'] || 0})</option>
                            {activityTypeCounts.Delivered > 0 && (
                              <option value="Delivered">Delivered ({activityTypeCounts.Delivered})</option>
                            )}
                          </select>
                          <ChevronDown size={11} className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none" />
                        </div>
                        {activityTypeFilter !== 'ALL' && (
                          <button
                            type="button"
                            onClick={() => setActivityTypeFilter('ALL')}
                            className="text-[8px] font-mono text-zinc-400 hover:text-white px-1.5 py-1 bg-zinc-900 border border-zinc-800 hover:border-zinc-700 uppercase cursor-pointer"
                            title="Reset activity filter to ALL"
                          >
                            Reset
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 flex-wrap">
                      <span className="text-[9px] font-mono text-zinc-400">
                        Showing <strong className="text-white">{filteredHistoryLogs.length}</strong> of {carrierScanHistoryLogs.length} checkpoints
                      </span>
                      <button
                        type="button"
                        onClick={handleExportCarrierCsv}
                        className="px-2.5 py-1.5 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 hover:text-white text-[9px] font-mono font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors cursor-pointer"
                        title="Export full carrier scan history log as CSV"
                        id="export-carrier-csv-btn"
                        data-testid="export-carrier-csv-btn"
                      >
                        <FileSpreadsheet size={12} className="text-emerald-400" />
                        <span>Export CSV</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowQrCodeModal(true)}
                        className="px-2.5 py-1.5 bg-[#0055ff]/15 hover:bg-[#0055ff]/30 border border-[#0055ff]/50 text-[#0055ff] hover:text-white text-[9px] font-mono font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors cursor-pointer"
                        title="Generate mobile-scannable QR code for this order"
                        id="generate-qr-code-btn"
                        data-testid="generate-qr-code-btn"
                      >
                        <QrCode size={12} className="text-[#0055ff]" />
                        <span>Generate QR Code</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleCopyAllHistoryLogs}
                        className="px-2.5 py-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-white text-[9px] font-mono font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors cursor-pointer"
                        title="Copy full scan logs to clipboard"
                      >
                        {copiedHistoryToast ? <Check size={11} className="text-emerald-400" /> : <Copy size={11} />}
                        {copiedHistoryToast ? 'Copied Log!' : 'Copy Full Log'}
                      </button>
                    </div>
                  </div>

                  {/* MINI MAP VIEW: ESTIMATED ROUTE FROM WAREHOUSE TO CUSTOMER */}
                  <div 
                    id="carrier-modal-mini-map-view"
                    data-testid="carrier-modal-mini-map-view"
                    className="mx-5 my-3 p-4 bg-zinc-950 border border-zinc-800 relative overflow-hidden"
                  >
                    {/* Header & Map Mode Selector */}
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-3 pb-2.5 border-b border-zinc-800">
                      <div className="flex items-center gap-2.5">
                        <div className="p-1.5 bg-[#0055ff]/15 border border-[#0055ff]/40 text-[#0055ff]">
                          <Compass size={15} />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="text-xs font-black uppercase tracking-wider text-white">
                              Delivery Path & Tactical Route Map
                            </h4>
                            <span className="px-1.5 py-0.2 bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-[7.5px] font-mono font-bold uppercase tracking-widest flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                              LIVE GPS RADAR
                            </span>
                          </div>
                          <p className="text-[9px] font-mono text-zinc-400">
                            Estimated route from Central Warehouse ➔ Sorting Terminal ➔ Customer Address ({shippingTransitProgress.coveredDistance} km covered / {shippingTransitProgress.remainingDistance} km remaining)
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setMiniMapStyle(miniMapStyle === 'radar' ? 'google' : 'radar')}
                          className="px-2.5 py-1 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 text-[8.5px] font-mono font-bold uppercase tracking-wider transition-colors flex items-center gap-1.5 cursor-pointer"
                          title="Toggle between Tactical Vector Map and Google Maps Mode"
                          id="toggle-minimap-mode-btn"
                          data-testid="toggle-minimap-mode-btn"
                        >
                          <MapPin size={11} className="text-[#0055ff]" />
                          <span>Mode: {miniMapStyle === 'radar' ? 'Tactical Vector Radar' : 'Google Maps View'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowHistoricalLogModal(false);
                            setShowTrackingModal(true);
                          }}
                          className="px-2.5 py-1 bg-[#0055ff] hover:bg-blue-600 text-white text-[8.5px] font-mono font-black uppercase tracking-wider transition-colors flex items-center gap-1.5 shadow-[0_0_12px_rgba(0,85,255,0.4)] cursor-pointer"
                          title="Open Full Tactical GPS Map"
                        >
                          <Compass size={11} />
                          Full Tactical Map
                        </button>
                      </div>
                    </div>

                    {miniMapStyle === 'google' ? (
                      /* GOOGLE MAPS EMBED VIEW */
                      <div className="relative w-full h-52 bg-zinc-900 border border-zinc-800 rounded-none overflow-hidden">
                        <iframe
                          title="Google Maps Delivery Path"
                          width="100%"
                          height="100%"
                          style={{ border: 0, filter: 'invert(90%) hue-rotate(180deg) contrast(110%)' }}
                          loading="lazy"
                          allowFullScreen
                          src={`https://maps.google.com/maps?q=Tejgaon+Industrial+Area,+Dhaka+to+Gulshan+2,+Dhaka&t=m&z=12&output=embed&iwloc=near`}
                        />
                        <div className="absolute top-2 left-2 px-2 py-1 bg-black/85 border border-zinc-800 text-[8px] font-mono text-zinc-300 uppercase tracking-wider flex items-center gap-1.5 backdrop-blur-sm">
                          <span className="w-2 h-2 rounded-full bg-[#0055ff] animate-pulse" />
                          Google Maps API Direction Mode
                        </div>
                      </div>
                    ) : (
                      /* TACTICAL HIGH-TECH VECTOR ROUTE MAP */
                      <div className="relative w-full h-52 bg-black border border-zinc-800/90 overflow-hidden flex flex-col justify-between p-3 select-none">
                        {/* Background Radar Grid Overlay */}
                        <div className="absolute inset-0 opacity-20 pointer-events-none">
                          <svg width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
                            <defs>
                              <pattern id="miniMapGrid" width="30" height="30" patternUnits="userSpaceOnUse">
                                <path d="M 30 0 L 0 0 0 30" fill="none" stroke="#0055ff" strokeWidth="0.5" />
                                <circle cx="0" cy="0" r="1" fill="#0055ff" />
                              </pattern>
                            </defs>
                            <rect width="100%" height="100%" fill="url(#miniMapGrid)" />
                          </svg>
                        </div>

                        {/* SVG Polyline Delivery Path */}
                        <div className="absolute inset-0 pointer-events-none p-6">
                          <svg 
                            width="100%" 
                            height="100%" 
                            viewBox="0 0 600 180" 
                            preserveAspectRatio="none"
                            id="estimated-route-polyline"
                            data-testid="estimated-route-polyline"
                          >
                            {/* Main Background Glow Path */}
                            <path
                              d="M 50 140 Q 180 30, 320 90 T 550 40"
                              fill="none"
                              stroke="#0055ff"
                              strokeWidth="4"
                              strokeOpacity="0.25"
                            />
                            {/* Active Animated Dashed Polyline Route */}
                            <path
                              d="M 50 140 Q 180 30, 320 90 T 550 40"
                              fill="none"
                              stroke="#0055ff"
                              strokeWidth="2.5"
                              strokeDasharray="6 6"
                              className="animate-[dash_20s_linear_infinite]"
                            />
                            {/* Covered Route Segment Glow */}
                            <path
                              d="M 50 140 Q 180 30, 320 90"
                              fill="none"
                              stroke="#10b981"
                              strokeWidth="3"
                              strokeOpacity="0.8"
                            />
                          </svg>
                        </div>

                        {/* Waypoint Nodes Overlay */}
                        <div className="relative z-10 grid grid-cols-2 sm:grid-cols-4 gap-2 h-full items-center">
                          {/* Waypoint 1: Central Warehouse */}
                          <div 
                            className="flex flex-col items-start gap-1 p-2 bg-zinc-900/90 border border-zinc-800 backdrop-blur-sm"
                            id="route-waypoint-warehouse"
                            data-testid="route-waypoint-warehouse"
                          >
                            <div className="flex items-center gap-1.5">
                              <span className="w-3 h-3 rounded-full bg-emerald-500 border border-white flex items-center justify-center text-[7px] font-bold text-black">
                                1
                              </span>
                              <span className="text-[8px] font-mono font-bold uppercase text-emerald-400">Warehouse</span>
                            </div>
                            <span className="text-[9px] font-mono font-bold text-white truncate w-full">Gazipur Hub</span>
                            <span className="text-[7.5px] font-mono text-zinc-400">Dispatched 06:15</span>
                          </div>

                          {/* Waypoint 2: Regional Sorting Terminal */}
                          <div className="flex flex-col items-start gap-1 p-2 bg-zinc-900/90 border border-zinc-800 backdrop-blur-sm">
                            <div className="flex items-center gap-1.5">
                              <span className="w-3 h-3 rounded-full bg-[#0055ff] border border-white flex items-center justify-center text-[7px] font-bold text-white">
                                2
                              </span>
                              <span className="text-[8px] font-mono font-bold uppercase text-[#0055ff]">Sort Center</span>
                            </div>
                            <span className="text-[9px] font-mono font-bold text-white truncate w-full">Tejgaon Depot</span>
                            <span className="text-[7.5px] font-mono text-zinc-400">Scanned 09:30</span>
                          </div>

                          {/* Waypoint 3: Active Courier Unit */}
                          <div 
                            className="flex flex-col items-start gap-1 p-2 bg-[#0055ff]/20 border-2 border-[#0055ff] backdrop-blur-sm shadow-[0_0_15px_rgba(0,85,255,0.4)] animate-pulse"
                            id="route-waypoint-courier"
                            data-testid="route-waypoint-courier"
                          >
                            <div className="flex items-center gap-1.5">
                              <Truck size={10} className="text-[#0055ff]" />
                              <span className="text-[8px] font-mono font-black uppercase text-white">En Route</span>
                            </div>
                            <span className="text-[9px] font-mono font-bold text-white truncate w-full">STX Runner 04</span>
                            <span className="text-[7.5px] font-mono text-emerald-400 font-bold">Speed: 42 km/h</span>
                          </div>

                          {/* Waypoint 4: Customer Destination */}
                          <div 
                            className="flex flex-col items-start gap-1 p-2 bg-zinc-900/90 border border-zinc-800 backdrop-blur-sm"
                            id="route-waypoint-customer"
                            data-testid="route-waypoint-customer"
                          >
                            <div className="flex items-center gap-1.5">
                              <MapPin size={10} className="text-amber-400" />
                              <span className="text-[8px] font-mono font-bold uppercase text-amber-400">Destination</span>
                            </div>
                            <span className="text-[9px] font-mono font-bold text-white truncate w-full">{customerName || 'VIP Recipient'}</span>
                            <span className="text-[7.5px] font-mono text-zinc-400 truncate w-full">
                              {activeMapScanLog?.city || 'Dhaka, BD'}
                            </span>
                          </div>
                        </div>

                        {/* Mini Map Footer Status Telemetry */}
                        <div className="relative z-10 flex flex-wrap items-center justify-between gap-1 text-[8px] font-mono text-zinc-400 bg-black/80 px-2.5 py-1 border border-zinc-800/80">
                          <div className="flex items-center gap-2">
                            <span className="text-emerald-400 font-bold">● GPS Telemetry Online</span>
                            <span className="text-zinc-600">|</span>
                            <span>Waypoints Verified: <strong className="text-white">3/4</strong></span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span>Est Total Route: <strong className="text-white">24.8 km</strong></span>
                            <span className="text-zinc-600">|</span>
                            <span className="text-[#0055ff] font-bold">ETA: ~{shippingTransitProgress.remainingTime}</span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Scrollable Historical Log Timeline List */}
                  <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
                    {filteredHistoryLogs.length === 0 ? (
                      <div className="text-center py-12 text-zinc-500 font-mono text-xs uppercase tracking-widest space-y-3">
                        <p>
                          No scan checkpoints found
                          {historySearchQuery ? ` matching "${historySearchQuery}"` : ''}
                          {activityTypeFilter !== 'ALL' ? ` with activity "${activityTypeFilter}"` : ''}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setHistorySearchQuery('');
                            setActivityTypeFilter('ALL');
                          }}
                          className="px-3.5 py-1.5 bg-zinc-900 border border-zinc-700 text-zinc-300 hover:text-white text-[9px] hover:border-[#0055ff] cursor-pointer uppercase transition-colors"
                        >
                          Reset All Filters
                        </button>
                      </div>
                    ) : (
                      <div className="relative pl-6 sm:pl-8 border-l-2 border-zinc-800 space-y-6">
                        {filteredHistoryLogs.map((log) => {
                          return (
                            <div key={log.id} className="relative group">
                              {/* Timeline dot */}
                              <div 
                                className={`absolute -left-[31px] sm:-left-[39px] top-1 w-4 h-4 rounded-full border-2 flex items-center justify-center transition-all ${
                                  log.statusLevel === 'completed'
                                    ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400'
                                    : log.statusLevel === 'active'
                                      ? 'bg-[#0055ff]/20 border-[#0055ff] text-[#0055ff] ring-4 ring-[#0055ff]/20 animate-pulse'
                                      : 'bg-zinc-900 border-zinc-700 text-zinc-500'
                                }`}
                              >
                                {log.statusLevel === 'completed' ? (
                                  <Check size={9} strokeWidth={3} />
                                ) : (
                                  <span className="w-1.5 h-1.5 rounded-full bg-current" />
                                )}
                              </div>

                              {/* Card Content */}
                              <div className={`p-4 border transition-all ${
                                log.statusLevel === 'active'
                                  ? 'bg-zinc-900/90 border-[#0055ff]/60 shadow-[0_4px_20px_rgba(0,85,255,0.15)]'
                                  : 'bg-zinc-900/40 border-zinc-800/80 hover:border-zinc-700'
                              }`}>
                                {/* Checkpoint Header: ID + Activity Type + Timestamp */}
                                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-zinc-800/80 text-[9px] font-mono">
                                  <div className="flex items-center gap-2">
                                    <span className="font-bold text-[#0055ff] tracking-wider">[{log.id}]</span>
                                    <span className="text-[8px] px-1.5 py-0.2 bg-zinc-800 text-zinc-300 font-mono uppercase tracking-wider">
                                      {log.checkpointTag}
                                    </span>
                                    {(log as any).activityType && (
                                      <span className={`text-[7.5px] px-1.5 py-0.2 font-mono uppercase font-bold tracking-wider border ${
                                        (log as any).activityType === 'Arrived'
                                          ? 'bg-cyan-500/10 text-cyan-400 border-cyan-500/30'
                                          : (log as any).activityType === 'Departed'
                                            ? 'bg-purple-500/10 text-purple-400 border-purple-500/30'
                                            : (log as any).activityType === 'Out for Delivery'
                                              ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                                              : (log as any).activityType === 'Delivered'
                                                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                                                : 'bg-zinc-800 text-zinc-300 border-zinc-700'
                                      }`}>
                                        {(log as any).activityType}
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-2.5 text-zinc-300">
                                    <select
                                      id={`carrier-scan-audit-toggle-${log.id}`}
                                      data-testid="carrier-scan-audit-toggle"
                                      value={scanAuditStates[log.id] || 'UNVERIFIED'}
                                      onChange={(e) => {
                                        const val = e.target.value as 'UNVERIFIED' | 'VERIFIED' | 'FLAGGED';
                                        setScanAuditStates(prev => ({ ...prev, [log.id]: val }));
                                        if (val === 'VERIFIED') toast.success(`Scan ${log.id} marked as VERIFIED`);
                                        else if (val === 'FLAGGED') toast.warning(`Scan ${log.id} FLAGGED for audit review`);
                                        else toast.info(`Scan ${log.id} audit reset to UNVERIFIED`);
                                      }}
                                      className={`text-[8px] font-mono font-bold uppercase px-2 py-0.5 border cursor-pointer focus:outline-none transition-colors ${
                                        scanAuditStates[log.id] === 'VERIFIED'
                                          ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-400 font-black'
                                          : scanAuditStates[log.id] === 'FLAGGED'
                                            ? 'bg-rose-500/20 border-rose-500/50 text-rose-400 font-black'
                                            : 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:border-zinc-500'
                                      }`}
                                      title="Quickly mark carrier scan checkpoint as Verified or Flagged for audit"
                                    >
                                      <option value="UNVERIFIED">⏳ Pending Audit</option>
                                      <option value="VERIFIED">✅ Verified</option>
                                      <option value="FLAGGED">🚩 Flagged</option>
                                    </select>
                                    <button
                                      type="button"
                                      onClick={() => setSelectedScanId(log.id)}
                                      className={`text-[8px] px-2 py-0.5 border font-mono uppercase font-bold transition-all flex items-center gap-1 ${
                                        activeMapScanLog?.id === log.id
                                          ? 'border-[#0055ff] bg-[#0055ff]/20 text-[#0055ff]'
                                          : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white hover:border-zinc-700'
                                      }`}
                                      title="Display this location on the visual map snippet above"
                                    >
                                      <MapPin size={9} /> {activeMapScanLog?.id === log.id ? 'Active on Map' : 'Map Pin'}
                                    </button>
                                    <div className="flex items-center gap-1.5 text-zinc-300">
                                      <Clock size={10} className="text-zinc-400" />
                                      <span className="font-bold">{log.timestamp}</span>
                                    </div>
                                  </div>
                                </div>

                                {/* Activity Status */}
                                <div className="text-xs sm:text-sm font-black uppercase tracking-wide text-white mb-2 flex items-center gap-2">
                                  <span>{log.activityStatus}</span>
                                  {log.statusLevel === 'active' && (
                                    <span className="text-[8px] px-1.5 py-0.5 bg-[#0055ff] text-white font-bold tracking-wider uppercase animate-pulse">
                                      CURRENT STATUS
                                    </span>
                                  )}
                                </div>

                                {/* City and Hub Grid */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10px] font-mono text-zinc-300 bg-black/40 p-2.5 border border-zinc-800/60">
                                  <div className="flex items-start gap-1.5">
                                    <MapPin size={11} className="text-[#0055ff] shrink-0 mt-0.5" />
                                    <div>
                                      <span className="text-[8px] text-zinc-500 uppercase block">Scan City:</span>
                                      <span className="font-bold text-zinc-100">{log.city}</span>
                                    </div>
                                  </div>
                                  <div className="flex items-start gap-1.5">
                                    <Truck size={11} className="text-emerald-400 shrink-0 mt-0.5" />
                                    <div>
                                      <span className="text-[8px] text-zinc-500 uppercase block">Courier Hub / Terminal:</span>
                                      <span className="text-zinc-200">{log.hub} ({log.terminal})</span>
                                    </div>
                                  </div>
                                </div>

                                {/* Telemetry Notes */}
                                {log.notes && (
                                  <p className="text-[9px] text-zinc-400 font-mono mt-2 pt-1.5 border-t border-zinc-800/40">
                                    ↳ <span className="text-zinc-500 uppercase text-[8px]">Telemetry Note:</span> {log.notes}
                                  </p>
                                )}

                                {/* Photo Thumbnail Preview for Visual Verification */}
                                {log.photoThumbnail && (
                                  <div className="mt-3 p-2.5 bg-black/60 border border-zinc-800/90 rounded flex flex-col sm:flex-row sm:items-center justify-between gap-3 group/photosect">
                                    <div className="flex items-center gap-3 min-w-0">
                                      {/* Interactive Thumbnail Preview */}
                                      <button
                                        type="button"
                                        onClick={() => setPreviewPhoto({
                                          url: log.photoUrl,
                                          thumbnail: log.photoThumbnail,
                                          caption: log.photoCaption,
                                          checkpointId: log.id,
                                          checkpointTag: log.checkpointTag,
                                          city: log.city,
                                          timestamp: log.timestamp,
                                          scannerId: log.photoMetadata?.scannerId || 'STX-OPTICAL-CAM',
                                          resolution: log.photoMetadata?.resolution || 'HD Optical',
                                          hash: log.photoMetadata?.hash || 'SHA256: verified'
                                        })}
                                        className="relative group/thumb w-14 h-14 sm:w-16 sm:h-16 shrink-0 rounded overflow-hidden border border-zinc-700 hover:border-[#0055ff] transition-all bg-zinc-950 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#0055ff]"
                                        title="Click to inspect visual verification photo"
                                        aria-label={`Enlarge photo verification for checkpoint ${log.id}`}
                                      >
                                        <img
                                          src={log.photoThumbnail}
                                          alt={log.photoCaption}
                                          className="w-full h-full object-cover group-hover/thumb:scale-110 transition-transform duration-300"
                                          loading="lazy"
                                        />
                                        {/* Hover overlay with zoom icon */}
                                        <div className="absolute inset-0 bg-black/60 opacity-0 group-hover/thumb:opacity-100 transition-opacity flex items-center justify-center text-white">
                                          <Maximize2 size={15} className="text-[#0055ff] drop-shadow-[0_0_8px_rgba(0,85,255,0.8)]" />
                                        </div>
                                        {/* Small corner camera icon */}
                                        <div className="absolute bottom-1 right-1 bg-black/85 px-1 py-0.5 rounded text-[7px] font-mono text-zinc-300 flex items-center gap-0.5 border border-zinc-700/60 pointer-events-none">
                                          <Camera size={7} className="text-emerald-400" />
                                        </div>
                                      </button>

                                      {/* Verification Details */}
                                      <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-1.5 mb-1">
                                          <span className="text-[7.5px] px-1.5 py-0.2 bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 font-mono font-bold uppercase tracking-wider flex items-center gap-1">
                                            <Check size={8} strokeWidth={3} /> Photo Verified
                                          </span>
                                          <span className="text-[7.5px] font-mono text-zinc-400 bg-zinc-900 px-1.5 py-0.2 border border-zinc-800">
                                            {log.photoMetadata?.resolution}
                                          </span>
                                        </div>
                                        <p className="text-[10px] font-mono text-zinc-200 font-semibold truncate" title={log.photoCaption}>
                                          {log.photoCaption}
                                        </p>
                                        <div className="text-[8px] font-mono text-zinc-500 truncate flex items-center gap-2 mt-0.5">
                                          <span>Sensor: <strong className="text-zinc-300 font-normal">{log.photoMetadata?.scannerId}</strong></span>
                                          <span className="text-zinc-700">•</span>
                                          <span className="text-zinc-400">{log.photoMetadata?.timestamp}</span>
                                        </div>
                                      </div>
                                    </div>

                                    {/* Quick Inspect Action */}
                                    <button
                                      type="button"
                                      onClick={() => setPreviewPhoto({
                                        url: log.photoUrl,
                                        thumbnail: log.photoThumbnail,
                                        caption: log.photoCaption,
                                        checkpointId: log.id,
                                        checkpointTag: log.checkpointTag,
                                        city: log.city,
                                        timestamp: log.timestamp,
                                        scannerId: log.photoMetadata?.scannerId || 'STX-OPTICAL-CAM',
                                        resolution: log.photoMetadata?.resolution || 'HD Optical',
                                        hash: log.photoMetadata?.hash || 'SHA256: verified'
                                      })}
                                      className="self-start sm:self-auto shrink-0 px-2.5 py-1.5 bg-zinc-900 hover:bg-[#0055ff]/20 text-zinc-300 hover:text-white border border-zinc-700 hover:border-[#0055ff] text-[8px] font-mono uppercase font-bold tracking-wider transition-colors flex items-center gap-1.5 cursor-pointer"
                                      title="Enlarge and inspect verification photo"
                                    >
                                      <Eye size={11} className="text-[#0055ff]" />
                                      <span>View Photo</span>
                                    </button>
                                  </div>
                                )}

                                {/* Internal Staff Notes Section */}
                                <div className="mt-3 pt-3 border-t border-zinc-800 space-y-2">
                                  <div className="flex items-center justify-between text-[8px] font-mono uppercase">
                                    <span className="text-amber-400 font-bold flex items-center gap-1">
                                      <MessageSquare size={10} className="text-amber-400" />
                                      Internal Staff Notes ({internalNotes[log.id]?.length || 0})
                                    </span>
                                    {activeNoteScanId !== log.id && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setActiveNoteScanId(log.id);
                                          setNewNoteInput('');
                                          setAutoNotifyCustomer(false);
                                        }}
                                        className="text-[8px] font-mono text-[#0055ff] hover:underline flex items-center gap-1 font-bold uppercase cursor-pointer"
                                        title="Add internal note visible to support team"
                                        id={`add-note-btn-${log.id}`}
                                      >
                                        <Plus size={10} /> Add Internal Note
                                      </button>
                                    )}
                                  </div>

                                  {/* Render existing notes */}
                                  {internalNotes[log.id] && internalNotes[log.id].length > 0 && (
                                    <div className="space-y-1.5 mt-2">
                                      {internalNotes[log.id].map((note) => (
                                        <div key={note.id} className="bg-amber-500/5 border border-amber-500/20 p-2 text-[9px] font-mono text-zinc-200">
                                          <div className="flex items-center justify-between text-[7.5px] text-amber-400/80 mb-1 font-bold">
                                            <div className="flex items-center gap-1.5">
                                              <span>🔒 {note.author}</span>
                                              {note.notifiedCustomer && (
                                                <span className="text-[7px] font-mono px-1.5 py-0.2 bg-[#0055ff]/15 border border-[#0055ff]/40 text-[#0055ff] flex items-center gap-1 font-bold uppercase">
                                                  <Send size={7} /> Customer Notified via Chat
                                                </span>
                                              )}
                                            </div>
                                            <span>{note.timestamp}</span>
                                          </div>
                                          <p className="normal-case leading-relaxed text-zinc-300">{note.text}</p>
                                        </div>
                                      ))}
                                    </div>
                                  )}

                                  {/* Add Note Form */}
                                  {activeNoteScanId === log.id && (
                                    <div className="mt-2.5 p-3 bg-zinc-950 border border-[#0055ff]/40 space-y-2.5">
                                      <div className="text-[8px] font-mono uppercase text-[#0055ff] font-bold">
                                        New Internal Note for [{log.id}] - Visible Only to Staff
                                      </div>
                                      <textarea
                                        value={newNoteInput}
                                        onChange={(e) => setNewNoteInput(e.target.value)}
                                        placeholder="Type internal follow-up, courier exception, or customer instruction..."
                                        rows={2}
                                        className="w-full px-2.5 py-2 bg-zinc-900 border border-zinc-800 text-white placeholder-zinc-500 text-[10px] font-mono focus:outline-none focus:border-[#0055ff] resize-none"
                                        autoFocus
                                      />

                                      {/* Auto-Notify Customer Toggle */}
                                      <div className="flex items-center justify-between p-2.5 bg-zinc-900/90 border border-zinc-800 rounded">
                                        <label
                                          htmlFor={`auto-notify-toggle-${log.id}`}
                                          className="flex items-center gap-2.5 cursor-pointer select-none"
                                        >
                                          <input
                                            type="checkbox"
                                            id={`auto-notify-toggle-${log.id}`}
                                            data-testid="auto-notify-customer-toggle"
                                            checked={autoNotifyCustomer}
                                            onChange={(e) => setAutoNotifyCustomer(e.target.checked)}
                                            className="w-4 h-4 rounded border-zinc-700 bg-zinc-800 text-[#0055ff] accent-[#0055ff] cursor-pointer"
                                          />
                                          <div className="flex flex-col">
                                            <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-zinc-200 flex items-center gap-1.5">
                                              <Send size={10} className={autoNotifyCustomer ? "text-[#0055ff]" : "text-zinc-500"} />
                                              Auto-Notify Customer
                                            </span>
                                            <span className="text-[7.5px] font-mono text-zinc-400">
                                              {autoNotifyCustomer
                                                ? "Automatically send note content as a status update message to customer via chat service"
                                                : "Internal staff record only (customer will not receive a chat update)"}
                                            </span>
                                          </div>
                                        </label>
                                        {autoNotifyCustomer && (
                                          <span className="text-[7px] font-mono font-bold uppercase px-1.5 py-0.5 bg-[#0055ff]/20 text-[#0055ff] border border-[#0055ff]/40 flex items-center gap-1">
                                            <span className="w-1.5 h-1.5 rounded-full bg-[#0055ff] animate-ping" />
                                            Chat Sync Armed
                                          </span>
                                        )}
                                      </div>

                                      <div className="flex items-center justify-end gap-2">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setActiveNoteScanId(null);
                                            setAutoNotifyCustomer(false);
                                          }}
                                          className="px-2.5 py-1 bg-zinc-900 hover:bg-zinc-800 text-zinc-400 text-[8px] font-mono uppercase border border-zinc-800 cursor-pointer"
                                        >
                                          Cancel
                                        </button>
                                        <button
                                          type="button"
                                          disabled={!newNoteInput.trim() || isSendingChatUpdate}
                                          onClick={() => handleAddInternalNote(log.id)}
                                          className="px-3.5 py-1.5 bg-[#0055ff] hover:bg-blue-600 text-white text-[8px] font-mono font-bold uppercase tracking-wider disabled:opacity-50 flex items-center gap-1.5 cursor-pointer shadow-[0_0_12px_rgba(0,85,255,0.3)]"
                                        >
                                          {isSendingChatUpdate ? (
                                            <>
                                              <span className="w-2.5 h-2.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                              <span>Sending to Chat...</span>
                                            </>
                                          ) : autoNotifyCustomer ? (
                                            <>
                                              <Send size={9} />
                                              <span>Save & Auto-Notify Customer</span>
                                            </>
                                          ) : (
                                            <span>Save Internal Note</span>
                                          )}
                                        </button>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                /* STAFF STATUS CHANGE HISTORY TAB VIEW */
                <div className="flex-1 overflow-y-auto flex flex-col bg-zinc-950" id="staff-status-history-container" data-testid="staff-status-history-container">
                  {/* Status History Search & Filter Toolbar */}
                  <div className="px-5 py-3 border-b border-zinc-800/80 bg-black/60 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
                      {/* Search Bar */}
                      <div className="relative flex-1">
                        <Search size={12} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
                        <input
                          type="text"
                          value={statusHistorySearchQuery}
                          onChange={(e) => setStatusHistorySearchQuery(e.target.value)}
                          placeholder="Search staff, status transition or notes..."
                          className="w-full pl-8 pr-3 py-1.5 bg-zinc-900 border border-zinc-800 text-white placeholder-zinc-500 text-[10px] font-mono focus:outline-none focus:border-[#0055ff]"
                          id="status-history-search"
                          data-testid="status-history-search"
                        />
                        {statusHistorySearchQuery && (
                          <button
                            type="button"
                            onClick={() => setStatusHistorySearchQuery('')}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[9px] text-zinc-500 hover:text-white"
                          >
                            Clear
                          </button>
                        )}
                      </div>

                      {/* Staff Username Filter */}
                      <div className="relative shrink-0 flex items-center gap-1.5">
                        <label htmlFor="staff-user-filter" className="text-[8.5px] font-mono uppercase text-zinc-400 flex items-center gap-1 font-bold whitespace-nowrap">
                          <Filter size={11} className="text-[#0055ff]" />
                          Staff:
                        </label>
                        <select
                          id="staff-user-filter"
                          data-testid="staff-user-filter"
                          value={statusHistoryStaffFilter}
                          onChange={(e) => setStatusHistoryStaffFilter(e.target.value)}
                          className="bg-zinc-900 border border-zinc-800 text-white text-[9.5px] font-mono px-2.5 py-1.5 focus:outline-none focus:border-[#0055ff] cursor-pointer"
                        >
                          <option value="ALL">All Staff Usernames ({uniqueStaffList.length})</option>
                          {uniqueStaffList.map(st => (
                            <option key={st} value={st}>{st}</option>
                          ))}
                        </select>
                      </div>

                      {/* Status Filter */}
                      <div className="relative shrink-0 flex items-center gap-1.5">
                        <label htmlFor="status-history-filter" className="text-[8.5px] font-mono uppercase text-zinc-400 flex items-center gap-1 font-bold whitespace-nowrap">
                          Status:
                        </label>
                        <select
                          id="status-history-filter"
                          data-testid="status-history-filter"
                          value={statusHistoryStatusFilter}
                          onChange={(e) => setStatusHistoryStatusFilter(e.target.value)}
                          className="bg-zinc-900 border border-zinc-800 text-white text-[9.5px] font-mono px-2.5 py-1.5 focus:outline-none focus:border-[#0055ff] cursor-pointer"
                        >
                          <option value="ALL">All Statuses</option>
                          <option value="PENDING">PENDING</option>
                          <option value="PROCESSING">PROCESSING</option>
                          <option value="SHIPPED">SHIPPED</option>
                          <option value="DELIVERED">DELIVERED</option>
                          <option value="CANCELLED">CANCELLED</option>
                        </select>
                      </div>

                      {/* Audit State Toggle Filter */}
                      <div className="relative shrink-0 flex items-center gap-1.5">
                        <label htmlFor="status-history-audit-filter" className="text-[8.5px] font-mono uppercase text-zinc-400 flex items-center gap-1 font-bold whitespace-nowrap">
                          <ShieldCheck size={11} className="text-emerald-400" />
                          Audit:
                        </label>
                        <select
                          id="status-history-audit-filter"
                          data-testid="status-history-audit-filter"
                          value={statusHistoryAuditFilter}
                          onChange={(e) => setStatusHistoryAuditFilter(e.target.value as any)}
                          className={`text-[9.5px] font-mono font-bold px-2.5 py-1.5 border focus:outline-none cursor-pointer transition-colors ${
                            statusHistoryAuditFilter === 'FLAGGED'
                              ? 'bg-rose-500/20 border-rose-500 text-rose-400 font-black'
                              : statusHistoryAuditFilter === 'VERIFIED'
                                ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400 font-black'
                                : 'bg-zinc-900 border-zinc-800 text-white'
                          }`}
                        >
                          <option value="ALL">All Audit States</option>
                          <option value="FLAGGED">🚩 Flagged Only</option>
                          <option value="VERIFIED">✅ Verified Only</option>
                          <option value="UNVERIFIED">⏳ Pending Audit</option>
                        </select>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 text-[9px] font-mono text-zinc-400 shrink-0">
                      <label className="flex items-center gap-1.5 cursor-pointer font-bold text-zinc-300 hover:text-white select-none">
                        <input
                          type="checkbox"
                          id="carrier-status-select-all"
                          data-testid="bulk-select-all-checkbox"
                          checked={filteredStatusHistory.length > 0 && filteredStatusHistory.every(h => selectedStatusIds.includes(h.id))}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedStatusIds(filteredStatusHistory.map(h => h.id));
                            } else {
                              setSelectedStatusIds([]);
                            }
                          }}
                          className="w-3.5 h-3.5 rounded border-zinc-700 bg-zinc-900 text-[#0055ff] accent-[#0055ff] cursor-pointer"
                        />
                        <span>Select All ({filteredStatusHistory.length})</span>
                      </label>
                      <span className="text-zinc-600">|</span>
                      <span>Showing <strong className="text-white">{filteredStatusHistory.length}</strong> of {computedStatusHistory.length} status logs</span>
                    </div>
                  </div>

                  {/* Sticky Bulk Action Bar for Carrier Status Entries */}
                  {selectedStatusIds.length > 0 && (
                    <div 
                      id="carrier-status-bulk-action-bar"
                      data-testid="carrier-status-bulk-action-bar"
                      className="mx-5 my-2 p-3 bg-zinc-900 border-2 border-[#0055ff] shadow-[0_0_20px_rgba(0,85,255,0.4)] flex flex-wrap items-center justify-between gap-3 text-white font-mono sticky top-0 z-20 animate-in fade-in duration-200"
                    >
                      <div className="flex items-center gap-2">
                        <CheckSquare size={15} className="text-[#0055ff]" />
                        <span className="text-xs font-black uppercase tracking-wide text-white">
                          {selectedStatusIds.length} {selectedStatusIds.length === 1 ? 'status update' : 'status updates'} selected
                        </span>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          id="bulk-mark-verified-btn"
                          data-testid="bulk-mark-verified-btn"
                          onClick={() => handleBulkUpdateAuditState('VERIFIED')}
                          className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-black text-[9px] font-mono font-black uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1.5 shadow-[0_0_12px_rgba(16,185,129,0.4)]"
                        >
                          <ShieldCheck size={12} />
                          <span>Mark Selected as Verified ({selectedStatusIds.length})</span>
                        </button>

                        <button
                          type="button"
                          id="bulk-mark-flagged-btn"
                          data-testid="bulk-mark-flagged-btn"
                          onClick={() => handleBulkUpdateAuditState('FLAGGED')}
                          className="px-3 py-1.5 bg-rose-500 hover:bg-rose-600 text-white text-[9px] font-mono font-black uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1.5 shadow-[0_0_15px_rgba(244,63,94,0.5)] animate-pulse"
                        >
                          <AlertTriangle size={12} />
                          <span>Mark Selected as Flagged ({selectedStatusIds.length})</span>
                        </button>

                        <button
                          type="button"
                          id="bulk-mark-pending-btn"
                          data-testid="bulk-mark-pending-btn"
                          onClick={() => handleBulkUpdateAuditState('UNVERIFIED')}
                          className="px-2.5 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-[9px] font-mono font-bold uppercase transition-all cursor-pointer"
                        >
                          Reset to Pending
                        </button>

                        <button
                          type="button"
                          onClick={() => setSelectedStatusIds([])}
                          className="text-[9px] font-mono uppercase text-zinc-400 hover:text-white underline ml-1 cursor-pointer"
                        >
                          Clear Selection
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Chronological List of Status Changes */}
                  <div className="p-5 sm:p-6 space-y-4 flex-1 overflow-y-auto">
                    {filteredStatusHistory.length === 0 ? (
                      <div className="text-center py-12 text-zinc-500 font-mono text-xs uppercase tracking-widest space-y-3">
                        <p>No status history logs match the selected filters</p>
                        <button
                          type="button"
                          onClick={() => {
                            setStatusHistorySearchQuery('');
                            setStatusHistoryStaffFilter('ALL');
                            setStatusHistoryStatusFilter('ALL');
                          }}
                          className="px-3.5 py-1.5 bg-zinc-900 border border-zinc-700 text-zinc-300 hover:text-white text-[9px] hover:border-[#0055ff] cursor-pointer uppercase transition-colors"
                        >
                          Reset Filters
                        </button>
                      </div>
                    ) : (
                      <div className="relative pl-6 sm:pl-8 border-l-2 border-zinc-800 space-y-6" id="status-history-chronological-list" data-testid="status-history-chronological-list">
                        {filteredStatusHistory.map((hist, index) => {
                          const isLatest = index === 0;
                          const getStatusBadgeStyle = (st: string) => {
                            const u = st.toUpperCase();
                            if (u === 'DELIVERED') return 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400';
                            if (u === 'SHIPPED') return 'bg-[#0055ff]/15 border-[#0055ff]/40 text-[#0055ff]';
                            if (u === 'PROCESSING') return 'bg-orange-500/15 border-orange-500/40 text-orange-400';
                            if (u === 'CANCELLED') return 'bg-rose-500/15 border-rose-500/40 text-rose-400';
                            return 'bg-blue-500/15 border-blue-500/40 text-blue-400';
                          };

                          const renderStatusIcon = (st?: string, iconSize: number = 12, overrideClass?: string) => {
                            const u = (st || '').toUpperCase();
                            if (u === 'DELIVERED') {
                              return <CheckCircle2 size={iconSize} className={overrideClass || 'text-emerald-400'} />;
                            }
                            if (u === 'SHIPPED' || u === 'IN_TRANSIT' || u.includes('TRANSIT')) {
                              return <Truck size={iconSize} className={overrideClass || 'text-[#0055ff]'} />;
                            }
                            if (u === 'PROCESSING') {
                              return <PackageCheck size={iconSize} className={overrideClass || 'text-orange-400'} />;
                            }
                            if (u === 'CANCELLED') {
                              return <XCircle size={iconSize} className={overrideClass || 'text-rose-400'} />;
                            }
                            return <Clock size={iconSize} className={overrideClass || 'text-blue-400'} />;
                          };

                          const getNodeBorderColor = (st: string) => {
                            const u = st.toUpperCase();
                            if (u === 'DELIVERED') return 'bg-zinc-900 border-emerald-500/80 text-emerald-400 ring-2 ring-emerald-500/20';
                            if (u === 'SHIPPED') return 'bg-zinc-900 border-[#0055ff]/80 text-[#0055ff] ring-2 ring-[#0055ff]/20';
                            if (u === 'PROCESSING') return 'bg-zinc-900 border-orange-500/80 text-orange-400 ring-2 ring-orange-500/20';
                            if (u === 'CANCELLED') return 'bg-rose-900 border-rose-500/80 text-rose-400 ring-2 ring-rose-500/20';
                            return 'bg-zinc-900 border-blue-500/80 text-blue-400 ring-2 ring-blue-500/20';
                          };

                          return (
                            <div key={hist.id} className="relative group">
                              {/* Timeline Dot with Distinct Status Icon */}
                              <div className={`absolute -left-[33px] sm:-left-[41px] top-1.5 w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all ${
                                isLatest
                                  ? 'bg-[#0055ff] border-[#0055ff] text-white ring-4 ring-[#0055ff]/30 animate-pulse'
                                  : getNodeBorderColor(hist.status)
                              }`}>
                                {renderStatusIcon(hist.status, 10, isLatest ? 'text-white' : undefined)}
                              </div>

                              {/* Status Change Card */}
                              <div className={`p-4 border transition-all ${
                                hist.auditState === 'FLAGGED'
                                  ? 'bg-rose-950/40 border-2 border-rose-500/90 shadow-[0_0_20px_rgba(244,63,94,0.3)]'
                                  : isLatest
                                    ? 'bg-zinc-900/90 border-[#0055ff]/60 shadow-[0_4px_20px_rgba(0,85,255,0.15)]'
                                    : 'bg-zinc-900/40 border-zinc-800/80 hover:border-zinc-700'
                              }`}>
                                {/* Header: Timestamp + Staff Username + Add Note Trigger + Bulk Action Checkbox */}
                                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2.5 border-b border-zinc-800 text-[9px] font-mono">
                                  <div className="flex items-center gap-2">
                                    <input
                                      type="checkbox"
                                      id={`carrier-status-checkbox-${hist.id}`}
                                      data-testid="carrier-status-checkbox"
                                      checked={selectedStatusIds.includes(hist.id)}
                                      onChange={(e) => {
                                        if (e.target.checked) {
                                          setSelectedStatusIds(prev => [...prev, hist.id]);
                                        } else {
                                          setSelectedStatusIds(prev => prev.filter(id => id !== hist.id));
                                        }
                                      }}
                                      className="w-4 h-4 rounded border-zinc-700 bg-zinc-900 text-[#0055ff] accent-[#0055ff] cursor-pointer"
                                      title="Select entry for bulk audit update"
                                    />
                                    <span className="px-2.5 py-1 bg-zinc-900 border border-zinc-700 text-white font-bold tracking-wide flex items-center gap-1.5 text-[9.5px]">
                                      <span className="w-2 h-2 rounded-full bg-[#0055ff]" />
                                      {hist.updatedBy}
                                    </span>
                                    {hist.auditState === 'FLAGGED' && (
                                      <span className="px-2 py-0.5 bg-rose-500 text-white text-[8px] font-black uppercase tracking-wider flex items-center gap-1 shadow-[0_0_10px_rgba(244,63,94,0.6)] animate-pulse">
                                        <span>🚨 ACTION REQUIRED</span>
                                      </span>
                                    )}
                                    {isLatest && hist.auditState !== 'FLAGGED' && (
                                      <span className="px-1.5 py-0.2 bg-[#0055ff] text-white text-[7.5px] font-black uppercase tracking-wider">
                                        CURRENT ORDER STATUS
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <div className="flex items-center gap-1.5 text-zinc-300 font-bold">
                                      <Clock size={10} className="text-zinc-500" />
                                      <span>{hist.timestamp}</span>
                                    </div>

                                    {/* Staff Quick Audit Dropdown Toggle */}
                                    <div className="flex items-center gap-1">
                                      <select
                                        id={`status-audit-toggle-${hist.id}`}
                                        data-testid="status-audit-toggle"
                                        value={hist.auditState || 'UNVERIFIED'}
                                        onChange={(e) => handleUpdateAuditState(hist.id, e.target.value as any)}
                                        className={`text-[8px] font-mono font-bold uppercase px-2 py-0.5 border cursor-pointer focus:outline-none transition-colors ${
                                          hist.auditState === 'VERIFIED'
                                            ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-400 font-black'
                                            : hist.auditState === 'FLAGGED'
                                              ? 'bg-rose-500/20 border-rose-500/50 text-rose-400 font-black'
                                              : 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:border-zinc-500'
                                        }`}
                                        title="Mark status entry as Verified or Flagged for audit purposes"
                                      >
                                        <option value="UNVERIFIED">⏳ Pending Audit</option>
                                        <option value="VERIFIED">✅ Verified</option>
                                        <option value="FLAGGED">🚩 Flagged</option>
                                      </select>
                                    </div>

                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (activeStatusNoteId === hist.id) {
                                          setActiveStatusNoteId(null);
                                          setStatusNoteText('');
                                        } else {
                                          setActiveStatusNoteId(hist.id);
                                          setStatusNoteText('');
                                        }
                                      }}
                                      className="px-2 py-0.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 hover:border-[#0055ff] text-zinc-300 hover:text-white text-[8px] font-mono uppercase font-bold transition-colors cursor-pointer flex items-center gap-1"
                                      title="Click to add a brief non-editable note explaining this status update"
                                    >
                                      <MessageSquare size={9} className="text-[#0055ff]" />
                                      <span>+ Add Rationale</span>
                                    </button>
                                  </div>
                                </div>

                                {/* Status Transition Row with Color-Coded Icons & Audit Badge */}
                                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                                  <div className="flex flex-wrap items-center gap-2">
                                    {hist.previousStatus && (
                                      <>
                                        <span className="text-[10px] font-mono text-zinc-400 font-bold uppercase px-2 py-0.5 border border-zinc-800 bg-zinc-950/60 flex items-center gap-1.5">
                                          {renderStatusIcon(hist.previousStatus, 11, 'text-zinc-400')}
                                          <span>{hist.previousStatus}</span>
                                        </span>
                                        <span className="text-zinc-500 text-xs font-bold">➔</span>
                                      </>
                                    )}
                                    <span className={`text-[10px] font-mono font-black uppercase px-2.5 py-1 border flex items-center gap-1.5 ${getStatusBadgeStyle(hist.status)}`}>
                                      {renderStatusIcon(hist.status, 12)}
                                      <span>{hist.status}</span>
                                    </span>
                                  </div>

                                  {/* Audit State Badge Indicator */}
                                  <div
                                    id={`status-audit-badge-${hist.id}`}
                                    data-testid="status-audit-badge"
                                  >
                                    {hist.auditState === 'VERIFIED' ? (
                                      <span className="px-2 py-0.5 bg-emerald-500/15 text-emerald-400 border border-emerald-500/40 text-[8px] font-mono font-bold uppercase flex items-center gap-1">
                                        <ShieldCheck size={10} className="text-emerald-400" />
                                        <span>AUDIT VERIFIED</span>
                                      </span>
                                    ) : hist.auditState === 'FLAGGED' ? (
                                      <span className="px-2.5 py-1 bg-rose-500 text-white border border-rose-400 text-[8.5px] font-mono font-black uppercase flex items-center gap-1.5 shadow-[0_0_12px_rgba(244,63,94,0.7)] animate-pulse">
                                        <AlertTriangle size={11} className="text-white" />
                                        <span>🚨 ACTION REQUIRED</span>
                                      </span>
                                    ) : (
                                      <span className="px-2 py-0.5 bg-zinc-900 text-zinc-400 border border-zinc-800 text-[8px] font-mono uppercase flex items-center gap-1">
                                        <Clock size={9} className="text-zinc-500" />
                                        <span>UNVERIFIED</span>
                                      </span>
                                    )}
                                  </div>
                                </div>

                                {/* Existing Non-Editable Rationale Note Display */}
                                {hist.notes && (
                                  <div 
                                    className="p-2.5 bg-black/70 border border-zinc-800/90 text-[9.5px] font-mono text-zinc-200 leading-relaxed my-2"
                                    id={`status-entry-note-${hist.id}`}
                                    data-testid="status-entry-note"
                                  >
                                    <div className="flex items-center justify-between border-b border-zinc-800/80 pb-1 mb-1 text-[8px] text-zinc-400 font-bold uppercase">
                                      <span className="flex items-center gap-1 text-amber-400">
                                        <ShieldCheck size={10} className="text-amber-400" />
                                        Non-Editable Historical Note / System Rationale
                                      </span>
                                      <span className="text-zinc-500">READ-ONLY RECORD</span>
                                    </div>
                                    <p className="text-zinc-200 font-semibold">{hist.notes}</p>
                                  </div>
                                )}

                                {/* Inline Form to Add Rationale Note */}
                                {activeStatusNoteId === hist.id && (
                                  <div className="mt-3 p-3 bg-black/90 border border-[#0055ff]/50 space-y-2.5">
                                    <div className="flex items-center justify-between text-[8.5px] font-mono text-white font-bold uppercase">
                                      <span className="flex items-center gap-1 text-[#0055ff]">
                                        <MessageSquare size={10} />
                                        Attach Rationale Note to Status Log ({hist.status})
                                      </span>
                                      <span className="text-zinc-400">Non-Editable Permanent Record</span>
                                    </div>

                                    <input
                                      type="text"
                                      id={`status-note-input-${hist.id}`}
                                      data-testid="status-note-input"
                                      value={statusNoteText}
                                      onChange={(e) => setStatusNoteText(e.target.value)}
                                      placeholder="e.g. Delay due to weather / Expedited print queue verification..."
                                      className="w-full px-3 py-1.5 bg-zinc-900 border border-zinc-700 text-white placeholder-zinc-500 text-[10px] font-mono focus:outline-none focus:border-[#0055ff]"
                                    />

                                    <div className="flex items-center justify-end gap-2 text-[8px] font-mono uppercase">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setActiveStatusNoteId(null);
                                          setStatusNoteText('');
                                        }}
                                        className="px-2.5 py-1 bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800 cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                      <button
                                        type="button"
                                        disabled={!statusNoteText.trim() || isSavingStatusNote}
                                        id={`add-status-note-btn-${hist.id}`}
                                        data-testid="add-status-note-btn"
                                        onClick={() => handleAttachStatusNote(hist.id)}
                                        className="px-3 py-1 bg-[#0055ff] hover:bg-blue-600 text-white font-bold uppercase tracking-wider disabled:opacity-50 cursor-pointer flex items-center gap-1.5 shadow-[0_0_10px_rgba(0,85,255,0.4)]"
                                      >
                                        {isSavingStatusNote ? (
                                          <span>Saving Note...</span>
                                        ) : (
                                          <>
                                            <Check size={10} />
                                            <span>Attach Permanent Note</span>
                                          </>
                                        )}
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}
              {/* Modal Footer */}
              <div className="p-4 border-t border-zinc-800 bg-zinc-950 flex flex-wrap items-center justify-between gap-3 text-[9px] font-mono">
                <div className="text-zinc-400 flex items-center gap-2">
                  <ShieldCheck size={12} className="text-emerald-400" />
                  <span>Verified Carrier Chain • Real-time GPS sync via StreetThreadX Logistics Core</span>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={handleExportCarrierCsv}
                    className="px-3 py-2 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 hover:text-white border border-emerald-500/30 uppercase tracking-wider font-bold transition-colors cursor-pointer flex items-center gap-1.5"
                    title="Export full carrier scan history as CSV"
                    id="footer-btn-export-csv"
                    data-testid="footer-export-csv-btn"
                  >
                    <FileSpreadsheet size={12} className="text-emerald-400" />
                    <span>Export CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowQrCodeModal(true)}
                    className="px-3 py-2 bg-[#0055ff]/15 hover:bg-[#0055ff]/25 text-[#0055ff] hover:text-white border border-[#0055ff]/40 uppercase tracking-wider font-bold transition-colors cursor-pointer flex items-center gap-1.5"
                    title="Generate QR code for this order"
                    id="footer-btn-order-qr"
                  >
                    <QrCode size={12} />
                    <span>📱 Order QR Code</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowHistoricalLogModal(false);
                      setShowTrackingModal(true);
                    }}
                    className="px-3 py-2 bg-blue-600/10 hover:bg-blue-600/20 text-[#0055ff] border border-blue-500/30 uppercase tracking-wider font-bold transition-colors cursor-pointer"
                  >
                    🗺️ Open Live GPS Map
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowHistoricalLogModal(false)}
                    className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-white border border-zinc-700 uppercase tracking-widest font-black transition-colors cursor-pointer"
                  >
                    Close Log
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ORDER TRACKING QR CODE MODAL */}
      <AnimatePresence>
        {showQrCodeModal && (
          <div
            id="order-qr-code-modal"
            data-testid="order-qr-code-modal"
            className="fixed inset-0 z-[1100] flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-md overflow-y-auto"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowQrCodeModal(false);
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              transition={{ type: 'spring', duration: 0.35, bounce: 0.1 }}
              className="relative w-full max-w-md bg-zinc-950 border-2 border-zinc-800 text-white shadow-[0_25px_60px_rgba(0,0,0,0.95)] flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="p-4 sm:p-5 border-b border-zinc-800 bg-zinc-900/60 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-none bg-[#0055ff]/15 border border-[#0055ff]/40 flex items-center justify-center text-[#0055ff]">
                    <QrCode size={18} />
                  </div>
                  <div>
                    <h3 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
                      Order Tracking QR Code
                    </h3>
                    <p className="text-[9px] text-zinc-400 font-mono uppercase">
                      Fast mobile scan • Simplified status summary
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowQrCodeModal(false)}
                  className="p-1.5 border border-zinc-800 hover:border-zinc-700 bg-zinc-900 text-zinc-400 hover:text-white transition-colors cursor-pointer"
                  title="Close QR Code Modal"
                  id="close-qr-code-modal"
                >
                  <X size={15} />
                </button>
              </div>

              {/* QR Code Canvas Card */}
              <div className="p-6 bg-black/50 flex flex-col items-center justify-center text-center space-y-4">
                <div className="relative p-4 bg-white rounded-md shadow-[0_0_35px_rgba(0,85,255,0.25)] border-4 border-zinc-200">
                  <QRCodeSVG
                    id="order-tracking-qr-svg"
                    value={trackingSummaryUrl}
                    size={200}
                    level="H"
                    includeMargin={false}
                    bgColor="#ffffff"
                    fgColor="#09090b"
                  />
                  <div className="mt-2 pt-2 border-t border-zinc-300 flex items-center justify-center gap-1.5 text-zinc-900 text-[8.5px] font-mono font-black uppercase tracking-wider">
                    <Smartphone size={10} className="text-[#0055ff]" />
                    <span>Point phone camera to scan</span>
                  </div>
                </div>

                {/* Status & Order ID Pill */}
                <div className="w-full bg-zinc-900/70 border border-zinc-800 p-3 space-y-2 text-left font-mono">
                  <div className="flex items-center justify-between">
                    <span className="text-[8.5px] uppercase text-zinc-400 font-bold">Order Reference:</span>
                    <span className="text-[10px] font-black text-white bg-black px-2 py-0.5 border border-zinc-800 tracking-wider">
                      {orderId || 'ST-TEST-9988'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[8.5px] uppercase text-zinc-400 font-bold">Live Status:</span>
                    <span
                      className="text-[8px] font-black uppercase px-2 py-0.5 border flex items-center gap-1.5"
                      style={{
                        borderColor: `${statusSecondaryRingConfig.secondaryGlowColor}60`,
                        color: statusSecondaryRingConfig.secondaryGlowColor,
                        backgroundColor: `${statusSecondaryRingConfig.secondaryGlowColor}15`
                      }}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full animate-ping"
                        style={{ backgroundColor: statusSecondaryRingConfig.secondaryGlowColor }}
                      />
                      {statusSecondaryRingConfig.activityType} ({dynamicStatusLabel})
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[8px] text-zinc-400">
                    <span className="uppercase">Destination:</span>
                    <span className="text-zinc-200 font-bold">Dhaka, Bangladesh</span>
                  </div>
                </div>

                {/* Encoded URL display */}
                <div className="w-full flex items-center gap-2 bg-black/60 border border-zinc-900 p-2 font-mono text-[8px] text-zinc-400">
                  <span className="text-zinc-600 truncate flex-1 text-left" title={trackingSummaryUrl}>
                    {trackingSummaryUrl}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyQrLink}
                    className="shrink-0 px-2 py-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[8px] uppercase font-bold flex items-center gap-1 cursor-pointer"
                    title="Copy full tracking URL"
                  >
                    {copiedQrToast ? <Check size={9} className="text-emerald-400" /> : <Copy size={9} />}
                    <span>{copiedQrToast ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="p-4 border-t border-zinc-800 bg-zinc-950 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setShowQrCodeModal(false);
                    setShowSimplifiedSummary(true);
                  }}
                  className="flex-1 py-2.5 px-3 bg-[#0055ff] hover:bg-blue-600 text-white text-[9.5px] font-mono font-black uppercase tracking-wider flex items-center justify-center gap-2 shadow-[0_0_15px_rgba(0,85,255,0.4)] transition-all cursor-pointer"
                  id="open-simplified-summary-btn"
                  data-testid="open-simplified-summary-btn"
                >
                  <ExternalLink size={12} />
                  <span>View Simplified Summary Page</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadQrSvg}
                  className="py-2.5 px-3 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white border border-zinc-700 text-[9px] font-mono font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  title="Download vector SVG of QR Code"
                  id="download-qr-svg-btn"
                >
                  <Download size={11} />
                  <span>Download SVG</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* SIMPLIFIED TRACKING SUMMARY PAGE MODAL / VIEW */}
      <AnimatePresence>
        {showSimplifiedSummary && (
          <div
            id="simplified-tracking-summary-page"
            data-testid="simplified-tracking-summary-page"
            className="fixed inset-0 z-[1200] flex items-center justify-center p-3 sm:p-6 bg-black/90 backdrop-blur-md overflow-y-auto"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowSimplifiedSummary(false);
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              transition={{ type: 'spring', duration: 0.35, bounce: 0.1 }}
              className="relative w-full max-w-2xl bg-zinc-950 border-2 border-zinc-800 text-white shadow-[0_25px_60px_rgba(0,0,0,0.95)] flex flex-col max-h-[92vh] overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Top Banner */}
              <div className="p-4 sm:p-5 border-b border-zinc-800 bg-gradient-to-r from-zinc-900 via-zinc-950 to-zinc-900 flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-[8.5px] font-black uppercase tracking-[0.25em] text-[#0055ff] flex items-center gap-1.5">
                      <Truck size={12} className="text-[#0055ff]" />
                      STREET THREADX // FAST TRACK
                    </span>
                    <span className="text-[7.5px] font-mono px-2 py-0.5 bg-zinc-800 text-zinc-300 border border-zinc-700 uppercase font-bold">
                      SIMPLIFIED SUMMARY
                    </span>
                  </div>
                  <h2 className="text-lg sm:text-xl font-black uppercase tracking-tight text-white">
                    Order Tracking Summary
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowSimplifiedSummary(false);
                      setShowQrCodeModal(true);
                    }}
                    className="p-2 border border-zinc-800 hover:border-zinc-700 bg-zinc-900 text-zinc-300 hover:text-white transition-colors cursor-pointer"
                    title="View QR Code"
                  >
                    <QrCode size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowSimplifiedSummary(false)}
                    className="p-2 border border-zinc-800 hover:border-zinc-700 bg-zinc-900 text-zinc-300 hover:text-white transition-colors cursor-pointer"
                    title="Close Summary Page"
                    id="close-simplified-summary-page"
                  >
                    <X size={15} />
                  </button>
                </div>
              </div>

              {/* Scrollable Content */}
              <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
                {/* Hero Status Card */}
                <div 
                  className="p-5 border-2 relative overflow-hidden"
                  style={{
                    borderColor: `${statusSecondaryRingConfig.secondaryGlowColor}60`,
                    backgroundColor: `${statusSecondaryRingConfig.secondaryGlowColor}08`
                  }}
                >
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-4">
                    <div>
                      <span className="text-[8px] font-mono uppercase tracking-[0.2em] text-zinc-400 block mb-1">
                        Current Delivery Status
                      </span>
                      <div className="flex items-center gap-2.5">
                        <span 
                          className="w-3 h-3 rounded-full animate-ping"
                          style={{ backgroundColor: statusSecondaryRingConfig.secondaryGlowColor }}
                        />
                        <h3 
                          className="text-xl sm:text-2xl font-black uppercase tracking-wider"
                          style={{ color: statusSecondaryRingConfig.secondaryGlowColor }}
                        >
                          {statusSecondaryRingConfig.defaultLabel}
                        </h3>
                      </div>
                    </div>

                    <div className="text-left sm:text-right font-mono">
                      <span className="text-[8px] uppercase text-zinc-400 block mb-0.5">Estimated Arrival</span>
                      <div className="text-sm font-black text-emerald-400 bg-emerald-500/10 px-2.5 py-1 border border-emerald-500/30 inline-block">
                        {isDelivered ? 'Delivered & Verified' : `~${shippingTransitProgress.remainingTime} (${shippingTransitProgress.eta})`}
                      </div>
                    </div>
                  </div>

                  <p className="text-[11px] font-mono text-zinc-300 leading-relaxed border-t border-zinc-800/80 pt-3">
                    {statusSecondaryRingConfig.scanStatusText}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-3 text-[9px] font-mono text-zinc-400">
                    <div>
                      <span className="text-zinc-500">Order ID:</span>{' '}
                      <strong className="text-white font-mono">{orderId || 'ST-TEST-9988'}</strong>
                    </div>
                    <div>•</div>
                    <div>
                      <span className="text-zinc-500">Activity Type:</span>{' '}
                      <strong style={{ color: statusSecondaryRingConfig.secondaryGlowColor }}>
                        {statusSecondaryRingConfig.activityType}
                      </strong>
                    </div>
                    <div>•</div>
                    <div>
                      <span className="text-zinc-500">Destination:</span>{' '}
                      <strong className="text-white">Dhaka, Bangladesh</strong>
                    </div>
                  </div>
                </div>

                {/* Linear 4-Stage Simplified Milestone Tracker */}
                <div className="p-4 bg-zinc-900/40 border border-zinc-800 space-y-3">
                  <span className="text-[9px] font-mono uppercase text-zinc-400 tracking-wider font-bold block">
                    Shipment Journey
                  </span>
                  <div className="grid grid-cols-4 gap-2 text-center font-mono">
                    {[
                      { label: 'Confirmed', done: true, active: activeIndex === 0 },
                      { label: 'Processing', done: activeIndex >= 1, active: activeIndex === 1 },
                      { label: 'In Transit', done: activeIndex >= 3, active: activeIndex === 3 },
                      { label: 'Delivered', done: activeIndex === 4, active: activeIndex === 4 }
                    ].map((step, idx) => (
                      <div key={step.label} className="flex flex-col items-center">
                        <div 
                          className={`w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold border-2 mb-1.5 transition-all ${
                            step.done 
                              ? 'bg-[#0055ff] border-[#0055ff] text-white shadow-[0_0_10px_rgba(0,85,255,0.5)]'
                              : 'bg-zinc-900 border-zinc-700 text-zinc-500'
                          }`}
                        >
                          {step.done ? <Check size={12} strokeWidth={3} /> : idx + 1}
                        </div>
                        <span className={`text-[8.5px] uppercase font-bold truncate max-w-full ${step.active ? 'text-[#0055ff]' : step.done ? 'text-zinc-200' : 'text-zinc-500'}`}>
                          {step.label}
                        </span>
                      </div>
                    ))}
                  </div>
                  {/* Connective progress bar */}
                  <div className="w-full bg-zinc-800 h-1.5 rounded-full overflow-hidden mt-1">
                    <div 
                      className="bg-[#0055ff] h-full transition-all duration-500"
                      style={{
                        width: isDelivered ? '100%' : activeIndex === 3 ? '75%' : activeIndex === 1 ? '40%' : '15%'
                      }}
                    />
                  </div>
                </div>

                {/* Latest Carrier Checkpoint Card */}
                <div className="p-4 bg-zinc-900/40 border border-zinc-800 space-y-3">
                  <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
                    <span className="text-[9px] font-mono uppercase text-[#0055ff] tracking-wider font-bold flex items-center gap-1.5">
                      <MapPin size={11} />
                      Last Scanned Checkpoint
                    </span>
                    <span className="text-[8px] font-mono text-zinc-400">
                      {activeMapScanLog?.timestamp || courierScanData.timestamp}
                    </span>
                  </div>

                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                    <div>
                      <h4 className="text-sm font-black uppercase text-white">
                        📍 {activeMapScanLog?.city || 'Dhaka, Bangladesh'}
                      </h4>
                      <p className="text-[10px] font-mono text-zinc-300 mt-0.5">
                        {activeMapScanLog?.hub} — <span className="text-zinc-400">{activeMapScanLog?.terminal}</span>
                      </p>
                      <p className="text-[9.5px] font-mono text-zinc-400 mt-1 italic">
                        "{activeMapScanLog?.activityStatus}"
                      </p>
                    </div>

                    {activeMapScanLog?.photoThumbnail && (
                      <div 
                        onClick={() => setPreviewPhoto({
                          url: activeMapScanLog.photoUrl,
                          thumbnail: activeMapScanLog.photoThumbnail,
                          caption: activeMapScanLog.photoCaption,
                          checkpointId: activeMapScanLog.id,
                          checkpointTag: activeMapScanLog.checkpointTag,
                          city: activeMapScanLog.city,
                          timestamp: activeMapScanLog.timestamp,
                          scannerId: activeMapScanLog.photoMetadata?.scannerId || 'STX-OPTICAL-CAM',
                          resolution: activeMapScanLog.photoMetadata?.resolution || 'HD Optical',
                          hash: activeMapScanLog.photoMetadata?.hash || 'SHA256: verified'
                        })}
                        className="w-16 h-16 shrink-0 border-2 border-zinc-700 hover:border-[#0055ff] cursor-pointer overflow-hidden relative group"
                        title="Click to view verified scan photo"
                      >
                        <img 
                          src={activeMapScanLog.photoThumbnail} 
                          alt="Checkpoint thumbnail"
                          className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                        />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                          <Eye size={12} className="text-white" />
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Courier Fleet Details */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[9px] font-mono">
                  <div className="p-3 bg-zinc-900/30 border border-zinc-800 space-y-1">
                    <span className="text-zinc-500 uppercase block">Logistics Provider</span>
                    <strong className="text-zinc-200">StreetThreadX Tactical Freight</strong>
                    <p className="text-zinc-400 text-[8px]">Fleet Unit: STX-EXPRESS-RUNNER-04</p>
                  </div>
                  <div className="p-3 bg-zinc-900/30 border border-zinc-800 space-y-1">
                    <span className="text-zinc-500 uppercase block">Security Clearance</span>
                    <strong className="text-emerald-400 flex items-center gap-1">
                      <ShieldCheck size={11} /> 100% Tamper Proof & Signed
                    </strong>
                    <p className="text-zinc-400 text-[8px]">Digital cryptographic dispatch chain</p>
                  </div>
                </div>
              </div>

              {/* Footer Actions */}
              <div className="p-4 border-t border-zinc-800 bg-zinc-950 flex flex-wrap items-center justify-between gap-3 text-[9px] font-mono">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyQrLink}
                    className="px-3 py-2 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white border border-zinc-700 uppercase tracking-wider font-bold transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    {copiedQrToast ? <Check size={11} className="text-emerald-400" /> : <Copy size={11} />}
                    <span>{copiedQrToast ? 'Link Copied!' : 'Copy Summary Link'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportCarrierCsv}
                    className="px-3 py-2 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 hover:text-white border border-emerald-500/30 uppercase tracking-wider font-bold transition-colors cursor-pointer flex items-center gap-1.5"
                    title="Export carrier scan history as CSV"
                  >
                    <FileSpreadsheet size={11} className="text-emerald-400" />
                    <span>Export CSV</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowSimplifiedSummary(false);
                      setShowHistoricalLogModal(true);
                    }}
                    className="px-3 py-2 bg-[#0055ff]/15 hover:bg-[#0055ff]/25 text-[#0055ff] hover:text-white border border-[#0055ff]/40 uppercase tracking-wider font-bold transition-colors cursor-pointer"
                  >
                    📋 Full Historical Audit Log
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowSimplifiedSummary(false)}
                    className="px-4 py-2 bg-[#0055ff] hover:bg-blue-600 text-white font-black uppercase tracking-wider transition-colors cursor-pointer shadow-[0_0_12px_rgba(0,85,255,0.4)]"
                  >
                    Done
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Visual Verification Enlarged Photo Modal / Lightbox */}
      <AnimatePresence>
        {previewPhoto && (
          <div
            id="carrier-photo-verification-modal"
            className="fixed inset-0 z-[1000] flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-md overflow-y-auto"
            onClick={() => setPreviewPhoto(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-2xl bg-zinc-950 border-2 border-[#0055ff]/80 shadow-[0_0_50px_rgba(0,85,255,0.35)] overflow-hidden flex flex-col my-auto"
            >
              {/* Corner reticles */}
              <div className="absolute top-0 left-0 w-3 h-3 border-t-2 border-l-2 border-[#0055ff] z-20 pointer-events-none" />
              <div className="absolute top-0 right-0 w-3 h-3 border-t-2 border-r-2 border-[#0055ff] z-20 pointer-events-none" />
              <div className="absolute bottom-0 left-0 w-3 h-3 border-b-2 border-l-2 border-[#0055ff] z-20 pointer-events-none" />
              <div className="absolute bottom-0 right-0 w-3 h-3 border-b-2 border-r-2 border-[#0055ff] z-20 pointer-events-none" />

              {/* Modal Header */}
              <div className="p-4 bg-zinc-900/90 border-b border-zinc-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded bg-[#0055ff]/20 border border-[#0055ff] flex items-center justify-center text-[#0055ff]">
                    <Camera size={14} />
                  </div>
                  <div>
                    <div className="text-[10px] font-mono font-black text-white uppercase tracking-wider flex items-center gap-2">
                      <span>Visual Verification Log</span>
                      <span className="text-[#0055ff]">[{previewPhoto.checkpointId}]</span>
                      <span className="text-[8px] px-1.5 py-0.2 bg-zinc-800 text-zinc-300 font-mono">
                        {previewPhoto.checkpointTag}
                      </span>
                    </div>
                    <div className="text-[8px] font-mono text-zinc-400">
                      City: {previewPhoto.city} • {previewPhoto.timestamp}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="hidden sm:inline-block text-[8px] font-mono text-zinc-500 uppercase">
                    ESC to close
                  </span>
                  <button
                    type="button"
                    onClick={() => setPreviewPhoto(null)}
                    className="w-7 h-7 flex items-center justify-center bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white rounded transition-colors cursor-pointer"
                    aria-label="Close photo preview"
                  >
                    <X size={15} />
                  </button>
                </div>
              </div>

              {/* Image Viewport */}
              <div className="relative bg-black flex items-center justify-center overflow-hidden max-h-[60vh] sm:max-h-[65vh]">
                <img
                  src={previewPhoto.url}
                  alt={previewPhoto.caption}
                  className="w-full h-full max-h-[60vh] sm:max-h-[65vh] object-contain select-none"
                />

                {/* Cyberpunk Optical Scan Overlay */}
                <div className="absolute top-2 left-2 px-2 py-1 bg-black/70 border border-[#0055ff]/40 text-[8px] font-mono text-cyan-400 flex items-center gap-1.5 backdrop-blur-sm pointer-events-none">
                  <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
                  OPTICAL CARRIER CAPTURE // {previewPhoto.scannerId}
                </div>

                <div className="absolute bottom-2 left-2 right-2 px-2.5 py-1.5 bg-black/80 border border-zinc-800 text-[8px] font-mono text-zinc-300 flex flex-wrap items-center justify-between gap-2 backdrop-blur-sm">
                  <div className="flex items-center gap-2">
                    <span className="text-emerald-400 font-bold flex items-center gap-1">
                      <ShieldCheck size={10} /> TAMPER-EVIDENT AUDIT
                    </span>
                    <span className="text-zinc-500 hidden sm:inline">•</span>
                    <span className="text-zinc-400 font-mono hidden sm:inline">{previewPhoto.hash}</span>
                  </div>
                  <span className="text-zinc-400">{previewPhoto.resolution}</span>
                </div>
              </div>

              {/* Modal Footer Caption & Actions */}
              <div className="p-4 bg-zinc-950 border-t border-zinc-800 space-y-3">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <span className="text-[8px] font-mono uppercase text-[#0055ff] font-bold block mb-0.5">
                      Inspection Description & Verification Checkpoint
                    </span>
                    <h4 className="text-xs sm:text-sm font-mono font-bold text-white uppercase tracking-wide">
                      {previewPhoto.caption}
                    </h4>
                    <p className="text-[9px] font-mono text-zinc-400 mt-1">
                      Captured and authenticated via the StreetThreadX secure carrier camera link at {previewPhoto.city}.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-800/80 text-[8px] font-mono">
                  <div className="flex items-center gap-2 text-zinc-500">
                    <Check size={11} className="text-emerald-400" />
                    <span>Visual proof verified against shipping manifest record</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(previewPhoto.url);
                        toast.success('Visual verification photo URL copied to clipboard');
                      }}
                      className="px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-700 uppercase font-bold tracking-wider transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      <Copy size={10} /> Copy Photo Link
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewPhoto(null)}
                      className="px-4 py-1.5 bg-[#0055ff] hover:bg-blue-600 text-white font-bold uppercase tracking-wider transition-colors cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Location Copied Toast Confirmation */}
      <AnimatePresence>
        {copiedStatusToast && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            role="status"
            aria-live="polite"
            id="location-copied-toast"
            data-testid="location-copied-toast"
            className="fixed bottom-6 right-6 z-[9999] flex items-center gap-3 px-4 py-3 bg-zinc-950 text-white border-2 border-[#0055ff] shadow-[0_0_30px_rgba(0,85,255,0.45)] rounded text-xs font-mono font-bold uppercase tracking-wider pointer-events-auto"
          >
            <div className="w-5 h-5 rounded-full bg-[#0055ff]/20 border border-[#0055ff] flex items-center justify-center text-[#0055ff]">
              <Check size={12} strokeWidth={3} />
            </div>
            <div className="flex flex-col">
              <span className="text-[#0055ff] font-black tracking-widest text-[11px]">Location Copied</span>
              <span className="text-[10px] text-zinc-300 font-mono font-normal normal-case">{copiedContent}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
};
