/**
 * Rule Loader — 从 JSON 文件加载规则定义
 */

import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { RuleDefinition } from '@jlceda-mcp/shared';

const __dirname = dirname(fileURLToPath(import.meta.url));
// 打包后 __dirname = dist/，规则在 dist/rules/rules/
// 开发时 __dirname = src/rules/，规则在 src/rules/rules/
const CANDIDATE_DIRS = [
  join(__dirname, 'rules', 'rules'),
  join(__dirname, 'rules'),
  join(__dirname, '..', 'rules', 'rules'),
];

export class RuleLoader {
  /** 加载所有规则文件 */
  static loadAll(): RuleDefinition[] {
    const rules: RuleDefinition[] = [];
    const rulesDir = CANDIDATE_DIRS.find(d => existsSync(d));
    if (!rulesDir) {
      console.error(`[RuleLoader] 规则目录不存在，尝试过: ${CANDIDATE_DIRS.join(', ')}`);
      return [];
    }

    let files: string[];
    try {
      files = readdirSync(rulesDir).filter(f => f.endsWith('.json'));
    } catch {
      console.error(`[RuleLoader] 读取规则目录失败: ${rulesDir}`);
      return [];
    }

    for (const file of files) {
      const filePath = join(rulesDir, file);
      try {
        const content = readFileSync(filePath, 'utf-8');
        const parsed = JSON.parse(content) as RuleDefinition[];
        if (Array.isArray(parsed)) {
          rules.push(...parsed.filter(r => r.enabled !== false));
        }
      } catch (err) {
        console.error(`[RuleLoader] 加载规则文件失败 ${file}: ${(err as Error).message}`);
      }
    }

    console.error(`[RuleLoader] 已加载 ${rules.length} 条规则 (from ${rulesDir})`);
    return rules;
  }
}
