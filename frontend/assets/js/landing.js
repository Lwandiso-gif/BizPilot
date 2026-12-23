
document.addEventListener("DOMContentLoaded", () => {

    const menuToggle = document.getElementById("menu-toggle");
    const headerMenu = document.getElementById("header-menu");

    if (!menuToggle || !headerMenu) {
        return;
    }

    // Open and close mobile navigation
    menuToggle.addEventListener("click", () => {

        const isOpen = headerMenu.classList.toggle("menu-open");

        menuToggle.classList.toggle("active", isOpen);

        menuToggle.setAttribute("aria-expanded", isOpen);

        menuToggle.setAttribute(
            "aria-label",
            isOpen ? "Close navigation menu" : "Open navigation menu"
        );

    });

    // Close menu when a navigation link is selected
    headerMenu.querySelectorAll("a").forEach(link => {

        link.addEventListener("click", () => {

            headerMenu.classList.remove("menu-open");
            menuToggle.classList.remove("active");

            menuToggle.setAttribute("aria-expanded", "false");
            menuToggle.setAttribute("aria-label", "Open navigation menu");

        });

    });

    // Close menu when clicking outside
    document.addEventListener("click", event => {

        if (
            !headerMenu.contains(event.target) &&
            !menuToggle.contains(event.target)
        ) {

            headerMenu.classList.remove("menu-open");
            menuToggle.classList.remove("active");

            menuToggle.setAttribute("aria-expanded", "false");
            menuToggle.setAttribute("aria-label", "Open navigation menu");

        }

    });

    // Close menu when switching to desktop screen size
    window.addEventListener("resize", () => {

        if (window.innerWidth > 700) {

            headerMenu.classList.remove("menu-open");
            menuToggle.classList.remove("active");

            menuToggle.setAttribute("aria-expanded", "false");
            menuToggle.setAttribute("aria-label", "Open navigation menu");

        }

    });

});
