document.addEventListener("DOMContentLoaded", () => {
  const navbar = document.getElementById("taxNavbar");
  const menuButton = document.getElementById("menuButton");
  const mobileMenu = document.getElementById("mobileMenu");
  const currentYear = document.getElementById("currentYear");
  const faqItems = [...document.querySelectorAll(".faq-item")];

  if (currentYear) {
    currentYear.textContent = new Date().getFullYear();
  }

  const onScroll = () => {
    navbar?.classList.toggle("is-scrolled", window.scrollY > 36);
  };

  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  menuButton?.addEventListener("click", () => {
    const isOpen = mobileMenu?.classList.toggle("is-open");
    menuButton.setAttribute("aria-expanded", String(Boolean(isOpen)));
  });

  mobileMenu?.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      mobileMenu.classList.remove("is-open");
      menuButton?.setAttribute("aria-expanded", "false");
    });
  });

  faqItems.forEach((item) => {
    const button = item.querySelector(".faq-question");
    const answer = item.querySelector(".faq-answer");

    button?.addEventListener("click", () => {
      const shouldOpen = button.getAttribute("aria-expanded") !== "true";
      setAccordionState(item, shouldOpen);
    });

    answer?.addEventListener("transitionend", () => {
      if (button?.getAttribute("aria-expanded") === "true") {
        answer.style.maxHeight = "none";
      }
    });
  });

  setupReveal();

  function setAccordionState(item, shouldOpen) {
    const button = item.querySelector(".faq-question");
    const answer = item.querySelector(".faq-answer");

    button?.setAttribute("aria-expanded", String(shouldOpen));
    if (!answer) return;

    if (shouldOpen) {
      answer.style.maxHeight = `${answer.scrollHeight}px`;
      item.classList.add("is-open");
      return;
    }

    answer.style.maxHeight = `${answer.scrollHeight}px`;
    requestAnimationFrame(() => {
      answer.style.maxHeight = "0px";
      item.classList.remove("is-open");
    });
  }

  function setupReveal() {
    const revealItems = [...document.querySelectorAll(".reveal")];

    if (!("IntersectionObserver" in window)) {
      revealItems.forEach((item) => item.classList.add("is-visible"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        });
      },
      {
        threshold: 0.16,
        rootMargin: "0px 0px -40px",
      },
    );

    revealItems.forEach((item) => observer.observe(item));
  }
});
