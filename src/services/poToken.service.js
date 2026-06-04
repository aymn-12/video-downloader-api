import { generate } from 'youtube-po-token-generator';
import { logger } from '../../utils/logger.js';

const TTL_MS = 25 * 60 * 1000; // 25 minutes (tokens expire ~30min)

let _cache = null;
let _expiry = 0;
let _inflight = null; // prevent stampede

export const getPoTokens = async () => {
  const now = Date.now();
  if (_cache && now < _expiry) return _cache;

  // If a generation is already in-flight, wait for it
  if (_inflight) return _inflight;

  _inflight = (async () => {
    try {
      logger.info('[po_token] Generating new PO token...');
      const tokens = await generate(); // { visitorData, poToken }
      _cache = tokens;
      _expiry = Date.now() + TTL_MS;
      logger.info('[po_token] Token generated and cached.');
      return tokens;
    } catch (err) {
      logger.error(`[po_token] Generation failed: ${err.message}`);
      return null;
    } finally {
      _inflight = null;
    }
  })();

  return _inflight;
};
