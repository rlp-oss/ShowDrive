export interface CountryLicenseInfo {
  countryCode: string;
  countryName: string;
  flag: string;
  proOrganizations: Array<{
    name: string;
    acronym: string;
    role: string;
    url: string;
  }>;
  venueResponsibility: string;
  hostDjObligation: string;
  karaokeBackingTrackRules: string;
  tariffsAndPermits: string[];
  officialPortalUrl: string;
  stepsToCompliance: string[];
}

export interface StreamingPlatformLicenseInfo {
  platform: 'tiktok' | 'youtube' | 'twitch' | 'facebook';
  platformName: string;
  icon: string;
  summary: string;
  musicRightsModel: string;
  karaokeLivePolicy: string;
  recommendedSetup: string[];
  officialUrl: string;
}

export const COUNTRY_LICENSING_DATABASE: CountryLicenseInfo[] = [
  {
    countryCode: 'US',
    countryName: 'United States',
    flag: '🇺🇸',
    proOrganizations: [
      { name: 'American Society of Composers, Authors and Publishers', acronym: 'ASCAP', role: 'Composers, Songwriters & Publishers', url: 'https://www.ascap.com' },
      { name: 'Broadcast Music, Inc.', acronym: 'BMI', role: 'Songwriters & Publishers Blanket Public Performance', url: 'https://www.bmi.com' },
      { name: 'SESAC Performing Rights', acronym: 'SESAC', role: 'Music Performing Rights Organization', url: 'https://www.sesac.com' },
      { name: 'Global Music Rights', acronym: 'GMR', role: 'Independent PRO for premier catalogs', url: 'https://globalmusicrights.com' },
    ],
    venueResponsibility:
      'In the United States, commercial establishments (bars, restaurants, lounges, bowling alleys, event centers) bear primary legal responsibility under Section 106(4) of the U.S. Copyright Act to maintain blanket annual public performance licenses with ASCAP, BMI, SESAC, and GMR.',
    hostDjObligation:
      'Independent mobile DJs and KJ hosts performing in licensed commercial venues do not need their own venue licenses. However, mobile DJs performing at non-commercial spaces or corporate events where the venue lacks a blanket license should verify licensing with the event organizer. Furthermore, all karaoke backing tracks must be legally purchased and licensed (e.g., Sound-Choice, Sunfly, Karaoke Version).',
    karaokeBackingTrackRules:
      'Hosts must own certified digital tracks (MP3+G, MP4, WAV). Burning tracks from original discs to hard drives for 1-to-1 hosting is protected under traditional fair practice, provided original physical media is retained.',
    tariffsAndPermits: [
      'ASCAP General Licensing: Bars, Restaurants & Nightclubs License',
      'BMI Blanket License for Eating & Drinking Establishments',
      'SESAC Commercial Hospitality Agreement',
      'SoundExchange (for non-interactive digital webcasting only)',
    ],
    officialPortalUrl: 'https://www.ascap.com/music-users',
    stepsToCompliance: [
      'Step 1: Verify your venue has current ASCAP, BMI, and SESAC blanket licenses posted or on file.',
      'Step 2: Source all karaoke backing tracks through legitimate commercial providers with commercial synchronization rights.',
      'Step 3: If running private events (weddings, home parties), ensure private domestic exemption applies or event organizer procures an event permit.',
      'Step 4: Keep a verifiable catalog log of purchased MP3+G tracks on your host laptop.',
    ],
  },
  {
    countryCode: 'CA',
    countryName: 'Canada',
    flag: '🇨🇦',
    proOrganizations: [
      { name: 'Entandem (Joint SOCAN & Re:Sound Licensing)', acronym: 'Entandem', role: 'One-stop Music Licensing for Canadian Businesses', url: 'https://www.entandemlicensing.com' },
      { name: 'Society of Composers, Authors and Music Publishers of Canada', acronym: 'SOCAN', role: 'Performing Rights of Songwriters & Composers', url: 'https://www.socan.com' },
      { name: 'Re:Sound', acronym: 'Re:Sound', role: 'Performance Rights of Recording Artists & Record Labels', url: 'https://www.resound.ca' },
    ],
    venueResponsibility:
      'Under the Canadian Copyright Act, businesses that play recorded music or host live karaoke must be licensed through Entandem, which collects royalties on behalf of both SOCAN and Re:Sound.',
    hostDjObligation:
      'Canadian KJs and DJs performing at bars and banquet halls are covered by the venue’s Entandem Tariff 19 (Karaoke) and Tariff 21 (Recorded Music for Dancing). For mobile DJs hosting in un-licensed pop-up venues, an independent Connect Music / CPDL (Canadian Professional Disc Jockey Association) license is standard.',
    karaokeBackingTrackRules:
      'Under Canadian copyright law, commercial karaoke operators must possess legitimate copies of backing tracks. Connect Music Licensing issues reproduction licenses for DJ/KJ digital music hard drive storage.',
    tariffsAndPermits: [
      'SOCAN Tariff 19: Karaoke Bar & Restaurant Establishments',
      'Re:Sound Tariff 5.B: Karaoke & Recorded Music Accompaniment',
      'SOCAN Tariff 21: Recreational Facilities, Dance & Social Events',
      'Connect Music Digital DJ/KJ Reproduction License',
    ],
    officialPortalUrl: 'https://www.entandemlicensing.com',
    stepsToCompliance: [
      'Step 1: Check with venue management for active Entandem (SOCAN Tariff 19 & Re:Sound) certification.',
      'Step 2: If operating as an independent mobile entertainment company, register with CPDL or Connect Music.',
      'Step 3: Use legal commercial karaoke stem tracks with mechanical synchronization clearance.',
      'Step 4: Report performance playlists if the venue participates in automated SOCAN digital logging.',
    ],
  },
  {
    countryCode: 'UK',
    countryName: 'United Kingdom',
    flag: '🇬🇧',
    proOrganizations: [
      { name: 'PPL PRS Ltd (TheMusicLicence)', acronym: 'PPL PRS', role: 'Joint Public Performance Licensing for the UK', url: 'https://pplprs.co.uk' },
      { name: 'PRS for Music', acronym: 'PRS', role: 'Songwriters, Composers & Music Publishers', url: 'https://www.prsformusic.com' },
      { name: 'Phonographic Performance Limited', acronym: 'PPL', role: 'Record Companies & Performers', url: 'https://www.ppluk.com' },
    ],
    venueResponsibility:
      'In the UK, venues playing live or recorded music, hosting karaoke, or running quiz nights require "TheMusicLicence" from PPL PRS Ltd. This covers all copyright music played publicly on commercial premises.',
    hostDjObligation:
      'Mobile DJs and karaoke hosts who dub music from CDs/downloads to digital storage devices (laptops, USBs) to perform at venues must hold a ProDub License issued by PRS for Music.',
    karaokeBackingTrackRules:
      'Hosts must hold legitimate commercial track licenses from UK-authorized karaoke producers (e.g., Sunfly Karaoke, Mr Entertainer) and maintain a ProDub digital copying license.',
    tariffsAndPermits: [
      'TheMusicLicence: Hospitality, Pubs & Bars Tariff',
      'PRS for Music ProDub License (Digital DJ / KJ Track Storage)',
      'PPL Public Performance Tariff for Social Clubs & Venues',
    ],
    officialPortalUrl: 'https://pplprs.co.uk',
    stepsToCompliance: [
      'Step 1: Confirm the host venue displays an active TheMusicLicence certificate.',
      'Step 2: Obtain an annual ProDub license from PRS for Music if storing digital copies on your laptop.',
      'Step 3: Purchase professional Sunfly or licensed karaoke tracks with commercial UK usage rights.',
      'Step 4: Keep proof of ProDub licensing with your DJ equipment during live performances.',
    ],
  },
  {
    countryCode: 'AU',
    countryName: 'Australia & New Zealand',
    flag: '🇦🇺 / 🇳🇿',
    proOrganizations: [
      { name: 'OneMusic Australia', acronym: 'OneMusic AU', role: 'Joint APRA AMCOS & PPCA Licensing for Australia', url: 'https://onemusic.com.au' },
      { name: 'OneMusic New Zealand', acronym: 'OneMusic NZ', role: 'Joint APRA AMCOS & Recorded Music NZ', url: 'https://onemusicnz.com' },
      { name: 'APRA AMCOS', acronym: 'APRA AMCOS', role: 'Australasian Performing Right Association', url: 'https://apraamcos.com.au' },
    ],
    venueResponsibility:
      'Hospitality venues in Australia and New Zealand must hold a OneMusic Hospitality license covering both the composition (APRA AMCOS) and the sound recording (PPCA / Recorded Music NZ).',
    hostDjObligation:
      'Independent DJs and KJs copying sound recordings to hard drives for commercial public performance can obtain an APRA AMCOS Digital Copying / DJ License.',
    karaokeBackingTrackRules:
      'Commercial karaoke operators must ensure backing tracks are purchased from authorized distributors and digital media has reproduction clearance.',
    tariffsAndPermits: [
      'OneMusic Australia Hospitality & Dining Tariff',
      'OneMusic AU Karaoke & Recorded Music Addendum',
      'APRA AMCOS Audio-Visual & Digital Reproduction License',
      'OneMusic NZ Hospitality Bar & Restaurant Scheme',
    ],
    officialPortalUrl: 'https://onemusic.com.au',
    stepsToCompliance: [
      'Step 1: Ensure the venue holds a current OneMusic license covering interactive live entertainment.',
      'Step 2: Secure an APRA AMCOS DJ digital copying license for mobile laptops.',
      'Step 3: Source backing tracks from authorized commercial suppliers.',
    ],
  },
  {
    countryCode: 'EU',
    countryName: 'European Union (GEMA, SACEM, SGAE)',
    flag: '🇪🇺',
    proOrganizations: [
      { name: 'GEMA (Germany)', acronym: 'GEMA', role: 'Society for Musical Performing and Mechanical Reproduction', url: 'https://www.gema.de' },
      { name: 'SACEM (France)', acronym: 'SACEM', role: 'Society of Authors, Composers and Publishers of Music', url: 'https://www.sacem.fr' },
      { name: 'SGAE (Spain)', acronym: 'SGAE', role: 'General Society of Authors and Publishers', url: 'https://www.sgae.es' },
      { name: 'SIAE (Italy)', acronym: 'SIAE', role: 'Italian Society of Authors and Publishers', url: 'https://www.siae.it' },
    ],
    venueResponsibility:
      'Across the EU, member state laws require hospitality and event venues to contract with their national collecting society for public performance authorisations (e.g. GEMA Tariff M-V / VR-Ö in Germany, SACEM for France).',
    hostDjObligation:
      'DJs in several EU countries (notably Germany under GEMA Tariff VR-Ö) must pay a reproduction surcharge for digital hard-drive tracks used in commercial public performances.',
    karaokeBackingTrackRules:
      'Backing tracks must carry European mechanical rights clearance. Public broadcasting of lyrics screens is covered under the venue’s visual/performance blanket tariffs.',
    tariffsAndPermits: [
      'GEMA Tariff M-V (Live & Recorded Music Events)',
      'GEMA Tariff VR-Ö (DJ Track Reproduction on Storage Media)',
      'SACEM Forfait Bar / Restaurant & Soirées Karaoké',
      'SGAE Licencia para Establecimientos de Hostelería',
    ],
    officialPortalUrl: 'https://www.gema.de',
    stepsToCompliance: [
      'Step 1: Request confirmation of national PRO compliance from the venue owner.',
      'Step 2: Pay local DJ reproduction tariffs if required by your country’s collecting society (e.g., GEMA VR-Ö).',
      'Step 3: Maintain legitimate commercial invoices for your karaoke catalog.',
    ],
  },
];

export const STREAMING_PLATFORM_LICENSING: StreamingPlatformLicenseInfo[] = [
  {
    platform: 'tiktok',
    platformName: 'TikTok Live',
    icon: '📱',
    summary:
      'TikTok Live maintains broad blanket licenses with major and independent record labels. Creators hosting interactive karaoke and trivia shows on TikTok Live can engage viewers legally by following platform broadcast guidelines.',
    musicRightsModel:
      'TikTok pays blanket master and publishing royalties under its platform agreements. Using music within TikTok Live streams for non-branded entertainment is permitted, though background tracks from external mixing consoles may trigger automated muting if flagged as master recordings.',
    karaokeLivePolicy:
      'Singing live vocals over backing tracks or instrumental acoustic arrangements is widely celebrated on TikTok Live. Pure instrumental backing tracks (without lead studio vocals) rarely trigger muting because the live vocal performance creates a unique audio stream.',
    recommendedSetup: [
      'Use instrument-only karaoke stems without original studio vocals to prevent Content ID audio match triggers.',
      'Route your ShowDrive stage display to OBS using window capture for vertical stream broadcast.',
      'Pin the room code in your stream chat so viewers at home can submit requests and participate in trivia from their phones.',
      'Avoid commercial brand sponsorships unless tracks are sourced exclusively from the TikTok Commercial Music Library (CML).',
    ],
    officialUrl: 'https://www.tiktok.com/legal/commercial-music-library-user-terms',
  },
  {
    platform: 'youtube',
    platformName: 'YouTube Live',
    icon: '▶️',
    summary:
      'YouTube operates the industry standard Content ID automated copyright matching system. While live streaming, Content ID monitors streams in real-time.',
    musicRightsModel:
      'YouTube allows publishers to claim ad revenue rather than takedown streams. Covers of copyrighted compositions are widely supported under YouTube Music Publishing revenue share agreements.',
    karaokeLivePolicy:
      'Performing live vocals over licensed karaoke backing tracks is permitted. In most cases, publishers place a monetization claim on the archived VoD rather than terminating live streams. To avoid live muting, avoid broadcasting original studio master recordings.',
    recommendedSetup: [
      'Check your YouTube Studio Copyright status before each live stream.',
      'Credit original songwriters and performers in your stream description.',
      'Utilize the ShowDrive Stage Display overlay for lyrics and crowd leaderboard displays.',
      'Archive stream VoDs with monetization turned off or allow revenue sharing with publishers.',
    ],
    officialUrl: 'https://support.google.com/youtube/answer/2797370',
  },
  {
    platform: 'twitch',
    platformName: 'Twitch DJ & Live Music',
    icon: '🟣',
    summary:
      'Twitch launched the groundbreaking Twitch DJ Program in partnership with major music companies, providing a clear legal framework for DJs and live music creators to stream catalog music.',
    musicRightsModel:
      'Creators enrolled in the Twitch DJ Program can legally play a vast catalog of commercial music during live broadcasts. A portion of stream revenue is shared with musicians, while Twitch covers the remaining licensing costs.',
    karaokeLivePolicy:
      'Twitch DJs and karaoke hosts enrolled in the DJ program are shielded from DMCA copyright strikes on their live channels for eligible catalog tracks.',
    recommendedSetup: [
      'Enroll in the Twitch DJ Program via creator dashboard if playing commercial tracks.',
      'Mute or delete stream VoDs (past broadcasts) as Twitch DJ licenses apply strictly to live streams, not permanent archives.',
      'Use the ShowDrive interactive trivia engine to engage Twitch chat between song sets.',
    ],
    officialUrl: 'https://www.twitch.tv/p/en/dj/',
  },
];

export interface LegalStreamingService {
  id: string;
  name: string;
  category: 'karaoke' | 'background_music';
  badge: string;
  isCommercialLicensed: boolean;
  canUseInBarsAndVenues: boolean;
  legalSummary: string;
  catalogSize: string;
  howToIntegrate: string;
  officialUrl: string;
  recommendedFor: string;
}

export interface HybridIntegrationGuide {
  id: string;
  title: string;
  sourceType: string;
  icon: string;
  legality: string;
  technicalMechanism: string;
  crowdPilotWorkflow: string[];
}

export const LEGAL_STREAMING_SERVICES: LegalStreamingService[] = [
  {
    id: 'karafun_pro',
    name: 'KaraFun Business / Pro',
    category: 'karaoke',
    badge: '🏆 #1 Commercial Karaoke Service',
    isCommercialLicensed: true,
    canUseInBarsAndVenues: true,
    legalSummary:
      'KaraFun Business is the premier legally cleared commercial karaoke subscription for venues and professional hosts. It includes mechanical reproduction and lyric synchronization rights. Note: The host/venue still requires standard blanket public performance licensing (ASCAP/BMI/SESAC in US, Entandem in Canada).',
    catalogSize: '48,000+ studio-quality tracks with scrolling lyrics and backing vocals',
    howToIntegrate:
      'Queue KaraFun cloud URLs or track links directly in ShowDrive Live. The host deck controls fade-out, crossfader, and audio ducking while routing video lyrics to the stage display.',
    officialUrl: 'https://www.karafun.com/business/',
    recommendedFor: 'Bars, restaurants, family entertainment centers, and full-time professional KJs.',
  },
  {
    id: 'singa_business',
    name: 'Singa Business',
    category: 'karaoke',
    badge: '🍸 Commercial Hospitality Karaoke',
    isCommercialLicensed: true,
    canUseInBarsAndVenues: true,
    legalSummary:
      'Licensed specifically for hospitality and entertainment venues across North America and Europe. Fully cleared synchronization rights for public venue operations.',
    catalogSize: '80,000+ multi-language karaoke songs',
    howToIntegrate:
      'Connect Singa stream links or use as an upstream catalog source alongside your local physical library in ShowDrive.',
    officialUrl: 'https://singa.com/business',
    recommendedFor: 'Nightclubs, bowling alleys, boutique karaoke suites, and hotel lounges.',
  },
  {
    id: 'sunfly_pro',
    name: 'Sunfly Streaming Pro',
    category: 'karaoke',
    badge: '🇬🇧 Classic British & Global Karaoke',
    isCommercialLicensed: true,
    canUseInBarsAndVenues: true,
    legalSummary:
      'Sunfly provides commercial streaming and digital download licenses for KJs and entertainment venues with full master backing track rights.',
    catalogSize: '20,000+ classic rock, pop, and modern charts',
    howToIntegrate:
      'Import Sunfly .ZIP packages (CDG+MP3) or stream directly into the Media Vault using custom cloud links.',
    officialUrl: 'https://www.sunflykaraoke.com',
    recommendedFor: 'Professional mobile DJs and traditional karaoke lounges.',
  },
  {
    id: 'soundtrack_your_brand',
    name: 'Soundtrack Your Brand (Spotify for Business)',
    category: 'background_music',
    badge: '🎵 Legal Spotify for Commercial Venues',
    isCommercialLicensed: true,
    canUseInBarsAndVenues: true,
    legalSummary:
      'Founded by former Spotify leaders, Soundtrack Your Brand is the world’s leading legal commercial music streaming platform. It legally clears master recording and public performance rights that standard consumer Spotify prohibits.',
    catalogSize: '100+ million commercial tracks with direct Spotify playlist sync',
    howToIntegrate:
      'Import any Spotify playlist or Soundtrack stream URL into ShowDrive Deck B. Background music automatically plays on Autopilot with selectable 1s-8s fade-out during karaoke transitions.',
    officialUrl: 'https://www.soundtrackyourbrand.com',
    recommendedFor: 'Any commercial bar, restaurant, or lounge replacing illegal personal Spotify accounts.',
  },
  {
    id: 'rockbot',
    name: 'Rockbot & SoundMachine',
    category: 'background_music',
    badge: '🏢 B2B Background Music & Digital Media',
    isCommercialLicensed: true,
    canUseInBarsAndVenues: true,
    legalSummary:
      'Fully licensed commercial background music streaming services with ASCAP, BMI, SESAC, and SoundExchange licensing pre-cleared for hospitality businesses.',
    catalogSize: 'Full commercial catalog curated for hospitality energy levels',
    howToIntegrate:
      'Route Rockbot audio directly into ShowDrive DJ Mixer line-in or connect stream reference URLs for continuous autopilot playback.',
    officialUrl: 'https://rockbot.com',
    recommendedFor: 'Multi-location restaurants, sports bars, and craft taprooms.',
  },
  {
    id: 'consumer_spotify_warning',
    name: 'Consumer Spotify & Apple Music (Warning)',
    category: 'background_music',
    badge: '⚠️ Illegal for Commercial Public Venues',
    isCommercialLicensed: false,
    canUseInBarsAndVenues: false,
    legalSummary:
      'Standard consumer Spotify, Apple Music, and Amazon Music subscriptions explicitly state in §9 of their Terms of Service: "For personal, non-commercial use only." Playing consumer Spotify in a public bar or ticketed venue constitutes willful copyright infringement and can trigger statutory penalties up to $150,000 per song from PROs.',
    catalogSize: 'Personal consumer access only (not cleared for public broadcast)',
    howToIntegrate:
      'Permitted ONLY for private domestic home parties or private livestreaming with creator exemptions. For public venues, upgrade to Soundtrack Your Brand.',
    officialUrl: 'https://www.spotify.com/legal/end-user-agreement/',
    recommendedFor: 'Home living room parties and private creator studio streams only.',
  },
];

export const HYBRID_INTEGRATION_GUIDE: HybridIntegrationGuide[] = [
  {
    id: 'local_physical',
    title: '1. Own Physical Library (.ZIP, CDG+MP3, MP4, WAV)',
    sourceType: 'Local Hard Drive / NAS / Flash Drive',
    icon: '💾',
    legality: '100% Legal when original media or commercial download licenses are retained.',
    technicalMechanism:
      'ShowDrive Live uses modern File System Access API with recursive sub-directory scanning. It walks nested folders, pairs loose .cdg + .mp3 files, extracts metadata and Disc IDs from .zip packages, and caches them in your local browser index without uploading private audio to any 3rd party server.',
    crowdPilotWorkflow: [
      'Click "Import Catalog (Subdirs)" on the Host Console toolbar.',
      'Select your root Karaoke folder (e.g., C:/Karaoke, /Volumes/Media, or NAS share).',
      'The engine indexes all nested artist/genre subdirectories in seconds.',
      'Instant playback with zero buffering, offline-capable, and pitch shifting.',
    ],
  },
  {
    id: 'youtube_karaoke',
    title: '2. YouTube Karaoke & Music Stems',
    sourceType: 'YouTube IFrame API (Sing King, KaraFun YT, Stems)',
    icon: '▶️',
    legality:
      '100% Legal when streamed through the official YouTube IFrame Player API. Does NOT download, rip, or bypass Content ID. Content creators receive official view counts and advertising royalties.',
    technicalMechanism:
      'ShowDrive mounts the official YouTube IFrame Player. Video lyrics render synchronously on the Stage Display while audio routes through the DJ Mixer crossfader with sidechain ducking, volume control, and automated fade-out.',
    crowdPilotWorkflow: [
      'Copy any YouTube karaoke video link or search by song title.',
      'Paste into "Add Request" or Media Vault URL importer.',
      'ShowDrive embeds the official stream directly on stage.',
      'Auto-Play engine ducks and fades out over your selectable 1s-8s curve.',
    ],
  },
  {
    id: 'spotify_commercial',
    title: '3. Spotify & Commercial Streaming (Soundtrack Your Brand)',
    sourceType: 'Spotify Web Playback SDK & Soundtrack B2B Streams',
    icon: '🎧',
    legality:
      'Fully legal via Soundtrack Your Brand for commercial venues; permitted via Spotify Web Playback SDK for private home events and authorized creator streams.',
    technicalMechanism:
      'Uses the Spotify Web API and Web Playback SDK to stream authenticated tracks. For commercial venues, Soundtrack Your Brand provides B2B API access with ASCAP/BMI public performance clearance.',
    crowdPilotWorkflow: [
      'Connect your Spotify / Soundtrack Your Brand account in the Media Vault.',
      'Select curated venue playlists (80s Synth, Lounge Jazz, Modern Pop).',
      'Deck B runs background beats on Autopilot between singer performances.',
      'Automatic sidechain microphone ducking lowers music by 80% when host talks.',
    ],
  },
  {
    id: 'cloud_vaults',
    title: '4. Google Drive & Cloud Audio Vaults',
    sourceType: 'Google Drive, Nextcloud & Direct CDN URLs',
    icon: '☁️',
    legality: 'Fully legal for your own backed-up private karaoke library and team shares.',
    technicalMechanism:
      'Streams media via direct HTTP chunking and HTML5 Media Elements. Synchronizes cloud-hosted .cdg, .zip, and .mp4 files directly into the DJ queue.',
    crowdPilotWorkflow: [
      'Paste your shared Google Drive folder URL in Media Database Manager.',
      'All shared tracks are cataloged alongside local files.',
      'Guests and singers can search and queue cloud tracks from their mobile devices.',
    ],
  },
];
