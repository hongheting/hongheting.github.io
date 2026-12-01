/**
 * Preview-only motion layer: hero entrance + restrained scroll reveal.
 * Rules (Emil Kowalski): enter animations use a strong ease-out curve,
 * never ease-in; travel is small; everything is disabled under
 * prefers-reduced-motion; content is never hidden without JS.
 */
(function () {
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Header gains a firmer hairline once the page scrolls.
  var header = document.querySelector(".site-header");
  if (header) {
    var onScroll = function () {
      header.classList.toggle("is-scrolled", window.scrollY > 8);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  if (reduce || !("IntersectionObserver" in window)) return;

  var targets = document.querySelectorAll(
    ".section-head, .subsection-title, .pub-item, .talk-card, .interest-card, .edu-item, .award-group, .credential-item, .contact-card, .tool-card"
  );
  targets.forEach(function (node) {
    node.classList.add("rv");
  });

  var io = new IntersectionObserver(
    function (entries) {
      var batch = 0;
      entries.forEach(function (entry) {
        // Reveal when intersecting, or when a fast scroll / anchor jump
        // has already carried the element above the viewport.
        var passed = entry.boundingClientRect.bottom < 0;
        if (!entry.isIntersecting && !passed) return;
        var node = entry.target;
        node.style.transitionDelay = Math.min(batch, 3) * 55 + "ms";
        batch++;
        node.classList.add("in");
        io.unobserve(node);
      });
    },
    { rootMargin: "0px 0px -8% 0px", threshold: 0.05 }
  );
  targets.forEach(function (node) {
    io.observe(node);
  });
})();
