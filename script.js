const select = document.getElementById("skillFilter");
const cards = document.querySelectorAll(".project");
const count = document.getElementById("count");

function applyFilter() {
  const val = select.value;
  let shown = 0;
  cards.forEach(card => {
    const match = val === "all" || card.dataset.tags.split(" ").includes(val);
    card.style.display = match ? "" : "none";
    if (match) shown++;
  });
  count.textContent = val === "all" ? `All ${shown} projects` : `${shown} project(s)`;
}
select.addEventListener("change", applyFilter);
applyFilter();
