import { defineAction, ActionError } from 'astro:actions';
import { z } from 'astro:schema';
import {
  fetchSubredditVideos,
  RedditNotFoundError,
  RedditPrivateError,
  RedditRateLimitError,
  RedditFetchError,
  RedditBlockedError,
} from '../lib/reddit';

export const server = {
  fetchSubredditVideos: defineAction({
    accept: 'json',
    input: z.object({
      subreddit: z.string().min(1).max(50).regex(/^[a-zA-Z0-9_]+$/),
      sort: z.enum(['hot', 'top', 'new']).default('hot'),
      timeWindow: z.enum(['day', 'week', 'month', 'year', 'all']).optional(),
      limit: z.number().int().min(1).max(100).default(25),
      after: z.string().nullable().optional(),
    }),
    handler: async (input) => {
      try {
        return await fetchSubredditVideos(input);
      } catch (err) {
        if (err instanceof RedditNotFoundError) {
          throw new ActionError({ code: 'NOT_FOUND', message: err.message });
        }
        if (err instanceof RedditPrivateError) {
          throw new ActionError({ code: 'FORBIDDEN', message: err.message });
        }
        if (err instanceof RedditBlockedError) {
          throw new ActionError({ code: 'BAD_GATEWAY', message: err.message });
        }
        if (err instanceof RedditRateLimitError) {
          throw new ActionError({ code: 'TOO_MANY_REQUESTS', message: err.message });
        }
        if (err instanceof RedditFetchError) {
          throw new ActionError({ code: 'BAD_GATEWAY', message: err.message });
        }
        throw new ActionError({ code: 'INTERNAL_SERVER_ERROR', message: "Couldn't reach Reddit" });
      }
    },
  }),
};
