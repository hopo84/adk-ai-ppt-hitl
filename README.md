# AI PPT Generator with Human-in-the-Loop (ADK JS)

This is a minimal runnable example using **Google ADK (JS)** that demonstrates:

- AI-driven PPT outline generation
- Human approval (Human-in-the-Loop)
- Sequential agent workflow
- OpenRouter integration with Claude 3.5 Sonnet

## Prerequisites
- Node.js >= 18
- npm
- OpenRouter API Key ([获取密钥](https://openrouter.ai/keys))

## Install
```bash
npm install
```

## Configuration

创建 `.env` 文件在项目根目录：

```bash
# 必需
OPENROUTER_API_KEY=your_openrouter_api_key_here

# 可选
OPENROUTER_HTTP_REFERER=http://localhost:3000
OPENROUTER_X_TITLE=ADK AI PPT HITL
```

## Run
```bash
npm start
```

You will be prompted in the terminal to approve or reject the generated PPT outline.

## Architecture

- **OpenRouter LLM** (`src/openrouter_llm.js`): 自定义 LLM 实现，支持 OpenRouter API
- **Claude Skill Integration** (`src/skill_manager.js`): Skill 管理器，加载和管理 Claude Skills
- **Sequential Agents**: 三个顺序执行的 agent，使用结构化数据传递
  1. `ppt_generator`: 使用 Claude Skill 生成 PPT 大纲，结果存储到 `session.state.ppt_outline`
  2. `human_approval`: 人工审批，收集用户反馈，结果存储到 `session.state.approval_result`
  3. `finalizer`: 基于结构化审批数据做出最终决策

### Claude Skill

`pptGeneratorAgent` 现在使用 Claude Skill 来生成 PPT 大纲，而不是传统的工具调用。Skill 定义位于 `skills/ppt-generator-skill.md`，包含：

- **结构化指令**: 如何生成专业的大纲
- **质量标准**: 确保输出质量
- **示例格式**: 提供输出模板
- **最佳实践**: 针对不同受众的调整建议

Skill 的优势：
- 更灵活的内容生成
- 更好的上下文理解
- 可重用的专业知识封装
- 易于维护和更新

## Workflow Features

### 结构化审批流程

审批结果包含完整的结构化数据：

```javascript
{
  approved: true/false,           // 布尔值：是否批准
  decision: "approved/rejected",  // 字符串：决策类型
  user_feedback: "...",           // 字符串：用户反馈/意见
  timestamp: "2024-..."           // ISO 时间戳
}
```

### 用户交互

- 批准时可提供反馈意见
- 拒绝时需要说明原因
- 所有数据结构化存储，便于后续处理

### 程序化访问

可以直接从 `session.state` 访问结构化数据进行逻辑判断：

```javascript
const approvalResult = session.state.approval_result;
if (approvalResult.approved) {
  // 处理批准逻辑
} else {
  // 处理拒绝逻辑，包含 user_feedback
}
```# adk-ai-ppt-hitl
