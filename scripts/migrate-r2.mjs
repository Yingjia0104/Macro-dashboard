import {pathToFileURL} from 'node:url';
import {legacy, storage, narrativeKey, snapshotKey} from '../lib/storage.js';

export async function migrate(source, destination, apply = false) {
  if (source === destination) throw Error('R2 configuration required');
  const stats = {missing: 0, copied: 0, identical: 0, conflicts: []};
  for (const [prefix, allowed] of [['narratives/', narrativeKey], ['snapshots/', snapshotKey]]) {
    const files = await source.list(prefix);
    const existing = new Set((await destination.list(prefix)).map(item => item.pathname));
    for (const {pathname: key} of files) {
      if (!allowed.test(key)) continue;
      if (!apply && !existing.has(key)) {
        stats.missing++;
        continue;
      }
      const data = await source.read(key);
      if (!data) throw Error('Missing source: ' + key);
      JSON.parse(data.toString('utf8'));
      if (existing.has(key)) {
        if (data.equals(await destination.read(key))) stats.identical++;
        else stats.conflicts.push(key);
        continue;
      }
      await destination.write(key, data, false);
      if (!data.equals(await destination.read(key))) throw Error('Verification failed: ' + key);
      stats.copied++;
    }
  }
  return stats;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const report = await migrate(legacy, storage(), process.argv.includes('--apply'));
    console.log(JSON.stringify(report, null, 2));
    if (report.conflicts.length) process.exitCode = 2;
  } catch (error) {
    console.error('迁移中断。请检查两端存储权限和服务状态。', error.name, error.$metadata?.httpStatusCode || '');
    process.exitCode = 1;
  }
}
