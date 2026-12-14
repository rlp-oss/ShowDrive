import { useState, useEffect } from 'react';
import { EraTarget, SoundPadAssignment, TriviaQuestion, TriviaTopic } from '../types';
import {
  assetCache,
  CachedUiIconEntry,
  STATIC_TRIVIA_ERAS_META,
  STATIC_TRIVIA_TOPICS_META,
  TriviaEraMeta,
  TriviaTopicMeta,
} from '../services/assetCache';

/**
 * React hook for reading cached UI icon entries from L1/IndexedDB.
 */
export function useCachedUiIcon(iconId: string): CachedUiIconEntry | null {
  const [icon, setIcon] = useState<CachedUiIconEntry | null>(() => assetCache.getUiIconSync(iconId));

  useEffect(() => {
    let active = true;
    assetCache.getUiIcon(iconId).then((entry) => {
      if (active && entry) {
        setIcon(entry);
      }
    });
    return () => {
      active = false;
    };
  }, [iconId]);

  return icon;
}

/**
 * React hook for retrieving static trivia definitions & topic/era packs from IndexedDB.
 */
export function useCachedTriviaPack(topic: TriviaTopic | 'all' = 'all', era: EraTarget = 'all') {
  const [questions, setQuestions] = useState<TriviaQuestion[]>([]);
  const [topicsMeta, setTopicsMeta] = useState<TriviaTopicMeta[]>(STATIC_TRIVIA_TOPICS_META);
  const [erasMeta, setErasMeta] = useState<TriviaEraMeta[]>(STATIC_TRIVIA_ERAS_META);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    let active = true;
    setIsLoading(true);

    Promise.all([assetCache.getTriviaMetadata(), assetCache.getTriviaQuestions(topic, era)])
      .then(([meta, loadedQuestions]) => {
        if (!active) return;
        setTopicsMeta(meta.topicsMeta);
        setErasMeta(meta.erasMeta);
        setQuestions(loadedQuestions);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [topic, era]);

  return { questions, topicsMeta, erasMeta, isLoading };
}

/**
 * React hook for sound pad metadata backed by IndexedDB + write-through sync.
 */
export function useCachedSoundPads(propPads?: SoundPadAssignment[]): SoundPadAssignment[] {
  const [cachedPads, setCachedPads] = useState<SoundPadAssignment[]>(() => {
    if (propPads && propPads.length > 0) return propPads;
    return assetCache.getSoundPadsSync();
  });

  useEffect(() => {
    if (propPads && propPads.length > 0) {
      setCachedPads(propPads);
      assetCache.saveSoundPadMetadata(propPads).catch(() => {});
      return;
    }

    let active = true;
    assetCache.getSoundPadMetadata(false).then((pads) => {
      if (active && pads.length > 0) {
        setCachedPads(pads);
      }
    });
    return () => {
      active = false;
    };
  }, [propPads]);

  return propPads && propPads.length > 0 ? propPads : cachedPads;
}
