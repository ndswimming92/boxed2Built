import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sources(path) : /\.tsx?$/.test(name) ? [path] : [];
  });
}

// The storage is private, so a permanent link to it is always a broken picture.
test('nothing builds a permanent public link to a customer photo', () => {
  const offenders = [...sources('src'), ...sources('supabase/functions')].filter((path) => {
    const code = readFileSync(path, 'utf8');
    return (
      code.includes('object/public/furniture-photos') ||
      (code.includes("'furniture-photos'") && code.includes('getPublicUrl'))
    );
  });
  assert.deepEqual(offenders, []);
});
