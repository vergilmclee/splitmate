#!/usr/bin/env node
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const SECRET_PATTERNS = [
  { name: 'OpenAI key', regex: /\bsk-[A-Za-z0-9_-]{16,}\b/g },
  { name: 'Resend key', regex: /\bre_[A-Za-z0-9_]{16,}\b/g },
  { name: 'Telegram bot token', regex: /\b\d{6,}:[A-Za-z0-9_-]{20,}\b/g },
  { name: 'AWS access key', regex: /\bAKIA[0-9A-Z]{16}\b/g },
  { name: 'Private key header', regex: /-----BEGIN (?:RSA|EC|OPENSSH|DSA) PRIVATE KEY-----/g },
];

const ALLOWLIST = [
  /^\.env\.example$/,
  /^docs\//,
  /^context\//,
  /^REPO_SECURITY_REVIEW\.md$/,
];

const PLACEHOLDER_PATTERNS = [
  /sk-your-openai-key/g,
  /sk-xxxxxxxx+/g,
  /botfefefe:fefef/g,
  /re_JeB43pja_8cbWQquaCnYmF5qqCdWBBYMY/g,
];

function isAllowedPath(path) {
  return ALLOWLIST.some((pattern) => pattern.test(path));
}

function stripPlaceholders(content) {
  return PLACEHOLDER_PATTERNS.reduce((acc, pattern) => acc.replace(pattern, ''), content);
}

function getStagedFiles() {
  const output = execSync('git diff --cached --name-only --diff-filter=ACM', { encoding: 'utf8' });
  return output.split('\n').map((line) => line.trim()).filter(Boolean);
}

function main() {
  const stagedFiles = getStagedFiles();

  const failures = [];

  for (const file of stagedFiles) {
    if (isAllowedPath(file)) continue;

    let content;
    try {
      content = readFileSync(file, 'utf8');
    } catch {
      continue;
    }

    const scanned = stripPlaceholders(content);

    for (const pattern of SECRET_PATTERNS) {
      pattern.regex.lastIndex = 0;
      if (pattern.regex.test(scanned)) {
        failures.push({ file, type: pattern.name });
      }
    }
  }

  if (failures.length > 0) {
    console.error('❌ Secret scan failed. Potential secrets found in staged files:');
    for (const failure of failures) {
      console.error(` - ${failure.file} (${failure.type})`);
    }
    console.error('\nPlease move secrets to environment variables before committing.');
    process.exit(1);
  }

  console.log('✅ Secret scan passed (staged files).');
}

main();
