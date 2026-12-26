/** What the photo scripts share: how to ask Wikimedia for a picture, and which licences we accept. */

/** Free licences whose only condition is credit (or share-alike): shown under each photo. OGL and GODL-India are the open licences of the British and Indian governments. */
export const FREE = /^(public domain|pd\b|pd-|cc0|cc by(-sa)? [\d.]+|attribution\b|ogl\b|godl-india)/i;

/**
 * Wikimedia asks scripts to say who runs them. Set WIKIMEDIA_CONTACT to an email address or a web page.
 * It goes only into the requests to Wikimedia. Without it many requests come back as "too many requests".
 */
const contact = process.env.WIKIMEDIA_CONTACT?.trim().replace(/[^\x21-\x7e]/g, "");
export const USER_AGENT = `PhotoFetch/1.0 (${contact ? `${contact}; ` : ""}one-off download of freely licensed photos)`;

// Wikimedia serves thumbnails at standard widths; fetch 960 px and shrink here.
const FETCH_WIDTH = 960;

/** A standard-size thumbnail on upload.wikimedia.org (the original when it is already small). */
export function thumbUrl(original: string, width: number): string {
  const url = original.split("?")[0]!;
  const m = width > FETCH_WIDTH ? /^(https:\/\/upload\.wikimedia\.org\/wikipedia\/[^/]+)\/(.+)\/([^/]+)$/.exec(url) : null;
  return m ? `${m[1]}/thumb/${m[2]}/${m[3]}/${FETCH_WIDTH}px-${m[3]}` : url;
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
