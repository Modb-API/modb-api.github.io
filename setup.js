const filters = document.querySelector(".filters");
const search = filters.querySelector("input");
const type = document.querySelector("#type");
const protocol = document.querySelector("#protocol");
const compact = (value) => value.toLowerCase().replace(/[\s_-]+/g, "");
const clients = [...document.querySelectorAll("[data-type]")].map((card) => ({
  card,
  name: compact(card.textContent),
  protocols: card.dataset.protocols.split("|"),
}));
function render() {
  const query = compact(search.value);
  let count = 0;
  for (const { card, name, protocols } of clients) {
    card.hidden = Boolean(
      (type.value && type.value !== card.dataset.type) ||
      (protocol.value && !protocols.includes(protocol.value)) ||
      !name.includes(query),
    );
    // The fragment is a known protocol, never the search text.
    card.hash = protocol.value
      ? new URLSearchParams({ protocol: protocol.value }).toString()
      : "";
    if (!card.hidden) count++;
  }
  filters.querySelector("output").textContent = count
    ? `${count} / ${clients.length} 款匹配`
    : "没有匹配项，请清除筛选后重试。";
}
filters.oninput = render;
filters.onreset = () =>
  setTimeout(() => {
    render();
    search.focus();
  }, 0);
filters.onsubmit = (event) => event.preventDefault();
render();
filters.hidden = false;
