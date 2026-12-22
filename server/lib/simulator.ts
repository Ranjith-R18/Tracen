import { FEEDBACK_SOURCES } from '../types.ts';

export interface SimulatedReportDraft {
  source: string;
  platform: string;
  author: string;
  title: string;
  content: string;
}

type ScenarioBias = 'mixed' | 'regression' | 'positive';

const AUTHORS = [
  'telemetry_ops',
  'patch_hawk',
  'pixel_bench',
  'dev_monorepo',
  'linux_daily',
  'it_fleet_admin',
  'frame_pacer',
  'ios_beta_tester',
  'cloud_sre',
  'steam_deck_pro',
  'shader_check',
  'qa_sentinel',
];

const REGRESSION_TEMPLATES: Array<{ title: string; content: string }> = [
  {
    title: 'Severe frame stutter and CPU spike after latest update',
    content: 'Experiencing frequent microstutters and high CPU usage since installing this release. Performance was completely smooth on the previous version.',
  },
  {
    title: 'Hard crash to desktop on wake or launch',
    content: 'App crashes repeatedly right after startup when resuming a session. Reinstalling did not clear the crash loop.',
  },
  {
    title: 'Memory leak grows past 3.5 GB when left idle',
    content: 'Leaving the client open in the background causes continuous RAM growth and sluggish UI until force-closed.',
  },
  {
    title: 'Bluetooth audio crackle and momentary disconnects',
    content: 'Wireless headset audio starts crackling and drops connection every few minutes following this patch.',
  },
  {
    title: 'Login loop after OAuth session refresh',
    content: 'Sign-in completes in the browser callback and then immediately bounces back to the login screen on mobile.',
  },
  {
    title: 'Black screen flicker with dual monitor HDR enabled',
    content: 'Secondary DisplayPort monitor blanks out to a black screen for two seconds whenever switching fullscreen apps.',
  },
  {
    title: 'Critical BSOD or kernel panic after sleep cycle',
    content: 'Multiple workstations hit a blue screen crash when waking from sleep after rolling out this update. Recommending immediate rollback.',
  },
  {
    title: 'Network timeout and packet loss spikes',
    content: 'Seeing repeated disconnect timeouts and packet loss jitter during peak sessions since updating.',
  },
];

const POSITIVE_TEMPLATES: Array<{ title: string; content: string }> = [
  {
    title: 'Noticeably smoother performance and zero crashes',
    content: 'Ran the updated build all week across daily workloads. Startup is faster, battery life looks great, and zero crashes observed.',
  },
  {
    title: 'Previous memory spike appears resolved',
    content: 'Idle RAM usage stays flat and responsive now. Feels like a rock solid update safe to deploy.',
  },
  {
    title: 'Clean update with snappy UI transitions',
    content: 'No issues reported on our machines. Frame times and latency are much better than the previous release.',
  },
  {
    title: 'Audio and connectivity stay rock solid',
    content: 'Long calls and multiplayer sessions stayed completely stable with no disconnects or distortion.',
  },
];

const NEUTRAL_TEMPLATES: Array<{ title: string; content: string }> = [
  {
    title: 'Minor toolbar spacing quirk on narrow screens',
    content: 'Update works fine overall, though the secondary drawer scrollbar slightly overlaps the reset button below 960px width.',
  },
  {
    title: 'Mixed results on older hardware',
    content: 'Most features behave as expected after updating. Initial load takes a couple seconds longer than before.',
  },
];

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function generateSimulatedReport(params: {
  productName: string;
  version: string;
  platforms: string[];
  bias: ScenarioBias;
}): SimulatedReportDraft {
  const platform = params.platforms.length > 0 ? pick(params.platforms) : 'Windows';
  const author = `${pick(AUTHORS)}_${Math.floor(10 + Math.random() * 89)}`;
  const source = pick(FEEDBACK_SOURCES.filter((s) => s !== 'Manual'));

  let template: { title: string; content: string };
  if (params.bias === 'regression') {
    template = pick(REGRESSION_TEMPLATES);
  } else if (params.bias === 'positive') {
    template = pick(POSITIVE_TEMPLATES);
  } else {
    const roll = Math.random();
    if (roll < 0.55) {
      template = pick(REGRESSION_TEMPLATES);
    } else if (roll < 0.85) {
      template = pick(POSITIVE_TEMPLATES);
    } else {
      template = pick(NEUTRAL_TEMPLATES);
    }
  }

  return {
    source,
    platform,
    author,
    title: `${template.title} (${params.productName} ${params.version})`,
    content: `${template.content} Tested on ${platform} running ${params.productName} ${params.version}.`,
  };
}
