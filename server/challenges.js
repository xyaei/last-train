// The cases are encrypted in cases.bin. The key comes from CASES_KEY, or from the file cases.key on your own computer. Never commit cases.key.
import fs from 'fs'; import { createDecipheriv } from 'crypto';
const at = f => new URL(f, import.meta.url), key = (process.env.CASES_KEY || (fs.existsSync(at('../cases.key')) ? fs.readFileSync(at('../cases.key'), 'utf8') : '')).trim(); let code;
try { const b = fs.readFileSync(at('./cases.bin')), d = createDecipheriv('aes-256-gcm', Buffer.from(key, 'hex'), b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); code = Buffer.concat([d.update(b.subarray(28)), d.final()]); } catch { console.error(key ? 'CASES_KEY is wrong. Copy it again from cases.key.' : 'CASES_KEY is missing. Set it to the text in cases.key.'); process.exit(1); }
const m = await import('data:text/javascript;base64,' + code.toString('base64')); export const { LIST, TYPES, make, strong } = m;
