import * as blob from '@vercel/blob';
import {S3Client, ListObjectsV2Command, GetObjectCommand, PutObjectCommand} from '@aws-sdk/client-s3';

export const narrativeKey = /^narratives\/\d{4}-\d{2}-\d{2}\.json$/;
export const snapshotKey = /^snapshots\/\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}Z\.json$/;

async function listAll(page) {
  const files = [];
  let cursor;
  do {
    const result = await page(cursor);
    files.push(...result.files);
    if (!result.more) break;
    if (!result.next || result.next === cursor) throw Error('Invalid storage cursor');
    cursor = result.next;
  } while (cursor);
  return files;
}

export const legacy = {
  name: 'Vercel Blob',
  list(prefix) {
    return listAll(async cursor => {
      const page = await blob.list({prefix, limit: 1000, cursor});
      return {files: page.blobs, more: page.hasMore, next: page.cursor};
    });
  },
  async read(key) {
    const item = await blob.get(key, {access: 'private', useCache: false});
    if (!item || item.statusCode === 404) return null;
    if (item.statusCode !== 200) throw Error('Blob read failed');
    return Buffer.from(await new Response(item.stream).arrayBuffer());
  },
  async write(key, data, overwrite = false) {
    await blob.put(key, data, {access: 'private', contentType: 'application/json',
      addRandomSuffix: false, allowOverwrite: overwrite});
  }
};

export function r2Store(client, Bucket) {
  return {
    name: 'Cloudflare R2',
    list(Prefix) {
      return listAll(async ContinuationToken => {
        const page = await client.send(new ListObjectsV2Command({Bucket, Prefix, ContinuationToken}));
        return {
          files: (page.Contents || []).map(x => ({pathname: x.Key, uploadedAt: x.LastModified})),
          more: page.IsTruncated, next: page.NextContinuationToken
        };
      });
    },
    async read(Key) {
      try {
        const result = await client.send(new GetObjectCommand({Bucket, Key}));
        return Buffer.from(await result.Body.transformToByteArray());
      } catch (error) {
        if (error.name === 'NoSuchKey') return null;
        throw error;
      }
    },
    async write(Key, Body, overwrite = false) {
      await client.send(new PutObjectCommand({
        Bucket, Key, Body, ContentType: 'application/json',
        ...(!overwrite && {IfNoneMatch: '*'})
      }));
    }
  };
}

export function configuredStore(env) {
  const {R2_ACCOUNT_ID: account, R2_BUCKET: bucket, R2_ACCESS_KEY_ID: accessKeyId,
    R2_SECRET_ACCESS_KEY: secretAccessKey} = env;
  if ([account, bucket, accessKeyId, secretAccessKey].every(x => x === undefined)) return legacy;
  if (!/^[a-f0-9]{32}$/i.test(account) || !bucket || !accessKeyId || !secretAccessKey) {
    throw Error('Incomplete R2 configuration');
  }
  return r2Store(new S3Client({
    endpoint: 'https://' + account + '.r2.cloudflarestorage.com',
    region: 'auto', forcePathStyle: true, credentials: {accessKeyId, secretAccessKey},
    requestChecksumCalculation: 'WHEN_REQUIRED', responseChecksumValidation: 'WHEN_REQUIRED',
    maxAttempts: 2, requestHandler: {connectionTimeout: 3000, requestTimeout: 10000}
  }), bucket);
}

let store;
export function storage() {
  return store ??= configuredStore(process.env);
}
