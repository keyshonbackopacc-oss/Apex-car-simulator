import React, { useState } from 'react';
import { Award, FileText, Shield, X } from 'lucide-react';

interface LegalModalProps {
  open: boolean;
  onClose: () => void;
  initialTab?: 'privacy' | 'terms' | 'licenses';
}

export const LegalModal: React.FC<LegalModalProps> = ({
  open,
  onClose,
  initialTab = 'privacy',
}) => {
  const [tab, setTab] = useState<'privacy' | 'terms' | 'licenses'>(initialTab);

  if (!open) return null;

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/75 p-3"
    >
      <div className="w-full max-w-2xl max-h-[86vh] flex flex-col rounded-2xl border border-white/15 bg-slate-950 text-white shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3 bg-slate-900/90">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-emerald-400" />
            <h2 className="font-display text-lg font-bold">Privacy, Terms &amp; Licenses</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close legal information"
            className="w-8 h-8 rounded-lg border border-white/15 bg-slate-800 hover:bg-slate-700 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 border-b border-white/10 px-4 py-2 bg-slate-950 flex-wrap">
          <button
            type="button"
            onClick={() => setTab('privacy')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              tab === 'privacy' ? 'bg-emerald-500 text-slate-950' : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            Privacy Policy
          </button>
          <button
            type="button"
            onClick={() => setTab('terms')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              tab === 'terms' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            Terms of Service
          </button>
          <button
            type="button"
            onClick={() => setTab('licenses')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              tab === 'licenses' ? 'bg-sky-500 text-slate-950' : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Award className="w-3.5 h-3.5" />
            Licenses
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 text-xs leading-relaxed text-slate-300 space-y-3">
          {tab === 'privacy' && (
            <>
              <p className="text-slate-400 text-[11px]">Last updated: December 2026</p>
              <section className="space-y-1">
                <h3 className="text-sm font-semibold text-white">1. Data Stored Locally</h3>
                <p>
                  Apex Drive Simulator stores your chosen transmission mode and vehicle paint finishes in your browser&apos;s local storage so your garage setup persists between visits.
                </p>
              </section>
              <section className="space-y-1">
                <h3 className="text-sm font-semibold text-white">2. Optional Online Account &amp; Multiplayer</h3>
                <p>
                  Offline single-player and bot races do not require an account. If you sign in with Google for Online Multiplayer, your display name, randomly generated Friend Code, race win count, friend requests, and public room metadata are stored via Google Firebase. Your email address is kept isolated in a private account record and is never displayed to other players. Real-time driving positions in active multiplayer rooms are relayed over WebSocket only while you are connected.
                </p>
              </section>
              <section className="space-y-1">
                <h3 className="text-sm font-semibold text-white">3. Advertising &amp; Third-Party Services</h3>
                <p>
                  When advertising is enabled by the publisher, Google AdSense or partner ad networks may use cookies or device identifiers to display and measure ads in accordance with Google&apos;s privacy policies. Optional purchases or tips are processed externally by third-party payment providers (such as Stripe) on their own secure pages; Apex Drive Simulator does not collect or store card numbers.
                </p>
              </section>
              <section className="space-y-1">
                <h3 className="text-sm font-semibold text-white">4. Your Choices</h3>
                <p>
                  You can play offline without signing in, clear browser storage to erase local preferences, sign out anytime, or delete your rooms and friend entries from inside the Friends &amp; Rooms menu. For data-deletion inquiries, contact the publisher via the published app listing or support link.
                </p>
              </section>
            </>
          )}

          {tab === 'terms' && (
            <>
              <p className="text-slate-400 text-[11px]">Last updated: December 2026</p>
              <section className="space-y-1">
                <h3 className="text-sm font-semibold text-white">1. Game Vehicles &amp; Content</h3>
                <p>
                  All vehicles featured in Apex Drive Simulator—including the <strong>Farazo 910</strong> and <strong>TrizenR</strong>—are fictional game cars created for entertainment purposes and are not affiliated with or endorsed by any real-world automaker.
                </p>
              </section>
              <section className="space-y-1">
                <h3 className="text-sm font-semibold text-white">2. Online Conduct</h3>
                <p>
                  When using online multiplayer rooms, friend requests, or room chat, keep messages respectful and do not share personal information, abusive language, spam, or attempts to disrupt service.
                </p>
              </section>
              <section className="space-y-1">
                <h3 className="text-sm font-semibold text-white">3. Optional Purchases &amp; Availability</h3>
                <p>
                  Optional supporter packs, ad-free upgrades, or tips are processed by the linked third-party payment provider under their checkout and refund terms. The game is provided &ldquo;as is&rdquo; without warranties of uninterrupted online availability.
                </p>
              </section>
            </>
          )}

          {tab === 'licenses' && (
            <>
              <section className="space-y-1">
                <h3 className="text-sm font-semibold text-white">Original Procedural Assets</h3>
                <p>
                  All 3D vehicle meshes, city &amp; coastal environment geometry, surface textures, dashboard clusters, sound synthesis (Web Audio), and UI components in Apex Drive Simulator are procedurally generated in code without third-party game rips, stock audio samples, or real-world automaker logos.
                </p>
              </section>
              <section className="space-y-1">
                <h3 className="text-sm font-semibold text-white">Open-Source Libraries</h3>
                <ul className="list-disc list-inside space-y-1 text-slate-300">
                  <li>React &amp; React DOM (MIT License)</li>
                  <li>Three.js (MIT License)</li>
                  <li>Vite &amp; vite-plugin-pwa (MIT License)</li>
                  <li>Tailwind CSS (MIT License)</li>
                  <li>Lucide Icons (ISC License)</li>
                  <li>Express &amp; ws (MIT License)</li>
                  <li>Firebase JavaScript SDK (Apache License 2.0)</li>
                </ul>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
