import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import { buildDbConfig, pool } from '../config/database.js';

describe('buildDbConfig', () => {
  after(async () => {
    await pool.end();
  });

  it('disables allowPublicKeyRetrieval by default', () => {
    const config = buildDbConfig({});
    assert.equal(config.allowPublicKeyRetrieval, false);
  });

  it('keeps allowPublicKeyRetrieval disabled when env is false or non-true', () => {
    assert.equal(buildDbConfig({ DB_ALLOW_PUBLIC_KEY_RETRIEVAL: 'false' }).allowPublicKeyRetrieval, false);
    assert.equal(buildDbConfig({ DB_ALLOW_PUBLIC_KEY_RETRIEVAL: '1' }).allowPublicKeyRetrieval, false);
    assert.equal(buildDbConfig({ DB_ALLOW_PUBLIC_KEY_RETRIEVAL: '' }).allowPublicKeyRetrieval, false);
  });

  it('enables allowPublicKeyRetrieval only when env is explicitly true', () => {
    const config = buildDbConfig({ DB_ALLOW_PUBLIC_KEY_RETRIEVAL: 'true' });
    assert.equal(config.allowPublicKeyRetrieval, true);
  });
});
