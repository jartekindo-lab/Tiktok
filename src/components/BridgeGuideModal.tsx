import { Check, Copy, Plug, X } from 'lucide-react';
import { useState } from 'react';

interface BridgeGuideModalProps {
  open: boolean;
  onClose: () => void;
}

export function BridgeGuideModal({ open, onClose }: BridgeGuideModalProps) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const webhookUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/webhook/tikfinity`
      : 'https://APP-URL-KAMU/api/webhook/tikfinity';

  const bridgeScript = `// Simpan sebagai bridge.mjs di PC yang menjalankan TikFinity
// Jalankan: node bridge.mjs (butuh Node.js 18+ & paket "ws": npm i ws)
import WebSocket from 'ws';

const TIKFINITY_WS = 'ws://127.0.0.1:21213/';
const TARGET_WEBHOOK = '${webhookUrl}';

function connect() {
  const ws = new WebSocket(TIKFINITY_WS);
  ws.on('open', () => console.log('Terhubung ke TikFinity:', TIKFINITY_WS));
  ws.on('message', async (raw) => {
    try {
      const payload = JSON.parse(raw.toString());
      await fetch(TARGET_WEBHOOK, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    } catch (err) {
      console.error('Gagal kirim event:', err.message);
    }
  });
  ws.on('close', () => setTimeout(connect, 3000));
  ws.on('error', () => ws.close());
}
connect();`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(bridgeScript);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Panduan Bridge TikFinity Lokal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/78 p-4 backdrop-blur-sm"
    >
      <div className="flex w-full max-w-lg flex-col gap-3 rounded-2xl border border-amber-300/35 bg-[#121a2d] p-4 text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
          <div className="flex items-center gap-2 text-amber-200">
            <Plug className="h-4 w-4 text-amber-300" />
            <h3 className="font-display text-base font-bold">Bridge TikFinity Lokal</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panduan bridge"
            className="cursor-pointer rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-xs leading-relaxed text-slate-300">
          Karena server aplikasi berjalan di cloud, ia tidak bisa langsung membaca{' '}
          <span className="font-mono-num text-amber-200">ws://127.0.0.1:21213/</span> di PC-mu.
          Jalankan skrip ringan ini di PC yang sama dengan TikFinity untuk meneruskan chat, like,
          dan gift langsung ke game:
        </p>

        <ol className="list-decimal space-y-1 pl-4 text-xs text-slate-300">
          <li>Buka TikFinity Desktop dan pastikan WebSocket lokal aktif.</li>
          <li>
            Salin skrip di bawah ke file <code className="text-amber-200">bridge.mjs</code>.
          </li>
          <li>
            Jalankan <code className="text-emerald-300">npm i ws &amp;&amp; node bridge.mjs</code>.
          </li>
        </ol>

        <div className="relative">
          <pre className="ronda-scroll max-h-56 overflow-auto rounded-xl border border-white/10 bg-slate-950/95 p-3 font-mono-num text-[10.5px] leading-relaxed text-emerald-100">
            {bridgeScript}
          </pre>
          <button
            type="button"
            onClick={handleCopy}
            className="absolute top-2 right-2 flex cursor-pointer items-center gap-1 rounded-lg border border-amber-300/40 bg-slate-900/95 px-2.5 py-1 text-[10.5px] font-semibold text-amber-100 hover:bg-amber-500/25"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-300" />
                <span>Tersalin!</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Salin Skrip</span>
              </>
            )}
          </button>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl bg-amber-400 px-4 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-300"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
}
