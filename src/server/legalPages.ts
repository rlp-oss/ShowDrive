const SITE_URL = (process.env.APP_URL || 'https://showdrive.ca').replace(/\/+$/, '');
const SUPPORT_EMAIL = 'contact@showdrive.ca';
const PRIVACY_EMAIL = 'privacy@showdrive.ca';
const SUPPORT_PHONE = '+1 (587) 859-7208';
const SUPPORT_PHONE_HREF = 'tel:+15878597208';
const MAILING_ADDRESS = '5919 61 Avenue, Red Deer, Alberta, T4N 4W9, Canada';
const LAST_UPDATED = 'December 16, 2026';

function renderLegalShell(params: {
  title: string;
  description: string;
  canonicalPath: string;
  activeNav: 'support' | 'privacy' | 'terms';
  bodyHtml: string;
}): string {
  const canonical = `${SITE_URL}${params.canonicalPath}`;
  const navLink = (href: string, label: string, key: 'support' | 'privacy' | 'terms') => {
    const active = params.activeNav === key;
    return `<a href="${href}" style="color:${active ? '#22d3ee' : '#a3a3a3'};text-decoration:none;font-weight:${active ? '600' : '500'};font-size:14px;">${label}</a>`;
  };

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${params.title} | ShowDrive</title>
  <meta name="description" content="${params.description}" />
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
  <style>
    :root { color-scheme: dark; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, Helvetica, Arial, sans-serif;
      background: #09090b;
      color: #e5e5e5;
      line-height: 1.65;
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
      font-weight: 700;
      font-size: 16px;
      letter-spacing: -0.01em;
    }
    .brand img {
      width: 30px;
      height: 30px;
      border-radius: 7px;
      object-fit: cover;
      border: 1px solid #262626;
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
    }
    .btn:hover { background: #06b6d4; }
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
        <img src="/showdrive-logo.jpg" alt="ShowDrive" />
        <span>ShowDrive</span>
      </a>
      <nav class="nav" aria-label="Legal and Support Navigation">
        ${navLink('/support', 'Support', 'support')}
        ${navLink('/privacy-policy', 'Privacy Policy', 'privacy')}
        ${navLink('/terms-of-service', 'Terms of Service', 'terms')}
        <a href="/" style="color:#ffffff;text-decoration:none;font-size:13px;font-weight:600;padding:6px 12px;border-radius:7px;border:1px solid #404040;">Open App</a>
      </nav>
    </div>
  </header>
  <main>
    ${params.bodyHtml}
    <footer>
      <div>&copy; 2026 ShowDrive &middot; Red Deer, Alberta, Canada</div>
      <div style="display:flex;gap:14px;">
        <a href="/support">Support</a>
        <a href="/privacy-policy">Privacy</a>
        <a href="/terms-of-service">Terms</a>
      </div>
    </footer>
  </main>
</body>
</html>`;
}

export function renderSupportPageHtml(): string {
  return renderLegalShell({
    title: 'Customer Support',
    description:
      'Get billing, account, subscription, and technical support for ShowDrive (Red Deer, Alberta, Canada).',
    canonicalPath: '/support',
    activeNav: 'support',
    bodyHtml: `
      <h1>ShowDrive Customer Support</h1>
      <p class="meta">ShowDrive &middot; Last updated ${LAST_UPDATED}</p>

      <p>Need help with your ShowDrive account, subscription billing, live DJ/karaoke booth setup, or a charge on your statement? Reach our Canadian support team directly using any method below.</p>

      <div class="grid">
        <div class="panel" style="margin:0;">
          <div class="label">Customer Support Email</div>
          <div class="value"><a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a></div>
          <p style="font-size:13px;color:#a3a3a3;margin:8px 0 0;">Typical response time: within 1 business day.</p>
        </div>
        <div class="panel" style="margin:0;">
          <div class="label">Support Phone</div>
          <div class="value"><a href="${SUPPORT_PHONE_HREF}">${SUPPORT_PHONE}</a></div>
          <p style="font-size:13px;color:#a3a3a3;margin:8px 0 0;">Mountain Time (Alberta, Canada).</p>
        </div>
        <div class="panel" style="margin:0;">
          <div class="label">Privacy &amp; Data Requests</div>
          <div class="value"><a href="mailto:${PRIVACY_EMAIL}">${PRIVACY_EMAIL}</a></div>
          <p style="font-size:13px;color:#a3a3a3;margin:8px 0 0;">PIPEDA, CASL &amp; account deletion inquiries.</p>
        </div>
      </div>

      <div class="panel">
        <div class="label">Mailing Address</div>
        <div class="value">ShowDrive</div>
        <p style="margin:4px 0 0;">${MAILING_ADDRESS}</p>
      </div>

      <h2>Billing, Subscriptions &amp; Refunds</h2>
      <ul>
        <li><strong>Manage or Cancel Anytime:</strong> Sign in at <a href="${SITE_URL}">${SITE_URL}</a>, open <strong>Settings &rarr; Profile &amp; Account &rarr; Manage Plan &amp; Billing</strong> to update your payment method, download invoices, or cancel renewal directly via Stripe.</li>
        <li><strong>Free Trials:</strong> Trial subscriptions can be cancelled before the trial ends with zero charge.</li>
        <li><strong>Refunds &amp; Billing Disputes:</strong> If you were billed unexpectedly or have a question about a ShowDrive charge, email <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a> or call <a href="${SUPPORT_PHONE_HREF}">${SUPPORT_PHONE}</a> with your account email and charge date. We review and resolve refund requests promptly in accordance with our <a href="/terms-of-service">Terms of Service</a>.</li>
      </ul>

      <h2>Technical &amp; Live Show Help</h2>
      <ul>
        <li><strong>Audio, Karaoke, Room Tuning &amp; Stage Output:</strong> Check Settings &rarr; Screen &amp; Stage and Offline &amp; Network inside ShowDrive for HDMI split-screen routing, Beat Grid &amp; Auto Room Tuning EQ, CDG+MP3 library indexing, and offline booth caching.</li>
        <li><strong>Sunday Original Sessions &amp; Live Jam Recording:</strong> Manage original song submissions, automated copyright scans, slot timing, multi-input audio/camera patchbay routing, and recording time limits inside the Host Mini-DAW. Session notifications and approvals are sent via <a href="mailto:sales@showdrive.ca">sales@showdrive.ca</a>.</li>
        <li><strong>Host Roster &amp; Venue Codes:</strong> Venue admins can issue or rotate Host Access Passes and manage weekly schedules under Settings &rarr; Host Roster and Host Schedule.</li>
        <li><strong>Account Data Export &amp; Deletion:</strong> Export your account data (JSON) or permanently delete your account anytime inside Settings &rarr; Data Management or by emailing <a href="mailto:${PRIVACY_EMAIL}">${PRIVACY_EMAIL}</a>.</li>
      </ul>

      <p style="margin-top:24px;"><a class="btn" href="/">Return to ShowDrive</a></p>
    `,
  });
}

export function renderPrivacyPolicyPageHtml(): string {
  return renderLegalShell({
    title: 'Privacy Policy',
    description:
      'ShowDrive Privacy Policy describing the personal information collected, how it is used, third-party disclosures, security safeguards, and Canadian PIPEDA/CASL rights.',
    canonicalPath: '/privacy-policy',
    activeNav: 'privacy',
    bodyHtml: `
      <h1>Privacy Policy</h1>
      <p class="meta">ShowDrive &middot; Effective ${LAST_UPDATED}</p>

      <p><strong>ShowDrive</strong> (&ldquo;we&rdquo;, &ldquo;us&rdquo;, or &ldquo;our&rdquo;) operates the ShowDrive platform at <a href="${SITE_URL}">${SITE_URL}</a>. This Privacy Policy explains what personal information we collect, how we use it, the parties to whom it may be disclosed, the method of disclosure, and the technical and organizational security practices we maintain to safeguard your information in accordance with Canada&rsquo;s <strong>PIPEDA</strong>, Alberta&rsquo;s <strong>PIPA</strong>, <strong>CASL</strong>, and Quebec&rsquo;s <strong>Law 25</strong>.</p>

      <h2>1. Information We Collect</h2>
      <ul>
        <li><strong>Account &amp; Host Profile Data:</strong> Display name, email address, optional phone number (for Venue Host Code / QR booth check-in), hashed password credentials, and role/permission settings.</li>
        <li><strong>Venue, Schedule &amp; Show Operations Data:</strong> Venue names, custom branding settings, host shift schedules, song queues, trivia/game scores, singer leaderboard handles, and local media catalog index metadata (file paths/titles stay on your local device unless you save playlist indexes).</li>
        <li><strong>Sunday Original Sessions &amp; Live Recording Data:</strong> When artists submit original songs or venues record live jams, we process band/artist names, submitted lyrics, ownership attestations, copyright screening results, recording slot metadata, and host-approved download or external cloud links.</li>
        <li><strong>Billing &amp; Subscription Metadata:</strong> Subscription tier, billing status, Stripe customer/subscription IDs, and Canadian tax/invoice metadata. <strong>We do not collect, process, or store raw credit card numbers or CVV codes</strong> on our servers; payment card details are entered directly into Stripe&rsquo;s PCI-DSS Level 1 checkout.</li>
        <li><strong>Technical &amp; Security Telemetry:</strong> Basic HTTP request metadata (IP address for rate-limiting and fraud prevention, session tokens, and WebSocket connection state).</li>
      </ul>

      <h2>2. How We Use Your Information</h2>
      <ul>
        <li>To authenticate users, run unified dual-deck DJ, karaoke, room tuning, trivia, and interactive stage shows, operate the Sunday Original Sessions &amp; Live Jam Mini-DAW, and synchronize host schedules across venues.</li>
        <li>To process subscription payments, trials, renewals, invoices, and Canadian tax compliance via Stripe.</li>
        <li>To deliver transactional account, support, and Sunday Original Session approval/denial messages (via <code>sales@showdrive.ca</code>) and (only with explicit opt-in consent under CASL) promotional updates, which you may unsubscribe from at any time.</li>
        <li>To detect abuse, enforce rate limits, prevent unauthorized access, and comply with applicable Canadian legal obligations.</li>
      </ul>

      <h2>3. Parties to Whom Information Is Disclosed &amp; Method of Disclosure</h2>
      <p>We <strong>never sell or rent</strong> your personal information to third-party data brokers or advertisers. We disclose personal information only to trusted infrastructure and service providers strictly necessary to operate ShowDrive, always transmitted over <strong>encrypted HTTPS / TLS</strong> server-to-server APIs or authenticated sessions:</p>
      <ul>
        <li><strong>Stripe, Inc. (Payment Processing):</strong> Receives billing email, subscription metadata, and payment method details entered directly by you via Stripe Checkout / Billing Portal to process payments, detect fraud, and issue receipts.</li>
        <li><strong>Canner Cloud Hosting &amp; Managed PostgreSQL (Canadian Infrastructure):</strong> Hosts our application servers and encrypted database snapshots in Canada to deliver low-latency real-time shows and persistent account storage.</li>
        <li><strong>Google LLC (Optional Google Sign-In):</strong> Used only if you explicitly choose &ldquo;Sign in with Google&rdquo; via standard OAuth 2.0 to verify your email identity.</li>
        <li><strong>Venue Administrators (Within Your Organization):</strong> If you are an Assigned Show Host on a venue&rsquo;s roster, your venue administrator can view your name, roster contact info, and shift confirmation status.</li>
        <li><strong>Legal Requirements:</strong> We may disclose information if required by a valid Canadian court order, subpoena, or statutory obligation.</li>
      </ul>

      <h2>4. Security Practices &amp; Safeguards</h2>
      <p>We implement layered administrative, technical, and physical safeguards designed to protect personal information against unauthorized access, alteration, disclosure, or destruction:</p>
      <ul>
        <li><strong>Encryption in Transit:</strong> All web, API, webhook, and WebSocket traffic is encrypted using HTTPS / TLS (<code>wss://</code>) with strict security headers.</li>
        <li><strong>Encryption at Rest &amp; Credential Protection:</strong> Sensitive user fields are encrypted using AES-256-GCM; passwords are protected with salted cryptographic hashing (never stored in plaintext); sessions use signed JWT tokens.</li>
        <li><strong>Access Control &amp; Isolation:</strong> Role-based access control separates Master Admins, Assigned Show Hosts, and Guest sessions; administrative mutations require verified server-side authorization.</li>
        <li><strong>Abuse Protection &amp; Backups:</strong> Rate limiting, webhook signature verification, origin checks, and automated PostgreSQL backups protect availability and data integrity.</li>
      </ul>

      <h2>5. Retention, Data Portability &amp; Your Privacy Rights</h2>
      <ul>
        <li><strong>Access &amp; Portability:</strong> Signed-in users can export a complete JSON copy of their account data anytime under <strong>Settings &rarr; Data Management</strong> or by emailing our Privacy Officer.</li>
        <li><strong>Correction &amp; Deletion:</strong> You may update your display name/settings or permanently delete your account at any time inside ShowDrive, or request erasure via email. We retain billing/invoice records only as long as required under Canadian tax law.</li>
        <li><strong>CASL Consent Control:</strong> You may opt in or withdraw marketing consent at any time in your account settings or by replying <code>UNSUBSCRIBE</code>.</li>
      </ul>

      <h2>6. Privacy Officer Contact</h2>
      <div class="panel">
        <p style="margin:0 0 6px;"><strong>Privacy Officer &mdash; ShowDrive</strong></p>
        <p style="margin:0 0 4px;">Email: <a href="mailto:${PRIVACY_EMAIL}">${PRIVACY_EMAIL}</a> &middot; Support: <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a></p>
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
      'Terms of Service for ShowDrive live DJ, karaoke, crowd trivia, and venue recording studio software in Alberta, Canada.',
    canonicalPath: '/terms-of-service',
    activeNav: 'terms',
    bodyHtml: `
      <h1>Terms of Service</h1>
      <p class="meta">ShowDrive &middot; Effective ${LAST_UPDATED}</p>

      <p>Welcome to <strong>ShowDrive</strong> (<a href="${SITE_URL}">${SITE_URL}</a>), based in Red Deer, Alberta, Canada. By creating an account, subscribing, or using ShowDrive, you agree to these Terms of Service and our <a href="/privacy-policy">Privacy Policy</a>.</p>

      <h2>1. Description of Service</h2>
      <p>ShowDrive is a web-based live entertainment hosting and venue recording platform providing a unified dual-deck DJ &amp; karaoke console, Beat Grid synchronization, Auto Room Tuning, 5-stem AI isolation, Sunday Original Sessions with copyright screening, auto-sync phone video capture, an Internal Mini-DAW &amp; multi-input jam patchbay, interactive crowd trivia, stage screen routing, and host scheduling tools.</p>

      <h2>2. Subscriptions, Free Trials &amp; Billing</h2>
      <ul>
        <li><strong>Pricing &amp; Currency:</strong> Paid plans are billed in Canadian Dollars (CAD) on a recurring monthly or annual basis through our payment processor, <strong>Stripe</strong>, plus applicable Canadian federal/provincial taxes (GST/HST/PST/QST).</li>
        <li><strong>Free Trials:</strong> Promotional trials automatically convert to the selected paid plan at the end of the trial unless cancelled beforehand.</li>
        <li><strong>Cancellation:</strong> You may cancel your subscription at any time via <strong>Settings &rarr; Manage Plan &amp; Billing</strong>. Cancellation stops future renewals; access continues through the end of the current paid billing period.</li>
        <li><strong>Refunds:</strong> If you experience a billing error, duplicate charge, or technical issue preventing use of ShowDrive, contact <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a> within 14 days of the charge for review.</li>
      </ul>

      <h2>3. User Media, Original Recording Rights &amp; Public Performance Licensing</h2>
      <ul>
        <li><strong>Your Media Library:</strong> ShowDrive is a playback, indexing, recording, and hosting software tool. ShowDrive does not sell, distribute, or grant commercial music/karaoke copyright licenses. You represent that you own or hold valid rights to any local audio, video, CDG+MP3, WAV, or ZIP files you load into ShowDrive.</li>
        <li><strong>Sunday Original Sessions &amp; Live Band Recording:</strong> Recording features in ShowDrive (including Sunday Original Sessions, Auto-Sync Phone Video, and Multi-Input Live Jam Recording) are strictly intended for original artist-owned compositions or performances for which all required mechanical, synchronization, and master rights have been cleared. Automated copyright screening is provided as an operational aid and does not constitute legal advice; performers and venues remain responsible for verifying ownership and rights before recording or distributing audio/video masters.</li>
        <li><strong>Venue &amp; Public Performance Compliance:</strong> Hosts and venues are solely responsible for maintaining applicable public performance and mechanical/reproduction licenses required in their jurisdiction (for example, <strong>SOCAN</strong>, <strong>Re:Sound / Entandem</strong>, and <strong>AVLA / Connect</strong> in Canada, or <strong>ASCAP / BMI / SESAC / GMR</strong> in the United States).</li>
      </ul>

      <h2>4. Acceptable Use &amp; Account Security</h2>
      <ul>
        <li>You are responsible for safeguarding your login credentials, Venue Host Codes, and QR access passes.</li>
        <li>You agree not to abuse, reverse-engineer, disrupt, scrape, or attempt unauthorized access to ShowDrive&rsquo;s servers, APIs, or other venues&rsquo; data.</li>
        <li>We reserve the right to suspend accounts involved in fraud, abuse, unlawful content, or violation of these Terms.</li>
      </ul>

      <h2>5. Intellectual Property</h2>
      <p>All ShowDrive software, user interfaces, graphics, logos, trivia question sets, and trademarks are the property of ShowDrive or its licensors. You retain full ownership of your own venue branding, media libraries, and customer data.</p>

      <h2>6. Disclaimer &amp; Limitation of Liability</h2>
      <p>ShowDrive is provided on an &ldquo;as is&rdquo; and &ldquo;as available&rdquo; basis. While we design ShowDrive for live booth stability (including offline caching), we cannot guarantee uninterrupted internet connectivity or zero hardware/browser defects at live venues. To the maximum extent permitted by Canadian law, ShowDrive&rsquo;s aggregate liability for any claim arising out of or relating to ShowDrive is limited to the subscription fees you paid to us during the three (3) months preceding the claim.</p>

      <h2>7. Governing Law</h2>
      <p>These Terms are governed by the laws of the <strong>Province of Alberta</strong> and the federal laws of <strong>Canada</strong> applicable therein, without regard to conflict-of-law principles.</p>

      <h2>8. Contact Us</h2>
      <div class="panel">
        <p style="margin:0 0 6px;"><strong>ShowDrive</strong></p>
        <p style="margin:0 0 4px;">Support: <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a> &middot; Phone: <a href="${SUPPORT_PHONE_HREF}">${SUPPORT_PHONE}</a></p>
        <p style="margin:0;">Address: ${MAILING_ADDRESS}</p>
      </div>
    `,
  });
}
