import { afterEach, describe, expect, it } from 'vitest'
import { configuredComfyWorkflow, defaultComfyWorkflow, getComfyConfig } from './workflow'

afterEach(() => {
  delete process.env.COMFYUI_URL
  delete process.env.COMFYUI_API_KEY
  delete process.env.COMFYUI_CHECKPOINT
  delete process.env.COMFYUI_WORKFLOW_JSON
})

describe('ComfyUI workflow adapter', () => {
  it('builds a valid basic API workflow with prompt, size and checkpoint', () => {
    const workflow = defaultComfyWorkflow({ prompt: 'A red fox', width: 1024, height: 768, seed: 42, checkpoint: 'model.safetensors' })
    expect(workflow['1'].inputs.ckpt_name).toBe('model.safetensors')
    expect(workflow['2'].inputs.text).toBe('A red fox')
    expect(workflow['4'].inputs).toMatchObject({ width: 1024, height: 768, batch_size: 1 })
    expect(workflow['5'].inputs.seed).toBe(42)
    expect(workflow['7'].class_type).toBe('SaveImage')
  })

  it('substitutes supported placeholders in a custom API workflow', () => {
    process.env.COMFYUI_WORKFLOW_JSON = JSON.stringify({
      '10': { class_type: 'CLIPTextEncode', inputs: { text: '{{prompt}} / {{negative_prompt}}' } },
      '11': { class_type: 'EmptyLatentImage', inputs: { width: '{{width}}', height: '{{height}}', seed: '{{seed}}', checkpoint: '{{checkpoint}}' } },
    })
    const workflow = configuredComfyWorkflow({ prompt: 'blue sky', negativePrompt: 'noise', width: 800, height: 600, seed: 7, checkpoint: 'x.safetensors' })
    expect((workflow['10'] as { inputs: { text: string } }).inputs.text).toBe('blue sky / noise')
    expect((workflow['11'] as { inputs: Record<string, unknown> }).inputs).toEqual({ width: 800, height: 600, seed: 7, checkpoint: 'x.safetensors' })
  })

  it('rejects invalid or credential-bearing server URLs', () => {
    process.env.COMFYUI_URL = 'javascript:alert(1)'
    expect(getComfyConfig()).toBeNull()
    process.env.COMFYUI_URL = 'http://user:pass@localhost:8188'
    expect(getComfyConfig()).toBeNull()
  })

  it('reads valid local ComfyUI settings without exposing secrets elsewhere', () => {
    process.env.COMFYUI_URL = 'http://127.0.0.1:8188/'
    process.env.COMFYUI_API_KEY = 'secret'
    process.env.COMFYUI_CHECKPOINT = 'model.safetensors'
    expect(getComfyConfig()).toEqual({ baseUrl: 'http://127.0.0.1:8188', apiKey: 'secret', checkpoint: 'model.safetensors' })
  })
})
