import { ClipDeckAPI } from '../shared/types';

declare global {
  interface Window {
    clipdeck?: ClipDeckAPI;
  }
}
