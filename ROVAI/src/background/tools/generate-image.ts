import { register } from './registry';
import type { ToolContext } from './context';
import { makeImage } from '../llm/providers/media';


export const GENERATE_IMAGE_SCHEMA = {
  description:
    'Generate an image from a text description using the configured image model. ' +
    'Call this whenever the user asks you to draw / create / make / generate an image, ' +
    'picture, illustration, logo, icon, diagram sketch, wallpaper, etc. ' +
    'After it returns, place the image in your reply with the [[shot:N]] token (N from the result) ' +
    'on its own line where it belongs.',
  input_schema: {
    type: 'object' as const,
    properties: {
      prompt: {
        type: 'string',
        description: 'Detailed English description of the image to generate (subject, style, lighting, composition).',
      },
      aspect_ratio: {
        type: 'string',
        enum: ['1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '21:9'],
        default: '1:1',
        description: 'Output aspect ratio.',
      },
    },
    required: ['prompt'],
  },
};

interface GenerateImageArgs {
  prompt?: string;
  aspect_ratio?: string;
}

export async function generateImageHandler(args: GenerateImageArgs, ctx: ToolContext): Promise<unknown> {
  const prompt = (args?.prompt || '').trim();
  if (!prompt) return { ok: false, error: 'prompt is required' };
  const aspectRatio = (typeof args?.aspect_ratio === 'string' ? args.aspect_ratio : '1:1') as `${number}:${number}`;

  await ctx.updateStatus('Generating image');

  let image: Awaited<ReturnType<typeof makeImage>>;
  try {
    image = await makeImage(prompt, aspectRatio);
  } catch (err) {
    return { ok: false, error: `Image generation failed: ${err instanceof Error ? err.message : String(err)}` };
  }

  // Returning `dataUrl` routes it through the same panel-embed path as screenshots
  // (chat.ts detects a base64 data URL → SCREENSHOT_CAPTURED → [[shot:N]]).
  return {
    ok: true,
    dataUrl: `data:${image.mediaType};base64,${image.base64}`,
    prompt,
    aspect_ratio: aspectRatio,
    model: image.modelId,
  };
}

register('generate_image', GENERATE_IMAGE_SCHEMA, generateImageHandler);
