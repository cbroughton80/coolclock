// Plain digital face. Deliberately boring: it exists to prove the face
// registry/switching works, and as a readable fallback. A proper
// seven-segment face can replace it later.

export const digitalFace = {
  id: "digital",
  name: "Digital",

  mount(el, ctx) {
    const root = document.createElement("div");
    root.className = "digital-face";
    root.innerHTML = `
      <div class="digital-time"></div>
      <div class="digital-date"></div>
    `;
    el.appendChild(root);
    const timeEl = root.querySelector(".digital-time");
    const dateEl = root.querySelector(".digital-date");

    function render() {
      const d = ctx.now();
      const hours = ctx.settings.hour24
        ? d.getHours()
        : d.getHours() % 12 || 12;
      const minutes = String(d.getMinutes()).padStart(2, "0");
      timeEl.textContent = `${hours}:${minutes}`;
      dateEl.textContent = d.toLocaleDateString(undefined, {
        weekday: "long",
        month: "long",
        day: "numeric",
      });
    }
    render();
    const timer = setInterval(render, 1000);

    return {
      destroy() {
        clearInterval(timer);
        root.remove();
      },
    };
  },
};
