// Loads the browser scripts into Node so the rules can be tested without a page.
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
globalThis.window = globalThis;
export const files = ['tiles', 'hand', 'rules/common', 'rules/simple', 'rules/hongkong', 'rules/taiwan', 'rules/riichi', 'rules/american', 'engine', 'ai', 'net', 'reference', 'lessons', 'layouts', 'matching'];
for (const f of files) { const p = path.join(root, 'js', f + '.js'); if (fs.existsSync(p)) vm.runInThisContext(fs.readFileSync(p, 'utf8'), { filename: p }); }
export default globalThis.MJ;
