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
- **Sequential Agents**: 三个顺序执行的 agent
  1. `ppt_generator`: 生成 PPT 大纲
  2. `human_approval`: 人工审批
  3. `finalizer`: 最终确认# adk-ai-ppt-hitl
