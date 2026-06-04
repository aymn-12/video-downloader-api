import fs from 'fs';
import path from 'path';
import { logger } from './logger.js';

const TOKEN_PATH = path.join(process.cwd(), 'youtube-oauth2.token.json');

export const setupOAuthToken = () => {
  const b64 = process.env.YOUTUBE_OAUTH2_TOKEN;
  if (!b64) return false;
  if (fs.existsSync(TOKEN_PATH)) return true; // already written

  try {
    const json = Buffer.from(b64, 'base64').toString('utf-8');
    JSON.parse(json); // validate it's real JSON before writing
    fs.writeFileSync(TOKEN_PATH, json, 'utf-8');
    logger.info('[oauth2] Token written to disk.');
    return true;
  } catch (err) {
    logger.error(`[oauth2] Failed to decode token: ${err.message}`);
    return false;
  }
};

export const hasOAuthToken = () => fs.existsSync(TOKEN_PATH);
export const OAUTH_TOKEN_PATH = TOKEN_PATH;
