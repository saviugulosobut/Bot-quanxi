"use strict";
function paginate(text, limit = 3300) {
  if (!Number.isSafeInteger(limit) || limit < 2)
    throw Error("limite de página inválido");
  const pages = [];
  let page = "";
  const lines = String(text).split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i],
      next = lines[i + 1];
    // Keep menu section headings with their first command when both fit.
    if (
      page &&
      (line.startsWith("✧ ") || line.startsWith("┣━━ ")) &&
      next &&
      line.length + 1 + next.length <= limit &&
      page.length + 1 + line.length + 1 + next.length > limit
    ) {
      pages.push(page);
      page = "";
    }
    let remaining = line;
    while (remaining.length > limit) {
      if (page) {
        pages.push(page);
        page = "";
      }
      let end = limit;
      if (/^[\uDC00-\uDFFF]$/.test(remaining[end])) end--;
      pages.push(remaining.slice(0, end));
      remaining = remaining.slice(end);
    }
    const addition = (page ? "\n" : "") + remaining;
    if (page && page.length + addition.length > limit) {
      pages.push(page);
      page = remaining;
    } else page += addition;
  }
  if (page || !pages.length) pages.push(page);
  return pages;
}
module.exports = { paginate };
