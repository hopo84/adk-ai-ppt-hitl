import 'dotenv/config';
import readlineSync from 'readline-sync';
import {
  LlmAgent,
  SequentialAgent,
  FunctionTool,
  InMemoryRunner,
} from '@google/adk';
import { OpenRouterLlm } from './openrouter_llm.js';

/**
 * Tool: Generate PPT outline (mock implementation)
 * In real use, replace with Gemini / LLM API call
 */
const generatePptTool = new FunctionTool({
  name: 'generate_ppt_outline',
  description: 'Generate a PPT outline based on topic and audience',
  parameters: {
    type: 'object',
    properties: {
      topic: { type: 'string' },
      audience: { type: 'string' }
    },
    required: ['topic', 'audience']
  },
  func: async ({ topic, audience }) => {
    return {
      title: topic,
      slides: [
        'Introduction',
        'Problem Statement',
        'Solution Overview',
        'Architecture',
        'Demo',
        'Conclusion'
      ],
      audience
    };
  }
});

/**
 * Tool: Human approval
 */
const humanApprovalTool = new FunctionTool({
  name: 'human_approval',
  description: 'Ask human to approve or reject the PPT outline',
  parameters: {
    type: 'object',
    properties: {
      outline: { type: 'object' }
    },
    required: ['outline']
  },
  func: async ({ outline }) => {
    console.log('\nGenerated PPT Outline:');
    console.log(JSON.stringify(outline, null, 2));

    const answer = readlineSync.question('\nApprove this outline? (y/n): ');
    if (answer.toLowerCase() === 'y') {
      return { approved: true };
    }
    return { approved: false };
  }
});

// 创建 OpenRouter LLM 实例
const openRouterLlm = new OpenRouterLlm({
  model: 'anthropic/claude-3.5-sonnet',
  apiKey: process.env.OPENROUTER_API_KEY
});

/**
 * Agent 1: Generate PPT
 */
const pptGeneratorAgent = new LlmAgent({
  name: 'ppt_generator',
  model: openRouterLlm,
  tools: [generatePptTool],
  instruction: `
You generate a PPT outline by calling the generate_ppt_outline tool.
`
});

/**
 * Agent 2: Human approval
 */
const approvalAgent = new LlmAgent({
  name: 'human_approval',
  model: openRouterLlm,
  tools: [humanApprovalTool],
  instruction: `
Ask the human to approve the generated PPT outline.
`
});

/**
 * Agent 3: Finalizer
 */
const finalizeAgent = new LlmAgent({
  name: 'finalizer',
  model: openRouterLlm,
  instruction: `
If approved, confirm completion. If rejected, explain that revision is needed.
`
});

/**
 * Sequential workflow
 */
const workflow = new SequentialAgent({
  name: 'ai_ppt_hitl_workflow',
  subAgents: [
    pptGeneratorAgent,
    approvalAgent,
    finalizeAgent
  ]
});

/**
 * Run
 */
async function main() {
  const runner = new InMemoryRunner({
    agent: workflow,
    appName: 'ai_ppt_hitl'
  });

  const userId = 'user1';
  const sessionId = 'session1';
  
  // 创建 session
  await runner.sessionService.createSession({
    appName: runner.appName,
    userId,
    sessionId
  });

  const newMessage = {
    role: 'user',
    parts: [{
      text: `Generate a PPT outline for topic: AI Agent Architecture, audience: Product Managers`
    }]
  };

  console.log('Running workflow...\n');
  
  const events = [];
  for await (const event of runner.runAsync({
    userId,
    sessionId,
    newMessage
  })) {
    events.push(event);
    // 打印事件信息
    if (event.content) {
      const textParts = event.content.parts?.filter(p => p.text).map(p => p.text).join('\n');
      if (textParts) {
        console.log(textParts);
      }
    }
  }

  console.log('\nWorkflow completed.');
}

main().catch(console.error);