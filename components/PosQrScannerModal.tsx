import React, { useEffect, useRef, useState, useCallback } from 'react';
import jsQR from 'jsqr';
import {
  Camera,
  CheckCircle2,
  AlertCircle,
  Upload,
  X,
  Volume2,
  VolumeX,
  RefreshCw,
  QrCode,
  Keyboard,
  ShoppingBag,
  Layers
} from 'lucide-react';
import { Product } from '../types';
import { playScanBeep } from '../utils/posQrUtils';

export interface ScanAttemptOutcome {
  ok: boolean;
  message: string;
  product?: Product;
  size?: string;
}

interface RecentScanEntry {
  id: string;
  raw: string;
  ok: boolean;
  message: string;
  timestamp: string;
}

interface PosQrScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onScanCode: (rawCode: string) => ScanAttemptOutcome;
  cartItemCount: number;
  cartTotal: number;
  isDarkMode: boolean;
}

const SCAN_COOLDOWN_MS = 1600;

export const PosQrScannerModal: React.FC<PosQrScannerModalProps> = ({
  isOpen,
  onClose,
  onScanCode,
  cartItemCount,
  cartTotal,
  isDarkMode
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const lastScannedRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  const isDecodingRef = useRef(false);

  const [scanMode, setScanMode] = useState<'camera' | 'upload'>('camera');
  const [continuousMode, setContinuousMode] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [cameraStatus, setCameraStatus] = useState<'starting' | 'active' | 'error'>('starting');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [manualCode, setManualCode] = useState('');
  const [lastOutcome, setLastOutcome] = useState<ScanAttemptOutcome | null>(null);
  const [recentScans, setRecentScans] = useState<RecentScanEntry[]>([]);
  const [isImageDecoding, setIsImageDecoding] = useState(false);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const processDecodedValue = useCallback(
    (raw: string, enforceCooldown: boolean) => {
      const cleaned = raw.trim();
      if (!cleaned) return;

      const now = Date.now();
      if (
        enforceCooldown &&
        lastScannedRef.current.code === cleaned &&
        now - lastScannedRef.current.at < SCAN_COOLDOWN_MS
      ) {
        return;
      }

      lastScannedRef.current = { code: cleaned, at: now };
      const outcome = onScanCode(cleaned);
      setLastOutcome(outcome);

      if (soundEnabled) {
        playScanBeep(outcome.ok);
      }

      setRecentScans(prev => [
        {
          id: `${now}-${Math.random().toString(36).slice(2, 6)}`,
          raw: cleaned,
          ok: outcome.ok,
          message: outcome.message,
          timestamp: new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
          })
        },
        ...prev.slice(0, 6)
      ]);

      if (outcome.ok && !continuousMode) {
        setTimeout(() => {
          stopCameraStream();
          onClose();
        }, 420);
      }
    },
    [onScanCode, soundEnabled, continuousMode, stopCameraStream, onClose]
  );

  const startCamera = useCallback(
    async (preferredDeviceId?: string) => {
      stopCameraStream();
      setCameraStatus('starting');
      setCameraError(null);

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraStatus('error');
        setCameraError('Camera access is not supported in this browser. Use Upload Label Image or enter the code below.');
        return;
      }

      try {
        const videoConstraints: MediaTrackConstraints = preferredDeviceId
          ? { deviceId: { exact: preferredDeviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
          : { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } };

        const stream = await navigator.mediaDevices.getUserMedia({
          video: videoConstraints,
          audio: false
        });

        streamRef.current = stream;

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }

        const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
        const videoInputs = devices.filter(d => d.kind === 'videoinput');
        setCameras(videoInputs);

        const activeTrack = stream.getVideoTracks()[0];
        const activeId = activeTrack?.getSettings()?.deviceId;
        if (activeId && !preferredDeviceId) {
          setSelectedDeviceId(activeId);
        }

        setCameraStatus('active');
      } catch (err: any) {
        console.error('POS QR camera error:', err);
        setCameraStatus('error');
        if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
          setCameraError('Camera permission was denied. Allow camera access or switch to Upload Label Image.');
        } else if (err?.name === 'NotFoundError' || err?.name === 'DevicesNotFoundError') {
          setCameraError('No camera detected on this device. Upload a QR label image or enter the product code below.');
        } else {
          setCameraError('Unable to start camera feed. You can still upload a label image or type the SKU/ID.');
        }
      }
    },
    [stopCameraStream]
  );

  useEffect(() => {
    if (!isOpen) {
      stopCameraStream();
      return;
    }

    if (scanMode === 'camera') {
      startCamera(selectedDeviceId || undefined);
    } else {
      stopCameraStream();
    }

    return () => {
      stopCameraStream();
    };
  }, [isOpen, scanMode, selectedDeviceId, startCamera, stopCameraStream]);

  // Frame decoding loop (jsQR + optional native BarcodeDetector)
  useEffect(() => {
    if (!isOpen || scanMode !== 'camera' || cameraStatus !== 'active') return;

    let cancelled = false;
    type BarcodeDetectorCtor = new (opts?: { formats: string[] }) => {
      detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
    };
    const NativeDetector = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
    let detector: InstanceType<BarcodeDetectorCtor> | null = null;
    if (NativeDetector) {
      try {
        detector = new NativeDetector({ formats: ['qr_code', 'ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a'] });
      } catch {
        detector = null;
      }
    }

    const tick = async () => {
      if (cancelled) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;

      if (
        video &&
        canvas &&
        video.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA &&
        video.videoWidth > 0 &&
        video.videoHeight > 0 &&
        !isDecodingRef.current
      ) {
        isDecodingRef.current = true;
        try {
          // Try native BarcodeDetector first if available (handles both QR & 1D barcodes)
          let foundValue: string | null = null;
          if (detector) {
            try {
              const detected = await detector.detect(video);
              if (detected && detected.length > 0 && detected[0].rawValue) {
                foundValue = detected[0].rawValue;
              }
            } catch {
              // Fallback cleanly to jsQR
            }
          }

          if (!foundValue) {
            const targetWidth = Math.min(video.videoWidth, 960);
            const scale = targetWidth / video.videoWidth;
            const targetHeight = Math.round(video.videoHeight * scale);
            if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
              canvas.width = targetWidth;
              canvas.height = targetHeight;
            }
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(video, 0, 0, targetWidth, targetHeight);
              const imageData = ctx.getImageData(0, 0, targetWidth, targetHeight);
              const qrResult = jsQR(imageData.data, targetWidth, targetHeight, {
                inversionAttempts: 'attemptBoth'
              });
              if (qrResult?.data) {
                foundValue = qrResult.data;
              }
            }
          }

          if (foundValue && !cancelled) {
            processDecodedValue(foundValue, true);
          }
        } finally {
          isDecodingRef.current = false;
        }
      }
    };

    const intervalId = window.setInterval(tick, 140);
    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [isOpen, scanMode, cameraStatus, processDecodedValue]);

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsImageDecoding(true);
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      const maxDim = 1200;
      const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('Canvas unavailable');

      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const decoded = jsQR(imageData.data, canvas.width, canvas.height, {
        inversionAttempts: 'attemptBoth'
      });

      if (decoded?.data) {
        processDecodedValue(decoded.data, false);
      } else {
        setLastOutcome({
          ok: false,
          message: 'No readable QR code found in this image. Ensure the label is sharp and well-lit.'
        });
        if (soundEnabled) playScanBeep(false);
      }
    } catch {
      setLastOutcome({
        ok: false,
        message: 'Could not read image file. Try a PNG or JPG photo of the QR label.'
      });
    } finally {
      setIsImageDecoding(false);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    processDecodedValue(manualCode, false);
    setManualCode('');
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pos-qr-scanner-title"
    >
      <div
        className="absolute inset-0 bg-black/75 backdrop-blur-sm"
        onClick={onClose}
      />

      <div
        className={`relative w-full max-w-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[92vh] ${
          isDarkMode
            ? 'bg-zinc-950 border-zinc-800 text-zinc-100'
            : 'bg-white border-zinc-200 text-zinc-900'
        }`}
      >
        {/* Header */}
        <div className={`px-5 py-4 border-b flex items-center justify-between gap-4 ${isDarkMode ? 'border-zinc-800' : 'border-zinc-200'}`}>
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 bg-[#0055ff]/10 text-[#0055ff] shrink-0">
              <QrCode className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 id="pos-qr-scanner-title" className="text-sm font-bold tracking-tight truncate">
                POS Label QR Scanner
              </h3>
              <p className="text-xs text-zinc-500 truncate">
                Scan hangtags or shelf labels to add products directly to the local cart
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSoundEnabled(prev => !prev)}
              className={`min-h-[40px] min-w-[40px] flex items-center justify-center border transition-colors cursor-pointer ${
                isDarkMode ? 'border-zinc-800 hover:bg-zinc-900 text-zinc-300' : 'border-zinc-200 hover:bg-zinc-100 text-zinc-700'
              }`}
              title={soundEnabled ? 'Mute Scan Sound' : 'Enable Scan Sound'}
              aria-label={soundEnabled ? 'Mute Scan Sound' : 'Enable Scan Sound'}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-zinc-500" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className={`min-h-[40px] min-w-[40px] flex items-center justify-center border transition-colors cursor-pointer ${
                isDarkMode ? 'border-zinc-800 hover:bg-zinc-900 text-zinc-300' : 'border-zinc-200 hover:bg-zinc-100 text-zinc-700'
              }`}
              aria-label="Close QR Scanner"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mode Bar */}
        <div className={`px-5 py-3 border-b flex flex-wrap items-center justify-between gap-3 ${isDarkMode ? 'bg-zinc-900/50 border-zinc-800' : 'bg-zinc-50 border-zinc-200'}`}>
          <div className={`inline-flex p-1 border ${isDarkMode ? 'bg-zinc-950 border-zinc-800' : 'bg-white border-zinc-200'}`}>
            <button
              type="button"
              onClick={() => setScanMode('camera')}
              className={`px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                scanMode === 'camera'
                  ? 'bg-[#0055ff] text-white'
                  : isDarkMode
                  ? 'text-zinc-400 hover:text-white'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              Live Camera
            </button>
            <button
              type="button"
              onClick={() => setScanMode('upload')}
              className={`px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                scanMode === 'upload'
                  ? 'bg-[#0055ff] text-white'
                  : isDarkMode
                  ? 'text-zinc-400 hover:text-white'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              Upload Label Image
            </button>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setContinuousMode(prev => !prev)}
              className={`px-3 py-1.5 border text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                continuousMode
                  ? 'border-[#0055ff] bg-[#0055ff]/10 text-[#0055ff]'
                  : isDarkMode
                  ? 'border-zinc-800 text-zinc-400 hover:text-white'
                  : 'border-zinc-300 text-zinc-600 hover:text-zinc-900'
              }`}
              title="Keep scanner open to scan multiple products sequentially"
            >
              <Layers className="w-3.5 h-3.5" />
              {continuousMode ? 'Multi-Item Scan: On' : 'Single Scan: Auto-Close'}
            </button>

            {scanMode === 'camera' && cameras.length > 1 && (
              <select
                value={selectedDeviceId}
                onChange={e => setSelectedDeviceId(e.target.value)}
                aria-label="Select camera"
                className={`px-2.5 py-1.5 text-xs border outline-none max-w-[160px] ${
                  isDarkMode ? 'bg-zinc-900 border-zinc-800 text-zinc-200' : 'bg-white border-zinc-300 text-zinc-800'
                }`}
              >
                {cameras.map((cam, idx) => (
                  <option key={cam.deviceId} value={cam.deviceId}>
                    {cam.label || `Camera ${idx + 1}`}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Scanner Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {scanMode === 'camera' ? (
            <div className="space-y-3">
              <div className="relative w-full aspect-[16/10] bg-black border border-zinc-800 overflow-hidden flex items-center justify-center">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className={`w-full h-full object-cover ${cameraStatus === 'active' ? 'opacity-100' : 'opacity-0'}`}
                />
                <canvas ref={canvasRef} className="hidden" />

                {/* Reticle overlay when camera is active */}
                {cameraStatus === 'active' && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div className="w-48 h-48 sm:w-56 sm:h-56 relative">
                      <span className="absolute top-0 left-0 w-7 h-7 border-t-2 border-l-2 border-[#0055ff]" />
                      <span className="absolute top-0 right-0 w-7 h-7 border-t-2 border-r-2 border-[#0055ff]" />
                      <span className="absolute bottom-0 left-0 w-7 h-7 border-b-2 border-l-2 border-[#0055ff]" />
                      <span className="absolute bottom-0 right-0 w-7 h-7 border-b-2 border-r-2 border-[#0055ff]" />
                    </div>
                  </div>
                )}

                {cameraStatus === 'starting' && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-zinc-300 gap-2 p-6 text-center">
                    <RefreshCw className="w-6 h-6 animate-spin text-[#0055ff]" />
                    <p className="text-xs font-medium">Starting camera feed...</p>
                  </div>
                )}

                {cameraStatus === 'error' && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-zinc-200 gap-3 p-6 text-center bg-zinc-950">
                    <Camera className="w-8 h-8 text-zinc-500" />
                    <p className="text-xs text-zinc-300 max-w-md leading-relaxed">{cameraError}</p>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => startCamera(selectedDeviceId || undefined)}
                        className="px-4 py-2 bg-[#0055ff] hover:bg-blue-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        Retry Camera
                      </button>
                      <button
                        type="button"
                        onClick={() => setScanMode('upload')}
                        className="px-4 py-2 border border-zinc-700 hover:bg-zinc-900 text-zinc-200 text-xs font-semibold cursor-pointer"
                      >
                        Upload Label Image
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div
              className={`border border-dashed p-8 flex flex-col items-center justify-center text-center gap-3 ${
                isDarkMode ? 'border-zinc-700 bg-zinc-900/30' : 'border-zinc-300 bg-zinc-50'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleUploadImage}
                className="hidden"
              />
              <Upload className="w-8 h-8 text-[#0055ff]" />
              <div className="space-y-1">
                <p className="text-sm font-semibold">Decode QR Code from Image</p>
                <p className="text-xs text-zinc-500 max-w-sm">
                  Select a PNG, JPG, or screenshot of any StreetThreadX product QR label to add the item to cart.
                </p>
              </div>
              <button
                type="button"
                disabled={isImageDecoding}
                onClick={() => fileInputRef.current?.click()}
                className="px-5 py-2.5 bg-[#0055ff] hover:bg-blue-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {isImageDecoding ? 'Decoding Label...' : 'Choose QR Image'}
              </button>
            </div>
          )}

          {/* Scan Result Feedback */}
          {lastOutcome && (
            <div
              className={`p-3 border flex items-start gap-2.5 text-xs ${
                lastOutcome.ok
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                  : 'border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400'
              }`}
            >
              {lastOutcome.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <div className="flex-1 min-w-0">
                <p className="font-semibold">{lastOutcome.message}</p>
                {lastOutcome.ok && lastOutcome.product && (
                  <p className="text-[11px] opacity-80 font-mono tabular-nums mt-0.5">
                    {lastOutcome.product.id} · Size {lastOutcome.size || 'OS'} · ৳{lastOutcome.product.price.toLocaleString()}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Manual QR / SKU / ID Fallback */}
          <form onSubmit={handleManualSubmit} className="flex gap-2">
            <div className="relative flex-1">
              <Keyboard className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={manualCode}
                onChange={e => setManualCode(e.target.value)}
                placeholder="Paste QR payload, SKU, or Product ID..."
                className={`w-full pl-9 pr-3 py-2.5 text-xs font-mono border outline-none ${
                  isDarkMode
                    ? 'bg-zinc-900 border-zinc-800 text-white placeholder-zinc-500 focus:border-[#0055ff]'
                    : 'bg-zinc-50 border-zinc-300 text-zinc-900 placeholder-zinc-400 focus:border-[#0055ff]'
                }`}
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2.5 bg-zinc-800 hover:bg-[#0055ff] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Add Item
            </button>
          </form>

          {/* Recent Scans Log */}
          {recentScans.length > 0 && (
            <div className={`border-t pt-3 space-y-2 ${isDarkMode ? 'border-zinc-800' : 'border-zinc-200'}`}>
              <div className="text-xs font-semibold text-zinc-500">Recent Scans</div>
              <div className="space-y-1.5 max-h-32 overflow-y-auto">
                {recentScans.map(entry => (
                  <div
                    key={entry.id}
                    className={`flex items-center justify-between gap-3 text-xs py-1 border-b last:border-b-0 ${
                      isDarkMode ? 'border-zinc-900' : 'border-zinc-100'
                    }`}
                  >
                    <span className={`truncate ${entry.ok ? '' : 'text-rose-500'}`}>
                      {entry.message}
                    </span>
                    <span className="font-mono text-[11px] text-zinc-500 tabular-nums shrink-0">
                      {entry.timestamp}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className={`px-5 py-3.5 border-t flex items-center justify-between gap-4 ${isDarkMode ? 'bg-zinc-900/50 border-zinc-800' : 'bg-zinc-50 border-zinc-200'}`}>
          <div className="flex items-center gap-2 text-xs font-mono tabular-nums">
            <ShoppingBag className="w-4 h-4 text-[#0055ff]" />
            <span>
              <strong>{cartItemCount}</strong> items · <strong>৳{cartTotal.toLocaleString()}</strong>
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 bg-[#0055ff] hover:bg-blue-600 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            Done Scanning
          </button>
        </div>
      </div>
    </div>
  );
};
