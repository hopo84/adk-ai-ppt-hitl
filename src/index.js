import 'dotenv/config';
import readlineSync from 'readline-sync';
import {
  LlmAgent,
  SequentialAgent,
  FunctionTool,
  InMemoryRunner,
} from '@google/adk';
import { OpenRouterLlm } from './openrouter_llm.js';
import { skillManager } from './skill_manager.js';

/**
 * Tool: Generate PPT outline (DEPRECATED - Now using Claude Skill)
 * Kept for reference, but pptGeneratorAgent now uses Skill-based generation
 */
const generatePptTool = new FunctionTool({
  name: 'generate_ppt_outline',
  description: 'IMPORTANT: You MUST call this tool to generate a PPT outline. Do not create the outline yourself.',
  parameters: {
    type: 'object',
    properties: {
      topic: { 
        type: 'string',
        description: 'The topic of the presentation'
      },
      audience: { 
        type: 'string',
        description: 'The target audience for the presentation'
      }
    },
    required: ['topic', 'audience']
  },
  execute: async ({ topic, audience }) => {
    try {
      console.log('\n🎯 Generating PPT outline...');
      console.log(`   Topic: ${topic}`);
      console.log(`   Audience: ${audience}\n`);
      
      const outline = {
        title: topic,
        slides: [
          '1. Introduction - What are AI Agents?',
          '2. Core Components - Perception, Decision, Action',
          '3. Agent Types - Reactive, Goal-based, Learning',
          '4. Architecture Patterns - Layered, Event-driven, Microservices',
          '5. Implementation Considerations - Technical requirements, Integration',
          '6. Use Cases - Real-world applications for Product Managers',
          '7. Best Practices - Design principles, Security, Performance',
          '8. Next Steps - Roadmap and success metrics'
        ],
        audience,
        created_at: new Date().toISOString()
      };
      
      console.log('✅ Outline generated successfully!');
      return outline;
    } catch (error) {
      console.error('❌ Error in generatePptTool:', error);
      throw error;
    }
  }
});

/**
 * Tool: Human approval
 */
const humanApprovalTool = new FunctionTool({
  name: 'human_approval',
  description: 'IMPORTANT: You MUST call this tool to ask human to approve or reject the PPT outline. This is a required step.',
  parameters: {
    type: 'object',
    properties: {
      outline_summary: { 
        type: 'string',
        description: 'A brief summary of the outline to show the user'
      }
    },
    required: ['outline_summary']
  },
  execute: async ({ outline_summary }) => {
    try {
      console.log('\n' + '='.repeat(60));
      console.log('📋 PPT Outline Summary:');
      console.log('='.repeat(60));
      console.log(outline_summary);
      console.log('='.repeat(60));
      console.log('');

      const answer = readlineSync.question('👉 Approve this outline? (y/n): ');
      console.log('');
      
      if (answer.toLowerCase() === 'y') {
        console.log('✅ Outline approved!');
        
        // 询问是否有补充意见
        const feedback = readlineSync.question('💬 Any feedback or comments? (press Enter to skip): ');
        console.log('');
        
        return { 
          approved: true,
          decision: 'approved',
          user_feedback: feedback.trim() || 'No additional feedback',
          timestamp: new Date().toISOString()
        };
      } else {
        console.log('❌ Outline rejected.');
        
        // 询问拒绝原因
        const reason = readlineSync.question('💬 Why was it rejected? Please provide your feedback: ');
        console.log('');
        
        return { 
          approved: false,
          decision: 'rejected',
          user_feedback: reason.trim() || 'No reason provided',
          timestamp: new Date().toISOString()
        };
      }
    } catch (error) {
      console.error('❌ Error in humanApprovalTool:', error);
      throw error;
    }
  }
});

// 创建 OpenRouter LLM 实例
const openRouterLlm = new OpenRouterLlm({
  model: 'anthropic/claude-3.5-sonnet',
  apiKey: process.env.OPENROUTER_API_KEY
});

/**
 * Agent 1: Generate PPT - 使用 Claude Skill
 */
console.log('🚀 [Agent Setup] Initializing pptGeneratorAgent with Claude Skill...');
// 获取 Skill 指令
const pptSkillInstruction = skillManager.getSkillInstruction('ppt-generator') || '';

if (!pptSkillInstruction) {
  console.warn('⚠️  [Agent Setup] No skill instruction available, agent will use default behavior');
} else {
  console.log('✅ [Agent Setup] Skill instruction loaded successfully');
}

const pptGeneratorAgent = new LlmAgent({
  name: 'ppt_generator',
  model: openRouterLlm,
  tools: [],  // 移除工具，使用 Skill 来生成
  outputKey: 'ppt_outline',  // 将输出存储到 session state
  instruction: `You are a professional PPT outline generator powered by Claude Skill.

🎯 [Skill Active] Using ppt-generator skill for outline generation.

${pptSkillInstruction}

## Your Task

1. Extract the topic and target audience from the user's request
2. Generate a comprehensive, well-structured PowerPoint outline following the Skill guidelines
3. Ensure the outline is tailored to the specific audience
4. Include all sections mentioned in the Skill (Introduction, Core Concepts, Applications, Implementation, Next Steps)
5. Provide detailed sub-points for each section
6. Estimate slide counts where appropriate

## Output Format

Return a structured outline in the following format:

Title: [Topic] - A [Audience] Guide

1. Introduction (2-3 slides)
   - [Key points]
   - [Key points]

2. Core Concepts (3-4 slides)
   - [Key points]
   - [Key points]

[Continue with remaining sections...]

## Important

- Follow the Skill's quality standards
- Make it professional and audience-appropriate
- Ensure logical progression
- Include actionable content

Generate the outline directly - do not use any tools.`
});

/**
 * Agent 2: Human approval
 */
const approvalAgent = new LlmAgent({
  name: 'human_approval',
  model: openRouterLlm,
  tools: [humanApprovalTool],
  outputKey: 'approval_result',  // 将审批结果存储到 session state
  instruction: `You are responsible for getting human approval.

CRITICAL: You MUST call the human_approval tool - this is mandatory!

Look at the conversation history to find the PPT outline that was just generated.
Create a clear, well-formatted summary of that outline.
Then call the human_approval tool with that summary.

After calling the tool, you will receive a structured response with:
- approved: boolean
- decision: string
- user_feedback: string
- timestamp: string

Briefly acknowledge the result and thank the user. The response will be stored in session state for the next agent.

Do NOT skip this step or respond without calling the tool.`
});

/**
 * Agent 3: Finalizer - 基于结构化数据的逻辑处理
 */
const finalizeAgent = new LlmAgent({
  name: 'finalizer',
  model: openRouterLlm,
  instruction: `You are the finalizer agent.

IMPORTANT: Read the approval_result from session state. It contains structured data:
- approved: boolean (true/false)
- decision: string ("approved" or "rejected")
- user_feedback: string (user's comments/feedback)
- timestamp: string (when the decision was made)

Based on the "approved" field:
- If approved === true:
  * Congratulate the user
  * Acknowledge their feedback if provided
  * Confirm the outline is ready to proceed
  * Suggest next steps (creating slides, setting timeline, etc.)

- If approved === false:
  * Acknowledge the rejection
  * Summarize the user's feedback/concerns
  * Suggest concrete improvements based on their feedback
  * Offer to generate a revised outline

Keep your response concise, professional, and action-oriented.`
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
  const session = await runner.sessionService.createSession({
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
  console.log('📋 [Workflow] Available skills:', skillManager.listSkills().join(', ') || 'none');
  console.log('🎯 [Workflow] pptGeneratorAgent will use skill: ppt-generator\n');
  
  const events = [];
  let currentAgent = null;
  
  for await (const event of runner.runAsync({
    userId,
    sessionId,
    newMessage
  })) {
    events.push(event);
    
    // 检测 agent 切换
    if (event.author && event.author !== currentAgent) {
      currentAgent = event.author;
      if (currentAgent === 'ppt_generator') {
        console.log('\n🔧 [Workflow] ppt_generator agent activated - using Claude Skill');
      }
    }
    
    // 打印事件信息
    if (event.content) {
      const textParts = event.content.parts?.filter(p => p.text).map(p => p.text).join('\n');
      if (textParts) {
        console.log(textParts);
      }
    }
  }

  console.log('\n' + '='.repeat(60));
  console.log('📊 Workflow Summary');
  console.log('='.repeat(60));
  
  // 获取最新的 session 状态
  const updatedSession = await runner.sessionService.getSession({
    appName: runner.appName,
    userId,
    sessionId
  });
  
  // 访问结构化数据
  const approvalResult = updatedSession?.state?.approval_result;
  
  if (approvalResult) {
    console.log('\n✅ Approval Result:');
    console.log(`   Decision: ${approvalResult.decision}`);
    console.log(`   Approved: ${approvalResult.approved}`);
    console.log(`   User Feedback: ${approvalResult.user_feedback}`);
    console.log(`   Timestamp: ${approvalResult.timestamp}`);
    
    // 基于结构化数据的逻辑处理示例
    if (approvalResult.approved) {
      console.log('\n🎉 Next Steps:');
      console.log('   - Start creating slide content');
      console.log('   - Schedule design review');
      console.log('   - Set presentation date');
    } else {
      console.log('\n🔄 Recommended Actions:');
      console.log('   - Review user feedback carefully');
      console.log('   - Revise outline based on concerns');
      console.log('   - Re-submit for approval');
    }
  }
  
  console.log('\n' + '='.repeat(60));
  console.log('Workflow completed.');
}

main().catch(console.error);