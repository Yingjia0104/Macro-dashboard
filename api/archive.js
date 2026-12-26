import {storage, snapshotKey} from '../lib/storage.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({error: 'Method not allowed'});
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.query.file) {
      const file = String(req.query.file);
      if (!snapshotKey.test(file)) return res.status(400).json({error: 'Invalid snapshot'});
      const item = await storage().read(file);
      if (!item) return res.status(404).json({error: 'Not found'});
      return res.status(200).json(JSON.parse(item.toString('utf8')));
    }
    const files = (await storage().list('snapshots/'))
      .filter(x => snapshotKey.test(x.pathname))
      .map(x => ({file: x.pathname, savedAt: x.uploadedAt}))
      .sort((a,b) => b.file.localeCompare(a.file)).slice(0,60);
    return res.status(200).json({files, storage: storage().name + ' 私有存储'});
  } catch (e) {
    console.error('archive', e.name);
    return res.status(503).json({error: 'Archive unavailable'});
  }
}
