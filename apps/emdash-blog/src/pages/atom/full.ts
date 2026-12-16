import type { APIContext } from 'astro';
import { feedResponse } from '../../lib/feeds';

export function GET(context: APIContext): Promise<Response> {
  return feedResponse(context, 'atom', 'full');
}
