// Pure: which URL decides a frame's policy. Shared by the header hook and the noscript message handler.

/**
 * @param {'inherit' | 'own'} subframes
 * @param {boolean} isTop  the frame is the top-level document
 * @param {string} ownUrl  the frame's own URL
 * @param {string | undefined} topUrl  the top-level document's URL, when known
 */
export function decisionUrl(subframes, isTop, ownUrl, topUrl) {
  return isTop || subframes === 'own' || !topUrl ? ownUrl : topUrl;
}
