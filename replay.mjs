import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import pairs from './pairs.json' with { type: 'json' };
import { card, score } from './agreement.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const home = mkdtempSync(join(tmpdir(), 'agreement-'));
const config = join(home, 'mount.json');
const out = join(home, 'out');
const saved = join(root, 'evidence');
const record = process.argv[2] === '--record';
const binary = (pkg, name) => join(root, 'node_modules', '@knolo', pkg, 'bin', name + '.mjs');
const env = { HOME: home, USERPROFILE: home, PATH: process.env.PATH, SystemRoot: process.env.SystemRoot };
const run = (bin, ...args) => execFileSync(process.execPath, [bin, ...args],
  { cwd: home, env, encoding: 'utf8', timeout: 15000, stdio: ['pipe', 'pipe', 'pipe'] });
const cli = (...args) => run(binary('cli', 'knolo'), ...args);
const box = (...args) => run(binary('box', 'knolo-box'), ...args);
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const digest = file => createHash('sha256').update(readFileSync(file)).digest('hex');

function build() {
  const cfg = join(home, 'box.json');
  const skills = join(home, 'skills');
  for (const [key, pair] of Object.entries(pairs)) {
    assert.match(key, /^[a-z]+$/);
    mkdirSync(join(skills, key), { recursive: true });
    writeFileSync(join(skills, key, 'SKILL.md'), card(key, pair));
  }
  const empty = join(home, 'empty');
  mkdirSync(empty);
  mkdirSync(out);
  box('init', '--config', cfg, '--skills', skills, '--managed-skills', empty, '--agent', 'publisher');
  box('build', '--config', cfg);
  box('export', '--config', cfg, '--out', out, '--license', 'Apache-2.0');
  const image = join(out, 'skills.v5');
  const { sha256, stateRoot } = read(join(home, '.knolo', 'box', 'pins.json')).scopes.skills;
  assert.equal(digest(image), sha256);
  copyFileSync(join(home, '.knolo', 'box', 'policy.json'), join(out, 'policy.json'));
  cli('verify', image);
  cli('mount', 'add', 'sha256:' + sha256, '--path', image, '--policy', join(out, 'policy.json'),
      '--config', config, '--id', 'skills', '--agent', 'receiver', '--audit-dir', join(home, 'audit'));
  return { sha256, stateRoot };
}

async function queryAll() {
  const child = spawn(process.execPath, [binary('mcp', 'knolo-mcp'), '--config', config],
    { env, cwd: home, stdio: ['pipe', 'pipe', 'inherit'], timeout: 30000 });
  const lines = createInterface({ input: child.stdout });
  const stream = lines[Symbol.asyncIterator]();
  let seq = 0;
  const send = msg => child.stdin.write(JSON.stringify({ jsonrpc:'2.0', ...msg }) + '\n');
  async function request(method, params) {
    const id = ++seq;
    send({ id, method, params });
    for (;;) {
      const line = await stream.next();
      assert(!line.done, 'MCP stream ended before response');
      const msg = JSON.parse(line.value);
      if (msg.id !== id) continue;
      if (msg.error || msg.result.isError) throw Error(JSON.stringify(msg));
      return msg.result;
    }
  }
  try {
    await request('initialize', { protocolVersion:'2025-11-25', capabilities:{},
      clientInfo:{ name:'agreement-replay', version:'1.0.0' } });
    send({ method:'notifications/initialized' });
    for (const [key, pair] of Object.entries(pairs)) {
      const answer = await request('tools/call', { name:'knolo_search', arguments:{ query:key, limit:1 } });
      const data = answer.structuredContent ?? JSON.parse(answer.content[0].text);
      const hit = data.hits[0];
      assert(hit?.excerpt.includes('# ' + key + ' batch'), JSON.stringify(data));
      const k = score(pair.a, pair.b).kappa ?? 'undefined';
      assert(hit.excerpt.includes('kappa = ' + k + '.'), hit.excerpt);
      cli('receipt', 'export', hit.receiptId, '--config', config, '--redact',
        '--out', join(out, key + '.receipt.json'));
      console.log('MCP', key, 'kappa', k);
    }
  } finally {
    lines.close();
    child.kill();
  }
}

function check(dir, key, pin) {
  const bundle = join(dir, key + '.receipt.json');
  const image = join(dir, 'skills.v5');
  const doc = read(bundle);
  assert.equal(doc.receipt.query, key);
  assert.equal(doc.redacted.caller, true);
  assert.equal(doc.receipt.hitCount, 1);
  const verify = JSON.parse(cli('receipt', 'verify', bundle, '--pack', image));
  assert(verify.ok && verify.redactedCaller && verify.decision === 'allow');
  const cite = JSON.parse(cli('receipt', 'cite', bundle, '--pack', image));
  assert.equal(cite.pack.byteSha256, pin.sha256);
  assert.equal(cite.pack.stateRoot, pin.stateRoot);
  assert.equal(cite.bundleSha256, 'sha256-' + digest(bundle));
  for (const [kind, report] of Object.entries({ verify, cite })) {
    const file = join(dir, key + '.' + kind + '.json');
    if (dir === out) writeFileSync(file, JSON.stringify(report, null, 2) + '\n');
    else assert.deepEqual(read(file), report);
  }
  return doc.receipt.queryResult.resultRoot;
}

try {
  const pin = build();
  console.log('Pin', pin);
  await queryAll();
  writeFileSync(join(out, 'pin.json'), JSON.stringify(pin, null, 2) + '\n');
  const keys = Object.keys(pairs);
  const results = keys.map(k => check(out, k, pin));
  assert.equal(new Set(results).size, keys.length);
  const swapped = join(home, 'changed.json');
  const changed = read(join(out, 'balanced.receipt.json'));
  changed.receipt.queryResult.resultRoot = results[1];
  writeFileSync(swapped, JSON.stringify(changed));
  for (const verb of ['verify', 'cite']) {
    assert.throws(() => cli('receipt', verb, swapped, '--pack', join(out, 'skills.v5')),
      err => err.status > 0 && !err.signal);
  }
  if (record) {
    mkdirSync(saved);
    for (const file of ['pin.json', 'skills.v5', 'policy.json',
      ...keys.flatMap(k => ['receipt', 'verify', 'cite'].map(t => k + '.' + t + '.json'))])
      copyFileSync(join(out, file), join(saved, file));
  }
  assert.deepEqual(read(join(saved, 'pin.json')), pin);
  assert.equal(digest(join(saved, 'skills.v5')), pin.sha256);
  assert.deepEqual(keys.map(k => check(saved, k, pin)), results);
  console.log('PASS fresh and archived proofs agree. Swapped result rejected by verify and cite.');
} finally {
  rmSync(home, { recursive:true, force:true });
}
