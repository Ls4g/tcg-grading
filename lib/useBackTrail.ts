import { useEffect, useRef } from "react";

// The search, the results and the card all live at one address, so without this
// the browser's Back button would leave the site. Each view gets its own history
// entry, and going back (or forward) puts that view back as it was, from memory:
// no new search is made. After a reload the memory is gone and the page starts
// from the search again.

type Entry<S> = { view: string; snap: S; scroll: number };
type Trail = { entries: Map<number, Entry<unknown>>; order: number[]; here: number };

// Module-level so it survives a trip to How it works and back.
const trail: Trail = { entries: new Map(), order: [], here: 0 };
let lastId = 0;
const newId = () => (lastId = Math.max(lastId + 1, Date.now()));
const idOf = (state: unknown) => (state as { slab?: number } | null)?.slab;

export function useBackTrail<S>({ view, snap, blank, hold, restore }: {
  view: string;
  /** Everything needed to show this view again. */
  snap: S;
  /** The starting view, used when an entry isn't in memory. */
  blank: Entry<S>;
  /** True while a search is running: the view is between two states. */
  hold: boolean;
  restore: (snap: S) => void;
}) {
  const ready = useRef(false);
  const latest = useRef({ blank, restore });
  useEffect(() => { latest.current = { blank, restore }; });

  useEffect(() => {
    const show = (id: number) => {
      const entry = (trail.entries.get(id) as Entry<S> | undefined) ?? latest.current.blank;
      trail.entries.set(id, entry);
      trail.here = id;
      latest.current.restore(entry.snap);
      // Two frames: the view has to be drawn before it can be scrolled.
      requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, entry.scroll)));
    };
    // One frame after mount, once Next's own history handling is in place.
    const frame = requestAnimationFrame(() => {
      const known = idOf(window.history.state);
      if (known != null && trail.entries.has(known)) {
        if (!trail.order.includes(known)) trail.order = [known];
        show(known);
      } else {
        const id = newId();
        trail.order = [id];
        trail.here = id;
        window.history.replaceState({ ...window.history.state, slab: id }, "");
      }
      ready.current = true;
    });
    const onPop = (event: PopStateEvent) => {
      const id = idOf(event.state);
      if (id != null) show(id);
    };
    window.addEventListener("popstate", onPop);
    return () => { cancelAnimationFrame(frame); ready.current = false; window.removeEventListener("popstate", onPop); };
  }, []);

  useEffect(() => {
    if (!ready.current || hold) return;
    const current = trail.entries.get(trail.here);
    if (current && current.view !== view) {
      const id = newId();
      trail.order = [...trail.order.slice(0, trail.order.indexOf(trail.here) + 1), id];
      trail.here = id;
      window.history.pushState({ slab: id }, "");
      trail.entries.set(id, { view, snap, scroll: 0 });
    } else {
      trail.entries.set(trail.here, { view, snap, scroll: current?.scroll ?? 0 });
    }
  });

  return {
    /** Remember how far down this view was scrolled, just before leaving it. */
    rememberScroll() {
      const entry = trail.entries.get(trail.here);
      if (entry) entry.scroll = window.scrollY;
    },
    /** Go back to the nearest earlier entry showing this view; false if there isn't one. */
    backTo(target: string): boolean {
      const at = trail.order.indexOf(trail.here);
      for (let i = at - 1; i >= 0; i--) {
        if (trail.entries.get(trail.order[i])?.view !== target) continue;
        window.history.go(i - at);
        return true;
      }
      return false;
    },
  };
}
