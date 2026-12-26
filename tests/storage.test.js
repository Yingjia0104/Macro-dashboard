import test from 'node:test';
import assert from 'node:assert/strict';
import {configuredStore, legacy, r2Store} from '../lib/storage.js';
import {migrate} from '../scripts/migrate-r2.mjs';
import {S3Client} from '@aws-sdk/client-s3';
import archive from '../api/archive.js';
import narrative from '../api/narrative.js';
import collect from '../api/collect.js';

const env = {R2_ACCOUNT_ID:'a'.repeat(32), R2_BUCKET:'test', R2_ACCESS_KEY_ID:'example', R2_SECRET_ACCESS_KEY:'example'};
const report = 'narratives/2026-12-11.json';
const snapshot = 'snapshots/2026-12-11T00-00-00Z.json';

test('legacy only before setup, partial R2 settings fail closed', () => {
  assert.equal(configuredStore({}), legacy);
  assert.throws(() => configuredStore({R2_BUCKET:'test'}));
  assert.throws(() => configuredStore({...env, R2_ACCOUNT_ID:'fake.example.com'}));
  assert.equal(configuredStore(env).name, 'Cloudflare R2');
});

test('R2 lists all pages, scopes the prefix and surfaces denied reads', async () => {
  const calls = [];
  const s = r2Store({async send({input}) {
    calls.push(input);
    if (input.Key) throw Object.assign(Error(), {name:input.Key === report?'NoSuchKey':'AccessDenied'});
    return input.ContinuationToken ? {Contents:[{Key:report}]} : {IsTruncated:true, NextContinuationToken:'next'};
  }}, 'test');
  assert.equal((await s.list('narratives/'))[0].pathname, report);
  assert.equal(calls[1].ContinuationToken,'next');
  assert.equal(calls[1].Prefix,'narratives/');
  assert.equal(await s.read(report),null);
  await assert.rejects(s.read(snapshot),{name:'AccessDenied'});
  const invalid = r2Store({async send(){return {IsTruncated:true}}},'test');
  await assert.rejects(invalid.list('snapshots/'),/cursor/);
});

function memoryStore(items) {
  return {
    list: async prefix => [...items.keys()].filter(k=>k.startsWith(prefix)).map(pathname=>({pathname})),
    read: async key => items.get(key),
    write: async (key,data,overwrite) => {
      assert.equal(overwrite,false);
      assert.equal(items.has(key),false);
      items.set(key,data);
    }
  };
}
test('migration previews, verifies, skips foreign files and preserves newer R2 data on rerun', async () => {
  const a = Buffer.from('{"date":"2026-12-11","version":1}');
  const b = Buffer.from('{"date":"2026-12-11","version":2}');
  const snap = Buffer.from('{"capturedAt":"2026-12-11T00:00:00.000Z"}');
  const source = memoryStore(new Map([[snapshot,snap],[report,a],['narratives/other.json',a]]));
  const map = new Map([[report,b]]), dest = memoryStore(map);
  const preview = await migrate(source,dest);
  assert.equal(preview.missing,1);
  assert.equal(map.size,1);
  assert.deepEqual(preview.excluded,['narratives/other.json']);
  assert.deepEqual(preview.conflicts,[report]);
  assert.equal(preview.files.find(f=>f.key===snapshot).source.bytes,snap.length);
  assert.equal(preview.files.find(f=>f.key===report).source.date,'2026-12-11');
  const applied = await migrate(source,dest,true);
  assert.equal(applied.copied,1);
  assert.equal(applied.missing,0);
  assert.equal(applied.files.find(f=>f.key===snapshot).result,'copied');
  assert.deepEqual(applied.conflicts,[report]);
  assert.equal(map.get(report),b);
  assert.equal((await migrate(source,dest,true)).identical,1);
  assert.equal(map.size,2);
  const broken = memoryStore(new Map());
  broken.read = async () => b;
  await assert.rejects(migrate(source,broken,true), /Verification failed/);
});

test('migration validates every date before writing any file', async () => {
  const valid=Buffer.from('{"date":"2026-12-11"}');
  const invalid=Buffer.from('{"capturedAt":"2026-12-12T00:00:00Z"}');
  const destination=new Map();
  const source=memoryStore(new Map([[report,valid],[snapshot,invalid]]));
  await assert.rejects(migrate(source,memoryStore(destination),true),/Snapshot date mismatch/);
  assert.equal(destination.size,0);
  await assert.rejects(migrate(memoryStore(new Map([[report,Buffer.from('{"date":"2026-12-10"}')]])),memoryStore(destination)),/Report date mismatch/);
  await assert.rejects(migrate(memoryStore(new Map()),memoryStore(destination)),/No source files found/);
});

test('daily report and collector APIs read back private objects with original overwrite rules', async t => {
  const original = process.env;
  process.env = {...original, ...env, CRON_SECRET:'cron', NARRATIVE_SECRET:'report'};
  t.after(() => {process.env=original});
  const data = new Map();
  t.mock.method(globalThis,'fetch',async () => Response.json({}));
  t.mock.method(S3Client.prototype,'send',async command=>{
    const {Key,Prefix,Body,Bucket,IfNoneMatch} = command.input;
    assert.equal(Bucket,'test');
    if (Prefix) return {Contents:[...data.keys()].filter(k=>k.startsWith(Prefix)).map(Key=>({Key}))};
    if (Body) {
      assert.equal(IfNoneMatch, Key.startsWith('snapshots/')?'*':undefined);
      data.set(Key,Body);
      return {};
    }
    if (!data.has(Key)) throw Object.assign(Error(),{name:'NoSuchKey'});
    return {Body:{transformToByteArray:async()=>Buffer.from(data.get(Key))}};
  });
  async function run(handler, req, status=200) {
    const res={setHeader(){},status(code){this.code=code;return this},json(body){this.body=body}};
    await handler({method:'GET',headers:{},query:{},...req},res);
    assert.equal(res.code,status);
    return res.body;
  }
  const body={date:'2026-12-11',gold:'金',dollar:'美元',theme:'交易',drivers:['利率'],
    sources:[{name:'媒体',title:'报道',publishedAt:'2026-12-11T10:00:00Z',url:'https://example.com/'}]};
  await run(narrative,{method:'POST',headers:{authorization:'Bearer report'},body});
  assert.ok(data.has(report));
  assert.equal((await run(narrative,{})).records[0].theme,'交易');
  const {file}=await run(collect,{headers:{authorization:'Bearer cron'}});
  const result=await run(archive,{});
  assert.equal(result.files[0].file,file);
  assert.match(result.storage,/R2/);
  assert.equal((await run(archive,{query:{file}})).version,1);
  await run(archive,{query:{file:report}},400);
  await run(archive,{query:{file:'snapshots/2000-01-01T00-00-00Z.json'}},404);
});
