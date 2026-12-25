import { startNavigation } from './navigation';
import type { Passage } from '../shared/types';

declare global {
  // This global lives in the extension's isolated world, outside page scripts.
  var __ucfOpen: ((passage: Passage) => boolean) | undefined;
  var __ucfClose: (() => void) | undefined;
}

globalThis.__ucfOpen = (passage) => {
  globalThis.__ucfClose?.();
  const navigation = startNavigation(passage, () => {
    globalThis.__ucfClose = undefined;
  });
  if (!navigation) return false;
  globalThis.__ucfClose = navigation.close;
  return true;
};
