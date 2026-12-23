
document.addEventListener("DOMContentLoaded", async () => {

    const sidebar = document.getElementById("sidebar");
    const logoutButton = document.getElementById("logout-button");
    const mobileMenuButton = document.getElementById("mobile-menu-button");
    const toast = document.getElementById("dashboard-toast");

    let toastTimeout;

    function showToast(message) {
        toast.textContent = message;
        toast.classList.add("show");

        clearTimeout(toastTimeout);

        toastTimeout = setTimeout(() => {
            toast.classList.remove("show");
        }, 3000);
    }

    // Display today's date
    const dateElement = document.getElementById("current-date");

    dateElement.textContent = new Intl.DateTimeFormat("en-ZA", {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric"
    }).format(new Date());

    // Check for an authentication token
    const token = getToken();

    if (!token) {
        window.location.replace("login.html");
        return;
    }

    // Verify the user's session with the backend
    try {
        const response = await fetch(API_ENDPOINTS.me, {
            method: "GET",
            headers: getAuthHeaders()
        });

        const result = await response.json();

        if (!response.ok || !result.success) {
            removeToken();
            window.location.replace("login.html");
            return;
        }

        // Display business information
        const user = result.user;
        const business = result.business;

        const email = user.email || "Business user";
        const businessName = business.name || "Your business";
        const role = business.role || "EMPLOYEE";

        document.getElementById("sidebar-business-name").textContent =
            businessName;

        document.getElementById("profile-email").textContent = email;

        document.getElementById("profile-role").textContent =
            role.charAt(0) + role.slice(1).toLowerCase();

        // Use the email prefix as the welcome label
        const userName = email.split("@")[0];

        document.getElementById("welcome-name").textContent =
            userName.charAt(0).toUpperCase() + userName.slice(1);

        // Set the profile avatar
        const initial = email.charAt(0).toUpperCase();

        document.getElementById("profile-avatar").textContent = initial;

    } catch (error) {
        console.error("Dashboard authentication error:", error);

        showToast("Unable to connect to BizPilot. Please try again.");
    }

    // Logout
    logoutButton.addEventListener("click", () => {
        removeToken();
        window.location.replace("login.html");
    });

    // Mobile sidebar
    mobileMenuButton.addEventListener("click", () => {
        sidebar.classList.toggle("open");
    });

    // Temporary navigation notices for modules not built yet
    document.querySelectorAll("[data-coming-soon]").forEach((element) => {

        element.addEventListener("click", (event) => {
            event.preventDefault();

            const moduleName = element.dataset.comingSoon;

            showToast(`${moduleName} module is coming soon.`);

            sidebar.classList.remove("open");
        });

    });

});
