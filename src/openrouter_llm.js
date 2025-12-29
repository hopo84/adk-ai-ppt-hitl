import { BaseLlm } from '@google/adk';

/**
 * OpenRouter LLM implementation for ADK
 */
export class OpenRouterLlm extends BaseLlm {
  static supportedModels = [
    /^anthropic\/claude-.*/,
    /^openai\/.*/,
    /^google\/.*/,
    /^meta-llama\/.*/,
  ];

  constructor({ model, apiKey }) {
    super({ model });
    this.apiKey = apiKey || process.env.OPENROUTER_API_KEY;
    if (!this.apiKey) {
      throw new Error('OPENROUTER_API_KEY environment variable is required');
    }
  }

  async *generateContentAsync(llmRequest, stream = false) {
    const { contents, config, toolsDict } = llmRequest;
    
    // 转换内容格式为 OpenRouter 格式
    const messages = [];
    for (const content of contents) {
      const role = content.role === 'user' ? 'user' : 
                   content.role === 'model' ? 'assistant' : 'user';
      const parts = content.parts || [];
      
      // 处理文本部分
      const textParts = parts.filter(p => p.text).map(p => p.text);
      const text = textParts.join('\n');
      
      // 处理函数调用
      const functionCalls = parts.filter(p => p.functionCall).map(p => p.functionCall);
      
      // 处理函数响应
      const functionResponses = parts.filter(p => p.functionResponse).map(p => p.functionResponse);
      
      if (functionCalls.length > 0) {
        // 如果有函数调用，添加到消息中
        // 使用 ADK 传来的 ID，如果有的话
        messages.push({
          role: 'assistant',
          content: text || null,
          tool_calls: functionCalls.map((fc, idx) => {
            // 如果 ADK 提供了 ID，使用它；否则生成一个
            let toolCallId = fc.id || `call_${Date.now()}_${idx}`;
            // 确保 ID 符合格式要求 ^[a-zA-Z0-9_-]+$
            toolCallId = toolCallId.replace(/[^a-zA-Z0-9_-]/g, '_');
            
            return {
              id: toolCallId,
              type: 'function',
              function: {
                name: fc.name,
                arguments: JSON.stringify(fc.args || {})
              }
            };
          })
        });
      } else if (functionResponses.length > 0) {
        // 如果有工具响应，为每个响应创建单独的消息
        if (text) {
          messages.push({ role, content: text });
        }
        for (let i = 0; i < functionResponses.length; i++) {
          const fr = functionResponses[i];
          // tool_call_id 必须符合格式 ^[a-zA-Z0-9_-]+$
          let toolCallId = fr.id || fr.name || `call_${Date.now()}_${i}`;
          // 清理 ID，确保符合格式要求
          toolCallId = toolCallId.replace(/[^a-zA-Z0-9_-]/g, '_');
          
          // console.log('[OpenRouter] Tool response ID:', toolCallId, 'original:', fr.id);
          
          messages.push({
            role: 'tool',
            tool_call_id: toolCallId,
            content: typeof fr.response === 'string' ? fr.response : JSON.stringify(fr.response || {})
          });
        }
      } else if (text) {
        messages.push({ role, content: text });
      }
    }

    // 转换工具为 OpenRouter 格式
    const tools = Object.values(toolsDict || {}).map(tool => {
      const params = tool.parameters || { type: 'object', properties: {} };
      // 确保 parameters 符合 JSON Schema 格式
      if (!params.type) {
        params.type = 'object';
      }
      if (!params.properties) {
        params.properties = {};
      }
      
      return {
        type: 'function',
        function: {
          name: tool.name,
          description: tool.description || '',
          parameters: params
        }
      };
    });

    const requestBody = {
      model: this.model,
      messages,
      ...(tools.length > 0 && { tools, tool_choice: 'auto' }),
      ...(config?.temperature !== undefined && { temperature: config.temperature }),
      ...(config?.maxOutputTokens !== undefined && { max_tokens: config.maxOutputTokens }),
      stream: stream
    };

    console.log('[OpenRouter] Sending request');
    console.log('[OpenRouter] Tools count:', tools.length);
    if (tools.length > 0) {
      console.log('[OpenRouter] Available tools:', tools.map(t => t.function.name).join(', '));
    }
    
    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': process.env.OPENROUTER_HTTP_REFERER || 'http://localhost:3000',
        'X-Title': process.env.OPENROUTER_X_TITLE || 'ADK AI PPT HITL'
      },
      body: JSON.stringify(requestBody)
    });

    // console.log('[OpenRouter] Response status:', response.status);

    if (!response.ok) {
      const responseText = await response.text();
      console.error('[OpenRouter] ❌ Error response (HTTP', response.status, ')');
      console.error('[OpenRouter] Response text:', responseText.substring(0, 500));
      
      let errorMessage = response.statusText;
      try {
        const errorJson = JSON.parse(responseText);
        errorMessage = errorJson.error?.message || errorJson.message || responseText;
      } catch (e) {
        errorMessage = responseText.substring(0, 200); // 限制错误消息长度
      }
      
      throw new Error(`OpenRouter API error (${response.status}): ${errorMessage}`);
    }

    if (stream) {
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              const data = line.slice(6);
              if (data === '[DONE]') {
                yield {
                  content: undefined,
                  turnComplete: true
                };
                return;
              }

              try {
                const chunk = JSON.parse(data);
                const delta = chunk.choices?.[0]?.delta;
                if (delta?.content) {
                  yield {
                    content: {
                      role: 'model',
                      parts: [{ text: delta.content }]
                    },
                    partial: true
                  };
                }
                if (chunk.choices?.[0]?.finish_reason) {
                  yield {
                    content: undefined,
                    turnComplete: true,
                    finishReason: chunk.choices[0].finish_reason
                  };
                }
              } catch (e) {
                // 忽略解析错误
              }
            }
          }
        }
      } finally {
        reader.releaseLock();
      }
    } else {
      const responseText = await response.text();
      // console.log('[OpenRouter] Response text:', responseText.substring(0, 500));
      
      let data;
      try {
        data = JSON.parse(responseText);
      } catch (e) {
        console.error('[OpenRouter] JSON parse error:', e.message);
        console.error('[OpenRouter] Response text:', responseText);
        throw new Error(`Failed to parse OpenRouter response: ${e.message}. Response: ${responseText.substring(0, 200)}`);
      }

      const choice = data.choices?.[0];
      const message = choice?.message;

      if (message?.tool_calls && message.tool_calls.length > 0) {
        // 处理工具调用 - ADK 使用 FunctionCall 格式
        console.log('[OpenRouter] Tool calls received:', message.tool_calls.map(tc => tc.function.name).join(', '));
        
        const functionCalls = message.tool_calls.map(tc => {
          const args = JSON.parse(tc.function.arguments || '{}');
          console.log(`[OpenRouter] Tool: ${tc.function.name}, Args:`, JSON.stringify(args));
          return {
            name: tc.function.name,
            args,
            id: tc.id // 保存 OpenRouter 返回的 ID
          };
        });

        yield {
          content: {
            role: 'model',
            parts: functionCalls.map(fc => ({ 
              functionCall: {
                name: fc.name,
                args: fc.args,
                id: fc.id  // 将 ID 传递给 ADK
              }
            }))
          },
          finishReason: 'STOP'
        };
      } else if (message?.content) {
        console.log('[OpenRouter] Text response received');
        yield {
          content: {
            role: 'model',
            parts: [{ text: message.content }]
          },
          finishReason: choice?.finish_reason === 'stop' ? 'STOP' : 
                       choice?.finish_reason === 'length' ? 'MAX_TOKENS' :
                       choice?.finish_reason === 'content_filter' ? 'SAFETY' : 'STOP',
          usageMetadata: data.usage ? {
            promptTokenCount: data.usage.prompt_tokens,
            candidatesTokenCount: data.usage.completion_tokens,
            totalTokenCount: data.usage.total_tokens
          } : undefined
        };
      } else {
        console.log('[OpenRouter] Unknown response format:', JSON.stringify(data).substring(0, 500));
      }
    }
  }

  async connect(llmRequest) {
    throw new Error('Live connection not supported for OpenRouter');
  }
}

