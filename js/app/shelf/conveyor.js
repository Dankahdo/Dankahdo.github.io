/* shelf/conveyor.js: the page conveyor on floors with several pages.

   The previous page peeks out (cut off) to the left of the current one and the
   next page below it. Flipping forward turns the loop counter-clockwise: the
   next page rides up into place, the current one slides off to the left, the
   old previous page drops down to the corner and the new next page comes in
   along the bottom. Flipping back runs it the other way. The peeking pages are
   flat, faded copies (.shelf-belt); the moving pages are flat copies too, and
   the real 3D tiles appear when they land.

   App.conveyor({ entries, pageSize }) makes one for the shelf screen; its turn()
   paints a page and animates the change. */
App.conveyor = ({ entries, pageSize }) => {
  const { flatTile } = App.tiles;

  const makeBelt = (page, cls) => {
    const b = document.createElement("div");
    b.className = `shelf-belt ${cls}`;
    b.setAttribute("aria-hidden", "true");
    if (page != null) {
      const ps = pageSize();
      b.innerHTML = Array.from({ length: ps }, (_, k) => flatTile(entries()[page * ps + k], page * ps + k)).join("");
    }
    return b;
  };
  let belt = null; // the conveyor move in progress: { anims, done }
  const stopBelt = () => {
    if (!belt) return;
    const b = belt;
    belt = null;
    b.anims.forEach((a) => a.cancel());
    b.done();
  };
  const runBelt = (el, dir, from, to, oldBelts, prevB, nextB) => {
    // Page-sized steps in floor coordinates (layout sizes ignore the 3D tilt)
    const w = el.offsetWidth + (parseFloat(getComputedStyle(el).columnGap) || 0);
    const h = el.offsetHeight + (parseFloat(getComputedStyle(el).rowGap) || 0);
    const at = { mid: [0, 0], left: [-w, 0], below: [0, h], corner: [-w, h] };
    // Same fade numbers as the CSS for .shelf-belt--prev/--next
    const pose = (spot, look) => ({
      transform: `translate(${at[spot][0]}px, ${at[spot][1]}px)`,
      ...(look === "full"
        ? { "--belt-a": 1, "--belt-solid": "100%", "--belt-cut": "100%" }
        : { "--belt-a": look === "gone" ? 0 : 0.5, "--belt-solid": "0%", "--belt-cut": spot === "left" ? "40%" : "35%" }),
    });
    const timing = { duration: App.theme.ms("--t-page-turn", 480), easing: "cubic-bezier(0.55, 0, 0.25, 1)" };
    const temp = [];
    const anims = [];
    const move = (b, a, z) => { anims.push(b.animate([a, z], timing)); };
    const add = (b) => (el.append(b), temp.push(b), b);
    const oldPrev = oldBelts.find((b) => b.classList.contains("shelf-belt--prev"));
    const oldNext = oldBelts.find((b) => b.classList.contains("shelf-belt--next"));
    if (dir > 0) {
      move(add(makeBelt(to, "shelf-belt--next")), pose("below", "peek"), pose("mid", "full")); // next rides up
      move(add(makeBelt(from, "shelf-belt--prev")), pose("mid", "full"), pose("left", to - 1 === from ? "peek" : "gone")); // current slides left
      if (oldPrev) move(add(oldPrev), pose("left", "peek"), pose("corner", "gone")); // old previous drops away
      move(nextB, pose("corner", "gone"), pose("below", "peek")); // new next comes in along the bottom
      prevB.style.visibility = "hidden"; // the sliding copy stands in for it
    } else {
      move(add(makeBelt(to, "shelf-belt--prev")), pose("left", "peek"), pose("mid", "full")); // previous slides in
      move(add(makeBelt(from, "shelf-belt--next")), pose("mid", "full"), pose("below", to + 1 === from ? "peek" : "gone")); // current drops down
      if (oldNext) move(add(oldNext), pose("below", "peek"), pose("corner", "gone")); // old next leaves along the bottom
      move(prevB, pose("corner", "gone"), pose("left", "peek")); // new previous rises into place
      nextB.style.visibility = "hidden";
    }
    el.classList.add("is-belting");
    const me = {
      anims,
      done: () => {
        temp.forEach((b) => b.remove());
        prevB.style.visibility = nextB.style.visibility = "";
        el.classList.remove("is-belting");
      },
    };
    belt = me;
    const end = () => belt === me && stopBelt();
    Promise.all(anims.map((a) => a.finished)).then(end, () => {});
    // Backup in case the animations never report finishing (e.g. a background
    // tab pauses them), so the real tiles can't stay hidden
    setTimeout(end, timing.duration + 250);
  };

  // Show page `to` on floor `el`: paint() draws the real tiles, then the pages
  // peeking out on either side are rebuilt (empty at the first/last page). When
  // flipping on the same list (`from` is a page and `dir` is ±1) the conveyor
  // turns; otherwise (a new list, a new search, reduced motion) the page just
  // flashes in.
  const turn = (el, { from, to, pages, dir, paint }) => {
    stopBelt(); // a flip during a flip: jump the last one to its end first
    const oldBelts = [...el.querySelectorAll(":scope > .shelf-belt")];
    oldBelts.forEach((b) => b.remove());
    paint();
    const prevB = makeBelt(to > 0 ? to - 1 : null, "shelf-belt--prev");
    const nextB = makeBelt(to < pages - 1 ? to + 1 : null, "shelf-belt--next");
    el.append(prevB, nextB);
    el.classList.remove("is-paging");
    if (from >= 0 && dir && !App.reduceMotion()) runBelt(el, dir, from, to, oldBelts, prevB, nextB);
    else {
      void el.offsetWidth; // restart the page-flip flash
      el.classList.add("is-paging");
    }
  };

  return { turn, stop: stopBelt };
};
