
document.addEventListener("DOMContentLoaded", async () => {

    const sidebar = document.getElementById("sidebar");
    const logoutButton = document.getElementById("logout-button");
    const mobileMenuButton = document.getElementById("mobile-menu-button");
    const toast = document.getElementById("dashboard-toast");

    let toastTimeout;

    // =====================================
    // NOTIFICATIONS
    // =====================================

    function showToast(message) {
        if (!toast) return;

        toast.textContent = message;
        toast.classList.add("show");

        clearTimeout(toastTimeout);

        toastTimeout = setTimeout(() => {
            toast.classList.remove("show");
        }, 3000);
    }

    // =====================================
    // DATE
    // =====================================

    const dateElement = document.getElementById("current-date");

    if (dateElement) {
        dateElement.textContent = new Intl.DateTimeFormat("en-ZA", {
            weekday: "short",
            day: "numeric",
            month: "short",
            year: "numeric"
        }).format(new Date());
    }

    // =====================================
    // AUTHENTICATION
    // =====================================

    const token = getToken();

    if (!token) {
        window.location.replace("login.html");
        return;
    }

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

        const user = result.user;
        const business = result.business;

        const email = user.email || "Business user";
        const businessName = business.name || "Your business";
        const role = business.role || "EMPLOYEE";

        const businessElement =
            document.getElementById("sidebar-business-name");

        const emailElement =
            document.getElementById("profile-email");

        const roleElement =
            document.getElementById("profile-role");

        const welcomeElement =
            document.getElementById("welcome-name");

        const avatarElement =
            document.getElementById("profile-avatar");

        if (businessElement) businessElement.textContent = businessName;
        if (emailElement) emailElement.textContent = email;

        if (roleElement) {
            roleElement.textContent =
                role.charAt(0) + role.slice(1).toLowerCase();
        }

        if (welcomeElement) {
            const userName = email.split("@")[0];

            welcomeElement.textContent =
                userName.charAt(0).toUpperCase() + userName.slice(1);
        }

        if (avatarElement) {
            avatarElement.textContent = email.charAt(0).toUpperCase();
        }

        await loadDashboardStats();

    } catch (error) {
        console.error("Dashboard authentication error:", error);
        showToast("Unable to connect to BizPilot. Please try again.");
    }

    // =====================================
    // QUICK ACTIONS
    // =====================================

    const quickActions = document.querySelectorAll(".quick-action");

    quickActions.forEach(button => {

        button.addEventListener("click", () => {

            if (button.dataset.comingSoon) {
                showToast(`${button.dataset.comingSoon} module is coming soon.`);
                return;
            }

            const label = button.querySelector("strong");
            const actionName = label
                ? label.textContent.trim().toLowerCase()
                : "";

            if (actionName === "add customer") {
                window.location.href = "customers.html?action=add";
                return;
            }

            if (actionName === "add product") {
                window.location.href = "products.html?action=add";
                return;
            }

            showToast("This action is not available yet.");

        });

    });

    // =====================================
    // LOGOUT
    // =====================================

    if (logoutButton) {
        logoutButton.addEventListener("click", () => {
            removeToken();
            window.location.replace("login.html");
        });
    }

    // =====================================
    // MOBILE SIDEBAR
    // =====================================

    if (mobileMenuButton && sidebar) {
        mobileMenuButton.addEventListener("click", () => {
            sidebar.classList.toggle("open");
        });
    }

    // =====================================
    // UNFINISHED MODULES
    // =====================================

    document.querySelectorAll("[data-coming-soon]").forEach(element => {

        element.addEventListener("click", event => {
            event.preventDefault();

            // Quick-action buttons are handled separately above.
            if (element.classList.contains("quick-action")) return;

            showToast(`${element.dataset.comingSoon} module is coming soon.`);

            if (sidebar) {
                sidebar.classList.remove("open");
            }
        });

    });

    // =====================================
    // DASHBOARD STATISTICS
    // =====================================

    async function loadDashboardStats() {

        try {
            const response = await fetch(API_ENDPOINTS.dashboardStats, {
                method: "GET",
                headers: getAuthHeaders()
            });

            const result = await response.json();

            if (!response.ok || !result.success) {
                throw new Error(
                    result.message || "Unable to load statistics."
                );
            }

            const stats = result.stats;

            const currencyFormatter = new Intl.NumberFormat("en-ZA", {
                style: "currency",
                currency: "ZAR",
                minimumFractionDigits: 2
            });

            const revenueElement = document.getElementById("total-revenue");
            const customersElement = document.getElementById("total-customers");
            const invoicesElement = document.getElementById("total-invoices");
            const expensesElement = document.getElementById("total-expenses");

            if (revenueElement) {
                revenueElement.textContent =
                    currencyFormatter.format(stats.totalRevenue);
            }

            if (customersElement) {
                customersElement.textContent =
                    Number(stats.totalCustomers).toLocaleString("en-ZA");
            }

            if (invoicesElement) {
                invoicesElement.textContent =
                    Number(stats.totalInvoices).toLocaleString("en-ZA");
            }

            if (expensesElement) {
                expensesElement.textContent =
                    currencyFormatter.format(stats.totalExpenses);
            }

        } catch (error) {
            console.error("Dashboard statistics error:", error);
            showToast("Unable to load dashboard statistics.");
        }
    }

});
