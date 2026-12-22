import { getDb, recalculateReleaseAndProductHealth } from './db.ts';
import type { IssueCategory, IssueStatus, ProductCategory, Sentiment, Severity } from './types.ts';

interface SeedProduct {
  slug: string;
  name: string;
  vendor: string;
  category: ProductCategory;
  platforms: string[];
  description: string;
  iconKey: string;
  watchlisted: boolean;
  releases: Array<{
    version: string;
    daysAgo: number;
    summary: string;
    notes: string[];
    tags: string[];
  }>;
}

const SEED_PRODUCTS: SeedProduct[] = [
  // Apps (4)
  {
    slug: 'discord',
    name: 'Discord',
    vendor: 'Discord Inc.',
    category: 'App',
    platforms: ['Windows', 'macOS', 'Linux', 'iOS', 'Android', 'Web'],
    description: 'Voice, video, and community messaging client across desktop and mobile.',
    iconKey: 'message-square',
    watchlisted: true,
    releases: [
      {
        version: '1.0.9174',
        daysAgo: 18,
        summary: 'Voice noise suppression refresh and screen-share audio fixes.',
        notes: [
          'Updated Krisp voice isolation pipeline',
          'Fixed sporadic echo on macOS virtual audio devices',
          'Reduced idle tray memory footprint by 9%',
        ],
        tags: ['Performance', 'Patch'],
      },
      {
        version: '1.0.9178',
        daysAgo: 3,
        summary: 'Activity shelf redesign, WebRTC codec bump, and game overlay refactor.',
        notes: [
          'Migrated in-game overlay hook to new DirectX composition path',
          'Enabled AV1 screen share streaming at 1440p',
          'Added compact server folder transitions',
        ],
        tags: ['Feature', 'Patch'],
      },
    ],
  },
  {
    slug: 'spotify',
    name: 'Spotify',
    vendor: 'Spotify AB',
    category: 'App',
    platforms: ['Windows', 'macOS', 'Linux', 'iOS', 'Android', 'Web'],
    description: 'Audio streaming desktop and mobile application with offline caching.',
    iconKey: 'music',
    watchlisted: false,
    releases: [
      {
        version: '8.9.88',
        daysAgo: 21,
        summary: 'Crossfade timing improvements and playlist search caching.',
        notes: [
          'Improved offline download verification on cellular reconnect',
          'Resolved podcast queue reset bug on Android 14',
        ],
        tags: ['Patch', 'Performance'],
      },
      {
        version: '8.9.94',
        daysAgo: 4,
        summary: 'Queue drawer refresh and lossless buffer pre-fetch.',
        notes: [
          'Refreshed Now Playing queue drawer controls',
          'Increased pre-fetch buffer size for high-bitrate tracks',
          'Updated iOS lock-screen media session controls',
        ],
        tags: ['Feature', 'Patch'],
      },
    ],
  },
  {
    slug: 'notion',
    name: 'Notion',
    vendor: 'Notion Labs',
    category: 'App',
    platforms: ['Windows', 'macOS', 'iOS', 'Android', 'Web'],
    description: 'Collaborative workspace for docs, databases, and team wikis.',
    iconKey: 'file-text',
    watchlisted: true,
    releases: [
      {
        version: '4.1.2',
        daysAgo: 25,
        summary: 'Faster offline database indexing and calendar sync stability.',
        notes: [
          'Incremental SQLite indexing for large workspaces',
          'Fixed recurring task timezone drift',
        ],
        tags: ['Performance', 'Patch'],
      },
      {
        version: '4.2.0',
        daysAgo: 5,
        summary: 'New grouped database charts, SSO session refresh, and mobile editor update.',
        notes: [
          'Added multi-series database chart blocks',
          'Updated OAuth session renewal flow on iOS 18',
          'Refined nested toggle keyboard navigation',
        ],
        tags: ['Feature', 'Security'],
      },
    ],
  },
  {
    slug: 'slack',
    name: 'Slack',
    vendor: 'Salesforce',
    category: 'App',
    platforms: ['Windows', 'macOS', 'Linux', 'iOS', 'Android', 'Web'],
    description: 'Enterprise messaging, huddles, and workflow automation client.',
    iconKey: 'hash',
    watchlisted: false,
    releases: [
      {
        version: '4.41.96',
        daysAgo: 22,
        summary: 'Electron runtime security patch and notification badge sync fix.',
        notes: [
          'Bumped Chromium/Electron baseline for CVE patches',
          'Fixed unread badge mismatch across multiple workspaces',
        ],
        tags: ['Security', 'Patch'],
      },
      {
        version: '4.41.102',
        daysAgo: 6,
        summary: 'Stability patch for Huddles screen sharing and memory compaction.',
        notes: [
          'Reduced RAM usage on long-running channels',
          'Improved Bluetooth headset handoff during Huddles',
        ],
        tags: ['Performance', 'Hotfix'],
      },
    ],
  },

  // Games (4)
  {
    slug: 'cyberpunk-2077',
    name: 'Cyberpunk 2077',
    vendor: 'CD PROJEKT RED',
    category: 'Game',
    platforms: ['Windows', 'Console'],
    description: 'Open-world action RPG with ray-traced rendering and frequent patch cycles.',
    iconKey: 'gamepad-2',
    watchlisted: true,
    releases: [
      {
        version: '2.13',
        daysAgo: 30,
        summary: 'FSR 3 frame generation rollout and stability adjustments.',
        notes: [
          'Added AMD FSR 3 with frame generation support',
          'Fixed Intel XESS sharpness slider clamping',
          'Resolved minor quest marker lockouts in Dogtown',
        ],
        tags: ['Feature', 'Performance'],
      },
      {
        version: '2.20',
        daysAgo: 2,
        summary: 'Character customization expansion, vehicle paint tool, and DX12 shader update.',
        notes: [
          'Updated DirectX 12 pipeline state cache compiler',
          'Added CrystalCoat vehicle color customization',
          'Expanded Photo Mode lighting and NPC spawning',
        ],
        tags: ['Feature', 'Patch'],
      },
    ],
  },
  {
    slug: 'counter-strike-2',
    name: 'Counter-Strike 2',
    vendor: 'Valve',
    category: 'Game',
    platforms: ['Windows', 'Linux'],
    description: 'Competitive tactical FPS on Source 2 with sub-tick networking.',
    iconKey: 'crosshair',
    watchlisted: true,
    releases: [
      {
        version: '1.40.5.1',
        daysAgo: 19,
        summary: 'Map geometry clipping fixes and lobby matchmaking improvements.',
        notes: [
          'Patched boost pixel spots on Mirage and Inferno',
          'Tightened packet jitter smoothing threshold',
        ],
        tags: ['Patch'],
      },
      {
        version: '1.40.5.8',
        daysAgo: 4,
        summary: 'Networking telemetry update, animation hit-box tweaks, and Armory drop.',
        notes: [
          'Reworked sub-tick movement interpolation under packet loss',
          'Updated smoke grenade edge rendering on Vulkan',
          'Added new weapon charms and animation blend rules',
        ],
        tags: ['Feature', 'Patch'],
      },
    ],
  },
  {
    slug: 'elden-ring',
    name: 'Elden Ring',
    vendor: 'FromSoftware',
    category: 'Game',
    platforms: ['Windows', 'Console'],
    description: 'Action RPG featuring open-world exploration and co-op summoning.',
    iconKey: 'sword',
    watchlisted: false,
    releases: [
      {
        version: '1.15',
        daysAgo: 28,
        summary: 'PvP balance adjustments and boss attack hitbox refinement.',
        notes: [
          'Balanced weapon art poise damage across colossals',
          'Fixed rare crash during co-op summon cancellation',
        ],
        tags: ['Patch'],
      },
      {
        version: '1.16',
        daysAgo: 7,
        summary: 'Frame pacing improvement, save checksum hardening, and Ultrawide stability.',
        notes: [
          'Hardened cloud save integrity validation',
          'Improved traversal frame pacing near Shadow Keep',
          'Resolved HDR brightness reset on console resume',
        ],
        tags: ['Performance', 'Patch'],
      },
    ],
  },
  {
    slug: 'steam-client',
    name: 'Steam Client',
    vendor: 'Valve',
    category: 'Game',
    platforms: ['Windows', 'macOS', 'Linux'],
    description: 'PC game launcher, store, overlay, and SteamOS desktop runtime.',
    iconKey: 'layers',
    watchlisted: false,
    releases: [
      {
        version: '2026-11-12',
        daysAgo: 24,
        summary: 'Background game recording improvements and download queue tweaks.',
        notes: [
          'Lowered NVENC overhead during Game Recording',
          'Fixed shader pre-caching stall on ext4 volumes',
        ],
        tags: ['Performance', 'Patch'],
      },
      {
        version: '2026-12-10',
        daysAgo: 6,
        summary: 'Controller configurator update and Wayland overlay compatibility.',
        notes: [
          'Improved DualSense adaptive trigger profiles',
          'Refreshed Friends list rendering path on Linux',
        ],
        tags: ['Feature', 'Patch'],
      },
    ],
  },

  // Software & OS (4)
  {
    slug: 'windows-11',
    name: 'Windows 11',
    vendor: 'Microsoft',
    category: 'Software',
    platforms: ['Windows'],
    description: 'Desktop operating system cumulative updates and kernel security builds.',
    iconKey: 'monitor',
    watchlisted: true,
    releases: [
      {
        version: '24H2 (26100.2161)',
        daysAgo: 27,
        summary: 'Monthly cumulative rollup with servicing stack reliability updates.',
        notes: [
          'Security fixes for Win32k and SMB client',
          'Resolved File Explorer ribbon hang on network drives',
        ],
        tags: ['Security', 'Patch'],
      },
      {
        version: '24H2 (26100.2454)',
        daysAgo: 2,
        summary: 'Cumulative preview patch affecting sleep states, Bluetooth audio, and Taskbar.',
        notes: [
          'Updated power management driver interface for Modern Standby',
          'Modified Bluetooth LE audio handshake timing',
          'Adjusted HDR auto-color management defaults',
        ],
        tags: ['Patch', 'Security'],
      },
    ],
  },
  {
    slug: 'macos-sequoia',
    name: 'macOS Sequoia',
    vendor: 'Apple',
    category: 'Software',
    platforms: ['macOS'],
    description: 'Apple desktop operating system updates for Apple Silicon and Intel Macs.',
    iconKey: 'laptop',
    watchlisted: false,
    releases: [
      {
        version: '15.1.1',
        daysAgo: 20,
        summary: 'Critical WebKit and JavaScriptCore security fixes.',
        notes: [
          'Patched zero-day WebKit memory safety issue',
          'Fixed sporadic Time Machine snapshot stall',
        ],
        tags: ['Security', 'Hotfix'],
      },
      {
        version: '15.2',
        daysAgo: 8,
        summary: 'Window tiling improvements, AirPlay stability, and kernel networking fixes.',
        notes: [
          'Added quick quarter-screen drag targets',
          'Updated mDNSResponder handling on corporate Wi-Fi',
          'Improved battery calibration on M3/M4 laptops',
        ],
        tags: ['Feature', 'Security'],
      },
    ],
  },
  {
    slug: 'nvidia-driver',
    name: 'NVIDIA Game Ready Driver',
    vendor: 'NVIDIA',
    category: 'Software',
    platforms: ['Windows', 'Linux'],
    description: 'GPU display driver suite for RTX gaming, CUDA, and multi-monitor rigs.',
    iconKey: 'cpu',
    watchlisted: true,
    releases: [
      {
        version: '566.14',
        daysAgo: 22,
        summary: 'Launch-ready driver with G-Sync flicker mitigation and shader optimizations.',
        notes: [
          'Game-ready optimizations for winter AAA titles',
          'Fixed intermittent DisplayPort wake delay',
        ],
        tags: ['Driver', 'Performance'],
      },
      {
        version: '566.36',
        daysAgo: 3,
        summary: 'Shader compiler update, DX12 frame pacing changes, and HDR driver hook.',
        notes: [
          'Rebuilt DirectX 12 shader optimization pass for RTX 40-series',
          'Updated DisplayPort 1.4 link-training handshake',
          'Enabled updated RTX Video HDR tone-mapping curve',
        ],
        tags: ['Driver', 'Feature'],
      },
    ],
  },
  {
    slug: 'vs-code',
    name: 'VS Code',
    vendor: 'Microsoft',
    category: 'Software',
    platforms: ['Windows', 'macOS', 'Linux'],
    description: 'Extensible source code editor and developer workspace IDE.',
    iconKey: 'code-2',
    watchlisted: false,
    releases: [
      {
        version: '1.95.3',
        daysAgo: 23,
        summary: 'TypeScript server stability patch and terminal font rendering fixes.',
        notes: [
          'Fixed integrated terminal scroll jitter on macOS',
          'Resolved remote SSH reconnect prompt loop',
        ],
        tags: ['Patch', 'Hotfix'],
      },
      {
        version: '1.96.0',
        daysAgo: 5,
        summary: 'Floating editor windows, extension host profiling, and Git diff improvements.',
        notes: [
          'Added updated extension host process telemetry',
          'Refined inline Git blame hover rendering',
          'Improved startup time for large monorepos',
        ],
        tags: ['Feature', 'Performance'],
      },
    ],
  },
];

interface SeedIssue {
  slug: string;
  version: string;
  title: string;
  category: IssueCategory;
  severity: Severity;
  status: IssueStatus;
  platforms: string[];
  summary: string;
  trend: 'rising' | 'stable' | 'declining';
  signature: string;
  reports: Array<{
    source: string;
    platform: string;
    author: string;
    title: string;
    content: string;
    hoursAgo: number;
  }>;
}

const SEED_ISSUES: SeedIssue[] = [
  {
    slug: 'cyberpunk-2077',
    version: '2.20',
    title: 'DirectX 12 shader stutter on RTX 40-series',
    category: 'performance',
    severity: 'critical',
    status: 'Confirmed',
    platforms: ['Windows'],
    summary: 'Pipeline cache rebuild after patch 2.20 triggers heavy frame-time spikes during driving and combat.',
    trend: 'rising',
    signature: 'cyberpunk-2077:2.20:performance:dx12-shader',
    reports: [
      {
        source: 'Steam',
        platform: 'Windows',
        author: 'nightcity_rtx',
        title: 'Massive DX12 shader stutter after 2.20 update',
        content: 'Getting unplayable microstutters and 45ms frame spikes every few seconds on RTX 4080 since updating to 2.20. Completely smooth on 2.13 before.',
        hoursAgo: 4,
      },
      {
        source: 'Reddit',
        platform: 'Windows',
        author: 'v_choom88',
        title: 'Severe stutter and FPS drop driving in Dogtown',
        content: 'Frame rate tanks from 110 FPS down to 38 FPS with constant shader stutter on RTX 4070 Ti. Clearing shader cache only helped briefly.',
        hoursAgo: 11,
      },
      {
        source: 'Vendor Forum',
        platform: 'Windows',
        author: 'raytrace_lab',
        title: 'Regression in DX12 pipeline compilation',
        content: 'Confirmed severe frame pacing degradation after patch 2.20. Rollback to 2.13 eliminates the stutter immediately.',
        hoursAgo: 19,
      },
    ],
  },
  {
    slug: 'cyberpunk-2077',
    version: '2.20',
    title: 'Save file corruption when using cloud sync',
    category: 'crash',
    severity: 'critical',
    status: 'Investigating',
    platforms: ['Windows', 'Console'],
    summary: 'Autosaves interrupted by cloud sync after 2.20 fail checksum validation and crash to desktop on load.',
    trend: 'rising',
    signature: 'cyberpunk-2077:2.20:crash:save-corruption',
    reports: [
      {
        source: 'Reddit',
        platform: 'Console',
        author: 'ps5_edgerunner',
        title: 'Save file corrupted after 2.20 autosave',
        content: 'My 80-hour save file fails to load after updating to 2.20 and crashes right after the loading bar hits 90%. Had to revert to a backup.',
        hoursAgo: 6,
      },
      {
        source: 'Steam',
        platform: 'Windows',
        author: 'hex_samurai',
        title: 'CTD on loading recent cloud save',
        content: 'Patch 2.20 introduced a hard crash when loading autosaves synced between desktop and handheld.',
        hoursAgo: 16,
      },
    ],
  },
  {
    slug: 'windows-11',
    version: '24H2 (26100.2454)',
    title: 'BSOD on resume from Modern Standby sleep',
    category: 'crash',
    severity: 'critical',
    status: 'Confirmed',
    platforms: ['Windows'],
    summary: 'CRITICAL_PROCESS_DIED or DPC_WATCHDOG_VIOLATION triggered when waking laptops after KB patch.',
    trend: 'rising',
    signature: 'windows-11:24H2:crash:bsod-sleep',
    reports: [
      {
        source: 'Reddit',
        platform: 'Windows',
        author: 'sysadmin_k',
        title: 'BSOD waking ThinkPad laptops after 26100.2454',
        content: 'Four fleet laptops hit a blue screen crash when waking from sleep after deploying 24H2 (26100.2454). Pausing rollout immediately.',
        hoursAgo: 3,
      },
      {
        source: 'Vendor Forum',
        platform: 'Windows',
        author: 'it_ops_maya',
        title: 'Modern Standby kernel panic regression',
        content: 'Rollback of the cumulative update stops the sleep/wake BSOD completely across our Dell Latitude fleet.',
        hoursAgo: 13,
      },
      {
        source: 'GitHub',
        platform: 'Windows',
        author: 'kernel_watch',
        title: 'DPC_WATCHDOG_VIOLATION post-update',
        content: 'Consistent blue screen on hibernate resume with updated power management driver interface.',
        hoursAgo: 28,
      },
    ],
  },
  {
    slug: 'windows-11',
    version: '24H2 (26100.2454)',
    title: 'Bluetooth LE audio crackle and disconnects',
    category: 'audio_video',
    severity: 'high',
    status: 'Investigating',
    platforms: ['Windows'],
    summary: 'Audio distortion and sudden headset drop-offs during video calls following Bluetooth timing update.',
    trend: 'stable',
    signature: 'windows-11:24H2:audio_video:bluetooth-audio',
    reports: [
      {
        source: 'Reddit',
        platform: 'Windows',
        author: 'remote_dev_sam',
        title: 'Bluetooth audio crackle after 24H2 patch',
        content: 'My wireless headphones crackle constantly and disconnect mid-call after installing 26100.2454.',
        hoursAgo: 8,
      },
      {
        source: 'Vendor Forum',
        platform: 'Windows',
        author: 'audio_eng_lee',
        title: 'LE Audio stutter every 30 seconds',
        content: 'Sound distortion occurs in both Teams and browser media after the latest cumulative update.',
        hoursAgo: 32,
      },
    ],
  },
  {
    slug: 'nvidia-driver',
    version: '566.36',
    title: 'Black screen flicker on dual DisplayPort monitors',
    category: 'audio_video',
    severity: 'high',
    status: 'Confirmed',
    platforms: ['Windows'],
    summary: 'Secondary 144Hz DisplayPort display blanks out for 2–3 seconds during wake or HDR transitions.',
    trend: 'rising',
    signature: 'nvidia-driver:566.36:audio_video:black-screen',
    reports: [
      {
        source: 'Reddit',
        platform: 'Windows',
        author: 'dual_dp_user',
        title: '566.36 causes random black screen flicker',
        content: 'Second monitor loses DisplayPort signal and goes black screen every few minutes after updating to 566.36. Reverted to 566.14.',
        hoursAgo: 5,
      },
      {
        source: 'Vendor Forum',
        platform: 'Windows',
        author: 'rtx4090_studio',
        title: 'HDR toggle triggers hard black screen',
        content: 'Link-training changes in 566.36 break dual monitor wake from idle on RTX 4090.',
        hoursAgo: 15,
      },
      {
        source: 'GitHub',
        platform: 'Linux',
        author: 'linux_shader',
        title: 'Flickering panel at 165Hz on Wayland',
        content: 'Noticeable display flicker after driver bump when switching fullscreen windows.',
        hoursAgo: 38,
      },
    ],
  },
  {
    slug: 'discord',
    version: '1.0.9178',
    title: 'Memory leak after idle > 2 hrs',
    category: 'performance',
    severity: 'high',
    status: 'Investigating',
    platforms: ['Windows', 'macOS'],
    summary: 'Renderer heap grows continuously while minimized with AV1 stream preview cached.',
    trend: 'rising',
    signature: 'discord:1.0.9178:performance:memory-leak',
    reports: [
      {
        source: 'Reddit',
        platform: 'Windows',
        author: 'ram_observer',
        title: 'Discord hits 4.8 GB RAM after idling overnight',
        content: 'Severe memory leak after the 1.0.9178 update. Leaving it open in the tray causes slow RAM exhaustion over 2-3 hours.',
        hoursAgo: 7,
      },
      {
        source: 'GitHub',
        platform: 'macOS',
        author: 'mac_electron',
        title: 'Renderer process memory keeps climbing',
        content: 'Memory usage increases steadily even without active voice calls on macOS Sequoia.',
        hoursAgo: 20,
      },
    ],
  },
  {
    slug: 'discord',
    version: '1.0.9178',
    title: 'Game overlay hook crashes fullscreen DirectX titles',
    category: 'crash',
    severity: 'medium',
    status: 'Mitigated',
    platforms: ['Windows'],
    summary: 'New overlay hook conflicts with third-party anti-cheat injectors on launch.',
    trend: 'declining',
    signature: 'discord:1.0.9178:crash:overlay-crash',
    reports: [
      {
        source: 'Reddit',
        platform: 'Windows',
        author: 'fps_tinkerer',
        title: 'Disabling overlay stops instant game crash',
        content: 'Games crash at splash screen with 1.0.9178 overlay enabled. Turning off the overlay fixes it temporarily.',
        hoursAgo: 27,
      },
    ],
  },
  {
    slug: 'notion',
    version: '4.2.0',
    title: 'Login loop on iOS 18 OAuth callback',
    category: 'crash',
    severity: 'high',
    status: 'Confirmed',
    platforms: ['iOS'],
    summary: 'SSO token renewal redirects back to the sign-in screen repeatedly on iOS 18.2.',
    trend: 'rising',
    signature: 'notion:4.2.0:crash:login-loop',
    reports: [
      {
        source: 'App Store',
        platform: 'iOS',
        author: 'pm_claire',
        title: 'Stuck in infinite login loop on iOS 18',
        content: 'Cannot access workspace after updating to 4.2.0. SSO completes and immediately drops back to the login screen.',
        hoursAgo: 9,
      },
      {
        source: 'Reddit',
        platform: 'iOS',
        author: 'notion_team_ops',
        title: 'iOS 18.2 OAuth redirect loop for enterprise accounts',
        content: 'Reinstalling does not resolve the sign-in loop on 4.2.0. Web app still works fine.',
        hoursAgo: 22,
      },
    ],
  },
  {
    slug: 'counter-strike-2',
    version: '1.40.5.8',
    title: 'Sub-tick packet loss and rubberbanding spikes',
    category: 'network',
    severity: 'medium',
    status: 'Investigating',
    platforms: ['Windows', 'Linux'],
    summary: 'EU and US-East servers exhibit brief jitter spikes and micro-rubberbanding since 1.40.5.8.',
    trend: 'stable',
    signature: 'counter-strike-2:1.40.5.8:network:network-desync',
    reports: [
      {
        source: 'Steam',
        platform: 'Windows',
        author: 'awp_zero',
        title: 'Packet loss spikes after latest CS2 patch',
        content: 'Getting 4-8% packet loss jitter and rubberbanding on Valve servers right after 1.40.5.8 dropped.',
        hoursAgo: 10,
      },
      {
        source: 'Reddit',
        platform: 'Linux',
        author: 'tux_frag',
        title: 'Network desync around smokes on Vulkan',
        content: 'Movement feels sluggish and hit registration lags behind during busy rounds.',
        hoursAgo: 30,
      },
    ],
  },
  {
    slug: 'vs-code',
    version: '1.96.0',
    title: 'Extension host CPU spike on large monorepos',
    category: 'performance',
    severity: 'medium',
    status: 'Investigating',
    platforms: ['macOS', 'Linux', 'Windows'],
    summary: 'Updated extension host telemetry causes sustained 90%+ CPU usage during initial workspace scan.',
    trend: 'stable',
    signature: 'vs-code:1.96.0:performance:extension-cpu',
    reports: [
      {
        source: 'GitHub',
        platform: 'macOS',
        author: 'ts_monorepo',
        title: 'Extension host stuck at 100% CPU in 1.96.0',
        content: 'Fan spins loudly on M3 Pro while opening our monorepo after updating to 1.96.0.',
        hoursAgo: 14,
      },
      {
        source: 'GitHub',
        platform: 'Linux',
        author: 'dev_arjun',
        title: 'High CPU spike from telemetry watcher',
        content: 'CPU drops immediately after disabling file-watching extensions or rolling back to 1.95.3.',
        hoursAgo: 36,
      },
    ],
  },
  {
    slug: 'spotify',
    version: '8.9.94',
    title: 'Queue drawer buttons clipped in compact window',
    category: 'ui_bug',
    severity: 'low',
    status: 'Investigating',
    platforms: ['Windows', 'macOS'],
    summary: 'Bottom shuffle and clear controls overlap when desktop window width falls below 960px.',
    trend: 'stable',
    signature: 'spotify:8.9.94:ui_bug:ui-overlap',
    reports: [
      {
        source: 'Vendor Forum',
        platform: 'Windows',
        author: 'playlist_nerd',
        title: 'Queue drawer UI overlap at narrow width',
        content: 'Clear queue button gets clipped behind the scrollbar in 8.9.94 when running Spotify half-screen.',
        hoursAgo: 18,
      },
    ],
  },
  {
    slug: 'macos-sequoia',
    version: '15.2',
    title: 'Corporate Wi-Fi DNS resolution slowdown',
    category: 'network',
    severity: 'low',
    status: 'Mitigated',
    platforms: ['macOS'],
    summary: 'Intermittent 2-second DNS lookup delay on enterprise 802.1X networks after wake.',
    trend: 'declining',
    signature: 'macos-sequoia:15.2:network:wifi-drop',
    reports: [
      {
        source: 'Vendor Forum',
        platform: 'macOS',
        author: 'net_admin_jp',
        title: 'Slow Wi-Fi DNS lookup after waking Mac',
        content: 'Minor timeout on internal intranet domains right after waking from sleep on 15.2. Toggling Wi-Fi resolves it.',
        hoursAgo: 44,
      },
    ],
  },
  // Resolved issues on older releases so Version Compare clearly shows resolved vs new!
  {
    slug: 'cyberpunk-2077',
    version: '2.13',
    title: 'Intel XeSS sharpness slider clamped incorrectly',
    category: 'ui_bug',
    severity: 'low',
    status: 'Resolved',
    platforms: ['Windows'],
    summary: 'Sharpness slider reset to default value after opening graphics menu.',
    trend: 'declining',
    signature: 'cyberpunk-2077:2.13:ui_bug:xess-slider',
    reports: [
      {
        source: 'Steam',
        platform: 'Windows',
        author: 'arc_a770_fan',
        title: 'XeSS slider resets after saving settings',
        content: 'Minor UI bug where the sharpness setting refuses to stick on 2.13.',
        hoursAgo: 320,
      },
    ],
  },
  {
    slug: 'discord',
    version: '1.0.9174',
    title: 'Echo on macOS virtual audio capture devices',
    category: 'audio_video',
    severity: 'medium',
    status: 'Resolved',
    platforms: ['macOS'],
    summary: 'Loopback echo occurred during screen shares on macOS with aggregate audio devices.',
    trend: 'declining',
    signature: 'discord:1.0.9174:audio_video:mac-echo',
    reports: [
      {
        source: 'Reddit',
        platform: 'macOS',
        author: 'podcaster_dev',
        title: 'Audio echo in virtual mic routing',
        content: 'Resolved partially by disabling experimental audio capture in 1.0.9174.',
        hoursAgo: 280,
      },
    ],
  },
  {
    slug: 'windows-11',
    version: '24H2 (26100.2161)',
    title: 'File Explorer ribbon hang on SMB shares',
    category: 'performance',
    severity: 'medium',
    status: 'Resolved',
    platforms: ['Windows'],
    summary: 'Explorer UI froze for 5 seconds when browsing high-latency network shares.',
    trend: 'declining',
    signature: 'windows-11:24H2-old:performance:explorer-smb',
    reports: [
      {
        source: 'Vendor Forum',
        platform: 'Windows',
        author: 'office_it',
        title: 'Explorer hangs opening mapped drives',
        content: 'Short sluggish delay opening NAS directories on 26100.2161.',
        hoursAgo: 360,
      },
    ],
  },
  {
    slug: 'notion',
    version: '4.1.2',
    title: 'Recurring task timezone drift on travel',
    category: 'ui_bug',
    severity: 'medium',
    status: 'Resolved',
    platforms: ['iOS', 'Web'],
    summary: 'Calendar entries shifted by one hour when crossing DST boundaries.',
    trend: 'declining',
    signature: 'notion:4.1.2:ui_bug:tz-drift',
    reports: [
      {
        source: 'App Store',
        platform: 'iOS',
        author: 'traveling_pm',
        title: 'Recurring tasks shift timezone',
        content: 'Minor layout/date issue on calendar view after traveling abroad.',
        hoursAgo: 310,
      },
    ],
  },
  {
    slug: 'nvidia-driver',
    version: '566.14',
    title: 'DisplayPort wake delay on secondary monitor',
    category: 'compatibility',
    severity: 'low',
    status: 'Resolved',
    platforms: ['Windows'],
    summary: 'Three-second handshake delay waking secondary monitor from sleep.',
    trend: 'declining',
    signature: 'nvidia-driver:566.14:compatibility:dp-wake',
    reports: [
      {
        source: 'Vendor Forum',
        platform: 'Windows',
        author: 'monitor_geek',
        title: 'Slow monitor wake from standby',
        content: 'Takes a couple extra seconds for second screen to wake on 566.14.',
        hoursAgo: 290,
      },
    ],
  },
];

interface PositiveReportSeed {
  slug: string;
  version: string;
  source: string;
  platform: string;
  author: string;
  title: string;
  content: string;
  sentiment: Sentiment;
  hoursAgo: number;
}

const POSITIVE_AND_NEUTRAL_REPORTS: PositiveReportSeed[] = [
  // Healthy older & current releases
  { slug: 'slack', version: '4.41.102', source: 'Reddit', platform: 'macOS', author: 'eng_mgr_sara', title: 'RAM footprint finally dropped', content: 'Huddles sound crisp and memory usage stays under 500MB all day on 4.41.102. Safe update for our team.', sentiment: 'positive', hoursAgo: 12 },
  { slug: 'slack', version: '4.41.102', source: 'App Store', platform: 'iOS', author: 'kieran_w', title: 'Solid stability patch', content: 'Zero crashes and Bluetooth handoff works smoothly now.', sentiment: 'positive', hoursAgo: 24 },
  { slug: 'slack', version: '4.41.102', source: 'Vendor Forum', platform: 'Windows', author: 'corp_desktop', title: 'Clean enterprise rollout', content: 'Deployed to 120 endpoints with no regressions reported.', sentiment: 'positive', hoursAgo: 40 },
  { slug: 'slack', version: '4.41.96', source: 'Reddit', platform: 'Linux', author: 'lin_ops', title: 'Badge sync finally accurate', content: 'Unread counts across workspaces are rock solid after the Electron patch.', sentiment: 'positive', hoursAgo: 240 },

  { slug: 'steam-client', version: '2026-12-10', source: 'Steam', platform: 'Windows', author: 'deck_owner', title: 'DualSense adaptive triggers work great', content: 'Controller configurator is snappy and zero overlay crashes so far.', sentiment: 'positive', hoursAgo: 15 },
  { slug: 'steam-client', version: '2026-12-10', source: 'Reddit', platform: 'Linux', author: 'arch_gamer', title: 'Wayland overlay feels smooth', content: 'Friends list renders cleanly with lower GPU overhead on 2026-12-10.', sentiment: 'positive', hoursAgo: 29 },
  { slug: 'steam-client', version: '2026-12-10', source: 'GitHub', platform: 'macOS', author: 'mac_steam', title: 'Download queue update works as expected', content: 'No issues installing or verifying games after updating.', sentiment: 'neutral', hoursAgo: 52 },
  { slug: 'steam-client', version: '2026-11-12', source: 'Steam', platform: 'Linux', author: 'ext4_user', title: 'Shader pre-caching stall is gone', content: 'Much faster launch prep on NVMe drives.', sentiment: 'positive', hoursAgo: 260 },

  { slug: 'elden-ring', version: '1.16', source: 'Steam', platform: 'Windows', author: 'tarnished_99', title: 'Frame pacing feels noticeably smoother', content: 'Shadow Keep traversal is way more stable on 1.16 with zero crashes.', sentiment: 'positive', hoursAgo: 9 },
  { slug: 'elden-ring', version: '1.16', source: 'Reddit', platform: 'Console', author: 'ps5_souls', title: 'HDR resume bug fixed', content: 'Resuming from rest mode keeps HDR brightness dialed in properly.', sentiment: 'positive', hoursAgo: 31 },
  { slug: 'elden-ring', version: '1.16', source: 'Steam', platform: 'Windows', author: 'co_op_knight', title: 'Clean update for co-op sessions', content: 'Played 6 hours straight without a single disconnect or freeze.', sentiment: 'positive', hoursAgo: 46 },
  { slug: 'elden-ring', version: '1.15', source: 'Reddit', platform: 'Windows', author: 'pvp_duelist', title: 'Weapon poise changes feel balanced', content: 'Solid balance patch, summoning feels reliable.', sentiment: 'positive', hoursAgo: 300 },

  { slug: 'macos-sequoia', version: '15.2', source: 'Reddit', platform: 'macOS', author: 'm4_creator', title: 'Battery life improved on M4 Pro', content: 'Window tiling is fast and battery drain overnight dropped dramatically.', sentiment: 'positive', hoursAgo: 17 },
  { slug: 'macos-sequoia', version: '15.2', source: 'Vendor Forum', platform: 'macOS', author: 'xcode_dev', title: 'Smooth upgrade from 15.1.1', content: 'All dev tools and Docker containers worked immediately after updating.', sentiment: 'positive', hoursAgo: 35 },
  { slug: 'macos-sequoia', version: '15.2', source: 'Reddit', platform: 'macOS', author: 'studio_mix', title: 'Audio interfaces rock solid', content: 'No glitches on Logic Pro or USB interfaces.', sentiment: 'positive', hoursAgo: 62 },
  { slug: 'macos-sequoia', version: '15.1.1', source: 'Vendor Forum', platform: 'macOS', author: 'sec_team_sf', title: 'Fast WebKit security rollup', content: 'Zero regressions across our macOS fleet.', sentiment: 'positive', hoursAgo: 250 },

  { slug: 'spotify', version: '8.9.94', source: 'App Store', platform: 'iOS', author: 'hi_res_fan', title: 'Pre-fetch makes track skips instant', content: 'Audio starts immediately on 5G with the new buffer tuning.', sentiment: 'positive', hoursAgo: 11 },
  { slug: 'spotify', version: '8.9.94', source: 'Play Store', platform: 'Android', author: 'commuter_jo', title: 'Lock screen controls are much cleaner', content: 'Offline downloads and crossfade stay rock solid.', sentiment: 'positive', hoursAgo: 26 },
  { slug: 'spotify', version: '8.9.94', source: 'Reddit', platform: 'macOS', author: 'desk_dj', title: 'No audio glitches so far', content: 'Desktop app feels snappy aside from narrow window spacing.', sentiment: 'neutral', hoursAgo: 48 },
  { slug: 'spotify', version: '8.9.88', source: 'Play Store', platform: 'Android', author: 'pod_listener', title: 'Queue resets resolved', content: 'Podcast episodes stay in order across restarts now.', sentiment: 'positive', hoursAgo: 270 },

  { slug: 'vs-code', version: '1.96.0', source: 'GitHub', platform: 'Windows', author: 'csharp_dev', title: 'Monorepo startup feels faster', content: 'Float windows and inline blame look crisp. Great release overall.', sentiment: 'positive', hoursAgo: 16 },
  { slug: 'vs-code', version: '1.96.0', source: 'Reddit', platform: 'macOS', author: 'react_lead', title: 'Smooth Git diff refresh', content: 'No issues on medium-sized TypeScript projects.', sentiment: 'positive', hoursAgo: 42 },
  { slug: 'vs-code', version: '1.95.3', source: 'GitHub', platform: 'Linux', author: 'ssh_coder', title: 'Remote SSH loop fixed', content: 'Very stable hotfix release.', sentiment: 'positive', hoursAgo: 265 },

  { slug: 'cyberpunk-2077', version: '2.13', source: 'Steam', platform: 'Windows', author: 'nc_driver', title: 'FSR 3 frame gen runs smoothly', content: 'Rock solid 90+ FPS with minimal artifacts on 2.13.', sentiment: 'positive', hoursAgo: 340 },
  { slug: 'cyberpunk-2077', version: '2.13', source: 'Reddit', platform: 'Console', author: 'console_v', title: 'Very stable release', content: 'Played 20 hours with zero crashes on 2.13.', sentiment: 'positive', hoursAgo: 350 },
  { slug: 'cyberpunk-2077', version: '2.20', source: 'Reddit', platform: 'Windows', author: 'photo_mode_fan', title: 'CrystalCoat customization is awesome', content: 'New vehicle customization and Photo Mode tools look great, though hoping DX12 frame pacing gets patched soon.', sentiment: 'neutral', hoursAgo: 21 },

  { slug: 'windows-11', version: '24H2 (26100.2161)', source: 'Vendor Forum', platform: 'Windows', author: 'enterprise_it', title: 'Smooth servicing rollup', content: 'Installed across 300 workstations with clean metrics and stable boot times.', sentiment: 'positive', hoursAgo: 330 },
  { slug: 'windows-11', version: '24H2 (26100.2161)', source: 'Reddit', platform: 'Windows', author: 'home_labber', title: 'No sleep issues on 2161', content: 'Holding on this build until 2454 BSOD reports clear up.', sentiment: 'positive', hoursAgo: 295 },

  { slug: 'nvidia-driver', version: '566.14', source: 'Reddit', platform: 'Windows', author: 'bench_nerd', title: 'Most stable driver in months', content: 'Zero flicker, great frame times across all DX12 games on 566.14.', sentiment: 'positive', hoursAgo: 280 },
  { slug: 'nvidia-driver', version: '566.14', source: 'Vendor Forum', platform: 'Windows', author: 'davinci_editor', title: 'Clean CUDA render performance', content: 'Completed long video exports with zero crashes.', sentiment: 'positive', hoursAgo: 310 },
  { slug: 'nvidia-driver', version: '566.36', source: 'Reddit', platform: 'Windows', author: 'single_mon', title: 'Works fine on single monitor setup', content: 'RTX Video HDR looks improved on single OLED display.', sentiment: 'neutral', hoursAgo: 25 },

  { slug: 'discord', version: '1.0.9174', source: 'Reddit', platform: 'Windows', author: 'guild_lead', title: 'Voice isolation sounds clean', content: 'Lower idle RAM and stable voice channels on 1.0.9174.', sentiment: 'positive', hoursAgo: 270 },
  { slug: 'discord', version: '1.0.9174', source: 'App Store', platform: 'iOS', author: 'mobile_chat', title: 'Solid release', content: 'Fast app launch and zero audio dropouts.', sentiment: 'positive', hoursAgo: 255 },
  { slug: 'discord', version: '1.0.9178', source: 'Reddit', platform: 'Linux', author: 'wayland_chat', title: 'AV1 screen share looks sharp', content: 'Quality is noticeably better even though Windows users mention RAM creep.', sentiment: 'neutral', hoursAgo: 33 },

  { slug: 'notion', version: '4.1.2', source: 'Reddit', platform: 'macOS', author: 'docs_architect', title: 'Offline indexing is noticeably faster', content: 'Large team wiki opens almost instantly now.', sentiment: 'positive', hoursAgo: 300 },
  { slug: 'notion', version: '4.1.2', source: 'Vendor Forum', platform: 'Web', author: 'ops_lead', title: 'Smooth desktop experience', content: 'Very reliable release prior to 4.2.0.', sentiment: 'positive', hoursAgo: 285 },
  { slug: 'notion', version: '4.2.0', source: 'Reddit', platform: 'Web', author: 'bi_analyst', title: 'New grouped database charts are great', content: 'Love the updated chart visualizations on desktop web.', sentiment: 'positive', hoursAgo: 13 },

  { slug: 'counter-strike-2', version: '1.40.5.1', source: 'Steam', platform: 'Windows', author: 'premier_grind', title: 'Clean hit reg on 1.40.5.1', content: 'Servers felt smooth and responsive throughout the week.', sentiment: 'positive', hoursAgo: 245 },
  { slug: 'counter-strike-2', version: '1.40.5.8', source: 'Steam', platform: 'Windows', author: 'skin_collector', title: 'Armory drop looks nice', content: 'New animation tweaks look good, occasional jitter during peak hours.', sentiment: 'neutral', hoursAgo: 19 },
  { slug: 'counter-strike-2', version: '1.40.5.8', source: 'Reddit', platform: 'Windows', author: 'faceit_main', title: 'Consistent frame rates', content: 'FPS stayed locked at 240+ after updating.', sentiment: 'positive', hoursAgo: 39 },
];

export function seedDatabase(force = false): { seeded: boolean; counts: Record<string, number> } {
  const db = getDb();
  const existingCount = (db.prepare('SELECT COUNT(*) as cnt FROM products').get() as { cnt: number }).cnt;

  if (existingCount > 0 && !force) {
    return {
      seeded: false,
      counts: getTableCounts(db),
    };
  }

  if (force) {
    db.exec('DELETE FROM alerts; DELETE FROM feedback_reports; DELETE FROM detected_issues; DELETE FROM releases; DELETE FROM products;');
  }

  const now = Date.now();
  const isoAgoHours = (hours: number) => new Date(now - hours * 3600 * 1000).toISOString();
  const isoAgoDays = (days: number) => new Date(now - days * 86400 * 1000).toISOString().slice(0, 10);

  const productMap = new Map<string, number>();
  const releaseMap = new Map<string, number>();

  for (const p of SEED_PRODUCTS) {
    const createdAt = isoAgoDays(45);
    const res = db
      .prepare(
        `INSERT INTO products (slug, name, vendor, category, platforms, description, icon_key, watchlisted, latest_version, health_score, health_status, recommendation, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 92, 'Safe', 'Safe to Update', ?, ?)`,
      )
      .run(
        p.slug,
        p.name,
        p.vendor,
        p.category,
        JSON.stringify(p.platforms),
        p.description,
        p.iconKey,
        p.watchlisted ? 1 : 0,
        p.releases[p.releases.length - 1].version,
        createdAt,
        new Date().toISOString(),
      );

    const productId = Number(res.lastInsertRowid);
    productMap.set(p.slug, productId);

    for (const r of p.releases) {
      const relDate = isoAgoDays(r.daysAgo);
      const relRes = db
        .prepare(
          `INSERT INTO releases (product_id, version, release_date, changelog_summary, changelog_notes, tags, health_score, health_status, recommendation, report_count, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 92, 'Safe', 'Safe to Update', 0, ?)`,
        )
        .run(
          productId,
          r.version,
          relDate,
          r.summary,
          JSON.stringify(r.notes),
          JSON.stringify(r.tags),
          relDate,
        );
      releaseMap.set(`${p.slug}::${r.version}`, Number(relRes.lastInsertRowid));
    }
  }

  // Insert detected issue clusters + linked feedback reports
  const issueIdMap = new Map<string, number>();
  for (const issue of SEED_ISSUES) {
    const productId = productMap.get(issue.slug);
    const releaseId = releaseMap.get(`${issue.slug}::${issue.version}`);
    if (!productId || !releaseId) continue;

    const hours = issue.reports.map((r) => r.hoursAgo);
    const firstSeen = isoAgoHours(Math.max(...hours));
    const lastSeen = isoAgoHours(Math.min(...hours));

    const issueRes = db
      .prepare(
        `INSERT INTO detected_issues
         (product_id, release_id, title, category, severity, status, report_count, affected_platforms, summary, first_seen_at, last_seen_at, trend, signature_key)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        productId,
        releaseId,
        issue.title,
        issue.category,
        issue.severity,
        issue.status,
        issue.reports.length,
        JSON.stringify(issue.platforms),
        issue.summary,
        firstSeen,
        lastSeen,
        issue.trend,
        issue.signature,
      );

    const clusterId = Number(issueRes.lastInsertRowid);
    issueIdMap.set(issue.signature, clusterId);

    for (const rep of issue.reports) {
      db.prepare(
        `INSERT INTO feedback_reports
         (product_id, release_id, source, platform, author, title, content, sentiment, issue_category, severity, root_cause_summary, analysis_engine, cluster_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'negative', ?, ?, ?, 'heuristic', ?, ?)`,
      ).run(
        productId,
        releaseId,
        rep.source,
        rep.platform,
        rep.author,
        rep.title,
        rep.content,
        issue.category,
        issue.severity,
        issue.summary,
        clusterId,
        isoAgoHours(rep.hoursAgo),
      );
    }
  }

  // Insert positive & neutral reports
  for (const rep of POSITIVE_AND_NEUTRAL_REPORTS) {
    const productId = productMap.get(rep.slug);
    const releaseId = releaseMap.get(`${rep.slug}::${rep.version}`);
    if (!productId || !releaseId) continue;

    db.prepare(
      `INSERT INTO feedback_reports
       (product_id, release_id, source, platform, author, title, content, sentiment, issue_category, severity, root_cause_summary, analysis_engine, cluster_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'none', 'low', ?, 'heuristic', NULL, ?)`,
    ).run(
      productId,
      releaseId,
      rep.source,
      rep.platform,
      rep.author,
      rep.title,
      rep.content,
      rep.sentiment,
      rep.sentiment === 'positive'
        ? 'Positive post-update feedback confirming stable performance.'
        : 'Mixed user feedback with no confirmed regression cluster.',
      isoAgoHours(rep.hoursAgo),
    );
  }

  // Recalculate all release & product health scores dynamically from real reports
  for (const releaseId of releaseMap.values()) {
    recalculateReleaseAndProductHealth(db, releaseId);
  }

  // Seed alerts for watchlisted regressions and notable ecosystem updates
  const seedAlerts: Array<{
    slug: string;
    version: string;
    issueSig?: string;
    severity: 'info' | 'warning' | 'critical';
    title: string;
    message: string;
    isRead: number;
    hoursAgo: number;
  }> = [
    {
      slug: 'windows-11',
      version: '24H2 (26100.2454)',
      issueSig: 'windows-11:24H2:crash:bsod-sleep',
      severity: 'critical',
      title: 'Windows 11 24H2 (26100.2454) flagged Critical — Rollback advised',
      message: 'Cluster of Modern Standby BSOD crashes confirmed across enterprise laptops. Hold fleet deployment on 26100.2161.',
      isRead: 0,
      hoursAgo: 2,
    },
    {
      slug: 'cyberpunk-2077',
      version: '2.20',
      issueSig: 'cyberpunk-2077:2.20:performance:dx12-shader',
      severity: 'critical',
      title: 'Cyberpunk 2077 2.20 experiencing DX12 shader stutter & save crashes',
      message: 'Two critical issue clusters detected within 48h of launch. Players on RTX 40-series advise holding on patch 2.13.',
      isRead: 0,
      hoursAgo: 3,
    },
    {
      slug: 'nvidia-driver',
      version: '566.36',
      issueSig: 'nvidia-driver:566.36:audio_video:black-screen',
      severity: 'warning',
      title: 'NVIDIA Game Ready Driver 566.36 dropped to Hold / Caution',
      message: 'Dual DisplayPort black screen flicker reported across Windows and Wayland setups after link-training update.',
      isRead: 0,
      hoursAgo: 5,
    },
    {
      slug: 'discord',
      version: '1.0.9178',
      issueSig: 'discord:1.0.9178:performance:memory-leak',
      severity: 'warning',
      title: 'Discord 1.0.9178 memory leak trend rising',
      message: 'Idle renderer RAM growth beyond 4 GB reported on Windows and macOS after AV1 preview update.',
      isRead: 0,
      hoursAgo: 7,
    },
    {
      slug: 'notion',
      version: '4.2.0',
      issueSig: 'notion:4.2.0:crash:login-loop',
      severity: 'warning',
      title: 'Notion 4.2.0 SSO login loop confirmed on iOS 18',
      message: 'Enterprise iOS users are unable to complete OAuth renewal after updating. Web client remains unaffected.',
      isRead: 0,
      hoursAgo: 9,
    },
    {
      slug: 'counter-strike-2',
      version: '1.40.5.8',
      issueSig: 'counter-strike-2:1.40.5.8:network:network-desync',
      severity: 'info',
      title: 'Counter-Strike 2 1.40.5.8 packet loss reports leveling off',
      message: 'Isolated jitter reports on EU and US-East servers remain under observation while frame rates remain strong.',
      isRead: 1,
      hoursAgo: 18,
    },
    {
      slug: 'elden-ring',
      version: '1.16',
      severity: 'info',
      title: 'Elden Ring 1.16 verified Safe to Update',
      message: 'Shadow Keep traversal pacing improved and cloud save checks remain stable with zero critical reports.',
      isRead: 1,
      hoursAgo: 26,
    },
    {
      slug: 'slack',
      version: '4.41.102',
      severity: 'info',
      title: 'Slack 4.41.102 cleared for organization rollout',
      message: 'Memory reduction confirmed across 3 independent feedback reports with no regressions detected.',
      isRead: 1,
      hoursAgo: 38,
    },
  ];

  for (const a of seedAlerts) {
    const productId = productMap.get(a.slug);
    const releaseId = releaseMap.get(`${a.slug}::${a.version}`);
    if (!productId || !releaseId) continue;
    const issueId = a.issueSig ? issueIdMap.get(a.issueSig) ?? null : null;
    db.prepare(
      `INSERT INTO alerts (product_id, release_id, issue_id, severity, title, message, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(productId, releaseId, issueId, a.severity, a.title, a.message, a.isRead, isoAgoHours(a.hoursAgo));
  }

  return { seeded: true, counts: getTableCounts(db) };
}

function getTableCounts(db: ReturnType<typeof getDb>): Record<string, number> {
  const countOf = (table: string) =>
    (db.prepare(`SELECT COUNT(*) as cnt FROM ${table}`).get() as { cnt: number }).cnt;
  return {
    products: countOf('products'),
    releases: countOf('releases'),
    detected_issues: countOf('detected_issues'),
    feedback_reports: countOf('feedback_reports'),
    alerts: countOf('alerts'),
  };
}

// Allow running directly via `npx tsx server/seed.ts`
const isDirectRun = process.argv[1] && process.argv[1].endsWith('seed.ts');
if (isDirectRun) {
  const force = process.argv.includes('--force');
  const result = seedDatabase(force);
  console.log(result.seeded ? 'Seeded TRACEN SQLite database:' : 'Database already seeded:', result.counts);
}
