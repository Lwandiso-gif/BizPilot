
document.addEventListener("DOMContentLoaded", async () => {
    // =====================================
    // ELEMENTS
    // =====================================

    const sidebar = document.getElementById("sidebar");
    const logoutButton = document.getElementById("logout-button");
    const mobileMenuButton = document.getElementById("mobile-menu-button");

    const customerTableBody = document.getElementById("customer-table-body");
    const searchInput = document.getElementById("customer-search");
    const filterSelect = document.getElementById("customer-filter");

    const addButton = document.getElementById("add-customer-button");
    const modal = document.getElementById("customer-modal");
    const closeModalButton = document.getElementById("close-customer-modal");
    const cancelButton = document.getElementById("cancel-customer-button");
    const customerForm = document.getElementById("customer-form");
    const saveButton = document.getElementById("save-customer-button");
    const modalTitle = document.getElementById("modal-title");

    const previousButton = document.getElementById("previous-page");
    const nextButton = document.getElementById("next-page");

    const messageElement = document.getElementById("customer-message");
    const toast = document.getElementById("dashboard-toast");

    // =====================================
    // STATE
    // =====================================

    let customers = [];
    let currentPage = 1;
    let totalPages = 1;
    let editingCustomerId = null;
    let readOnlyMode = false;
    let searchTimeout = null;
    let messageTimeout = null;
    let toastTimeout = null;

    const pageLimit = 10;

    // =====================================
    // UTILITIES
    // =====================================

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, character => {
            const entities = {
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#039;"
            };

            return entities[character];
        });
    }

    function showToast(message) {
        toast.textContent = message;
        toast.classList.add("show");

        clearTimeout(toastTimeout);

        toastTimeout = setTimeout(() => {
            toast.classList.remove("show");
        }, 3000);
    }

    function showMessage(message, type = "error") {
        messageElement.textContent = message;
        messageElement.className = `customer-message show ${type}`;

        clearTimeout(messageTimeout);

        messageTimeout = setTimeout(() => {
            messageElement.className = "customer-message";
            messageElement.textContent = "";
        }, 5000);
    }

    function formatDate(dateValue) {
        if (!dateValue) return "—";

        const date = new Date(dateValue);

        if (Number.isNaN(date.getTime())) return "—";

        return new Intl.DateTimeFormat("en-ZA", {
            day: "2-digit",
            month: "short",
            year: "numeric"
        }).format(date);
    }

    function formatCustomerType(type) {
        return type === "COMPANY" ? "Company" : "Individual";
    }

    function getInitials(name) {
        return String(name || "C")
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map(part => part.charAt(0))
            .join("")
            .toUpperCase();
    }

    async function apiRequest(url, options = {}) {
        const response = await fetch(url, {
            ...options,
            headers: {
                ...getAuthHeaders(),
                ...(options.body ? {
                    "Content-Type": "application/json"
                } : {}),
                ...(options.headers || {})
            }
        });

        const responseText = await response.text();

        let result = {};

        if (responseText) {
            try {
                result = JSON.parse(responseText);
            } catch {
                throw new Error("The server returned an invalid response.");
            }
        }

        if (response.status === 401) {
            removeToken();
            window.location.replace("login.html");
            throw new Error("Your session has expired. Please log in again.");
        }

        if (!response.ok) {
            throw new Error(
                result.message || `Request failed (${response.status}).`
            );
        }

        return result;
    }

    // =====================================
    // AUTHENTICATION
    // =====================================

    async function verifySession() {
        if (!getToken()) {
            window.location.replace("login.html");
            return false;
        }

        try {
            const result = await apiRequest(API_ENDPOINTS.me);

            if (!result.success) {
                removeToken();
                window.location.replace("login.html");
                return false;
            }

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

            document.getElementById("profile-avatar").textContent =
                email.charAt(0).toUpperCase();

            return true;

        } catch (error) {
            console.error("Session verification error:", error);

            if (getToken()) {
                showMessage(
                    "Unable to verify your session. Please refresh the page."
                );
            }

            return false;
        }
    }

    // =====================================
    // CUSTOMER TABLE
    // =====================================

    function renderCustomers() {
        if (customers.length === 0) {
            customerTableBody.innerHTML = `
                <tr>
                    <td colspan="6" class="table-empty">
                        No customers found. Add your first customer to get started.
                    </td>
                </tr>
            `;
            return;
        }

        customerTableBody.innerHTML = customers.map(customer => {
            const name = escapeHTML(customer.full_name);
            const email = escapeHTML(customer.email || "No email provided");
            const phone = escapeHTML(customer.phone || "No phone provided");
            const city = escapeHTML(customer.city || "—");
            const type = customer.customer_type === "COMPANY"
                ? "company"
                : "individual";

            return `
                <tr>
                    <td>
                        <div class="customer-name-cell">
                            <div class="customer-avatar">
                                ${escapeHTML(getInitials(customer.full_name))}
                            </div>

                            <div class="customer-name-details">
                                <strong>${name}</strong>
                                <small>${email}</small>
                            </div>
                        </div>
                    </td>

                    <td>
                        <div>${email}</div>
                        <small>${phone}</small>
                    </td>

                    <td>
                        <span class="customer-type ${type}">
                            ${formatCustomerType(customer.customer_type)}
                        </span>
                    </td>

                    <td>${city}</td>

                    <td>${formatDate(customer.created_at)}</td>

                    <td>
                        <div class="customer-actions">
                            <button
                                type="button"
                                class="customer-action-button"
                                data-action="view"
                                data-id="${Number(customer.id)}">
                                View
                            </button>

                            <button
                                type="button"
                                class="customer-action-button"
                                data-action="edit"
                                data-id="${Number(customer.id)}">
                                Edit
                            </button>

                            <button
                                type="button"
                                class="customer-action-button delete"
                                data-action="delete"
                                data-id="${Number(customer.id)}">
                                Delete
                            </button>
                        </div>
                    </td>
                </tr>
            `;
        }).join("");
    }

    function renderPagination(pagination) {
        const start = pagination.total === 0
            ? 0
            : ((pagination.page - 1) * pagination.limit) + 1;

        const end = Math.min(
            pagination.page * pagination.limit,
            pagination.total
        );

        document.getElementById("pagination-info").textContent =
            `Showing ${start}–${end} of ${pagination.total} customers`;

        currentPage = pagination.page;
        totalPages = Math.max(1, pagination.totalPages);

        previousButton.disabled = currentPage <= 1;
        nextButton.disabled = currentPage >= totalPages;
    }

    // =====================================
    // CUSTOMER STATISTICS
    // =====================================

    async function loadStatistics() {
        const [all, individuals, companies] = await Promise.all([
            apiRequest(`${API_ENDPOINTS.customers}?page=1&limit=1`),
            apiRequest(`${API_ENDPOINTS.customers}?page=1&limit=1&type=INDIVIDUAL`),
            apiRequest(`${API_ENDPOINTS.customers}?page=1&limit=1&type=COMPANY`)
        ]);

        document.getElementById("total-customers").textContent =
            all.pagination.total;

        document.getElementById("individual-count").textContent =
            individuals.pagination.total;

        document.getElementById("company-count").textContent =
            companies.pagination.total;
    }

    // =====================================
    // LOAD CUSTOMERS
    // =====================================

    async function loadCustomers() {
        customerTableBody.innerHTML = `
            <tr>
                <td colspan="6" class="table-loading">
                    Loading customers...
                </td>
            </tr>
        `;

        const params = new URLSearchParams({
            page: currentPage,
            limit: pageLimit
        });

        const search = searchInput.value.trim();
        const type = filterSelect.value;

        if (search) params.set("search", search);
        if (type) params.set("type", type);

        try {
            const result = await apiRequest(
                `${API_ENDPOINTS.customers}?${params.toString()}`
            );

            customers = result.customers || [];

            renderCustomers();
            renderPagination(result.pagination);

        } catch (error) {
            console.error("Load customers error:", error);

            customerTableBody.innerHTML = `
                <tr>
                    <td colspan="6" class="table-empty">
                        Unable to load customers. Please try again.
                    </td>
                </tr>
            `;

            showMessage(error.message);
        }
    }

    async function refreshData() {
        await Promise.all([
            loadCustomers(),
            loadStatistics()
        ]).catch(error => {
            console.error("Refresh data error:", error);
        });
    }

    // =====================================
    // CUSTOMER MODAL
    // =====================================

    function resetForm() {
        customerForm.reset();
        editingCustomerId = null;
        readOnlyMode = false;

        customerForm.querySelectorAll("input, select, textarea")
            .forEach(field => {
                field.disabled = false;
            });

        saveButton.style.display = "inline-block";
        saveButton.disabled = false;
        saveButton.textContent = "Save customer";
        cancelButton.textContent = "Cancel";
    }

    function openModal(mode = "add", customer = null) {
        resetForm();

        modal.classList.add("open");
        modal.setAttribute("aria-hidden", "false");

        if (mode === "add") {
            modalTitle.textContent = "Add customer";
            return;
        }

        if (!customer) return;

        document.getElementById("customer-type").value =
            customer.customer_type;

        document.getElementById("customer-name").value =
            customer.full_name || "";

        document.getElementById("customer-email").value =
            customer.email || "";

        document.getElementById("customer-phone").value =
            customer.phone || "";

        document.getElementById("customer-tax").value =
            customer.tax_number || "";

        document.getElementById("customer-city").value =
            customer.city || "";

        document.getElementById("customer-address").value =
            customer.address || "";

        if (mode === "edit") {
            editingCustomerId = customer.id;
            modalTitle.textContent = "Edit customer";
            saveButton.textContent = "Update customer";
            return;
        }

        if (mode === "view") {
            readOnlyMode = true;
            modalTitle.textContent = "Customer details";
            saveButton.style.display = "none";
            cancelButton.textContent = "Close";

            customerForm.querySelectorAll("input, select, textarea")
                .forEach(field => {
                    field.disabled = true;
                });
        }
    }

    function closeModal() {
        modal.classList.remove("open");
        modal.setAttribute("aria-hidden", "true");
        resetForm();
    }

    // =====================================
    // SAVE CUSTOMER
    // =====================================

    customerForm.addEventListener("submit", async event => {
        event.preventDefault();

        if (readOnlyMode) return;

        const customerData = {
            customer_type: document.getElementById("customer-type").value,
            full_name: document.getElementById("customer-name").value.trim(),
            email: document.getElementById("customer-email").value.trim(),
            phone: document.getElementById("customer-phone").value.trim(),
            tax_number: document.getElementById("customer-tax").value.trim(),
            city: document.getElementById("customer-city").value.trim(),
            address: document.getElementById("customer-address").value.trim()
        };

        if (!customerData.full_name) {
            showToast("Please enter the customer name.");
            return;
        }

        const isEditing = editingCustomerId !== null;

        const url = isEditing
            ? `${API_ENDPOINTS.customers}/${editingCustomerId}`
            : API_ENDPOINTS.customers;

        saveButton.disabled = true;
        saveButton.textContent = isEditing ? "Updating..." : "Saving...";

        try {
            const result = await apiRequest(url, {
                method: isEditing ? "PUT" : "POST",
                body: JSON.stringify(customerData)
            });

            closeModal();

            showMessage(
                result.message || "Customer saved successfully.",
                "success"
            );

            showToast(
                isEditing
                    ? "Customer updated successfully."
                    : "Customer added successfully."
            );

            await refreshData();

        } catch (error) {
            console.error("Save customer error:", error);
            showToast(error.message);

            saveButton.disabled = false;
            saveButton.textContent = isEditing
                ? "Update customer"
                : "Save customer";
        }
    });

    // =====================================
    // VIEW / EDIT / DELETE
    // =====================================

    customerTableBody.addEventListener("click", async event => {
        const button = event.target.closest("[data-action]");

        if (!button) return;

        const customerId = Number(button.dataset.id);
        const action = button.dataset.action;

        const customer = customers.find(
            item => Number(item.id) === customerId
        );

        if (!customer) return;

        if (action === "view") {
            openModal("view", customer);
        }

        if (action === "edit") {
            openModal("edit", customer);
        }

        if (action === "delete") {
            const confirmed = window.confirm(
                `Are you sure you want to delete "${customer.full_name}"? This action cannot be undone.`
            );

            if (!confirmed) return;

            button.disabled = true;
            button.textContent = "Deleting...";

            try {
                const result = await apiRequest(
                    `${API_ENDPOINTS.customers}/${customerId}`,
                    { method: "DELETE" }
                );

                showMessage(
                    result.message || "Customer deleted successfully.",
                    "success"
                );

                showToast("Customer deleted successfully.");

                await refreshData();

            } catch (error) {
                console.error("Delete customer error:", error);
                showToast(error.message);
                button.disabled = false;
                button.textContent = "Delete";
            }
        }
    });

    // =====================================
    // SEARCH AND FILTER
    // =====================================

    searchInput.addEventListener("input", () => {
        clearTimeout(searchTimeout);

        searchTimeout = setTimeout(() => {
            currentPage = 1;
            loadCustomers();
        }, 350);
    });

    filterSelect.addEventListener("change", () => {
        currentPage = 1;
        loadCustomers();
    });

    // =====================================
    // PAGINATION
    // =====================================

    previousButton.addEventListener("click", () => {
        if (currentPage > 1) {
            currentPage--;
            loadCustomers();
        }
    });

    nextButton.addEventListener("click", () => {
        if (currentPage < totalPages) {
            currentPage++;
            loadCustomers();
        }
    });

    // =====================================
    // MODAL CONTROLS
    // =====================================

    addButton.addEventListener("click", () => {
        openModal("add");
    });

    closeModalButton.addEventListener("click", closeModal);
    cancelButton.addEventListener("click", closeModal);

    modal.addEventListener("click", event => {
        if (event.target === modal) {
            closeModal();
        }
    });

    document.addEventListener("keydown", event => {
        if (event.key === "Escape" && modal.classList.contains("open")) {
            closeModal();
        }
    });

    // =====================================
    // SIDEBAR AND LOGOUT
    // =====================================

    logoutButton.addEventListener("click", () => {
        removeToken();
        window.location.replace("login.html");
    });

    mobileMenuButton.addEventListener("click", () => {
        sidebar.classList.toggle("open");
    });

    document.querySelectorAll(".dashboard-nav a[href='#']").forEach(link => {
        link.addEventListener("click", event => {
            event.preventDefault();
            showToast("This module is coming soon.");
            sidebar.classList.remove("open");
        });
    });

    document.getElementById("current-date").textContent =
        new Intl.DateTimeFormat("en-ZA", {
            weekday: "short",
            day: "numeric",
            month: "short",
            year: "numeric"
        }).format(new Date());

    // =====================================
    // INITIALIZE PAGE
    // =====================================

    const authenticated = await verifySession();

    if (!authenticated) return;

  await refreshData();

// Open the Add Customer modal when arriving from Overview.
const parameters = new URLSearchParams(window.location.search);

if (parameters.get("action") === "add") {
    openModal("add");

    // Remove the action parameter from the address bar.
    window.history.replaceState({}, document.title, window.location.pathname);
}
});
