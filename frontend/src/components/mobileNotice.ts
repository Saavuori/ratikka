import { createContext } from 'react';
import type React from 'react';

export interface MobileNotice {
  /** What rides at the top of the phone's bottom bar: when to get off, and which vehicle this is. */
  bar: React.ReactNode;
  /** The part of it that is said over an open sheet too: get off now. */
  sheet: React.ReactNode;
}

/** The journey's own notices, shown by whichever bar or sheet holds the bottom of a phone's screen. */
export const MobileNoticeContext = createContext<MobileNotice>({ bar: null, sheet: null });
