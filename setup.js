const search = document.querySelector("input");
const filter = document.querySelector("select");
function render() {
  let count = 0;
  for (const card of document.querySelectorAll("[data-type]")) {
    card.hidden =
      (filter.value && filter.value !== card.dataset.type) ||
      !card.textContent
        .toLowerCase()
        .includes(search.value.toLowerCase().trim());
    if (!card.hidden) count++;
  }
  document.querySelector("output").textContent = count
    ? `${count} 个匹配`
    : "没有匹配项，试试清除筛选。";
}
search.oninput = filter.onchange = render;
render();
