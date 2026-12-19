/**
 * Ąžuolynas International Students Film Festival
 * Responsive Burger Menu & Navigation Drawer
 */

(function () {
  function initBurgerMenu() {
    const burgerBtn = document.getElementById("menuBurgerBtn");
    const closeBtn = document.getElementById("menuBurgerCloseBtn");
    const backdrop = document.getElementById("mobileMenuBackdrop");
    const drawer = document.getElementById("mobileMenuDrawer");

    if (!burgerBtn || !drawer) {
      return;
    }

    function syncVisibility() {
      // Sync any dynamic section visibility between desktop nav and drawer nav
      const desktopNavItems = document.querySelectorAll('[id^="navLink"]');
      desktopNavItems.forEach((desktopEl) => {
        const id = desktopEl.id;
        const drawerId = "drawer" + id.charAt(0).toUpperCase() + id.slice(1);
        const drawerEl = document.getElementById(drawerId);
        if (drawerEl) {
          const isHidden = desktopEl.classList.contains("d-none") || desktopEl.style.display === "none";
          drawerEl.classList.toggle("d-none", isHidden);
        }
      });
    }

    function openMenu() {
      syncVisibility();
      drawer.classList.add("active");
      if (backdrop) backdrop.classList.add("active");
      document.documentElement.classList.add("menu-drawer-open");
      document.body.classList.add("menu-drawer-open");
      burgerBtn.setAttribute("aria-expanded", "true");
      drawer.setAttribute("aria-hidden", "false");
      if (backdrop) backdrop.setAttribute("aria-hidden", "false");

      // Set focus on close button or first interactive element
      if (closeBtn) {
        setTimeout(() => closeBtn.focus(), 80);
      }
    }

    function closeMenu(returnFocus = false) {
      drawer.classList.remove("active");
      if (backdrop) backdrop.classList.remove("active");
      document.documentElement.classList.remove("menu-drawer-open");
      document.body.classList.remove("menu-drawer-open");
      burgerBtn.setAttribute("aria-expanded", "false");
      drawer.setAttribute("aria-hidden", "true");
      if (backdrop) backdrop.setAttribute("aria-hidden", "true");
      if (returnFocus && burgerBtn) {
        try { burgerBtn.focus(); } catch (err) {}
      }
    }

    function toggleMenu() {
      if (drawer.classList.contains("active")) {
        closeMenu(true);
      } else {
        openMenu();
      }
    }

    burgerBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggleMenu();
    });

    if (closeBtn) {
      closeBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        closeMenu(true);
      });
    }

    if (backdrop) {
      backdrop.addEventListener("click", () => {
        closeMenu(true);
      });
    }

    // Close on ESC key
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && drawer.classList.contains("active")) {
        closeMenu(true);
      }
    });

    // Automatically close drawer when any navigation link or CTA button is clicked
    const drawerItems = drawer.querySelectorAll("a, button:not(#menuBurgerCloseBtn)");
    drawerItems.forEach((item) => {
      item.addEventListener("click", (e) => {
        const href = item.getAttribute("href") || "";
        closeMenu(false);

        // If clicking on-page hash anchor (e.g. #about, #rules, #competition, #submit)
        if (href.startsWith("#") && href.length > 1) {
          const target = document.querySelector(href);
          if (target) {
            e.preventDefault();
            const reduceMotion = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
            setTimeout(() => {
              target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" });
            }, 100);
          }
        }
      });
    });

    // Expose global API
    window.BurgerMenu = {
      open: openMenu,
      close: closeMenu,
      toggle: toggleMenu,
      syncVisibility: syncVisibility
    };

    // Initial sync
    syncVisibility();
  }

  function init() {
    initBurgerMenu();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
