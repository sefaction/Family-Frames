import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
const params = {N: 32768, r: 8, p: 3, maxmem: 48 * 1024 * 1024};

export async function makeVerifier(password) {
  const salt = randomBytes(16);
  const digest = await derive(password, salt, 64, params);
  return ['scrypt-v1', salt.toString('hex'), digest.toString('hex')].join('$');
}

export async function matchesVerifier(password, record) {
  if (!/^scrypt-v1\$[a-f0-9]{32}\$[a-f0-9]{128}$/.test(record)) return false;
  const [, salt, digest] = record.split('$');
  const key = await derive(password, Buffer.from(salt, 'hex'), 64, params);
  return timingSafeEqual(key, Buffer.from(digest, 'hex'));
}
