document.addEventListener("DOMContentLoaded", () => {
  const tabButtons = document.querySelectorAll(".tab-btn");
  const tabContents = document.querySelectorAll(".tab-content");

  tabButtons.forEach((button) => {
    button.addEventListener("click", () => {
      tabButtons.forEach((item) => item.classList.remove("active"));
      tabContents.forEach((item) => item.classList.remove("active"));
      button.classList.add("active");
      document.getElementById(`tab-${button.dataset.tab}`)?.classList.add("active");
    });
  });

  const searchInput = document.getElementById("input-busca");
  document.querySelectorAll(".number-stepper").forEach((button) => {
    button.addEventListener("click", () => {
      const input = button.parentElement?.querySelector('input[type="number"]');
      if (!input) return;

      const step = Number(input.step) || 1;
      const min = input.min === "" ? Number.NEGATIVE_INFINITY : Number(input.min);
      const max = input.max === "" ? Number.POSITIVE_INFINITY : Number(input.max);
      const current = Number.isFinite(input.valueAsNumber)
        ? input.valueAsNumber
        : Number.isFinite(min) ? min : 0;
      const next = Math.min(max, Math.max(min, current + Number(button.dataset.step) * step));

      input.value = String(next);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
  });

  document.querySelectorAll("[data-tag]").forEach((button) => {
    button.addEventListener("click", () => {
      if (!searchInput) return;
      searchInput.value = button.dataset.tag;
      searchInput.dispatchEvent(new Event("input", { bubbles: true }));
      searchInput.focus();
    });
  });

  const modal = document.getElementById("modal-popup-az");
  const alphabetGrid = document.getElementById("alphabet-grid");
  if (alphabetGrid) {
    "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").forEach((letter) => {
      const button = document.createElement("button");
      button.className = "letter-btn";
      button.type = "button";
      button.textContent = letter;
      button.addEventListener("click", () => {
        if (searchInput) {
          searchInput.value = letter;
          searchInput.dispatchEvent(new Event("input", { bubbles: true }));
        }
        modal?.classList.add("hidden");
      });
      alphabetGrid.appendChild(button);
    });
  }

  document.getElementById("btn-popup-menu")?.addEventListener("click", () => {
    modal?.classList.remove("hidden");
  });
  document.getElementById("btn-close-modal")?.addEventListener("click", () => {
    modal?.classList.add("hidden");
  });
  modal?.addEventListener("click", (event) => {
    if (event.target === modal) modal.classList.add("hidden");
  });
});
