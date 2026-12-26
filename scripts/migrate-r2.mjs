import {pathToFileURL} from 'node:url';
import {legacy, storage, narrativeKey, snapshotKey} from '../lib/storage.js';
import {validDate} from '../lib/narrative.js';

function metadata(key, data) {
  let record;
  try { record = JSON.parse(data.toString('utf8')); }
  catch { throw Error('Invalid JSON: ' + key); }
  if (!record || typeof record !== 'object' || Array.isArray(record)) throw Error('Invalid record: ' + key);
  if (narrativeKey.test(key)) {
    const date = key.slice('narratives/'.length, -'.json'.length);
    if (!validDate(date) || record.date !== date) throw Error('Report date mismatch: ' + key);
    return {date, bytes: data.length, updatedAt: record.updatedAt || null};
  }
  const match = key.match(/^snapshots\/(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})Z\.json$/);
  const capturedAt = record.capturedAt;
  const expected = match && `${match[1]}T${match[2]}:${match[3]}:${match[4]}Z`;
  const actual = typeof capturedAt === 'string' && Number.isFinite(Date.parse(capturedAt))
    ? new Date(capturedAt).toISOString().slice(0,19) + 'Z' : null;
  if (!match || !validDate(match[1]) || actual !== expected) throw Error('Snapshot date mismatch: ' + key);
  return {date: match[1], bytes: data.length, capturedAt};
}

export async function migrate(source, destination, apply = false) {
  if (source === destination) throw Error('R2 configuration required');
  const sourceFiles = await source.list('');
  if (!sourceFiles.length) throw Error('No source files found; verify the legacy store');
  const stats = {sourceTotal: sourceFiles.length, destinationTotalBefore: 0,
    missing: 0, copied: 0, identical: 0, conflicts: [], excluded: [], files: []};
  for (const {pathname: key} of sourceFiles) {
    if (!narrativeKey.test(key) && !snapshotKey.test(key)) stats.excluded.push(key);
  }
  const pending = [];
  for (const [prefix, allowed] of [['narratives/', narrativeKey], ['snapshots/', snapshotKey]]) {
    const existing = new Set((await destination.list(prefix)).map(item => item.pathname));
    stats.destinationTotalBefore += [...existing].filter(key => allowed.test(key)).length;
    for (const {pathname: key} of sourceFiles) {
      if (!allowed.test(key)) continue;
      const data = await source.read(key);
      if (!data) throw Error('Missing source: ' + key);
      const file = {key, source: metadata(key, data)};
      if (existing.has(key)) {
        const current = await destination.read(key);
        if (!current) throw Error('Missing destination: ' + key);
        file.destination = metadata(key, current);
        if (data.equals(current)) { stats.identical++; file.result = 'identical'; }
        else { stats.conflicts.push(key); file.result = 'conflict'; }
        stats.files.push(file);
        continue;
      }
      file.result = 'missing';
      stats.missing++;
      stats.files.push(file);
      pending.push({key, data, file});
    }
  }
  if (apply) for (const {key, data, file} of pending) {
    await destination.write(key, data, false);
    const saved = await destination.read(key);
    if (!saved || !data.equals(saved)) throw Error('Verification failed: ' + key);
    file.destination = metadata(key, saved);
    file.result = 'copied';
    stats.missing--;
    stats.copied++;
  }
  return stats;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const report = await migrate(legacy, storage(), process.argv.includes('--apply'));
    console.log(JSON.stringify(report, null, 2));
    if (report.conflicts.length || report.excluded.length) process.exitCode = 2;
  } catch (error) {
    console.error('迁移中断。请检查两端存储权限和服务状态。', error.name, error.$metadata?.httpStatusCode || '');
    process.exitCode = 1;
  }
}
