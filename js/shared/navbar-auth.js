(function () {
  const resolvePath =
    window.PortaCertaConfig?.resolvePath || ((path) => String(path || ""));
  const DASHBOARD_PATHS = {
    admin: resolvePath("pages/dashboard-admin/index.html"),
    proprietario: resolvePath("pages/dashboard-proprietario/index.html"),
    usuario: resolvePath("pages/dashboard-usuario/index.html"),
    locatario: resolvePath("pages/dashboard-locatario/index.html"),
    parceiro: resolvePath("pages/parceiros/index.html"),
  };

  const SESSION_KEYS = [
    "token",
    "usuario",
    "portaCerta_redirectAfterLogin",
    "portaCerta_usuario",
    "portaCerta_token",
    "user",
    "authToken",
  ];

  function getToken() {
    const token = localStorage.getItem("token");
    return typeof token === "string" && token.trim() ?token.trim() : null;
  }

  function getStoredUser() {
    const rawUser = localStorage.getItem("usuario");

    if (!rawUser) return null;

    try {
      const user = JSON.parse(rawUser);

      if (!user || typeof user !== "object" || Array.isArray(user)) {
        throw new Error("Usuario invalido.");
      }

      return user;
    } catch (error) {
      localStorage.removeItem("usuario");
      return null;
    }
  }

  function isAuthenticated() {
    return Boolean(getToken() && getStoredUser());
  }

  function getUserInitials(user = getStoredUser()) {
    const name = String(user?.nome || user?.name || "Usuario").trim();
    const parts = name.split(/\s+/).filter(Boolean);

    if (!parts.length) return "U";
    if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();

    return `${parts[0].slice(0, 1)}${parts[parts.length - 1].slice(0, 1)}`.toUpperCase();
  }

  function getDashboardPath(perfil = getStoredUser()?.perfil) {
    const normalizedProfile = String(perfil || "")
      .trim()
      .toLowerCase();

    return DASHBOARD_PATHS[normalizedProfile] || DASHBOARD_PATHS.usuario;
  }

  function logout(options = {}) {
    SESSION_KEYS.forEach((key) => localStorage.removeItem(key));
    closeAllMenus();
    renderNavbarSession();

    if (options.redirect !== false) {
      window.location.href = options.redirectTo || resolvePath("pages/home/index.html");
    }
  }

  function setText(container, selector, value) {
    const element = container.querySelector(selector);
    if (element) element.textContent = value;
  }

  function setAvatarContent(button, user) {
    const photo = String(
      user?.foto_url || user?.foto || user?.foto_perfil || user?.avatar || "",
    ).trim();
    const name = String(user?.nome || user?.name || "Usuario").trim() || "Usuario";
    const isAdmin = String(user?.perfil || "").trim().toLowerCase() === "admin";

    if (typeof button.replaceChildren === "function") {
      button.replaceChildren();
    } else {
      button.textContent = "";
    }
    button.classList.toggle("account-avatar--admin", isAdmin);
    button.title = name;
    button.setAttribute("aria-label", `Abrir menu da conta de ${name}`);

    if (isAdmin) {
      const crown = document.createElement("span");
      crown.className = "account-avatar__crown";
      crown.setAttribute("aria-hidden", "true");
      crown.innerHTML = '<i class="fa-solid fa-crown"></i>';
      button.appendChild(crown);
    }

    if (/^https?:\/\//i.test(photo) || photo.startsWith("/")) {
      const image = document.createElement("img");
      image.src = photo;
      image.alt = "";
      image.addEventListener("error", () => {
        image.remove();
        button.append(document.createTextNode(getUserInitials(user)));
      });
      button.appendChild(image);
      return;
    }

    button.append(document.createTextNode(getUserInitials(user)));
  }

  function renderNavbarSession() {
    const user = getStoredUser();
    const authenticated = Boolean(getToken() && user);
    const dashboardPath = getDashboardPath(user?.perfil);

    document.querySelectorAll("[data-navbar-auth]").forEach((container) => {
      const guestBlock = container.querySelector("[data-auth-guest]");
      const userBlock = container.querySelector("[data-auth-user]");
      const avatar = container.querySelector("[data-account-avatar]");
      const menu = container.querySelector("[data-account-menu]");
      const dashboardLinks = container.querySelectorAll("[data-dashboard-link]");

      if (guestBlock) guestBlock.hidden = authenticated;
      if (userBlock) userBlock.hidden = !authenticated;
      if (menu) menu.hidden = true;

      if (!authenticated) {
        avatar?.setAttribute("aria-expanded", "false");
        return;
      }

      const name = String(user.nome || user.name || "Usuario").trim() || "Usuario";
      const email = String(user.email || "").trim() || "E-mail nao informado";
      const profile = String(user.perfil || "usuario").trim() || "usuario";

      if (avatar) {
        avatar.setAttribute("aria-expanded", "false");
        setAvatarContent(avatar, user);
      }

      dashboardLinks.forEach((link) => {
        link.href = dashboardPath;
      });

      setText(container, "[data-account-name]", name);
      setText(container, "[data-account-email]", email);
      setText(container, "[data-account-profile]", profile);
    });

    document.querySelectorAll("[data-auth-guest-global]").forEach((element) => {
      element.hidden = authenticated;
    });

    document.documentElement.classList.remove("auth-loading");
    document.documentElement.classList.add("auth-ready");
  }

  function closeAllMenus(exceptMenu = null) {
    document.querySelectorAll("[data-account-menu]").forEach((menu) => {
      if (menu === exceptMenu) return;
      menu.hidden = true;
      const avatar = menu
        .closest("[data-navbar-auth]")
        ?.querySelector("[data-account-avatar]");
      avatar?.setAttribute("aria-expanded", "false");
    });
  }

  function toggleAccountMenu(avatar) {
    const container = avatar.closest("[data-navbar-auth]");
    const menu = container?.querySelector("[data-account-menu]");
    if (!menu) return;

    const willOpen = menu.hidden;
    closeAllMenus(menu);
    menu.hidden = !willOpen;
    avatar.setAttribute("aria-expanded", String(willOpen));
  }

  function handleDocumentClick(event) {
    if (event.target.closest("[data-navbar-auth]")) return;
    closeAllMenus();
  }

  function setupEvents() {
    document.addEventListener("click", (event) => {
      const avatar = event.target.closest("[data-account-avatar]");
      const logoutButton = event.target.closest("[data-logout]");

      if (avatar) {
        event.preventDefault();
        toggleAccountMenu(avatar);
        return;
      }

      if (logoutButton) {
        event.preventDefault();
        logout();
      }
    });

    document.addEventListener("click", handleDocumentClick);

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") closeAllMenus();
    });

    window.addEventListener("storage", (event) => {
      if (SESSION_KEYS.includes(event.key)) renderNavbarSession();
    });

    window.addEventListener("portaCerta:auth-change", renderNavbarSession);
    window.addEventListener("pageshow", renderNavbarSession);
  }

  const api = {
    getToken,
    getStoredUser,
    isAuthenticated,
    getUserInitials,
    getDashboardPath,
    renderNavbarSession,
    logout,
  };

  window.PortaCertaAuth = api;
  Object.entries(api).forEach(([key, value]) => {
    if (!window[key]) window[key] = value;
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      setupEvents();
      renderNavbarSession();
    });
  } else {
    setupEvents();
    renderNavbarSession();
  }
})();
