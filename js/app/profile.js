/* profile.js: fills the menu and profile screens from SITE (js/content.js). */
(() => {
  const { $, esc, icon, site: S } = App;

  const initials = S.name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

  /* ---------- Menu + profile content ---------- */
  document.title = S.name;
  $("#playerName").textContent = S.name;
  $("#footerName").textContent = S.name;
  $("#year").textContent = new Date().getFullYear();

  $("#aboutName").textContent = S.name;
  $("#tagline").textContent = S.tagline || "";
  $("#tagline").hidden = !S.tagline;
  $("#aboutText").innerHTML = (S.about || []).map((p) => `<p>${esc(p)}</p>`).join("");
  $("#facts").innerHTML = (S.facts || []).map((f) => `<div><dt>${esc(f.label)}</dt><dd>${esc(f.value)}</dd></div>`).join("");
  $("#avatar").innerHTML = S.avatar
    ? `<img src="${esc(S.avatar)}" alt="Photo of ${esc(S.name)}" />`
    : `<span class="about-screen__initials" aria-hidden="true">${esc(initials)}</span>`;
  const links = [...(S.socials || []), ...(S.email ? [{ type: "email", label: "Email", url: `mailto:${S.email}` }] : [])];
  $("#aboutLinks").innerHTML = links
    .map((s) => `<li><a class="ss-btn" href="${esc(s.url)}"${s.type === "email" ? "" : ' target="_blank" rel="noopener"'}>${icon(s.type, 16)}${esc(s.label)}</a></li>`)
    .join("");
  $("#aboutLinks").hidden = !links.length;
})();
