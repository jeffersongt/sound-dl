import "./styles.css";

// Smooth-scroll for nav anchors handled by `scroll-behavior: smooth` on <html>.
// Light progressive-enhancement: bump in-view sections with `aria-current` for
// the visible nav link, and reveal `.animate-fade-up` lazily.
const observer = new IntersectionObserver(
  (entries) => {
    for (const e of entries) {
      if (e.isIntersecting) {
        e.target.classList.add("opacity-100");
        e.target.classList.remove("opacity-0", "translate-y-2");
        observer.unobserve(e.target);
      }
    }
  },
  { rootMargin: "-10% 0% -10% 0%", threshold: 0.05 }
);

document.querySelectorAll<HTMLElement>("[data-reveal]").forEach((el) => {
  el.classList.add("opacity-0", "translate-y-2", "transition-all", "duration-700");
  observer.observe(el);
});
