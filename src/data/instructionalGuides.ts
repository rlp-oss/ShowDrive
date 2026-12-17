export type InstructionalCategoryId =
  | 'all'
  | 'obs'
  | 'daw'
  | 'dj_booth'
  | 'karaoke_screens'
  | 'game_shows'
  | 'contracting_payouts';

export type InstructionalQuickAction =
  | 'open_obs'
  | 'open_local_bridge'
  | 'open_recording_studio';

export interface TutorialResourceLink {
  title: string;
  subtitle: string;
  url: string;
  type: 'video' | 'plugin' | 'guide' | 'driver';
  badge?: string;
}

export interface FeatureGuideCard {
  id: string;
  category: Exclude<InstructionalCategoryId, 'all'>;
  title: string;
  summary: string;
  steps: string[];
  proTip?: string;
  quickAction?: InstructionalQuickAction;
  quickActionLabel?: string;
  resources?: TutorialResourceLink[];
}

export interface DawVideoGuide {
  id: string;
  dawName: string;
  osSupport: string;
  midiProtocol: string;
  audioLoopback: string;
  setupSteps: string[];
  tutorialLinks: TutorialResourceLink[];
}

export interface InstructionalCategoryMeta {
  id: InstructionalCategoryId;
  label: string;
  shortLabel: string;
  description: string;
}

export const INSTRUCTIONAL_CATEGORIES: InstructionalCategoryMeta[] = [
  {
    id: 'all',
    label: 'All Guides & Videos',
    shortLabel: 'All',
    description: 'Complete ShowDrive operating manual, OBS Studio workflows, DAW video lessons, and venue show guides.',
  },
  {
    id: 'obs',
    label: 'OBS Studio & Plugins',
    shortLabel: 'OBS & Plugins',
    description: 'WebSocket v5 setup, automated scene switching, DAW recording sync, browser overlays, and pro OBS plugins.',
  },
  {
    id: 'daw',
    label: 'DAW Video Tutorials & Bridge',
    shortLabel: 'DAWs & Bridge',
    description: 'Video tutorials and ShowDrive Bridge MIDI + loopback routing for 7 industry DAWs plus audio/MIDI drivers.',
  },
  {
    id: 'dj_booth',
    label: 'DJ Booth, Stems & MIDI',
    shortLabel: 'DJ & Stems',
    description: 'Dual decks, Quick-Search, beat grids, 5-Stem AI isolation, Auto Room EQ, and USB MIDI controllers.',
  },
  {
    id: 'karaoke_screens',
    label: 'Karaoke, Vault & TV Displays',
    shortLabel: 'Karaoke & TVs',
    description: 'QR room joining, 250k-track Local Media Vault, Google Drive vaults, walk-up kiosk, and multi-screen HDMI.',
  },
  {
    id: 'game_shows',
    label: 'Crowd Game Shows & Promos',
    shortLabel: 'Game Shows',
    description: 'Fact-checked Trivia, Music Bingo, Fortune Wheel, Vocal Showcase, live polls, and venue drink/food promos.',
  },
  {
    id: 'contracting_payouts',
    label: 'Contracting, Escrow & Billing',
    shortLabel: 'Contracting',
    description: 'Engineer live rate banners, two-party recording agreements, copyright scan, Stripe payouts, CRA T2125, and trial packs.',
  },
];

export const OBS_SPOTLIGHT_RESOURCES: TutorialResourceLink[] = [
  {
    title: 'OBS Studio Official Quick Start Guide',
    subtitle: 'First-time install, canvas resolution (1920×1080), encoder selection (NVENC / Apple Silicon), and audio mixer basics.',
    url: 'https://obsproject.com/kb/quick-start-guide',
    type: 'guide',
    badge: 'Official Docs',
  },
  {
    title: 'OBS WebSocket v5 & Remote Scene Switching Tutorials',
    subtitle: 'Step-by-step YouTube walkthroughs for enabling Tools → WebSocket Server Settings (Port 4455) and automated scene rules.',
    url: 'https://www.youtube.com/results?search_query=OBS+Studio+WebSocket+v5+setup+tutorial+auto+scene+switcher',
    type: 'video',
    badge: 'YouTube',
  },
  {
    title: 'OBS Official Plugin Directory (Move, Source Record, Audio Monitor)',
    subtitle: 'Browse verified OBS plugins for animated camera transitions, isolated multi-track camera recording, and stage monitoring.',
    url: 'https://obsproject.com/forum/plugins/',
    type: 'plugin',
    badge: 'Plugins',
  },
  {
    title: 'Top OBS Plugins for Live Shows & Multi-Cam Video Production',
    subtitle: 'Video guides covering Move Transition, Source Record, Downstream Keyer, Advanced Scene Switcher, and Application Audio Capture.',
    url: 'https://www.youtube.com/results?search_query=best+OBS+plugins+Move+Transition+Source+Record+Downstream+Keyer+tutorial',
    type: 'video',
    badge: 'Plugin Videos',
  },
  {
    title: 'OBS Audio Routing with VB-Cable, BlackHole & Live DAWs',
    subtitle: 'How to route studio-mixed master audio from your DAW or ShowDrive straight into OBS with zero echo or latency drift.',
    url: 'https://www.youtube.com/results?search_query=OBS+Studio+route+DAW+audio+VB+Cable+BlackHole+tutorial',
    type: 'video',
    badge: 'Audio Sync',
  },
  {
    title: 'Multi-Camera Live Event Switching & Capture Card Setup in OBS',
    subtitle: 'Connect HDMI cameras, ATEM Mini switchers, Cam Link 4K, and NDI smartphone cameras for concert-grade venue capture.',
    url: 'https://www.youtube.com/results?search_query=OBS+Studio+multi+camera+live+concert+switching+ATEM+Mini+tutorial',
    type: 'video',
    badge: 'Multi-Cam',
  },
];

export const CORE_DRIVER_RESOURCES: TutorialResourceLink[] = [
  {
    title: 'VB-Cable Virtual Audio Device (Windows)',
    subtitle: 'Official VB-Audio virtual patch cable for routing DAW stereo master output back into ShowDrive or OBS.',
    url: 'https://vb-audio.com/Cable/',
    type: 'driver',
    badge: 'Windows Audio',
  },
  {
    title: 'loopMIDI Virtual MIDI Port (Windows)',
    subtitle: 'Create a persistent "ShowDrive Bridge" MIDI port so ShowDrive triggers Record, Play, Stop, and Tempo in your Windows DAW.',
    url: 'https://www.tobias-erichsen.de/software/loopmidi.html',
    type: 'driver',
    badge: 'Windows MIDI',
  },
  {
    title: 'BlackHole 2ch Low-Latency Audio Loopback (macOS)',
    subtitle: 'Zero-latency macOS virtual audio driver for sending Logic Pro, Ableton, or REAPER mixes into ShowDrive and OBS.',
    url: 'https://existential.audio/blackhole/',
    type: 'driver',
    badge: 'macOS Audio',
  },
  {
    title: 'macOS Audio MIDI Setup (Built-In IAC Driver Guide)',
    subtitle: 'Apple official guide to enabling the built-in IAC Driver bus on macOS with no third-party MIDI install required.',
    url: 'https://support.apple.com/guide/audio-midi-setup/transfer-midi-information-between-apps-ams1013/mac',
    type: 'guide',
    badge: 'macOS MIDI',
  },
];

export const DAW_VIDEO_GUIDES: DawVideoGuide[] = [
  {
    id: 'reaper',
    dawName: 'REAPER',
    osSupport: 'Windows / macOS / Linux',
    midiProtocol: 'Mackie Control (MCU) + MIDI CC Transport',
    audioLoopback: 'VB-Cable (Win) / BlackHole 2ch (Mac) / ReaRoute',
    setupSteps: [
      'Open Options → Preferences → Audio → MIDI Devices and enable "ShowDrive Bridge" (Windows loopMIDI) or "IAC Driver Bus 1" (macOS) for Input + Control.',
      'In Control/OSC/Web, add a Mackie Control Universal surface pointing to the ShowDrive Bridge port so Record, Play, and Stop sync automatically.',
      'Route your Master Track hardware output (or a dedicated Monitor FX send) to VB-Cable Input / BlackHole 2ch so ShowDrive captures your live studio mix.',
      'Save exported WAV masters into your ~/Documents/ShowDrive/Masters folder for instant auto-detection in the DJ Booth.',
    ],
    tutorialLinks: [
      {
        title: 'REAPER Official Video Tutorials (Kenny Gioia)',
        subtitle: 'Complete library covering vocal tracking, live multi-track recording, templates, mixing, and mastering.',
        url: 'https://www.reaper.fm/videos.php',
        type: 'video',
        badge: 'Official',
      },
      {
        title: 'REAPER Live Band & Vocal Recording Setup (YouTube)',
        subtitle: 'Fast track-arming templates, vocal FX chains, and exporting broadcast-ready masters.',
        url: 'https://www.youtube.com/results?search_query=REAPER+DAW+live+vocal+recording+setup+mixing+tutorial',
        type: 'video',
        badge: 'YouTube',
      },
    ],
  },
  {
    id: 'ableton',
    dawName: 'Ableton Live',
    osSupport: 'Windows / macOS',
    midiProtocol: 'MIDI Remote + Link / MMC Transport',
    audioLoopback: 'VB-Cable (Win) / BlackHole 2ch (Mac)',
    setupSteps: [
      'Open Settings → Link, Tempo & MIDI and turn ON "Track" and "Remote" for your ShowDrive Bridge / IAC Driver input port.',
      'Click the MIDI map button (top right), map ShowDrive Play, Stop, and Session/Arrangement Record triggers, and save as your default Live Set template.',
      'Set Audio Output Device (or an Aggregate Device on macOS) to feed both your stage monitors and BlackHole 2ch / VB-Cable.',
      'Export finished stems or stereo masters directly into ~/Documents/ShowDrive/Masters for immediate ShowDrive deck playback.',
    ],
    tutorialLinks: [
      {
        title: 'Ableton Official Learn Live Video Series',
        subtitle: 'Official step-by-step videos on recording vocals, audio routing, MIDI mapping, and live performance sets.',
        url: 'https://www.ableton.com/en/live/learn-live/',
        type: 'video',
        badge: 'Official',
      },
      {
        title: 'Ableton Live Vocal Recording & Live Performance Routing',
        subtitle: 'Setting up low-latency vocal monitoring, return tracks, and master bus limiters for live shows.',
        url: 'https://www.youtube.com/results?search_query=Ableton+Live+vocal+recording+live+routing+MIDI+mapping+tutorial',
        type: 'video',
        badge: 'YouTube',
      },
    ],
  },
  {
    id: 'logic_pro',
    dawName: 'Logic Pro',
    osSupport: 'macOS',
    midiProtocol: 'IAC Driver + Mackie Control / Key Commands',
    audioLoopback: 'BlackHole 2ch (macOS Aggregate / Multi-Output)',
    setupSteps: [
      'Open macOS Audio MIDI Setup, double-click IAC Driver, and check "Device is online".',
      'In Logic Pro → Settings → MIDI → Inputs, confirm IAC Driver Bus 1 is enabled, then assign transport controls under Control Surfaces → Controller Assignments.',
      'Create a Multi-Output Device combining your audio interface and BlackHole 2ch so engineers hear zero-latency monitors while ShowDrive & OBS receive the mix.',
      'Bounce PCM WAV (48 kHz / 24-bit) into ~/Documents/ShowDrive/Masters to flag tracks with the DAW MASTER pill.',
    ],
    tutorialLinks: [
      {
        title: 'Apple Logic Pro Official User Guide',
        subtitle: 'Official documentation for audio interfaces, Low Latency Monitoring Mode, MIDI sync, and bouncing masters.',
        url: 'https://support.apple.com/guide/logicpro/welcome/mac',
        type: 'guide',
        badge: 'Official',
      },
      {
        title: 'Logic Pro Live Vocal Tracking & Mixing Walkthroughs',
        subtitle: 'Video tutorials on vocal chains, live multi-track recording, and fast master bounces for performers.',
        url: 'https://www.youtube.com/results?search_query=Logic+Pro+live+vocal+recording+mixing+mastering+tutorial',
        type: 'video',
        badge: 'YouTube',
      },
    ],
  },
  {
    id: 'pro_tools',
    dawName: 'Pro Tools',
    osSupport: 'Windows / macOS',
    midiProtocol: 'HUI Protocol + MMC Transport',
    audioLoopback: 'Pro Tools Audio Bridge / VB-Cable / BlackHole',
    setupSteps: [
      'Open Setup → Peripherals → MIDI Controllers and configure Type: HUI with Receive From set to ShowDrive Bridge (loopMIDI) or IAC Driver.',
      'Enable Setup → MIDI → MIDI Input Devices for the bridge port and toggle Online / MMC transport sync.',
      'Use Pro Tools Aux I/O (or Pro Tools Audio Bridge 2-A) to mirror your main stereo print bus to ShowDrive & OBS without changing your primary interface.',
      'Bounce Mix to ~/Documents/ShowDrive/Masters so ShowDrive automatically indexes the mastered take.',
    ],
    tutorialLinks: [
      {
        title: 'Avid Pro Tools Official Tutorials & Guides',
        subtitle: 'Official video courses on Pro Tools Aux I/O, tracking vocals, bus compression, and studio print workflows.',
        url: 'https://www.avid.com/pro-tools/learn-and-support',
        type: 'guide',
        badge: 'Official',
      },
      {
        title: 'Pro Tools Aux I/O & Live Vocal Recording Tutorials',
        subtitle: 'How to route Pro Tools Audio Bridge into OBS/ShowDrive and record live sessions cleanly.',
        url: 'https://www.youtube.com/results?search_query=Pro+Tools+Aux+IO+Audio+Bridge+OBS+vocal+recording+tutorial',
        type: 'video',
        badge: 'YouTube',
      },
    ],
  },
  {
    id: 'fl_studio',
    dawName: 'FL Studio',
    osSupport: 'Windows / macOS',
    midiProtocol: 'Mackie Control Universal (MCU) + Generic Controller',
    audioLoopback: 'VB-Cable (Win) / BlackHole 2ch (Mac) via ASIO4ALL / FL ASIO',
    setupSteps: [
      'Open Options → MIDI Settings, highlight ShowDrive Bridge / IAC Driver in Input, click Enable, and choose Controller Type: Mackie Control Universal.',
      'In Options → Audio Settings, use FL Studio ASIO (Windows) or a macOS Multi-Output Device to feed VB-Cable / BlackHole alongside your studio monitors.',
      'Arm your vocal mixer insert with Edison or direct Disk Recording and link ShowDrive transport to capture takes on cue.',
      'Export WAV masters to ~/Documents/ShowDrive/Masters for instant playback and singer fulfillment.',
    ],
    tutorialLinks: [
      {
        title: 'Image-Line FL Studio Official Video Tutorials',
        subtitle: 'Official videos on vocal recording, mixer routing, MIDI controller scripting, and mastering.',
        url: 'https://www.image-line.com/fl-studio-learning/',
        type: 'video',
        badge: 'Official',
      },
      {
        title: 'FL Studio Live Vocal Recording & Routing to OBS',
        subtitle: 'Step-by-step YouTube guides for clean vocal tracking and routing FL Studio audio live.',
        url: 'https://www.youtube.com/results?search_query=FL+Studio+vocal+recording+OBS+VB+Cable+routing+tutorial',
        type: 'video',
        badge: 'YouTube',
      },
    ],
  },
  {
    id: 'studio_one',
    dawName: 'PreSonus Studio One',
    osSupport: 'Windows / macOS',
    midiProtocol: 'Mackie Control / External Keyboard Device',
    audioLoopback: 'VB-Cable (Win) / BlackHole 2ch (Mac) / StudioLive Loopback',
    setupSteps: [
      'Go to Studio One → Options (Settings) → External Devices → Add → Mackie Control and select ShowDrive Bridge / IAC Driver as Receive From.',
      'In Song Setup → Audio I/O Setup, assign a Cue Mix or Sub Output to your loopback channel for clean ShowDrive & OBS capture.',
      'Enable Low-Latency Monitoring (green Z icon) on armed vocal channels for zero-delay performer headphones.',
      'Use Song → Export Mixdown directly into ~/Documents/ShowDrive/Masters.',
    ],
    tutorialLinks: [
      {
        title: 'PreSonus Studio One Official Tutorials',
        subtitle: 'Official lessons on Studio One vocal tracking, Show Page live sets, cue mixes, and mastering.',
        url: 'https://www.youtube.com/@presonus',
        type: 'video',
        badge: 'Official Channel',
      },
      {
        title: 'Studio One Live Recording & OBS Loopback Setup',
        subtitle: 'Routing Studio One outputs into OBS and tracking live vocalists with minimal latency.',
        url: 'https://www.youtube.com/results?search_query=Studio+One+live+vocal+recording+OBS+audio+routing+tutorial',
        type: 'video',
        badge: 'YouTube',
      },
    ],
  },
  {
    id: 'cubase',
    dawName: 'Cubase & Nuendo',
    osSupport: 'Windows / macOS',
    midiProtocol: 'MIDI Remote / Mackie Control',
    audioLoopback: 'Control Room Cue Send → VB-Cable / BlackHole',
    setupSteps: [
      'Open Studio → Studio Setup → MIDI Port Setup and verify ShowDrive Bridge / IAC Driver is visible and active.',
      'Add a Mackie Control device under Studio Setup → Add Device (or map via the MIDI Remote lower zone) for instant ShowDrive transport sync.',
      'Use Cubase Control Room (Pro) to send an independent stereo feed to VB-Cable / BlackHole without disturbing your main monitor mix.',
      'Export Audio Mixdown to ~/Documents/ShowDrive/Masters so finished cuts appear live inside ShowDrive.',
    ],
    tutorialLinks: [
      {
        title: 'Steinberg Cubase Official YouTube Channel',
        subtitle: 'Official guides on Control Room routing, MIDI Remote setup, vocal alignment, and mixing.',
        url: 'https://www.youtube.com/@Cubase',
        type: 'video',
        badge: 'Official Channel',
      },
      {
        title: 'Cubase Control Room to OBS & Live Recording Tutorials',
        subtitle: 'Step-by-step tutorials for sending Cubase studio audio into OBS and live recording templates.',
        url: 'https://www.youtube.com/results?search_query=Cubase+Control+Room+OBS+audio+routing+live+recording+tutorial',
        type: 'video',
        badge: 'YouTube',
      },
    ],
  },
];

export const FEATURE_GUIDE_CARDS: FeatureGuideCard[] = [
  {
    id: 'obs-websocket-connect',
    category: 'obs',
    title: 'Connect ShowDrive to OBS Studio (WebSocket v5)',
    summary: 'Control scenes, live streams, multi-cam recording, replay buffers, and browser overlays straight from the ShowDrive booth.',
    steps: [
      'Install OBS Studio v28 or newer (WebSocket v5 is built in—no extra WebSocket plugin required).',
      'In OBS Studio, open Tools → WebSocket Server Settings, check "Enable WebSocket server", verify Port 4455, and copy your Server Password.',
      'Click "OBS Studio" in the ShowDrive Host Booth toolbar, paste the host (ws://127.0.0.1:4455) and password, then click Connect.',
      'Once the live tally turns green, map ShowDrive modes (DJ Booth, Karaoke Stage, Recording Studio, Trivia/Games, Intermission) to your OBS scene names.',
    ],
    proTip: 'Turn on "DAW Recording Sync" inside the OBS Studio panel so clicking Record in ShowDrive simultaneously starts multi-cam video capture in OBS and multi-track audio in your DAW.',
    quickAction: 'open_obs',
    quickActionLabel: 'Open OBS Studio Panel',
    resources: [
      {
        title: 'OBS WebSocket Setup Walkthrough',
        subtitle: 'Official OBS WebSocket & scene automation docs.',
        url: 'https://obsproject.com/kb/quick-start-guide',
        type: 'guide',
        badge: 'OBS Docs',
      },
    ],
  },
  {
    id: 'obs-browser-sources',
    category: 'obs',
    title: 'Add ShowDrive 1920×1080 Browser Overlays in OBS',
    summary: 'Pull crystal-clear karaoke lyrics, live trivia leaderboards, fortune wheels, and lower-third QR banners directly into OBS scenes.',
    steps: [
      'Open the OBS Studio panel in ShowDrive and scroll to "OBS Browser Source URLs (1920×1080)".',
      'Copy the Stage Lyrics Display URL, Crowd Game / Leaderboard URL, or QR Join Banner URL.',
      'In OBS, add a new Source → Browser, paste the URL, set Width to 1920 and Height to 1080, and check "Control audio via OBS" if needed.',
      'Layer the ShowDrive Browser Source on top of your stage camera or ATEM Mini capture card for broadcast-ready karaoke & live music video streams.',
    ],
    proTip: 'Use the OBS Move Transition + Downstream Keyer plugins to glide QR join overlays and sponsor lower-thirds smoothly on and off screen without cutting cameras.',
    quickAction: 'open_obs',
    quickActionLabel: 'Copy OBS Overlay URLs',
  },
  {
    id: 'daw-bridge-install',
    category: 'daw',
    title: 'One-Click Local Bridge & ~/Documents/ShowDrive Setup',
    summary: 'Zero-dependency local bridge daemon connecting ShowDrive to your DAW, virtual MIDI, loopback audio, and local masters folder.',
    steps: [
      'Click "Setup & Admin" → "Local Bridge" (or open the Recording Studio tab) and download the Windows (.bat) or macOS (.command) installer.',
      'Run the installer once—it automatically creates ~/Documents/ShowDrive (Masters, Stems, Recordings, Projects), launches the local bridge on 127.0.0.1:47290, and assists with VB-Cable / loopMIDI / BlackHole.',
      'Verify the bridge badge shows "Connected (Local Bridge Live)" inside ShowDrive with zero npm install required.',
      'Pick your DAW in the Recording Studio tab and test Play/Record sync before doors open.',
    ],
    proTip: 'All DAW Bridge transport features are automatically unlocked during your 14-day trial with free starter limits so you can test your full booth rig before subscribing.',
    quickAction: 'open_local_bridge',
    quickActionLabel: 'Open Bridge Installer',
  },
  {
    id: 'dual-deck-dj-booth',
    category: 'dj_booth',
    title: 'Unified Dual-Deck DJ & Karaoke Booth + Quick-Search',
    summary: 'Switch seamlessly between DJ, Karaoke, Both, and Recording Studio views while cueing local files, YouTube tracks, and saved playlists.',
    steps: [
      'Use the top segmented switcher (DJ | Karaoke | Both | Recording Studio) to pick the exact workspace layout for the current set.',
      'In the Quick-Search bar, toggle between "Local" (your indexed hard drive / USB / Google Drive vault) and "YouTube" to load songs directly to Deck A or Deck B.',
      'Click "Saved Playlists" to organize warm-up sets, dance floor bangers, and intermission playlists with one-click Auto-Mix crossfading.',
      'Use the Deck A/B crossfader, Pitch/Tempo slider, Hot Cues, and Master Limiter to transition smoothly without dead air.',
    ],
    proTip: 'In "Both" mode, Deck A can spin background DJ music between karaoke singers while Deck B holds the next vocalist’s karaoke track pre-cued and pitch-shifted.',
  },
  {
    id: 'beat-grid-stems-pills',
    category: 'dj_booth',
    title: 'Glowing Beat Grid, Auto BPM Sync & 5-Stem AI Isolation',
    summary: 'Real-time waveform beat alignment, one-tap BPM matching, instant 5-stem vocal removal, and clear track readiness pills.',
    steps: [
      'Load any track onto Deck A or Deck B to analyze its BPM, musical key, and glowing interactive beat grid.',
      'Press "SYNC" to lock Deck B’s tempo and downbeat phase to Deck A automatically for seamless harmonic blends.',
      'Click "5-Stem AI" on a deck to split Vocals, Drums, Bass, Keys/Guitar, and Other in real time—pull Vocals down to turn any studio track into an instant karaoke backing track.',
      'Watch the compact status pills on every track row: 5-STEM (stems cached), DAW MASTER (recorded & mastered in studio), and LOCAL (verified offline drive file).',
    ],
    proTip: 'Use the Vocal Isolation slider at 20–30% during nervous first-time karaoke performances to give singers subtle guide vocals without overpowering their live mic.',
  },
  {
    id: 'eq-room-tuning-midi',
    category: 'dj_booth',
    title: 'Frequency Analyzer, Auto Room Tuning & USB MIDI Controllers',
    summary: 'Dial out muddy room resonances with real-time RTA analysis and control ShowDrive hands-on with hardware DJ controllers.',
    steps: [
      'Open the Booth Audio / EQ rack to view the live real-time frequency analyzer across sub-bass, mids, and vocal presence bands.',
      'Run "Auto Room Tuning" during soundcheck to tame harsh venue reflections and flatten boominess before guests arrive.',
      'Plug in any class-compliant USB MIDI DJ controller (Pioneer DDJ, Numark, Denon, Hercules, Native Instruments) via Chrome/Edge Web MIDI.',
      'Open MIDI Learn to map jog wheels, play/cue pads, crossfader, and 5-stem mute buttons to physical hardware controls.',
    ],
    proTip: 'Save a venue-specific EQ profile per bar or hall so loading in next week restores your exact room curve in one click.',
  },
  {
    id: 'karaoke-qr-vault',
    category: 'karaoke_screens',
    title: 'Zero-Download Singer QR Joining & 250k-Track Media Vault',
    summary: 'Let guests scan a QR code from their table to browse your library, request songs, and track their place in line with no app download.',
    steps: [
      'Open "Media Vault" in Setup & Admin and index your local karaoke/DJ folders (supports 50,000–250,000+ MP3+CDG, MP4, WAV, and FLAC files) or link a Read-Only Google Drive Vault.',
      'Display the Room Code and QR banner on your venue TVs or print table tents straight from the Host Console.',
      'Guests scan the QR code on iOS/Android, pick a song, choose key shift (-6 to +6 semitones), and submit directly into your moderation queue.',
      'Approve, reorder, or enable Auto-Rotation fairness rules so every singer gets an equitable turn all night.',
    ],
    proTip: 'Enable the Walk-Up Kiosk screen on a booth tablet so guests without phones—or with dead batteries—can type their name and request a song in seconds.',
  },
  {
    id: 'multi-screen-hdmi',
    category: 'karaoke_screens',
    title: 'Multi-Screen HDMI Routing & One-Click Identify Screens',
    summary: 'Drive separate Stage Lyrics TVs, Bar Queue Monitors, and Crowd Game Displays cleanly from one laptop.',
    steps: [
      'Connect your external HDMI TVs, projectors, or wireless transmitters in Extended Desktop mode (not mirrored).',
      'Open "Displays & Routing" in Setup & Admin and click "Identify Screens" to flash giant screen numbers (Screen 1, Screen 2, Screen 3) on every connected TV.',
      'Assign each screen its role: Stage Lyrics (singer monitor), Crowd Display (lyrics + QR + next-up ticker + game shows), or Dedicated Kiosk.',
      'Use full-screen lock mode so your Host Console stays private on your laptop while every venue display stays crisp and clutter-free.',
    ],
    proTip: 'Running OBS too? You can keep physical venue TVs on HDMI while feeding OBS a dedicated 1920×1080 Browser Source simultaneously.',
  },
  {
    id: 'crowd-game-shows',
    category: 'game_shows',
    title: 'Interactive Crowd Game Shows & Venue Promos',
    summary: 'Boost mid-week attendance and bar tabs with phone-joined Trivia, Music Bingo, Fortune Wheel, Vocal Showcases, and sponsored promos.',
    steps: [
      'Click "Crowd" in the Host Booth toolbar to launch Fact-Checked Trivia, Music Bingo, Fortune Wheel, 3-Round Vocal Showcase, or Live Audience Polls.',
      'Guests already connected via the room QR code automatically get interactive game buttons, bingo cards, or voting pads on their phones.',
      'Configure venue drink/food specials in the Promo Banner manager so winners receive verifiable digital prize receipts right on screen.',
      'Switch back to Karaoke or DJ mode anytime—ShowDrive automatically updates both HDMI displays and connected OBS scenes.',
    ],
    proTip: 'Run a quick 3-question Trivia lightning round or Fortune Wheel spin between karaoke rotations to keep energy high and advertise kitchen specials.',
  },
  {
    id: 'engineer-live-contracting',
    category: 'contracting_payouts',
    title: 'Per-Engineer Live Contracting & Scrolling Singer Banner',
    summary: 'Set your own audio/video recording packages and go live so every singer’s mobile app displays a scrolling promo ticker & live pricing sheet.',
    steps: [
      'Open the "Recording Studio" tab and configure your custom package prices (Single Song Audio, Multi-Cam Music Video, Full Band Live EP, Express Same-Night Mix).',
      'Enter your custom scrolling ticker message (e.g., "Get your song recorded & on HD video live tonight — tap Pricing to book!").',
      'Flip the "Go Live for Contracting" switch ON. Every connected Singer App immediately shows the scrolling top banner with a pinned "Pricing →" button.',
      'When a performer taps a package, their tier and format pre-fill automatically inside the booking drawer for fast sign-off.',
    ],
    proTip: 'Because pricing is saved per engineer profile, traveling engineers and multi-room hosts can adjust rates per venue night in seconds.',
    quickAction: 'open_recording_studio',
    quickActionLabel: 'Open Recording Studio',
  },
  {
    id: 'two-party-agreement-payouts',
    category: 'contracting_payouts',
    title: 'Two-Party Agreements, Copyright Scan, Escrow & CRA T2125',
    summary: 'Protect both engineer and artist with signed digital contracts, original-track copyright screening, Stripe Connect escrow, and tax-ready CSV exports.',
    steps: [
      'During booking, the performer reviews your live terms and signs the Two-Party Recording Services Agreement digitally inside the Singer App.',
      'In the Recording Studio queue, review incoming bookings, verify copyright clearance for Sunday Original Sessions, and countersign the agreement with one click.',
      'Both parties can download the executed `.txt` contract record anytime from "My Slots" or the Engineer Payouts panel.',
      'Funds settle through Stripe Connect Express escrow upon master delivery, and one click exports CRA Form T2125-ready CSV ledgers for tax season.',
    ],
    proTip: 'On the 14-day free trial, all zero-cost booth features stay unlocked for the full 2 weeks; metered recording/API features include starter trial limits and optional pay-per-use top-up packs.',
    quickAction: 'open_recording_studio',
    quickActionLabel: 'Manage Contracts & Payouts',
  },
];
