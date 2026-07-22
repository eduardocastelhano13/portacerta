document.addEventListener("DOMContentLoaded", () => {
  const publicApiBaseUrl = window.PortaCertaConfig.API_BASE_URL;
  const navbar = document.getElementById("aboutNavbar");
  const menuButton = document.getElementById("menuButton");
  const mobileMenu = document.getElementById("mobileMenu");
  const currentYear = document.getElementById("currentYear");

  if (currentYear) {
    currentYear.textContent = new Date().getFullYear();
  }

  const onScroll = () => {
    if (window.scrollY > 36) {
      navbar?.classList.add("is-scrolled");
    } else {
      navbar?.classList.remove("is-scrolled");
    }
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

  const revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          revealObserver.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.16, rootMargin: "0px 0px -40px 0px" },
  );

  document.querySelectorAll(".reveal").forEach((element) => {
    revealObserver.observe(element);
  });

  loadInstitutionalStats(publicApiBaseUrl).finally(setupCounters);
});

async function loadInstitutionalStats(publicApiBaseUrl) {
  try {
    const response = await fetch(`${publicApiBaseUrl}/dashboard/stats`);

    if (!response.ok) {
      throw new Error("Não foi possível carregar os números institucionais.");
    }

    const stats = await response.json();

    document.querySelectorAll("[data-stat]").forEach((element) => {
      const key = element.dataset.stat;
      const value = Number(stats[key] || 0);

      element.dataset.counter = String(value);
      element.textContent = "0";
    });
  } catch (error) {
    console.error("[Porta Certa] Erro ao carregar números institucionais", error);
  }
}

function animateCounter(element) {
  const target = Number(element.dataset.counter || 0);
  const duration = 900;
  const start = performance.now();

  const tick = (now) => {
    const progress = Math.min((now - start) / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3);
    const value = Math.round(target * eased);

    element.textContent = value.toLocaleString("pt-BR");

    if (progress < 1) {
      requestAnimationFrame(tick);
    }
  };

  requestAnimationFrame(tick);
}

function setupCounters() {
  const counterObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;

        animateCounter(entry.target);
        counterObserver.unobserve(entry.target);
      });
    },
    { threshold: 0.5 },
  );

  document.querySelectorAll("[data-counter]").forEach((counter) => {
    counterObserver.observe(counter);
  });
}
