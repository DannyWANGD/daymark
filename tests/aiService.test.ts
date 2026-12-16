import { describe, expect, it } from 'vitest'
import { resolveChatCompletionsUrl, testAIConnection } from '../src/main/aiService'

describe('AI Service Endpoint Resolution & Diagnostics', () => {
  it('normalizes OpenAI / DeepSeek base URLs cleanly', () => {
    expect(resolveChatCompletionsUrl('https://api.deepseek.com', 'https://api.deepseek.com/v1')).toBe(
      'https://api.deepseek.com/v1/chat/completions'
    )
    expect(resolveChatCompletionsUrl('https://api.deepseek.com/v1/', 'https://api.deepseek.com/v1')).toBe(
      'https://api.deepseek.com/v1/chat/completions'
    )
    expect(
      resolveChatCompletionsUrl(
        'https://relay.example.com/v1/chat/completions',
        'https://api.openai.com/v1'
      )
    ).toBe('https://relay.example.com/v1/chat/completions')
  })

  it('surfaces clear host & cause diagnostics when network fails', async () => {
    const failingFetch = async () => {
      const err = new TypeError('fetch failed') as TypeError & { cause?: { code: string } }
      err.cause = { code: 'ECONNREFUSED' }
      throw err
    }

    const res = await testAIConnection(
      {
        enabled: true,
        provider: 'deepseek',
        endpoint: 'https://api.deepseek.com/v1',
        model: 'deepseek-chat',
        apiKey: 'sk-test'
      },
      failingFetch
    )
    expect(res.ok).toBe(false)
    expect(res.message).toContain('api.deepseek.com')
    expect(res.message).toContain('ECONNREFUSED')
  })
})
