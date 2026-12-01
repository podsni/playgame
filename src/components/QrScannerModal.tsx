import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, ImageUp, Keyboard, QrCode, X } from 'lucide-react';
import { parseRoomCodeFromInput } from '../game/rules';

interface QrScannerModalProps {
  open: boolean;
  onClose: () => void;
  onDetectedCode: (code: string) => void;
}

export function QrScannerModal({ open, onClose, onDetectedCode }: QrScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraState, setCameraState] = useState<'starting' | 'active' | 'unavailable'>('starting');
  const [statusMessage, setStatusMessage] = useState('Menyalakan kamera untuk memindai QR ruang...');
  const [manualCode, setManualCode] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    let rafId = 0;

    const stopCamera = () => {
      if (rafId) cancelAnimationFrame(rafId);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
        stream = null;
      }
    };

    const startCamera = async () => {
      setCameraState('starting');
      setStatusMessage('Menyalakan kamera untuk memindai QR ruang...');
      setManualError(null);

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraState('unavailable');
        setStatusMessage('Kamera tidak tersedia di perangkat ini. Unggah foto QR atau masukkan kode ruang.');
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
        if (cancelled) {
          stopCamera();
          return;
        }
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play();
          setCameraState('active');
          setStatusMessage('Arahkan kamera ke kode QR lobi teman.');

          const scanLoop = () => {
            if (cancelled) return;
            const v = videoRef.current;
            const c = canvasRef.current;
            if (v && c && v.readyState >= 2 && v.videoWidth > 0 && v.videoHeight > 0) {
              c.width = v.videoWidth;
              c.height = v.videoHeight;
              const ctx = c.getContext('2d', { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(v, 0, 0, c.width, c.height);
                const imgData = ctx.getImageData(0, 0, c.width, c.height);
                const decoded = jsQR(imgData.data, imgData.width, imgData.height, {
                  inversionAttempts: 'dontInvert',
                });
                if (decoded?.data) {
                  const code = parseRoomCodeFromInput(decoded.data);
                  if (code) {
                    stopCamera();
                    onDetectedCode(code);
                    return;
                  }
                }
              }
            }
            rafId = requestAnimationFrame(scanLoop);
          };
          rafId = requestAnimationFrame(scanLoop);
        }
      } catch {
        if (!cancelled) {
          setCameraState('unavailable');
          setStatusMessage('Izin kamera belum diberikan atau tidak ditemukan. Pilih foto QR atau ketik kode ruang.');
        }
      }
    };

    startCamera();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [open, onDetectedCode]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setManualError(null);

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(data.data, data.width, data.height);
        if (decoded?.data) {
          const code = parseRoomCodeFromInput(decoded.data);
          if (code) {
            onDetectedCode(code);
            return;
          }
        }
        setManualError('Kode QR ruang Laga Lobi tidak terbaca di gambar tersebut.');
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = parseRoomCodeFromInput(manualCode);
    if (!code) {
      setManualError('Masukkan 4–8 huruf/angka kode ruang atau tautan undangan.');
      return;
    }
    setManualError(null);
    onDetectedCode(code);
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 h-[100dvh] flex items-center justify-center bg-slate-950/65 p-3 sm:p-4 overflow-y-auto pb-[max(1rem,env(safe-area-inset-bottom))]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-scanner-title"
    >
      <div className="arcade-panel w-full max-w-md rounded-2xl p-4 sm:p-5 text-slate-900 my-auto max-h-[92dvh] overflow-y-auto">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <QrCode className="w-6 h-6 text-orange-600 shrink-0" />
            <h2 id="qr-scanner-title" className="font-display text-xl font-extrabold text-slate-900">
              Scan QR Ruang Lobi
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pemindai QR"
            className="arcade-btn w-10 h-10 rounded-xl bg-amber-100 flex items-center justify-center text-slate-800 hover:bg-amber-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Live Camera Viewfinder */}
        <div className="relative w-full aspect-[4/3] rounded-xl overflow-hidden bg-slate-900 border-2 border-slate-800 mb-3">
          <video
            ref={videoRef}
            playsInline
            muted
            className={`w-full h-full object-cover ${cameraState === 'active' ? 'opacity-100' : 'opacity-0'}`}
          />
          <canvas ref={canvasRef} className="hidden" />

          {cameraState !== 'active' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-5 text-center text-amber-50">
              <Camera className="w-10 h-10 text-amber-300 mb-2" />
              <p className="text-sm font-medium leading-relaxed">{statusMessage}</p>
            </div>
          )}

          {/* Corner targeting reticle */}
          <div className="pointer-events-none absolute inset-6">
            <div className="absolute top-0 left-0 w-7 h-7 border-t-4 border-l-4 border-amber-300 rounded-tl-md" />
            <div className="absolute top-0 right-0 w-7 h-7 border-t-4 border-r-4 border-amber-300 rounded-tr-md" />
            <div className="absolute bottom-0 left-0 w-7 h-7 border-b-4 border-l-4 border-amber-300 rounded-bl-md" />
            <div className="absolute bottom-0 right-0 w-7 h-7 border-b-4 border-r-4 border-amber-300 rounded-br-md" />
          </div>
        </div>

        {cameraState === 'active' && (
          <p className="text-xs font-medium text-slate-600 text-center mb-3">{statusMessage}</p>
        )}

        {/* Upload QR Photo option */}
        <div className="mb-4">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleImageUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="arcade-btn w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-sky-100 hover:bg-sky-200 text-slate-900 text-sm font-bold flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <ImageUp className="w-4 h-4 shrink-0" />
            Pilih Foto QR dari Galeri
          </button>
        </div>

        {/* Manual code fallback */}
        <form onSubmit={handleManualSubmit} className="pt-3 border-t-2 border-slate-200">
          <label htmlFor="qr-manual-input" className="flex items-center gap-1.5 text-xs font-bold text-slate-700 mb-1.5">
            <Keyboard className="w-3.5 h-3.5" />
            Atau ketik kode ruang / tempel tautan:
          </label>
          <div className="flex gap-2">
            <input
              id="qr-manual-input"
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="Contoh: SKY492"
              className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-white border-2 border-slate-800 font-mono-code text-sm font-bold uppercase text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
            <button
              type="submit"
              className="arcade-btn min-h-[44px] px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-white text-sm font-bold whitespace-nowrap shrink-0"
            >
              Gabung
            </button>
          </div>
          {manualError && <p className="mt-2 text-xs font-semibold text-rose-600">{manualError}</p>}
        </form>
      </div>
    </div>
  );
}
