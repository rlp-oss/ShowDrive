import { useEffect } from 'react';
import type { ClientConsoleView } from '../types';

interface ViewSeoConfig {
  title: string;
  description: string;
}

const VIEW_SEO: Record<ClientConsoleView, ViewSeoConfig> = {
  landing: {
    title: 'ShowDrive – Live DJ, Karaoke & Crowd Trivia Host',
    description:
      'Host live karaoke, dual-deck DJ mixing with 5-stem isolation, QR song queues, crowd trivia, and team host schedules from one booth console on ShowDrive.',
  },
  host: {
    title: 'DJ & Karaoke Host Console – ShowDrive',
    description:
      'Control your live karaoke rotation, dual-deck DJ mixer, 5-stem isolator, 250k+ Media Vault, host schedule, and interactive crowd trivia games on ShowDrive.',
  },
  guest: {
    title: 'Join Live Karaoke & Trivia Room – ShowDrive',
    description:
      'Request karaoke songs, vote in live crowd trivia battles, play Music Bingo, and earn singer points directly from your phone with ShowDrive.',
  },
  stage: {
    title: 'Live Venue Stage Display – ShowDrive',
    description:
      'Big-screen karaoke rotation display, live singer callouts, QR join codes, trivia timers, and real-time venue leaderboards powered by ShowDrive.',
  },
  'tiktok-stage': {
    title: 'TikTok Live 9:16 Stage Output – ShowDrive',
    description:
      'Clean 9:16 vertical OBS Browser Source and pop-out karaoke stage with real-time queue, QR join code, gift goals, and viewer shoutouts.',
  },
  social: {
    title: 'Community & Singer Profiles – ShowDrive',
    description:
      'Explore live venue posts, top karaoke singers, earned badges, monthly championship standings, and song requests in the ShowDrive Social Hub.',
  },
  kiosk: {
    title: 'Walk-Up Booth Kiosk – ShowDrive',
    description:
      'Touch-first venue songbook search and karaoke request kiosk that works seamlessly over local Wi-Fi or completely offline.',
  },
};

function setMetaTag(selector: string, attrName: 'name' | 'property', attrValue: string, content: string) {
  let tag = document.head.querySelector<HTMLMetaElement>(selector);
  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute(attrName, attrValue);
    document.head.appendChild(tag);
  }
  tag.setAttribute('content', content);
}

function setCanonicalLink(url: string) {
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', url);
}

export function useSeoMetadata(activeView: ClientConsoleView, roomCode?: string) {
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const base = VIEW_SEO[activeView] || VIEW_SEO.landing;
    const title =
      activeView === 'guest' && roomCode
        ? `Join Room ${roomCode} – ShowDrive Karaoke & Trivia`
        : base.title;
    const canonicalUrl = `${window.location.origin}${window.location.pathname}`;

    document.title = title;
    setCanonicalLink(canonicalUrl);

    setMetaTag('meta[name="description"]', 'name', 'description', base.description);
    setMetaTag('meta[property="og:url"]', 'property', 'og:url', canonicalUrl);
    setMetaTag('meta[property="og:title"]', 'property', 'og:title', title);
    setMetaTag('meta[property="og:description"]', 'property', 'og:description', base.description);
    setMetaTag('meta[name="twitter:url"]', 'name', 'twitter:url', canonicalUrl);
    setMetaTag('meta[name="twitter:title"]', 'name', 'twitter:title', title);
    setMetaTag('meta[name="twitter:description"]', 'name', 'twitter:description', base.description);
  }, [activeView, roomCode]);
}
