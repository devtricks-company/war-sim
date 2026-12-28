import { equipmentIcon } from "../render";
import { opensSpec, useSpecSelected } from "./opensSpec";
import { usePick } from "./panel";

/** A type's silhouette in a list: opens the drawer for the type, and shows as selected while the drawer shows it. */
export function TypeIcon({ eq }: { eq: string }) {
  const openSpec = usePick((s) => s.openSpec);
  const selected = useSpecSelected(eq);
  return (
    <button className={`unit-icon${selected ? " selected" : ""}`} {...opensSpec(() => openSpec(eq))} title="Show its specification"
      aria-label="Specification" aria-pressed={selected} dangerouslySetInnerHTML={{ __html: equipmentIcon(eq) }} />
  );
}
