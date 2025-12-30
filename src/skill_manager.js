import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/**
 * Skill Manager - 管理 Claude Skills
 */
export class SkillManager {
  constructor() {
    this.skills = new Map();
    this.loadSkills();
  }

  /**
   * 加载所有 Skill 定义
   */
  loadSkills() {
    console.log('\n📚 [Skill Manager] Initializing...');
    try {
      const skillPath = join(__dirname, '..', 'skills', 'ppt-generator-skill.md');
      console.log(`📖 [Skill Manager] Loading skill from: ${skillPath}`);
      
      const skillContent = readFileSync(skillPath, 'utf-8');
      const skill = this.parseSkill(skillContent);
      this.skills.set(skill.name, skill);
      
      console.log(`✅ [Skill Manager] Successfully loaded skill: ${skill.name}`);
      console.log(`   - Description: ${skill.description}`);
      console.log(`   - Version: ${skill.version}`);
      console.log(`   - Content length: ${skill.content.length} characters\n`);
    } catch (error) {
      console.error('❌ [Skill Manager] Could not load skills:', error.message);
      console.error(`   Error details:`, error);
    }
  }

  /**
   * 解析 Skill Markdown 文件
   */
  parseSkill(content) {
    // 解析 frontmatter
    const frontmatterMatch = content.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
    if (!frontmatterMatch) {
      throw new Error('Invalid skill format: missing frontmatter');
    }

    const frontmatter = frontmatterMatch[1];
    const body = frontmatterMatch[2];

    // 解析 frontmatter 字段
    const metadata = {};
    frontmatter.split('\n').forEach(line => {
      const match = line.match(/^(\w+):\s*(.+)$/);
      if (match) {
        metadata[match[1]] = match[2].trim();
      }
    });

    return {
      name: metadata.name,
      description: metadata.description,
      version: metadata.version,
      content: body.trim()
    };
  }

  /**
   * 获取 Skill
   */
  getSkill(name) {
    return this.skills.get(name);
  }

  /**
   * 获取 Skill 的指令内容（用于嵌入到 agent instruction）
   */
  getSkillInstruction(name) {
    console.log(`🔧 [Skill Manager] Requesting skill instruction: ${name}`);
    
    const skill = this.getSkill(name);
    if (!skill) {
      console.warn(`⚠️  [Skill Manager] Skill not found: ${name}`);
      console.log(`   Available skills: ${this.listSkills().join(', ') || 'none'}`);
      return null;
    }

    console.log(`✅ [Skill Manager] Skill instruction retrieved: ${name}`);
    console.log(`   - Skill version: ${skill.version}`);
    console.log(`   - Instruction length: ${skill.content.length} characters`);
    
    const instruction = `\n\n## Skill: ${skill.name}\n${skill.description}\n\n${skill.content}`;
    console.log(`📝 [Skill Manager] Skill instruction prepared for agent\n`);
    
    return instruction;
  }

  /**
   * 获取所有已加载的 Skill 名称
   */
  listSkills() {
    return Array.from(this.skills.keys());
  }
}

// 导出单例
export const skillManager = new SkillManager();

