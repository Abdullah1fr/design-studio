import { afterEach, describe, expect, it, vi } from 'vitest'
import { generateComfyImage } from './client'

afterEach(() => {
  vi.unstubAllGlobals()
  delete process.env.COMFYUI_URL
  delete process.env.COMFYUI_API_KEY
  delete process.env.COMFYUI_CHECKPOINT
  delete process.env.COMFYUI_WORKFLOW_JSON
})

describe('Design Studio ComfyUI image engine', () => {
  it('submits a workflow, retrieves the result, and returns image bytes', async () => {
    process.env.COMFYUI_URL = 'http://127.0.0.1:8188'
    process.env.COMFYUI_CHECKPOINT = 'studio-model.safetensors'

    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ prompt_id: 'job-1' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        'job-1': { outputs: { '7': { images: [{ filename: 'result.png', subfolder: '', type: 'output' }] } } },
      }), { status: 200 }))
      .mockResolvedValueOnce(new Response(Buffer.from('png-data'), {
        status: 200,
        headers: { 'content-type': 'image/png', 'content-length': '8' },
      }))
    vi.stubGlobal('fetch', fetchMock)

    const result = await generateComfyImage({ prompt: 'A clean abstract poster', size: '1024x1024' })

    expect(result).toEqual({
      base64: Buffer.from('png-data').toString('base64'),
      mimeType: 'image/png',
      width: 1024,
      height: 1024,
    })
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(String(fetchMock.mock.calls[0][0])).toBe('http://127.0.0.1:8188/prompt')
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'POST' })
  })

  it('fails clearly when the independent image engine is not configured', async () => {
    await expect(generateComfyImage({ prompt: 'A poster', size: '1024x1024' }))
      .rejects.toThrow('Image generation is not configured')
  })

  it('rejects unsupported image dimensions before contacting ComfyUI', async () => {
    process.env.COMFYUI_URL = 'http://127.0.0.1:8188'
    process.env.COMFYUI_CHECKPOINT = 'studio-model.safetensors'
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    await expect(generateComfyImage({ prompt: 'A poster', size: '9999x9999' }))
      .rejects.toThrow('Unsupported image dimensions')
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
