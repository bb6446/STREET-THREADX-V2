#!/usr/bin/env node
/**
 * scripts/deploy-rules.mjs
 * Automated Firestore Security Rules deployer for Street ThreadX.
 *
 * 1. Reads VITE_FIREBASE_PROJECT_ID and VITE_ADMIN_UID from .env / .env.local / process.env.
 * 2. Syncs `.firebaserc` with VITE_FIREBASE_PROJECT_ID.
 * 3. Injects VITE_ADMIN_UID into `firestore.rules` (replacing `<YOUR_ADMIN_UID_HERE>`).
 * 4. Runs `npx firebase-tools deploy --only firestore:rules --project <PROJECT_ID>`.
 * 5. Restores `<YOUR_ADMIN_UID_HERE>` in `firestore.rules` inside `finally` so the real Admin UID
 *    is never accidentally committed to Git.
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const RULES_PATH = path.join(ROOT_DIR, 'firestore.rules');
const FIREBASERC_PATH = path.join(ROOT_DIR, '.firebaserc');
const FIREBASE_JSON_PATH = path.join(ROOT_DIR, 'firebase.json');
const APPLET_CONFIG_PATH = path.join(ROOT_DIR, 'firebase-applet-config.json');
const ADMIN_UID_PLACEHOLDER = '<YOUR_ADMIN_UID_HERE>';

function readAppletConfig() {
  try {
    if (!fs.existsSync(APPLET_CONFIG_PATH)) return {};
    return JSON.parse(fs.readFileSync(APPLET_CONFIG_PATH, 'utf8'));
  } catch {
    return {};
  }
}

function parseEnvFile(filePath) {
  const vars = {};
  if (!fs.existsSync(filePath)) return vars;

  const raw = fs.readFileSync(filePath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    vars[key] = value;
  }
  return vars;
}

function loadEnvironment() {
  const fromEnv = parseEnvFile(path.join(ROOT_DIR, '.env'));
  const fromEnvLocal = parseEnvFile(path.join(ROOT_DIR, '.env.local'));
  return {
    ...fromEnv,
    ...fromEnvLocal,
    ...process.env,
  };
}

function main() {
  const dryRun = process.argv.includes('--dry-run');
  const env = loadEnvironment();
  const appletConfig = readAppletConfig();

  const projectId = (
    env.VITE_FIREBASE_PROJECT_ID ||
    env.FIREBASE_PROJECT_ID ||
    appletConfig.projectId ||
    ''
  ).trim();
  const databaseId = (
    env.VITE_FIREBASE_DATABASE_ID ||
    env.FIREBASE_DATABASE_ID ||
    appletConfig.firestoreDatabaseId ||
    '(default)'
  ).trim();
  const adminUid = (env.VITE_ADMIN_UID || env.ADMIN_UID || '').trim();

  if (!projectId) {
    console.error(
      '\n[deploy:rules] ERROR: Missing VITE_FIREBASE_PROJECT_ID and firebase-applet-config.json projectId.\n' +
        'Set VITE_FIREBASE_PROJECT_ID in your .env file (or CI environment variables) and try again.\n'
    );
    process.exit(1);
  }

  if (!/^[a-z0-9-]+$/.test(projectId)) {
    console.error(
      `\n[deploy:rules] ERROR: Invalid VITE_FIREBASE_PROJECT_ID "${projectId}". Expected lowercase letters, digits, and hyphens.\n`
    );
    process.exit(1);
  }

  if (!adminUid || adminUid === ADMIN_UID_PLACEHOLDER || !/^[a-zA-Z0-9_-]{6,128}$/.test(adminUid)) {
    console.error(
      '\n[deploy:rules] ERROR: Missing or invalid VITE_ADMIN_UID.\n' +
        'Copy your Firebase Auth User UID from Firebase Console -> Authentication -> Users,\n' +
        'set VITE_ADMIN_UID=<your-uid> in .env (or CI secrets), and re-run `npm run deploy:rules`.\n'
    );
    process.exit(1);
  }

  if (!fs.existsSync(RULES_PATH)) {
    console.error(`\n[deploy:rules] ERROR: Could not find ${RULES_PATH}\n`);
    process.exit(1);
  }

  const originalRules = fs.readFileSync(RULES_PATH, 'utf8');
  if (!originalRules.includes(ADMIN_UID_PLACEHOLDER)) {
    console.error(
      `\n[deploy:rules] ERROR: Placeholder "${ADMIN_UID_PLACEHOLDER}" not found in firestore.rules.\n`
    );
    process.exit(1);
  }

  // Sync .firebaserc with resolved projectId
  const firebasercPayload = {
    projects: {
      default: projectId,
    },
  };
  fs.writeFileSync(FIREBASERC_PATH, `${JSON.stringify(firebasercPayload, null, 2)}\n`, 'utf8');

  // Sync firebase.json firestore.database with resolved databaseId
  if (fs.existsSync(FIREBASE_JSON_PATH)) {
    const firebaseJson = JSON.parse(fs.readFileSync(FIREBASE_JSON_PATH, 'utf8'));
    firebaseJson.firestore = {
      ...(firebaseJson.firestore || {}),
      database: databaseId,
      rules: 'firestore.rules',
    };
    fs.writeFileSync(FIREBASE_JSON_PATH, `${JSON.stringify(firebaseJson, null, 2)}\n`, 'utf8');
  }

  const injectedRules = originalRules.split(ADMIN_UID_PLACEHOLDER).join(adminUid);

  try {
    fs.writeFileSync(RULES_PATH, injectedRules, 'utf8');
    console.log(
      `[deploy:rules] Injected VITE_ADMIN_UID into firestore.rules for project "${projectId}" (database: "${databaseId}").`
    );

    if (dryRun) {
      console.log('[deploy:rules] --dry-run enabled: skipping Firebase CLI deploy.');
      return;
    }

    const args = ['firebase-tools', 'deploy', '--only', 'firestore:rules', '--project', projectId];
    console.log(`[deploy:rules] Running: npx ${args.join(' ')}`);

    const result = spawnSync('npx', args, {
      cwd: ROOT_DIR,
      stdio: 'inherit',
      shell: process.platform === 'win32',
    });

    if (result.error) {
      console.error('[deploy:rules] Failed to launch Firebase CLI:', result.error.message);
      process.exit(1);
    }

    if (result.status !== 0) {
      console.error(
        `\n[deploy:rules] Firebase rules deployment exited with code ${result.status}.\n` +
          'If not authenticated yet, run `npx firebase login` first, then re-run `npm run deploy:rules`.\n'
      );
      process.exit(result.status ?? 1);
    }

    console.log(`\n[deploy:rules] Successfully deployed firestore.rules to "${projectId}".`);
  } finally {
    // Always restore placeholder in git working tree so Admin UID is never committed
    fs.writeFileSync(RULES_PATH, originalRules, 'utf8');
    console.log('[deploy:rules] Restored <YOUR_ADMIN_UID_HERE> placeholder in local firestore.rules.');
  }
}

main();
