import { useEffect } from 'react';
import type { ClientConsoleView } from '../types';

interface ViewSeoConfig {
  title: string;
  description: string;
}

const VIEW_SEO: Record<ClientConsoleView, ViewSeoConfig> = {
  landing: {
    title: 'ShowDrive – Live Karaoke, DJ Booth & Recording Studio',
    description:
      'Run unified dual-deck DJ & karaoke shows, auto room tuning, crowd trivia, and multi-input live band & Sunday original song recording studios on ShowDrive.',
  },
  host: {
    title: 'Dual-Deck DJ, Karaoke & Recording Console – ShowDrive',
    description:
      'Control unified DJ/karaoke decks, glowing beat grid & auto room tuning, 5-stem AI isolation, crowd games, and multi-input Mini-DAW live recording on ShowDrive.',
  },
  guest: {
    title: 'Join Live Karaoke, Trivia & Sunday Sessions – ShowDrive',
    description:
      'Join free from your phone to request karaoke songs, play crowd trivia, submit original Sunday session tracks, and record auto-synced stage video on ShowDrive.',
  },
  stage: {
    title: 'Live Venue Stage Display & Lyrics Screen – ShowDrive',
    description:
      'Big-screen karaoke rotation display, live singer callouts, QR join codes, trivia countdowns, and real-time venue leaderboards powered by ShowDrive.',
  },
  social: {
    title: 'Performers, Bands & Venue Social Hub – ShowDrive',
    description:
      'Explore live venue posts, top karaoke singers, Sunday original session artists, earned badges, and monthly championship standings on ShowDrive.',
  },
  kiosk: {
    title: 'Walk-Up Karaoke Booth Request Kiosk – ShowDrive',
    description:
      'Touch-first venue songbook search and walk-up karaoke request kiosk built for booth tablets over local Wi-Fi or offline operation on ShowDrive.',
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
        ? `Join Room ${roomCode} – ShowDrive Karaoke & Sessions`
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
