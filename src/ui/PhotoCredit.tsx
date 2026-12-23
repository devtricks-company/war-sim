import type { Photo } from "../data";

/** The author and licence of a photo, with links, as the free licences ask. */
export function PhotoCredit({ p }: { p: Photo }) {
  return (
    <span className="credit">
      Photo: <a href={p.page} target="_blank" rel="noreferrer">{p.author || "Wikimedia Commons"}</a>
      {" · "}{p.licenseUrl ? <a href={p.licenseUrl} target="_blank" rel="noreferrer">{p.license}</a> : p.license}
    </span>
  );
}
