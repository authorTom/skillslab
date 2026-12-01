import { useId } from "react";
import type { KeyPointSection, KeyPointTone } from "@/data/keyPoints";
import { AlertIcon, CheckIcon, InfoIcon } from "./icons";

const CARD: Record<KeyPointTone, string> = {
  plain: "bg-surface ring-line",
  caution: "bg-warning-soft ring-warning-ink/30",
  danger: "bg-danger-soft ring-danger-ink/25",
};

const HEADING: Record<KeyPointTone, string> = {
  plain: "text-ink",
  caution: "text-warning-ink",
  danger: "text-danger-ink",
};

const MARKER: Record<KeyPointTone, string> = {
  plain: "bg-accent",
  caution: "bg-warning-ink",
  danger: "bg-danger-ink",
};

/** Red flags are pinned beside every tab (see RedFlagsCard), so the key
 *  points tab leaves them out. */
export function panelSections(sections: KeyPointSection[]): KeyPointSection[] {
  return sections.filter((section) => section.key !== "red_flags");
}

/** A skill's key points: what to know before starting. Cautions are tinted
 *  so they stand out at a glance, and equipment is a checklist to gather
 *  against. */
export default function KeyPointsPanel({
  sections,
  equipmentReady,
  onEquipmentReady,
}: {
  sections: KeyPointSection[];
  /** Indexes of the equipment items ticked. Held by the skill screen and
   *  never saved: the app doesn't track progress. */
  equipmentReady: number[];
  onEquipmentReady: (ready: number[]) => void;
}) {
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      {panelSections(sections).map((section) =>
        section.key === "equipment" ? (
          <EquipmentChecklist key={section.key} section={section} ready={equipmentReady} onChange={onEquipmentReady} />
        ) : (
          <section
            key={section.key}
            aria-labelledby={`kp-${section.key}`}
            className={`rounded-[1.25rem] p-5 shadow-card ring-1 ring-inset ${CARD[section.tone]}`}
          >
            <h2
              id={`kp-${section.key}`}
              className={`flex items-center gap-2 text-[1.0625rem] font-semibold tracking-[-0.01em] ${HEADING[section.tone]}`}
            >
              {section.tone === "danger" && <AlertIcon className="h-5 w-5 shrink-0" />}
              {section.tone === "caution" && <InfoIcon className="h-5 w-5 shrink-0" />}
              {section.label}
            </h2>
            <ul className="mt-3 space-y-2">
              {section.items.map((item, i) => (
                <li key={i} className="flex gap-3 text-[1rem] leading-snug text-ink">
                  <span aria-hidden="true" className={`mt-[0.5rem] h-1.5 w-1.5 shrink-0 rounded-full ${MARKER[section.tone]}`} />
                  <span className="min-w-0 select-text">{item}</span>
                </li>
              ))}
            </ul>
          </section>
        )
      )}
    </div>
  );
}

function EquipmentChecklist({
  section,
  ready,
  onChange,
}: {
  section: KeyPointSection;
  ready: number[];
  onChange: (ready: number[]) => void;
}) {
  const headingId = useId();
  const total = section.items.length;
  const count = ready.filter((i) => i < total).length;

  function toggle(index: number) {
    onChange(ready.includes(index) ? ready.filter((i) => i !== index) : [...ready, index]);
  }

  return (
    <section
      aria-labelledby={headingId}
      className={`rounded-[1.25rem] p-5 shadow-card ring-1 ring-inset ${CARD[section.tone]}`}
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 id={headingId} className="text-[1.0625rem] font-semibold tracking-[-0.01em] text-ink">
          {section.label}
        </h2>
        <p className="text-[0.9375rem] tabular-nums text-ink-2">
          {count} of {total} ready
        </p>
      </div>
      <ul className="mt-2 -mx-2">
        {section.items.map((item, i) => {
          const checked = ready.includes(i);
          return (
            <li key={i}>
              <button
                type="button"
                role="checkbox"
                aria-checked={checked}
                onClick={() => toggle(i)}
                className="flex min-h-12 w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left transition duration-150 hover:bg-surface-2 active:scale-[0.99]"
              >
                <span
                  aria-hidden="true"
                  className={`flex h-6.5 w-6.5 shrink-0 items-center justify-center rounded-md transition ${
                    checked ? "bg-accent text-on-accent" : "ring-2 ring-inset ring-ink-3"
                  }`}
                >
                  {checked && <CheckIcon className="h-4 w-4" />}
                </span>
                <span
                  className={`min-w-0 flex-1 text-[1rem] leading-snug ${
                    checked ? "text-ink-2 line-through decoration-ink-3/60" : "text-ink"
                  }`}
                >
                  {item}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The skill's red flags, pinned beside every tab so the reasons to stop are
 *  never more than a glance away. */
export function RedFlagsCard({ section }: { section: KeyPointSection }) {
  const headingId = useId();
  return (
    <div
      role="note"
      aria-labelledby={headingId}
      className="rounded-2xl bg-danger-soft p-4 ring-1 ring-inset ring-danger-ink/35"
    >
      <h2 id={headingId} className="flex items-center gap-2 text-[1rem] font-semibold text-danger-ink">
        <AlertIcon className="h-5 w-5 shrink-0" />
        Red flags: stop if…
      </h2>
      <ul className="mt-2.5 space-y-1.5">
        {section.items.map((item, i) => (
          <li key={i} className="flex gap-2.5 text-[0.9375rem] leading-snug text-ink">
            <span aria-hidden="true" className="mt-[0.45rem] h-1.5 w-1.5 shrink-0 rounded-full bg-danger-ink" />
            <span className="min-w-0 select-text">{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
