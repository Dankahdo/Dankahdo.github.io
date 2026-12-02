/* shelf/model.js: the shelf as data (App.model), separate from how it's drawn.

   SITE.shelf (js/content.js) is a tree. A node with `children` is a floor of
   choices; any other node is a floor of entry slots. The root is the top floor
   (1F). An entries node either lists its `entries` directly or names a
   generated list with `source` ("anime", "movies", ...): the js/data/ files
   register their lists by name in window.SHELF_DATA, so content.js doesn't
   depend on their file names or load order. Mistakes (an unknown source, a node
   with both children and entries) are reported in the browser console. */
App.model = (() => {
  const data = window.SHELF_DATA || {};
  const resolve = (node, trail) => {
    const where = [...trail, node.title].join(" > ");
    if (node.children && (node.entries || node.source)) {
      console.warn(`Shelf: "${where}" has children and entries; only the children are shown.`);
    }
    if (node.source) {
      if (node.entries) console.warn(`Shelf: "${where}" has both source and entries; using source "${node.source}".`);
      node.entries = data[node.source];
      if (!node.entries) {
        console.warn(`Shelf: "${where}" asks for source "${node.source}", but no js/data/ file provides it. Known: ${Object.keys(data).join(", ") || "none"}.`);
        node.entries = [];
      }
    }
    (node.children || []).forEach((c) => resolve(c, [...trail, node.title]));
  };
  const root = { title: "Collection", short: "Collection", children: App.site.shelf || [] };
  root.children.forEach((c) => resolve(c, []));

  const isChoice = (n) => !!n.children?.length;
  const totalEntries = (n) =>
    isChoice(n) ? n.children.reduce((sum, c) => sum + totalEntries(c), 0) : (n.entries || []).length;
  const countText = (n) => (n ? `${n} ${n === 1 ? "entry" : "entries"}` : "Empty");
  const statusOf = (n) => (isChoice(n) ? `${n.children.length} lists` : countText(totalEntries(n)));
  const floorsBelow = (n) => (isChoice(n) ? 1 + Math.max(...n.children.map(floorsBelow)) : 0);

  return { root, isChoice, totalEntries, countText, statusOf, floorsBelow };
})();
