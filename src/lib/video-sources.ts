import type { PlaylistItem, RedditPostData, SourceType } from '../types';

const THUMBNAIL_SENTINELS = new Set(['self', 'default', 'nsfw', 'spoiler', 'image', '']);

function pickThumbnail(post: RedditPostData): string | null {
  if (post.thumbnail && !THUMBNAIL_SENTINELS.has(post.thumbnail)) return post.thumbnail;
  const oembedThumb = post.secure_media?.oembed?.thumbnail_url ?? post.media?.oembed?.thumbnail_url;
  return oembedThumb ?? null;
}

function extractYoutubeId(url: string): string | null {
  const patterns = [
    /youtu\.be\/([a-zA-Z0-9_-]{6,})/,
    /youtube\.com\/watch\?(?:.*&)?v=([a-zA-Z0-9_-]{6,})/,
    /youtube\.com\/shorts\/([a-zA-Z0-9_-]{6,})/,
  ];
  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match) return match[1];
  }
  return null;
}

function extractStreamableId(url: string): string | null {
  const match = url.match(/streamable\.com\/([a-zA-Z0-9]+)/);
  return match ? match[1] : null;
}

// Reddit's cached oembed HTML is not attacker-controlled in the usual sense, but we never
// trust it as raw HTML — pull just the iframe src out of it and build our own element.
function extractIframeSrc(html: string): string | null {
  const match = html.match(/src=["']([^"']+)["']/);
  return match ? match[1].replace(/&amp;/g, '&') : null;
}

interface NormalizeResult {
  sourceType: SourceType;
  videoUrl: string;
  hlsUrl?: string;
  autoAdvance: 'native' | 'youtube' | 'manual';
  durationSec?: number;
}

function resolveSource(post: RedditPostData): NormalizeResult | null {
  const media = post.secure_media ?? post.media;
  const url = post.url_overridden_by_dest ?? post.url;

  if (post.is_video && media?.reddit_video) {
    const fallbackUrl = media.reddit_video.fallback_url.split('?')[0];
    return {
      sourceType: 'reddit',
      videoUrl: fallbackUrl,
      hlsUrl: media.reddit_video.hls_url,
      autoAdvance: 'native',
      durationSec: media.reddit_video.duration,
    };
  }

  if (post.post_hint === 'rich:video' && media?.oembed) {
    const oembed = media.oembed;
    const provider = oembed.provider_name?.toLowerCase() ?? '';

    if (provider === 'youtube') {
      const videoId = extractYoutubeId(url);
      if (videoId) {
        return { sourceType: 'youtube', videoUrl: videoId, autoAdvance: 'youtube', durationSec: oembed.duration };
      }
    }

    if (provider === 'streamable') {
      const streamableId = extractStreamableId(url);
      if (streamableId) {
        return {
          sourceType: 'streamable',
          videoUrl: `https://streamable.com/e/${streamableId}`,
          autoAdvance: 'manual',
          durationSec: oembed.duration,
        };
      }
    }

    if (provider === 'gfycat' || provider === 'redgifs') {
      const iframeSrc = oembed.html ? extractIframeSrc(oembed.html) : null;
      if (iframeSrc) {
        const isDirectMp4 = /\.mp4($|\?)/.test(iframeSrc);
        return {
          sourceType: 'gfycat',
          videoUrl: iframeSrc,
          autoAdvance: isDirectMp4 ? 'native' : 'manual',
          durationSec: oembed.duration,
        };
      }
    }
  }

  const isImgurHost = post.domain === 'i.imgur.com' || post.domain === 'imgur.com';
  if (isImgurHost && /\.(gifv|mp4|webm)$/.test(url)) {
    return { sourceType: 'imgur', videoUrl: url.replace(/\.gifv$/, '.mp4'), autoAdvance: 'native' };
  }

  if (/\.(mp4|webm)$/.test(url)) {
    return { sourceType: 'direct', videoUrl: url, autoAdvance: 'native' };
  }

  return null;
}

export function normalizePost(rawPost: RedditPostData): PlaylistItem | null {
  const post = rawPost.crosspost_parent_list?.[0] ?? rawPost;
  const resolved = resolveSource(post);
  if (!resolved) return null;

  return {
    id: rawPost.name ?? rawPost.id,
    title: rawPost.title,
    sourceType: resolved.sourceType,
    videoUrl: resolved.videoUrl,
    hlsUrl: resolved.hlsUrl,
    autoAdvance: resolved.autoAdvance,
    thumbnailUrl: pickThumbnail(post),
    permalink: `https://www.reddit.com${rawPost.permalink}`,
    author: rawPost.author,
    score: rawPost.score,
    createdUtc: rawPost.created_utc,
    durationSec: resolved.durationSec,
  };
}
