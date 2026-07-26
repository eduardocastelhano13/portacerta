document.addEventListener("DOMContentLoaded", () => {
  const FORM_ENDPOINT = "https://formspree.io/f/xgogpdvn";
  const navbar = document.getElementById("helpNavbar");
  const menuButton = document.getElementById("menuButton");
  const mobileMenu = document.getElementById("mobileMenu");
  const currentYear = document.getElementById("currentYear");
  const searchForm = document.getElementById("helpSearchForm");
  const searchInput = document.getElementById("helpSearch");
  const clearSearchButton = document.getElementById("clearSearch");
  const resultSummary = document.getElementById("resultSummary");
  const emptyState = document.getElementById("emptyState");
  const supportForm = document.getElementById("form-contato");

  const faqItems = [...document.querySelectorAll(".faq-item")];
  const faqGroups = [...document.querySelectorAll(".faq-group")];
  const categoryCards = [...document.querySelectorAll(".category-card")];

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

  setupReveal();
  setupAccordions();

  searchForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    applyFilters(searchInput.value);
  });

  searchInput?.addEventListener("input", () => {
    applyFilters(searchInput.value);
  });

  clearSearchButton?.addEventListener("click", () => {
    clearFilters();
    searchInput?.focus();
  });

  document.querySelectorAll("[data-clear-filters]").forEach((button) => {
    button.addEventListener("click", clearFilters);
  });

  categoryCards.forEach((card) => {
    card.addEventListener("click", () => {
      applyFilters("", card.dataset.category);
      document.getElementById("faq")?.scrollIntoView({ behavior: "smooth" });
    });
  });

  document.querySelectorAll("[data-scroll-target]").forEach((button) => {
    button.addEventListener("click", () => {
      const target = document.getElementById(button.dataset.scrollTarget);
      target?.scrollIntoView({ behavior: "smooth", block: "center" });
      target?.querySelector("input, select, textarea, button")?.focus({
        preventScroll: true,
      });
    });
  });

  supportForm?.addEventListener("submit", handleSupportSubmit);

  function setupAccordions() {
    faqItems.forEach((item) => {
      const button = item.querySelector(".faq-question");
      const answer = item.querySelector(".faq-answer");

      button?.addEventListener("click", () => {
        const shouldOpen = button.getAttribute("aria-expanded") !== "true";
        setAccordionState(item, shouldOpen);
      });

      button?.addEventListener("keydown", (event) => {
        if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
        event.preventDefault();

        const buttons = faqItems
          .filter((faqItem) => !faqItem.classList.contains("is-hidden"))
          .map((faqItem) => faqItem.querySelector(".faq-question"))
          .filter(Boolean);
        const currentIndex = buttons.indexOf(button);
        const offset = event.key === "ArrowDown" ?1 : -1;
        const nextButton =
          buttons[(currentIndex + offset + buttons.length) % buttons.length];

        nextButton?.focus();
      });

      answer?.addEventListener("transitionend", () => {
        if (button?.getAttribute("aria-expanded") === "true") {
          answer.style.maxHeight = "none";
        }
      });
    });
  }

  function setAccordionState(item, shouldOpen) {
    const button = item.querySelector(".faq-question");
    const answer = item.querySelector(".faq-answer");

    button?.setAttribute("aria-expanded", String(shouldOpen));

    if (!answer) return;

    if (shouldOpen) {
      answer.style.maxHeight = `${answer.scrollHeight}px`;
      item.classList.add("is-open");
    } else {
      answer.style.maxHeight = `${answer.scrollHeight}px`;
      requestAnimationFrame(() => {
        answer.style.maxHeight = "0px";
      });
      item.classList.remove("is-open");
    }
  }

  function applyFilters(rawQuery, selectedCategory = "") {
    const query = normalize(rawQuery);
    const hasQuery = query.length > 0;
    const hasCategory = selectedCategory.length > 0;
    let visibleCount = 0;

    if (searchInput && rawQuery !== searchInput.value) {
      searchInput.value = rawQuery;
    }

    clearSearchButton.hidden = !hasQuery && !hasCategory;

    categoryCards.forEach((card) => {
      const categoryMatches =
        !hasCategory || card.dataset.category === selectedCategory;
      const textMatches =
        !hasQuery || normalize(card.textContent + " " + card.dataset.searchText).includes(query);
      const isVisible = hasCategory ?categoryMatches : textMatches;

      card.classList.toggle("is-hidden", !isVisible);
      card.classList.toggle("is-active", hasCategory && categoryMatches);
    });

    faqItems.forEach((item) => {
      const categoryMatches =
        !hasCategory || item.dataset.category === selectedCategory;
      const textContent = item.textContent + " " + item.dataset.searchText;
      const textMatches = !hasQuery || normalize(textContent).includes(query);
      const isVisible = categoryMatches && textMatches;

      item.classList.toggle("is-hidden", !isVisible);
      restoreOriginalText(item);

      if (isVisible) {
        visibleCount += 1;
        if (hasQuery) highlightMatches(item, rawQuery);
      } else {
        setAccordionState(item, false);
      }
    });

    faqGroups.forEach((group) => {
      const hasVisibleItems = Boolean(group.querySelector(".faq-item:not(.is-hidden)"));
      group.classList.toggle("is-hidden", !hasVisibleItems);
    });

    emptyState.hidden = visibleCount > 0;

    if (!hasQuery && !hasCategory) {
      resultSummary.textContent = "";
      return;
    }

    const label = visibleCount === 1 ?"pergunta encontrada" : "perguntas encontradas";
    resultSummary.textContent = `${visibleCount} ${label}.`;

    if (visibleCount > 0 && hasQuery) {
      openFirstVisibleFaq();
    }
  }

  function clearFilters() {
    if (searchInput) searchInput.value = "";
    clearSearchButton.hidden = true;
    categoryCards.forEach((card) => {
      card.classList.remove("is-hidden", "is-active");
    });
    faqItems.forEach((item) => {
      item.classList.remove("is-hidden");
      restoreOriginalText(item);
    });
    faqGroups.forEach((group) => group.classList.remove("is-hidden"));
    emptyState.hidden = true;
    resultSummary.textContent = "";
  }

  function openFirstVisibleFaq() {
    const firstVisible = faqItems.find((item) => !item.classList.contains("is-hidden"));
    if (firstVisible) setAccordionState(firstVisible, true);
  }

  function restoreOriginalText(scope) {
    scope.querySelectorAll("[data-original-html]").forEach((element) => {
      element.innerHTML = element.dataset.originalHtml;
    });
  }

  function highlightMatches(scope, rawQuery) {
    const query = rawQuery.trim();
    if (!query) return;

    scope.querySelectorAll(".faq-question span, .faq-answer p").forEach((element) => {
      if (!element.dataset.originalHtml) {
        element.dataset.originalHtml = element.innerHTML;
      }

      const text = element.textContent;
      const index = normalize(text).indexOf(normalize(query));

      if (index < 0) return;

      const before = escapeHtml(text.slice(0, index));
      const match = escapeHtml(text.slice(index, index + query.length));
      const after = escapeHtml(text.slice(index + query.length));

      element.innerHTML = `${before}<mark>${match}</mark>${after}`;
    });
  }

  async function handleSupportSubmit(event) {
    event.preventDefault();

    const submitButton = supportForm.querySelector(".form-submit");
    if (submitButton?.disabled) return;

    const fields = [
      {
        element: document.getElementById("nome"),
        message: "Informe seu nome.",
      },
      {
        element: document.getElementById("email"),
        message: "Informe um e-mail válido.",
        validate: (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
      },
      {
        element: document.getElementById("assunto"),
        message: "Informe o assunto.",
      },
      {
        element: document.getElementById("categoria"),
        message: "Selecione uma categoria.",
      },
      {
        element: document.getElementById("mensagem"),
        message: "Escreva uma mensagem com pelo menos 12 caracteres.",
        validate: (value) => value.length >= 12,
      },
    ];

    const firstInvalid = fields.find(({ element, message, validate }) => {
      const value = element?.value.trim() || "";
      const isValid = value && (!validate || validate(value));
      setFieldError(element, isValid ?"" : message);
      return !isValid;
    });

    if (firstInvalid) {
      firstInvalid.element?.focus();
      showFormFeedback("error", "Preencha os campos destacados para enviar sua mensagem.");
      showToast("error", "Revise o formulário", "Preencha os campos destacados para enviar sua mensagem.");
      return;
    }

    const buttonText = submitButton?.querySelector(".button-text");
    const originalButtonText = buttonText?.textContent || "Enviar mensagem";

    submitButton?.classList.add("is-loading");
    submitButton?.setAttribute("disabled", "true");
    if (buttonText) buttonText.textContent = "Enviando...";
    clearFormFeedback();

    try {
      const response = await fetch(FORM_ENDPOINT, {
        method: "POST",
        body: new FormData(supportForm),
        headers: {
          Accept: "application/json",
        },
      });

      if (!response.ok) {
showFormFeedback(
          "error",
          "Não foi possível enviar sua mensagem. Tente novamente em alguns instantes.",
        );
        return;
      }

      supportForm.reset();
      fields.forEach(({ element }) => setFieldError(element, ""));
      showFormFeedback(
        "success",
        "Mensagem enviada com sucesso! Nossa equipe entrará em contato em breve.",
      );
      showToast(
        "success",
        "Mensagem enviada",
        "Mensagem enviada com sucesso! Nossa equipe entrará em contato em breve.",
      );
    } catch (error) {
showFormFeedback(
        "error",
        "Não foi possível enviar sua mensagem. Tente novamente em alguns instantes.",
      );
    } finally {
      submitButton?.classList.remove("is-loading");
      submitButton?.removeAttribute("disabled");
      if (buttonText) buttonText.textContent = originalButtonText;
    }
  }

  function setFieldError(element, message) {
    const field = element?.closest(".form-field");
    const error = field?.querySelector(".field-error");

    field?.classList.toggle("has-error", Boolean(message));
    element?.setAttribute("aria-invalid", String(Boolean(message)));
    if (error) error.textContent = message;
  }

  function showFormFeedback(type, message) {
    const feedback = document.getElementById("form-feedback");
    if (!feedback) return;

    feedback.className = `form-feedback form-feedback--${type}`;
    feedback.textContent = message;
    feedback.focus({ preventScroll: true });
  }

  function clearFormFeedback() {
    const feedback = document.getElementById("form-feedback");
    if (!feedback) return;

    feedback.className = "form-feedback";
    feedback.textContent = "";
  }
});

function setupReveal() {
  const elements = document.querySelectorAll(".reveal");

  if (!("IntersectionObserver" in window)) {
    elements.forEach((element) => element.classList.add("is-visible"));
    return;
  }

  const revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        revealObserver.unobserve(entry.target);
      });
    },
    { threshold: 0.16, rootMargin: "0px 0px -40px 0px" },
  );

  elements.forEach((element) => revealObserver.observe(element));
}

function normalize(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function showToast(type, title, message) {
  const toastArea = document.getElementById("toastArea");
  if (!toastArea) return;

  const toast = document.createElement("div");
  toast.className = `toast toast--${type}`;
  toast.setAttribute("role", type === "error" ?"alert" : "status");
  toast.innerHTML = `
    <i class="fa-solid ${type === "error" ?"fa-circle-exclamation" : "fa-circle-check"}" aria-hidden="true"></i>
    <div>
      <strong>${escapeHtml(title)}</strong>
      <span>${escapeHtml(message)}</span>
    </div>
  `;

  toastArea.appendChild(toast);

  window.setTimeout(() => {
    toast.remove();
  }, 4600);
}
