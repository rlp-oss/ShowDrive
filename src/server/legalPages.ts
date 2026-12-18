const SITE_URL = 'https://showdrive.ca';
const SUPPORT_EMAIL = 'contact@showdrive.ca';
const PRIVACY_EMAIL = 'privacy@showdrive.ca';
const SALES_EMAIL = 'sales@showdrive.ca';
const SUPPORT_PHONE = '+1 (587) 859-7208';
const SUPPORT_PHONE_HREF = 'tel:+15878597208';
const MAILING_ADDRESS = '5919 61 Avenue, Red Deer, Alberta, T4N 4W9, Canada';
const LAST_UPDATED = 'December 16, 2026';

const SHOWDRIVE_INLINE_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="32" height="32" fill="none" aria-hidden="true">
  <defs>
    <linearGradient id="sd-cyan" x1="18" y1="18" x2="60" y2="102" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#38bdf8"/>
      <stop offset="55%" stop-color="#06b6d4"/>
      <stop offset="100%" stop-color="#0284c7"/>
    </linearGradient>
    <linearGradient id="sd-amber" x1="60" y1="18" x2="102" y2="102" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#fde047"/>
      <stop offset="52%" stop-color="#f59e0b"/>
      <stop offset="100%" stop-color="#ea580c"/>
    </linearGradient>
    <linearGradient id="sd-play" x1="42" y1="30" x2="90" y2="90" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="55%" stop-color="#e5e7eb"/>
      <stop offset="100%" stop-color="#cbd5e1"/>
    </linearGradient>
  </defs>
  <path d="M 56.5 14.1 A 46 46 0 0 0 56.5 105.9" stroke="url(#sd-cyan)" stroke-width="10.5" stroke-linecap="round"/>
  <path d="M 63.5 14.1 A 46 46 0 0 1 63.5 105.9" stroke="url(#sd-amber)" stroke-width="10.5" stroke-linecap="round"/>
  <path d="M 43 32.5 C 43 29.4 46.3 27.5 49 29 L 91.5 55.6 C 94 57.2 94 62.8 91.5 64.4 L 49 91 C 46.3 92.5 43 90.6 43 87.5 Z" fill="url(#sd-play)"/>
  <g fill="#18181b" stroke="#18181b" stroke-linecap="round" stroke-linejoin="round">
    <rect x="52.2" y="45.2" width="11.6" height="17.2" rx="5.8" stroke="none"/>
    <path d="M 49.4 57.6 A 8.6 8.6 0 0 0 66.6 57.6" fill="none" stroke-width="2.3"/>
    <line x1="58" y1="66.2" x2="58" y2="71.8" stroke-width="2.5"/>
    <line x1="52.8" y1="72.4" x2="63.2" y2="72.4" stroke-width="2.6"/>
  </g>
</svg>`;

function renderLegalShell(params: {
  title: string;
  description: string;
  canonicalPath: string;
  activeNav: 'contact' | 'privacy' | 'terms';
  schemaType: 'ContactPage' | 'WebPage';
  bodyHtml: string;
}): string {
  const canonical = `${SITE_URL}${params.canonicalPath}`;
  const navLink = (href: string, label: string, key: 'contact' | 'privacy' | 'terms') => {
    const active = params.activeNav === key;
    return `<a href="${href}" style="color:${active ? '#22d3ee' : '#a3a3a3'};text-decoration:none;font-weight:${active ? '600' : '500'};font-size:14px;">${label}</a>`;
  };

  const structuredData = JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${SITE_URL}/#organization`,
        name: 'ShowDrive',
        legalName: 'ShowDrive',
        url: `${SITE_URL}/`,
        email: SUPPORT_EMAIL,
        telephone: '+1-587-859-7208',
        address: {
          '@type': 'PostalAddress',
          streetAddress: '5919 61 Avenue',
          addressLocality: 'Red Deer',
          addressRegion: 'AB',
          postalCode: 'T4N 4W9',
          addressCountry: 'CA',
        },
      },
      {
        '@type': params.schemaType,
        '@id': `${canonical}#webpage`,
        url: canonical,
        name: `${params.title} | ShowDrive`,
        description: params.description,
        isPartOf: { '@id': `${SITE_URL}/#organization` },
        inLanguage: 'en-CA',
      },
    ],
  });

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${params.title} | ShowDrive</title>
  <meta name="description" content="${params.description}" />
  <meta name="author" content="ShowDrive" />
  <meta name="robots" content="index, follow" />
  <link rel="canonical" href="${canonical}" />
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="ShowDrive" />
  <meta property="og:locale" content="en_CA" />
  <meta property="og:title" content="${params.title} | ShowDrive" />
  <meta property="og:description" content="${params.description}" />
  <meta property="og:url" content="${canonical}" />
  <meta property="og:image" content="${SITE_URL}/showdrive-logo.jpg" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${params.title} | ShowDrive" />
  <meta name="twitter:description" content="${params.description}" />
  <meta name="twitter:image" content="${SITE_URL}/showdrive-logo.jpg" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Space+Grotesk:wght@500;600;700&display=swap" rel="stylesheet" />
  <script type="application/ld+json">${structuredData}</script>
  <style>
    :root { color-scheme: dark; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      background: #09090b;
      color: #e5e5e5;
      line-height: 1.65;
    }
    h1, h2, h3 {
      font-family: "Space Grotesk", "Plus Jakarta Sans", sans-serif;
    }
    a { color: #22d3ee; }
    a:hover { color: #67e8f9; }
    .topbar {
      border-bottom: 1px solid #262626;
      background: #0a0a0c;
      position: sticky;
      top: 0;
      z-index: 10;
    }
    .topbar-inner {
      max-width: 880px;
      margin: 0 auto;
      padding: 14px 20px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
    }
    .brand {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      text-decoration: none;
      color: #ffffff;
      font-weight: 800;
      font-size: 17px;
      letter-spacing: -0.02em;
    }
    .nav {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 18px;
    }
    main {
      max-width: 880px;
      margin: 0 auto;
      padding: 40px 20px 64px;
    }
    h1 {
      font-size: 28px;
      line-height: 1.2;
      color: #ffffff;
      margin: 0 0 8px;
      letter-spacing: -0.02em;
    }
    .meta {
      font-size: 13px;
      color: #a3a3a3;
      margin: 0 0 32px;
      padding-bottom: 20px;
      border-bottom: 1px solid #262626;
    }
    h2 {
      font-size: 18px;
      color: #ffffff;
      margin: 30px 0 10px;
      letter-spacing: -0.01em;
    }
    p { margin: 0 0 14px; color: #d4d4d4; font-size: 15px; }
    ul { margin: 0 0 16px; padding-left: 20px; color: #d4d4d4; font-size: 15px; }
    li { margin-bottom: 6px; }
    .panel {
      background: #111114;
      border: 1px solid #262626;
      border-radius: 12px;
      padding: 20px 22px;
      margin: 20px 0;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
      gap: 14px;
      margin: 20px 0;
    }
    .label {
      font-size: 12px;
      color: #a3a3a3;
      margin-bottom: 4px;
    }
    .value {
      font-size: 15px;
      color: #ffffff;
      font-weight: 600;
      word-break: break-word;
    }
    .btn {
      display: inline-block;
      background: #0891b2;
      color: #ffffff !important;
      text-decoration: none;
      font-weight: 600;
      font-size: 14px;
      padding: 10px 18px;
      border-radius: 8px;
      border: 0;
      cursor: pointer;
    }
    .btn:hover { background: #06b6d4; }
    .field {
      width: 100%;
      background: #09090b;
      border: 1px solid #303036;
      border-radius: 8px;
      padding: 10px 12px;
      color: #ffffff;
      font-size: 14px;
      font-family: inherit;
    }
    .field:focus {
      outline: 2px solid #22d3ee;
      border-color: #22d3ee;
    }
    footer {
      border-top: 1px solid #262626;
      margin-top: 48px;
      padding-top: 22px;
      font-size: 13px;
      color: #737373;
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 12px;
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="topbar-inner">
      <a class="brand" href="/">
        ${SHOWDRIVE_INLINE_LOGO_SVG}
        <span>ShowDrive</span>
      </a>
      <nav class="nav" aria-label="Legal and Support Navigation">
        ${navLink('/contact', 'Contact &amp; Support', 'contact')}
        ${navLink('/privacy-policy', 'Privacy Policy', 'privacy')}
        ${navLink('/terms-of-service', 'Terms of Service', 'terms')}
        <a href="/" style="color:#ffffff;text-decoration:none;font-size:13px;font-weight:600;padding:6px 12px;border-radius:7px;border:1px solid #404040;">Open ShowDrive</a>
      </nav>
    </div>
  </header>
  <main>
    ${params.bodyHtml}
    <footer>
      <div>&copy; 2026 ShowDrive &middot; Red Deer, Alberta, Canada</div>
      <div style="display:flex;gap:14px;flex-wrap:wrap;">
        <a href="/contact">Contact &amp; Support</a>
        <a href="/privacy-policy">Privacy Policy</a>
        <a href="/terms-of-service">Terms of Service</a>
      </div>
    </footer>
  </main>
</body>
</html>`;
}

export function renderSupportPageHtml(canonicalPath: '/support' | '/contact' = '/contact'): string {
  return renderLegalShell({
    title: 'Contact & Customer Support',
    description:
      'Contact ShowDrive in Red Deer, Alberta, Canada for DJ & karaoke booth support, External DAW Bridge help, Stripe Connect Express engineer payouts, billing, and privacy requests.',
    canonicalPath,
    activeNav: 'contact',
    schemaType: 'ContactPage',
    bodyHtml: `
      <h1>Contact ShowDrive &amp; Customer Support</h1>
      <p class="meta">ShowDrive &middot; Red Deer, Alberta, Canada &middot; Last updated ${LAST_UPDATED}</p>

      <p>Need help with your <strong>ShowDrive</strong> account, subscription billing, dual-deck DJ/karaoke booth setup, External DAW Bridge routing, or contractor engineer payouts? Contact our Canadian team directly below.</p>

      <div class="grid">
        <div class="panel" style="margin:0;">
          <div class="label">General &amp; Technical Support</div>
          <div class="value"><a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a></div>
          <p style="font-size:13px;color:#a3a3a3;margin:8px 0 0;">Typical response time: within 1 business day.</p>
        </div>
        <div class="panel" style="margin:0;">
          <div class="label">Billing, Venues &amp; Recording Sessions</div>
          <div class="value"><a href="mailto:${SALES_EMAIL}">${SALES_EMAIL}</a></div>
          <p style="font-size:13px;color:#a3a3a3;margin:8px 0 0;">Subscriptions, Commercial plans &amp; escrow payout inquiries.</p>
        </div>
        <div class="panel" style="margin:0;">
          <div class="label">Privacy Officer (PIPEDA / Law 25 / CASL)</div>
          <div class="value"><a href="mailto:${PRIVACY_EMAIL}">${PRIVACY_EMAIL}</a></div>
          <p style="font-size:13px;color:#a3a3a3;margin:8px 0 0;">Data exports, account erasure &amp; consent requests.</p>
        </div>
      </div>

      <div class="grid">
        <div class="panel" style="margin:0;">
          <div class="label">Support Phone</div>
          <div class="value"><a href="${SUPPORT_PHONE_HREF}">${SUPPORT_PHONE}</a></div>
          <p style="font-size:13px;color:#a3a3a3;margin:8px 0 0;">Mountain Time (Alberta, Canada).</p>
        </div>
        <div class="panel" style="margin:0;">
          <div class="label">Mailing Address</div>
          <div class="value">ShowDrive</div>
          <p style="font-size:14px;color:#d4d4d4;margin:4px 0 0;">${MAILING_ADDRESS}</p>
        </div>
      </div>

      <h2>Send a Direct Message to ShowDrive</h2>
      <div class="panel">
        <form id="showdrive-contact-form" style="display:grid;gap:14px;">
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;">
            <div>
              <label for="sd-name" class="label" style="display:block;">Your Name</label>
              <input id="sd-name" name="name" type="text" class="field" placeholder="Your name or venue" required />
            </div>
            <div>
              <label for="sd-email" class="label" style="display:block;">Return Email</label>
              <input id="sd-email" name="email" type="email" class="field" placeholder="you@example.com" required />
            </div>
          </div>
          <div>
            <label for="sd-subject" class="label" style="display:block;">Topic</label>
            <select id="sd-subject" name="subject" class="field">
              <option value="General Support">General &amp; Booth Technical Support</option>
              <option value="External DAW Bridge & Local Setup">External DAW Bridge &amp; Local Installation</option>
              <option value="Billing & Refund Support">Billing, Subscriptions &amp; Refunds</option>
              <option value="Engineer Payouts & Recording Studio">Contractor Engineer Payouts &amp; Sunday Sessions</option>
              <option value="Privacy & Data Request">Privacy, PIPEDA / Law 25 &amp; CASL Request</option>
              <option value="Compliance / Copyright Inquiry">Copyright, Licensing &amp; Legal Notice</option>
            </select>
          </div>
          <div>
            <label for="sd-message" class="label" style="display:block;">Message</label>
            <textarea id="sd-message" name="message" rows="4" class="field" placeholder="Tell us how we can help..." minlength="10" required></textarea>
          </div>
          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">
            <span id="sd-contact-status" style="font-size:13px;color:#a3a3a3;"></span>
            <button type="submit" id="sd-submit-btn" class="btn">Send Message</button>
          </div>
        </form>
      </div>
      <script>
        (function () {
          var form = document.getElementById('showdrive-contact-form');
          var statusEl = document.getElementById('sd-contact-status');
          var btn = document.getElementById('sd-submit-btn');
          if (!form) return;
          form.addEventListener('submit', function (e) {
            e.preventDefault();
            statusEl.style.color = '#a3a3a3';
            statusEl.textContent = 'Sending...';
            btn.disabled = true;
            fetch('/api/privacy/contact', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                name: document.getElementById('sd-name').value.trim(),
                email: document.getElementById('sd-email').value.trim(),
                subject: document.getElementById('sd-subject').value,
                message: document.getElementById('sd-message').value.trim()
              })
            })
              .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, data: d }; }); })
              .then(function (res) {
                if (!res.ok) throw new Error((res.data && res.data.error) || 'Could not send message.');
                statusEl.style.color = '#34d399';
                statusEl.textContent = 'Message sent! Reference ID: ' + (res.data.referenceId || 'SUBMITTED');
                form.reset();
              })
              .catch(function (err) {
                statusEl.style.color = '#fb7185';
                statusEl.textContent = err.message || 'Could not send message. Please email ${SUPPORT_EMAIL}.';
              })
              .finally(function () { btn.disabled = false; });
          });
        })();
      </script>

      <h2>Billing, Subscriptions &amp; Refunds</h2>
      <ul>
        <li><strong>Manage or Cancel Anytime:</strong> Sign in at <a href="${SITE_URL}">${SITE_URL}</a> and open <strong>Settings &rarr; Profile &amp; Account &rarr; Manage Plan &amp; Billing</strong> to update payment methods, download CAD invoices, or cancel renewal directly via Stripe.</li>
        <li><strong>Free Trials:</strong> Host trial subscriptions can be cancelled before the trial ends with zero charge. Audience/guest participation is always 100% free.</li>
        <li><strong>Refunds &amp; Billing Disputes:</strong> Email <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a> or call <a href="${SUPPORT_PHONE_HREF}">${SUPPORT_PHONE}</a> with your account email and charge date within 14 days for prompt review under our <a href="/terms-of-service">Terms of Service</a>.</li>
      </ul>

      <h2>Booth, External DAW Bridge, OBS Studio &amp; Payout Support</h2>
      <ul>
        <li><strong>External DAW Bridge &amp; Automatic Local Booth Installer:</strong> Creates your <code>Documents/ShowDrive</code> workspace and installs <code>loopMIDI</code> / <code>VB-Cable</code> (Windows) or <code>IAC MIDI</code> / <code>BlackHole 2ch</code> (macOS) automatically so you can sync Ableton Live, Logic Pro, Pro Tools, REAPER, Studio One, FL Studio, or Cubase.</li>
        <li><strong>OBS Studio WebSocket v5 Pro Broadcast Bridge:</strong> Connect directly to OBS Studio 28+ (Port 4455) for remote scene switching, Auto-Scene transitions across Karaoke/DJ/Game Show modes, 1920&times;1080 Browser Source overlays, and synchronized OBS + DAW video recording.</li>
        <li><strong>Multi-Screen Stage Routing &amp; Identify Screens:</strong> Open <strong>Stage &amp; Video Outputs</strong> in ShowDrive to route up to 6 external HDMI/TV displays and click <strong>Identify Screens</strong> to verify lyrics vs. game show outputs in seconds.</li>
        <li><strong>Live Engineer Contracting, Agreements &amp; Stripe Connect Express:</strong> Set custom rates, toggle <strong>Go Live for Contracting</strong> to display your live pricing ticker in the Singer App, countersign two-party digital recording agreements, and export CRA Form T2125 CSV tax ledgers.</li>
        <li><strong>Account Data Export &amp; Erasure:</strong> Download a complete JSON copy of your data or permanently delete your account anytime inside <strong>Settings &rarr; Data Management</strong> or by emailing <a href="mailto:${PRIVACY_EMAIL}">${PRIVACY_EMAIL}</a>.</li>
      </ul>

      <p style="margin-top:24px;"><a class="btn" href="/">Return to ShowDrive</a></p>
    `,
  });
}

export function renderPrivacyPolicyPageHtml(): string {
  return renderLegalShell({
    title: 'Privacy Policy',
    description:
      'ShowDrive Privacy Policy describing personal information collected, External DAW Bridge & local drive processing, Stripe Connect Express payouts, security safeguards, and Canadian PIPEDA, Quebec Law 25 & CASL rights.',
    canonicalPath: '/privacy-policy',
    activeNav: 'privacy',
    schemaType: 'WebPage',
    bodyHtml: `
      <h1>ShowDrive Privacy Policy</h1>
      <p class="meta">ShowDrive &middot; Red Deer, Alberta, Canada &middot; Effective ${LAST_UPDATED}</p>

      <p><strong>ShowDrive</strong> (&ldquo;we&rdquo;, &ldquo;us&rdquo;, or &ldquo;our&rdquo;) operates the ShowDrive platform at <a href="${SITE_URL}">${SITE_URL}</a>. This Privacy Policy explains what personal information we collect, how we use it, the limited service providers to whom it may be disclosed, and the technical and organizational security safeguards we maintain in accordance with Canada&rsquo;s <strong>PIPEDA</strong>, Alberta&rsquo;s <strong>PIPA</strong>, British Columbia&rsquo;s <strong>PIPA</strong>, <strong>CASL</strong>, and Quebec&rsquo;s <strong>Law 25</strong>.</p>

      <h2>1. Information We Collect</h2>
      <ul>
        <li><strong>Account &amp; Host Profile Data:</strong> Display name, email address, optional phone number (for Venue Host Code / QR booth check-in), salted cryptographic password hashes, role/permission settings, and CASL consent timestamps.</li>
        <li><strong>Venue, Schedule &amp; Live Show Data:</strong> Venue names, branding settings, host shift schedules, karaoke song queues, anonymized crowd ratings, trivia/game scores, and singer leaderboard handles.</li>
        <li><strong>Local Media Vaults &amp; External DAW Bridge (Local-First Processing):</strong> When you mount local hard drives or link an external DAW (via Web MIDI and audio loopback), your raw local audio/video/CD+G files, MIDI signals, and real-time 5-stem AI processing remain on your local computer and browser IndexedDB cache. ShowDrive does not upload or harvest your private local DJ or karaoke library files to central servers.</li>
        <li><strong>Sunday Original Sessions &amp; Live Recording Data:</strong> When artists submit original songs or venues record live sessions, we process artist/band names, submitted lyrics, ownership attestations, automated copyright screening results, recording slot metadata, auto-synced phone video uploads, and host-approved master delivery links.</li>
        <li><strong>Billing, Subscriptions &amp; Contractor Engineer Payouts:</strong> Subscription tier, billing status, Stripe customer/subscription IDs, Stripe Connect Express account IDs, itemized session payout ledgers, and CRA T2125 export records. <strong>We do not collect, process, or store raw credit card numbers, CVV codes, or bank account credentials</strong> on ShowDrive servers; all payment and Canadian KYC bank onboarding data is entered directly into Stripe&rsquo;s PCI-DSS Level 1 interface.</li>
        <li><strong>Technical &amp; Security Telemetry:</strong> Minimal HTTP request metadata (IP address for rate-limiting and fraud prevention, session tokens, and WebSocket connection status). We deploy <strong>zero third-party advertising trackers or cross-site behavioral cookies</strong>.</li>
      </ul>

      <h2>2. How We Use Your Information</h2>
      <ul>
        <li>To authenticate users, run unified dual-deck DJ, karaoke, Beat Grid, Auto Room Tuning, multi-screen stage displays, crowd game shows, the Sunday Recording Suite, and the External DAW Bridge.</li>
        <li>To process CAD subscriptions, trials, invoices, Canadian sales taxes, artist recording escrow checkouts, and Stripe Connect Express payouts to independent contractor engineers.</li>
        <li>To deliver essential transactional account, support, and Sunday Original Session notifications (via <code>${SALES_EMAIL}</code> or <code>${SUPPORT_EMAIL}</code>) and, strictly with express unchecked-by-default CASL opt-in consent, optional product updates.</li>
        <li>To detect abuse, enforce rate limits, verify human registrations, and meet Canadian legal and tax recordkeeping obligations.</li>
      </ul>

      <h2>3. Service Providers &amp; Cross-Border Disclosure</h2>
      <p>We <strong>never sell, rent, or trade</strong> personal information to data brokers or ad networks. Information is shared only over encrypted <strong>HTTPS / TLS</strong> connections with vetted infrastructure providers strictly required to deliver ShowDrive:</p>
      <ul>
        <li><strong>Stripe, Inc. (Payments &amp; Stripe Connect Express Payouts):</strong> Processes subscriptions, artist session escrow checkouts, Canadian KYC identity/bank verification for contractor engineers, and automatic payout transfers.</li>
        <li><strong>Canner Cloud Hosting &amp; Managed PostgreSQL (Canadian Infrastructure):</strong> Hosts ShowDrive servers and encrypted database storage in Canada.</li>
        <li><strong>Google LLC (Optional Google Sign-In, Read-Only Host Drive Vaults &amp; YouTube IFrame API):</strong> Used only when you explicitly sign in with Google, scan a read-only Host Google Drive folder, or search/play official YouTube embeds.</li>
        <li><strong>Venue Administrators (Within Your Organization):</strong> If you are an Assigned Show Host on a venue roster, your venue administrator can view your display name, roster contact info, and shift schedule status.</li>
        <li><strong>Legal Obligations:</strong> We may disclose information if required by a valid Canadian court order, subpoena, or statutory requirement.</li>
      </ul>

      <h2>4. Security Safeguards &amp; Breach Notification</h2>
      <ul>
        <li><strong>Encryption in Transit &amp; at Rest:</strong> All HTTP, API, webhook, and WebSocket (<code>wss://</code>) traffic uses TLS encryption. Passwords use salted <code>scrypt</code> cryptographic hashing and sensitive user profile data is encrypted at rest with <strong>AES-256-GCM</strong>.</li>
        <li><strong>Access Control &amp; Protection:</strong> Role-based access control isolates Master Admins, Venue Admins, Assigned Show Hosts, and Guest sessions; signed JWT cookies, CSRF/origin validation, rate limiting, and Stripe webhook signature checks protect every mutation.</li>
        <li><strong>Mandatory Breach Reporting:</strong> If a breach of security safeguards poses a real risk of significant harm (RROSH), ShowDrive follows PIPEDA and Quebec Law 25 notification rules by notifying affected individuals and the relevant Canadian privacy regulator (OPC / CAI) as soon as feasible.</li>
      </ul>

      <h2>5. Retention, Portability &amp; Your Canadian Privacy Rights</h2>
      <ul>
        <li><strong>Access &amp; Portability:</strong> Signed-in users can download a complete machine-readable JSON export of their account data anytime under <strong>Settings &rarr; Data Management</strong> or by emailing our Privacy Officer.</li>
        <li><strong>Correction &amp; Permanent Erasure:</strong> Update your profile or permanently delete your account (including automatic cancellation of recurring Stripe subscriptions) anytime inside ShowDrive or via email. Statutory billing/payout records are retained only as long as required under Canadian tax law (typically 6 years).</li>
        <li><strong>CASL Marketing Control:</strong> Withdraw marketing consent immediately in your account settings or by contacting <a href="mailto:${PRIVACY_EMAIL}">${PRIVACY_EMAIL}</a>.</li>
      </ul>

      <h2>6. Privacy Officer Contact</h2>
      <div class="panel">
        <p style="margin:0 0 6px;"><strong>Privacy Officer &mdash; ShowDrive</strong></p>
        <p style="margin:0 0 4px;">Privacy: <a href="mailto:${PRIVACY_EMAIL}">${PRIVACY_EMAIL}</a> &middot; Support: <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a></p>
        <p style="margin:0 0 4px;">Phone: <a href="${SUPPORT_PHONE_HREF}">${SUPPORT_PHONE}</a></p>
        <p style="margin:0;">Address: ${MAILING_ADDRESS}</p>
      </div>
    `,
  });
}

export function renderTermsOfServicePageHtml(): string {
  return renderLegalShell({
    title: 'Terms of Service',
    description:
      'Terms of Service for ShowDrive live DJ, karaoke, External DAW Bridge, contractor engineer payouts, crowd game shows, and venue recording studio software in Alberta, Canada.',
    canonicalPath: '/terms-of-service',
    activeNav: 'terms',
    schemaType: 'WebPage',
    bodyHtml: `
      <h1>ShowDrive Terms of Service</h1>
      <p class="meta">ShowDrive &middot; Red Deer, Alberta, Canada &middot; Effective ${LAST_UPDATED}</p>

      <p>Welcome to <strong>ShowDrive</strong> (<a href="${SITE_URL}">${SITE_URL}</a>), operated from Red Deer, Alberta, Canada. By creating an account, subscribing, booking a recording session, onboarding as a contractor engineer, or using ShowDrive, you agree to these Terms of Service and our <a href="/privacy-policy">Privacy Policy</a>.</p>

      <h2>1. Description of Service</h2>
      <p>ShowDrive is a live entertainment booth and venue recording platform providing a unified dual-deck DJ &amp; karaoke console, Beat Grid BPM sync, Frequency Analyzer &amp; Auto Room Tuning, real-time 5-stem AI audio isolation, Bring-Your-Own-Media (BYOM) local &amp; Google Drive indexing, multi-screen HDMI stage routing with Identify Screens verification, <strong>OBS Studio WebSocket v5</strong> multi-cam broadcast control and Browser Source feeds, interactive crowd game shows (Commercial Business plans), the Sunday Original Sessions &amp; Internal Mini-DAW Video Studio (Pro DJ/KJ and Commercial plans), <strong>Per-Engineer Live Contracting &amp; Two-Party Digital Agreements</strong>, and the <strong>External DAW Bridge</strong> (connecting user-owned third-party DAWs via Web MIDI and local audio loopback).</p>

      <h2>2. Subscriptions, 14-Day Free Trial, Pay-Per-Use &amp; CAD Pricing</h2>
      <ul>
        <li><strong>Free Guest Access:</strong> Audience members, karaoke singers, and trivia players access ShowDrive 100% free of charge with no credit card required.</li>
        <li><strong>14-Day Free Trial &amp; Metered Pay-Per-Use:</strong> Zero-cost booth features, OBS Studio WebSocket v5 connectivity, and automatic local MIDI/VB-Cable drivers remain unlocked for the full 14-day trial. Features with direct third-party API or cloud encoding costs (YouTube search/imports, AI Trivia, AI Copyright Scans, Song &amp; Video Recording exports, and AI Support) include free trial allowances; when a metered allowance is reached, only that feature locks unless unlocked via an optional Pay-Per-Use top-up pack or a paid Host subscription.</li>
        <li><strong>All-In CAD Host Pricing:</strong> Paid Host passes, Pay-Per-Use packs, and recurring monthly plans are billed in <strong>Canadian Dollars (CAD)</strong> via <strong>Stripe</strong>, with applicable Canadian federal/provincial sales taxes (GST/HST/PST/QST) shown clearly before checkout confirmation.</li>
        <li><strong>Plan Entitlements:</strong> Sunday Recording Suite &amp; External DAW Bridge features are included in Pro DJ &amp; Karaoke Host and Commercial Business plans (and metered during the 14-day trial); Interactive Crowd Game Shows &amp; Trivia are included in Commercial Business plans.</li>
        <li><strong>Cancellation &amp; Refunds:</strong> You may cancel recurring subscriptions anytime via <strong>Settings &rarr; Profile &amp; Account &rarr; Manage Plan &amp; Billing</strong>; access continues through the end of the paid cycle. For billing errors or technical issues preventing use of ShowDrive, contact <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a> within 14 days for review.</li>
      </ul>

      <h2>3. Contractor Engineer Marketplace, Two-Party Agreements, Escrow &amp; Taxes</h2>
      <ul>
        <li><strong>Independent Contractor Status &amp; Two-Party Digital Agreements:</strong> Audio/video engineers and hosts who set custom engineering fees, broadcast live offers in the Singer App, and execute Two-Party Recording Services Agreements with performers/bands act strictly as <strong>independent contractors</strong>, not employees, partners, or agents of ShowDrive. Performers retain 100% copyright ownership of their original works.</li>
        <li><strong>Pricing, Escrow &amp; Payout Release:</strong> Artists see an itemized CAD breakdown of ShowDrive&rsquo;s studio base fee and the engineer&rsquo;s custom fee before signing and at Stripe Checkout. Engineer fees are held in escrow through copyright screening and live capture so cancelled or copyright-declined bookings refund cleanly. Upon approved master delivery (or expiry of the delivery review window), 100% of the engineer&rsquo;s fee transfers via <strong>Stripe Connect Express</strong>. For deposit bookings, unpaid post-delivery balances past the stated balance deadline forfeit the deposit to the engineer.</li>
        <li><strong>Tax Responsibility (CRA Form T2125):</strong> ShowDrive provides downloadable CSV payout ledgers formatted to assist with Canadian <strong>CRA Form T2125</strong> bookkeeping, but engineers are solely responsible for reporting income, remitting applicable GST/HST/QST, and complying with all tax laws in their jurisdiction.</li>
      </ul>

      <h2>4. User Media, Original Recording Rights &amp; Public Performance Licensing</h2>
      <ul>
        <li><strong>Your Media Library (BYOM):</strong> ShowDrive is a playback, indexing, and routing tool—it does not sell, distribute, or grant commercial music or karaoke copyright licenses. You represent that you hold valid legal rights to all local or cloud files loaded into ShowDrive.</li>
        <li><strong>Sunday Original Sessions &amp; External DAW Recording:</strong> Recording and External DAW Bridge features are strictly intended for original artist-owned compositions or performances for which all mechanical, synchronization, and master rights are cleared. Automated copyright screening is an operational aid and not legal advice; performers, engineers, and venues remain solely responsible for verifying rights clearance.</li>
        <li><strong>Venue &amp; Public Performance Licences:</strong> Hosts and venues are solely responsible for maintaining required public performance licences (such as <strong>Entandem / SOCAN / Re:Sound</strong> in Canada, or <strong>ASCAP / BMI / SESAC / GMR</strong> in the United States) and complying with Canadian contest rules (including <em>Criminal Code</em> s. 206 skill-testing questions and <em>Competition Act</em> s. 74.06 disclosures) when awarding real prizes.</li>
      </ul>

      <h2>5. External DAWs, Local Bridge &amp; Third-Party Trademarks</h2>
      <p>ShowDrive&trade; and the ShowDrive logo are trademarks of ShowDrive. References to third-party DAWs, audio/MIDI drivers, hardware controllers, streaming platforms, and licensing agencies—including Ableton Live&reg;, Logic Pro&reg;, Pro Tools&reg;, REAPER&reg;, Studio One&reg;, FL Studio&reg;, Cubase&reg;, Nuendo&reg;, YouTube&reg;, Google Drive&reg;, Stripe&reg;, Pioneer DJ&reg;, Numark&reg;, Denon DJ&reg;, KaraFun&reg;, VirtualDJ&reg;, SOCAN&reg;, Re:Sound&reg;, and Entandem&reg;—are strictly nominative for interoperability and compatibility and imply no affiliation, sponsorship, or endorsement.</p>

      <h2>6. Acceptable Use &amp; Account Security</h2>
      <ul>
        <li>You are responsible for safeguarding your credentials, Venue Host Codes, QR access passes, and local desktop bridge installations.</li>
        <li>You agree not to abuse, scrape, reverse-engineer, disrupt, or attempt unauthorized access to ShowDrive servers, APIs, or other venues&rsquo; data.</li>
        <li>We may suspend or terminate accounts engaged in fraud, copyright abuse, unlawful conduct, or breach of these Terms.</li>
      </ul>

      <h2>7. Disclaimer &amp; Limitation of Liability</h2>
      <p>ShowDrive is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo;. While built for live booth resilience (including offline caching and local bridge tooling), we cannot guarantee uninterrupted venue internet connectivity or compatibility with every third-party hardware/DAW configuration. To the maximum extent permitted by Canadian law, ShowDrive&rsquo;s aggregate liability for any claim arising from or relating to ShowDrive is limited to the subscription fees you paid to ShowDrive during the three (3) months preceding the claim, without limiting non-waivable statutory rights under applicable Canadian provincial consumer protection legislation.</p>

      <h2>8. Governing Law</h2>
      <p>These Terms are governed by the laws of the <strong>Province of Alberta</strong> and the federal laws of <strong>Canada</strong> applicable therein, without regard to conflict-of-law principles.</p>

      <h2>9. Contact ShowDrive</h2>
      <div class="panel">
        <p style="margin:0 0 6px;"><strong>ShowDrive</strong></p>
        <p style="margin:0 0 4px;">Support: <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a> &middot; Privacy: <a href="mailto:${PRIVACY_EMAIL}">${PRIVACY_EMAIL}</a> &middot; Phone: <a href="${SUPPORT_PHONE_HREF}">${SUPPORT_PHONE}</a></p>
        <p style="margin:0;">Address: ${MAILING_ADDRESS}</p>
      </div>
    `,
  });
}
