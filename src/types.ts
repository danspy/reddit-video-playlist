export type SourceType = 'reddit' | 'youtube' | 'streamable' | 'gfycat' | 'imgur' | 'direct';
export type AutoAdvance = 'native' | 'youtube' | 'manual';
export type Sort = 'hot' | 'top' | 'new';
export type TimeWindow = 'day' | 'week' | 'month' | 'year' | 'all';

export interface PlaylistItem {
  id: string;
  title: string;
  sourceType: SourceType;
  videoUrl: string;
  hlsUrl?: string;
  autoAdvance: AutoAdvance;
  thumbnailUrl: string | null;
  permalink: string;
  author: string;
  score: number;
  createdUtc: number;
  durationSec?: number;
}

export interface FetchSubredditVideosResult {
  items: PlaylistItem[];
  nextAfter: string | null;
  exhausted: boolean;
}

export interface RedditOembed {
  provider_name?: string;
  html?: string;
  thumbnail_url?: string;
  duration?: number;
}

export interface RedditMedia {
  reddit_video?: {
    fallback_url: string;
    hls_url: string;
    duration?: number;
  };
  oembed?: RedditOembed;
}

export interface RedditPostData {
  id: string;
  name: string;
  title: string;
  author: string;
  score: number;
  created_utc: number;
  permalink: string;
  domain: string;
  url: string;
  url_overridden_by_dest?: string;
  is_video: boolean;
  post_hint?: string;
  thumbnail?: string;
  media?: RedditMedia | null;
  secure_media?: RedditMedia | null;
  crosspost_parent_list?: RedditPostData[];
}

export interface RedditListingResponse {
  data: {
    children: Array<{ kind: string; data: RedditPostData }>;
    after: string | null;
  };
}
