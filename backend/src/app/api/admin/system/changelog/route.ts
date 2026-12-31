import { NextRequest, NextResponse } from 'next/server';
import { requirePermission } from '@/server/middleware/api-auth';
import { exec, spawnSync } from 'child_process';
import { promisify } from 'util';
import { existsSync, readFileSync, writeFileSync, mkdirSync, statSync } from 'fs';
import { getAppDir } from '@/server/app-version';
import { isUpdateStale, staleStatus } from '@/lib/update-status';

const execAsync = promisify(exec);

export const dynamic = 'force-dynamic';
export const maxDuration = 30; // POST returns immediately; background script runs independently

// Status file for background update process
const STATUS_DIR = '/tmp/salfanet-update';
const STATUS_FILE = `${STATUS_DIR}/status.json`;
const LOG_FILE = `${STATUS_DIR}/update.log`;

// Clean env for build commands — avoid PM2 env vars interfering with next build
const EXEC_ENV: Record<string, string | undefined> = {
  PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:/usr/games:/usr/local/games:/snap/bin',
  SHELL: '/bin/bash',
  HOME: process.env.HOME || '/root',
  USER: process.env.USER || 'root',
  LANG: process.env.LANG || 'C',
  TERM: 'xterm',
  NODE_ENV: 'production',
  TZ: process.env.TZ || 'Asia/Jakarta',
  DATABASE_URL: process.env.DATABASE_URL,
  SHADOW_DATABASE_URL: process.env.SHADOW_DATABASE_URL,
};

// Home of the user this server really runs as. The update script used to force
// HOME=/root, so a server running as another user (pnpm is a corepack shim whose
// cache lives under HOME) failed with EACCES on /root/.cache/node/corepack, and
// pm2 looked for its daemon in the wrong home.

// Run a command via bash and capture full stdout+stderr
async function runCmd(cmd: string, cwd: string, timeout: number): Promise<string> {
  const { stdout, stderr } = await execAsync(cmd, {
    cwd,
    timeout,
    env: EXEC_ENV as any,
    shell: '/bin/bash',
    maxBuffer: 1024 * 1024 * 10,
  });
  return (stdout + stderr).trim();
}

// Write status JSON for polling
function writeStatus(status: {
  phase: 'idle' | 'running' | 'done' | 'error';
  step?: string;
  steps?: { step: string; status: 'success' | 'error' | 'skipped'; output?: string }[];
  newCommit?: string;
  error?: string;
  startedAt?: number;
  finishedAt?: number;
}) {
  try {
    if (!existsSync(STATUS_DIR)) mkdirSync(STATUS_DIR, { recursive: true });
    writeFileSync(STATUS_FILE, JSON.stringify(status));
  } catch (e) {
    console.error('[UPDATE] Failed to write status:', e);
  }
}

// Read status JSON for polling
function readStatus(): { phase: string; step?: string; steps?: any[]; newCommit?: string; error?: string; startedAt?: number; finishedAt?: number; logTail?: string } | null {
  try {
    if (!existsSync(STATUS_FILE)) return null;
    const raw = readFileSync(STATUS_FILE, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Whether the update script is still running: true/false, or null when pgrep is not available. */
function updateProcessAlive(): boolean | null {
  try {
    const r = spawnSync('pgrep', ['-f', `${STATUS_DIR}/run-update.sh`], { timeout: 3000 });
    if (r.error) return null;
    return r.status === 0;
  } catch {
    return null;
  }
}

/** Reads the status; a "running" one whose script is gone (killed, e.g. by out-of-memory) is turned into an error. */
function readStatusFresh(): ReturnType<typeof readStatus> {
  const status = readStatus();
  if (!status || status.phase !== 'running') return status;
  let ageSec: number | null = null;
  try { ageSec = (Date.now() - statSync(STATUS_FILE).mtimeMs) / 1000; } catch { /* unknown */ }
  if (!isUpdateStale(status, ageSec, updateProcessAlive())) return status;
  const dead = staleStatus(status, Math.floor(Date.now() / 1000));
  writeStatus(dead);
  return readStatus();
}

/** Last lines of the update log, without terminal colour codes or secrets. */
function readLogTail(lines: number): string | undefined {
  try {
    if (!existsSync(LOG_FILE)) return undefined;
    return readFileSync(LOG_FILE, 'utf-8')
      // eslint-disable-next-line no-control-regex
      .replace(/\x1b\[[0-9;]*m/g, '')
      .split('\n')
      .filter((l) => l.trim() && !/(SECRET|PASSWORD|DATABASE_URL)=/i.test(l))
      .slice(-lines)
      .join('\n');
  } catch {
    return undefined;
  }
}

/**
 * GET /api/admin/system/changelog
 * - Without ?action=status: Returns git log of commits between local HEAD and remote
 * - With ?action=status: Returns current background update status for polling
 */
export async function GET(req: NextRequest) {
  try {
    const authCheck = await requirePermission('settings.view');
    if (!authCheck.authorized) return authCheck.response;

    // Poll update status if requested
    const action = new URL(req.url).searchParams.get('action');
    if (action === 'status') {
      const status = readStatusFresh();
      // On failure, the end of the log says why (the status only names the step).
      if (status?.phase === 'error') status.logTail = readLogTail(40);
      return NextResponse.json({ success: true, status: status || { phase: 'idle' } });
    }

    const appDir = getAppDir();

    try {
      await runCmd('git fetch https://github.com/beckhamer1104/loyaltech-radius.git refs/heads/loyaltech-production:refs/remotes/loyaltech/production --quiet', appDir, 15000);
    } catch {
      // network issue, continue with local only
    }

    const local = (await runCmd('git rev-parse --short HEAD', appDir, 5000)).trim();

    let remote = local;
    try {
      remote = (await runCmd('git rev-parse --short loyaltech/production', appDir, 5000)).trim();
    } catch {
      // ignore
    }

    const hasUpdate = local !== remote && (await runCmd('git merge-base --is-ancestor HEAD loyaltech/production && echo yes', appDir, 5000).catch(() => '')).trim() === 'yes';

    // Get commits: if update available, show what's new; otherwise show last 20
    let logRange: string;
    if (hasUpdate) {
      logRange = 'HEAD..loyaltech/production';
    } else {
      logRange = '-20';
    }

    const logOut = await runCmd(`git log ${logRange} --format='%h|%ci|%an|%s'`, appDir, 10000);

    const commits = logOut.trim().split('\n').filter(Boolean).map(line => {
      const [hash, date, author, ...subjectParts] = line.split('|');
      return {
        hash: hash?.trim() || '',
        date: date?.trim() || '',
        author: author?.trim() || '',
        subject: subjectParts.join('|').trim() || '',
      };
    });

    return NextResponse.json({
      success: true,
      hasUpdate,
      localCommit: local,
      remoteCommit: remote,
      commits,
    });
  } catch (error: any) {
    console.error('Changelog error:', error);
    return NextResponse.json({ error: 'Failed to get changelog', detail: error.message }, { status: 500 });
  }
}

/**
 * POST /api/admin/system/changelog
 * Body: { action: 'update' }
 * Spawns a detached background shell script that runs:
 *   git pull + prisma db push + build backend + build frontend + restart PM2
 * Returns immediately with { phase: 'running' } so the frontend can poll GET ?action=status
 */
export async function POST(req: NextRequest) {
  const authCheck = await requirePermission('settings.edit');
  if (!authCheck.authorized) return authCheck.response;
  const { action } = await req.json();
  if (action !== 'update') return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  return NextResponse.json({ success: false, error: 'Pembaruan Loyal-Tech menggunakan artifact CI tervalidasi dan aktivasi manual oleh admin server. Jalankan deploy/loyaltech-ci-update.sh untuk pemeriksaan dan staging. Tidak ada build atau perubahan layanan dari panel.' }, { status: 409 });
}
