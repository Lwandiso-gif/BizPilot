
/* =========================================
   BIZPILOT - PRODUCTS & INVENTORY
   Frontend API integration
========================================= */

const PRODUCTS_API = API_ENDPOINTS.products ||
    `${window.location.origin}/api/products`;

const PRODUCTS_PER_PAGE = 10;

let currentPage = 1;
let totalPages = 1;
let currentProducts = [];
let editingProductId = null;
let searchTimeout = null;
let toastTimeout = null;

// =========================================
// DOM ELEMENTS
// =========================================

const elements = {
    sidebar: document.getElementById("sidebar"),
    mobileMenuButton: document.getElementById("mobile-menu-button"),
    logoutButton: document.getElementById("logout-button"),

    businessName: document.getElementById("sidebar-business-name"),
    userName: document.getElementById("sidebar-user-name"),
    userRole: document.getElementById("sidebar-user-role"),
    userAvatar: document.getElementById("sidebar-user-avatar"),
    topbarAvatar: document.getElementById("topbar-avatar"),
    currentDate: document.getElementById("current-date"),

    totalProducts: document.getElementById("total-products"),
    activeProducts: document.getElementById("active-products"),
    lowStockProducts: document.getElementById("low-stock-products"),
    inventoryValue: document.getElementById("inventory-value"),

    addProductButton: document.getElementById("add-product-button"),
    search: document.getElementById("product-search"),
    typeFilter: document.getElementById("product-type-filter"),
    statusFilter: document.getElementById("product-status-filter"),

    tableBody: document.getElementById("product-table-body"),
    productMessage: document.getElementById("product-message"),

    paginationInfo: document.getElementById("product-pagination-info"),
    previousPage: document.getElementById("previous-product-page"),
    nextPage: document.getElementById("next-product-page"),

    modal: document.getElementById("product-modal"),
    modalTitle: document.getElementById("product-modal-title"),
    closeModal: document.getElementById("close-product-modal"),
    cancelButton: document.getElementById("cancel-product-button"),
    form: document.getElementById("product-form"),
    saveButton: document.getElementById("save-product-button"),
    formMessage: document.getElementById("product-form-message"),

    type: document.getElementById("product-type"),
    name: document.getElementById("product-name"),
    description: document.getElementById("product-description"),
    sku: document.getElementById("product-sku"),
    costPrice: document.getElementById("product-cost-price"),
    sellingPrice: document.getElementById("product-selling-price"),
    stock: document.getElementById("product-stock"),
    lowStock: document.getElementById("product-low-stock"),
    stockFields: document.getElementById("product-stock-fields"),

    toast: document.getElementById("dashboard-toast")
};

// =========================================
// GENERAL HELPERS
// =========================================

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

function formatCurrency(value) {
    return new Intl.NumberFormat("en-ZA", {
        style: "currency",
        currency: "ZAR",
        minimumFractionDigits: 2
    }).format(Number(value) || 0);
}

function showToast(message) {
    if (!elements.toast) return;

    elements.toast.textContent = message;
    elements.toast.classList.add("show");

    clearTimeout(toastTimeout);

    toastTimeout = setTimeout(() => {
        elements.toast.classList.remove("show");
    }, 3000);
}

function showProductMessage(message, type = "error") {
    if (!elements.productMessage) return;

    elements.productMessage.textContent = message;
    elements.productMessage.className = `product-message show ${type}`;
}

function clearProductMessage() {
    if (!elements.productMessage) return;

    elements.productMessage.textContent = "";
    elements.productMessage.className = "product-message";
}

function showFormMessage(message) {
    if (!elements.formMessage) return;

    elements.formMessage.textContent = message;
    elements.formMessage.classList.add("show");
}

function clearFormMessage() {
    if (!elements.formMessage) return;

    elements.formMessage.textContent = "";
    elements.formMessage.classList.remove("show");
}

// =========================================
// API REQUEST HANDLER
// =========================================

async function apiRequest(url, options = {}) {
    const headers = {
        ...getAuthHeaders(),
        ...(options.headers || {})
    };

    if (options.body && !headers["Content-Type"]) {
        headers["Content-Type"] = "application/json";
    }

    let response;

    try {
        response = await fetch(url, {
            ...options,
            headers
        });
    } catch (error) {
        throw new Error(
            "Unable to connect to BizPilot. Check that your server is running."
        );
    }

    if (response.status === 401) {
        removeToken();
        window.location.href = "login.html";

        throw new Error("Your session has expired. Please log in again.");
    }

    let result;

    try {
        result = await response.json();
    } catch (error) {
        throw new Error("The server returned an invalid response.");
    }

    if (!response.ok || result.success === false) {
        throw new Error(
            result.message || "Something went wrong. Please try again."
        );
    }

    return result;
}

// =========================================
// AUTHENTICATION AND USER PROFILE
// =========================================

async function verifySession() {
    try {
        const result = await apiRequest(API_ENDPOINTS.me);

        // The /me endpoint returns separate user and business objects.
        const user = result.user || result.data?.user || {};
        const business = result.business || result.data?.business || {};

        const businessName =
            business.name ||
            user.businessName ||
            "My Business";

        const email = user.email || "User";

        const role =
            business.role ||
            user.role ||
            "User";

        if (elements.businessName) {
            elements.businessName.textContent = businessName;
        }

        if (elements.userName) {
            elements.userName.textContent = email;
        }

        if (elements.userRole) {
            elements.userRole.textContent = role;
        }

        const initial = businessName.charAt(0).toUpperCase() || "B";

        if (elements.userAvatar) {
            elements.userAvatar.textContent = initial;
        }

        if (elements.topbarAvatar) {
            elements.topbarAvatar.textContent = initial;
        }

    } catch (error) {
        console.error("Session verification:", error);

        if (getToken()) {
            showToast(error.message);
        } else {
            window.location.href = "login.html";
        }
    }
}

// =========================================
// PRODUCT TYPE AND STOCK DISPLAY
// =========================================

function updateStockFields() {
    if (!elements.type || !elements.stockFields) return;

    const isService = elements.type.value === "SERVICE";

    elements.stockFields.style.display = isService ? "none" : "grid";

    if (elements.stock) {
        elements.stock.required = !isService;
    }

    if (isService) {
        elements.stock.value = "0";
        elements.lowStock.value = "0";
    } else if (!editingProductId) {
        elements.lowStock.value = "5";
    }
}

function getStockStatus(product) {
    if (product.item_type === "SERVICE") {
        return {
            label: "Not applicable",
            className: "stock-not-applicable"
        };
    }

    const quantity = Number(product.stock_quantity);
    const threshold = Number(product.low_stock_threshold);

    if (quantity <= 0) {
        return {
            label: "Out of stock",
            className: "stock-out"
        };
    }

    if (quantity <= threshold) {
        return {
            label: "Low stock",
            className: "stock-low"
        };
    }

    return {
        label: `${quantity} available`,
        className: "stock-normal"
    };
}

// =========================================
// PRODUCT TABLE
// =========================================

function renderProducts(products) {
    if (!products.length) {
        elements.tableBody.innerHTML = `
            <tr>
                <td colspan="8" class="table-empty">
                    No inventory items found.
                    Add your first product or service.
                </td>
            </tr>
        `;

        return;
    }

    elements.tableBody.innerHTML = products.map(product => {
        const id = Number(product.id);
        const name = escapeHTML(product.name);
        const sku = escapeHTML(product.sku || "No SKU");
        const description = escapeHTML(
            product.description || "No description"
        );

        const itemType = product.item_type;
        const isActive = Number(product.is_active) === 1;
        const stockStatus = getStockStatus(product);

        const initials = name
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map(word => word.charAt(0))
            .join("")
            .toUpperCase();

        const typeLabel = itemType === "SERVICE"
            ? "Service"
            : "Product";

        return `
            <tr>
                <td>
                    <div class="product-identity">
                        <div class="product-avatar">
                            ${escapeHTML(initials || "P")}
                        </div>

                        <div class="product-identity-info">
                            <strong title="${name}">${name}</strong>
                            <small title="${description}">
                                ${description}
                            </small>
                        </div>
                    </div>
                </td>

                <td>
                    <span class="product-sku">${sku}</span>
                </td>

                <td>
                    <span class="item-type-badge ${
                        itemType === "SERVICE"
                            ? "type-service"
                            : "type-product"
                    }">
                        ${typeLabel}
                    </span>
                </td>

                <td>
                    <span class="product-cost">
                        ${formatCurrency(product.cost_price)}
                    </span>
                </td>

                <td>
                    <span class="product-price">
                        ${formatCurrency(product.selling_price)}
                    </span>
                </td>

                <td>
                    <span class="stock-badge ${stockStatus.className}">
                        ${escapeHTML(stockStatus.label)}
                    </span>
                </td>

                <td>
                    <span class="product-status-badge ${
                        isActive ? "status-active" : "status-inactive"
                    }">
                        ${isActive ? "Active" : "Inactive"}
                    </span>
                </td>

                <td>
                    <div class="product-actions">
                        <button
                            type="button"
                            class="product-action-button"
                            data-action="edit"
                            data-id="${id}"
                            title="Edit item"
                            aria-label="Edit ${name}">
                            &#9998;
                        </button>

                        <button
                            type="button"
                            class="product-action-button"
                            data-action="toggle"
                            data-id="${id}"
                            title="${isActive ? "Deactivate" : "Activate"} item"
                            aria-label="${isActive ? "Deactivate" : "Activate"} ${name}">
                            ${isActive ? "&#9673;" : "&#9675;"}
                        </button>

                        <button
                            type="button"
                            class="product-action-button delete"
                            data-action="delete"
                            data-id="${id}"
                            title="Delete item"
                            aria-label="Delete ${name}">
                            &#10005;
                        </button>
                    </div>
                </td>
            </tr>
        `;
    }).join("");
}

// =========================================
// LOAD PRODUCTS
// =========================================

async function loadProducts() {
    clearProductMessage();

    elements.tableBody.innerHTML = `
        <tr>
            <td colspan="8" class="table-loading">
                Loading inventory...
            </td>
        </tr>
    `;

    const parameters = new URLSearchParams({
        page: currentPage,
        limit: PRODUCTS_PER_PAGE
    });

    const search = elements.search.value.trim();
    const type = elements.typeFilter.value;
    const status = elements.statusFilter.value;

    if (search) parameters.set("search", search);
    if (type) parameters.set("type", type);
    if (status) parameters.set("status", status);

    try {
        const result = await apiRequest(
            `${PRODUCTS_API}?${parameters.toString()}`
        );

        currentProducts = result.data || [];

        const pagination = result.pagination || {};

        totalPages = Math.max(
            1,
            Number(pagination.totalPages) || 1
        );

        renderProducts(currentProducts);

        const total = Number(pagination.total) || 0;

        const start = total === 0
            ? 0
            : (currentPage - 1) * PRODUCTS_PER_PAGE + 1;

        const end = Math.min(
            currentPage * PRODUCTS_PER_PAGE,
            total
        );

        elements.paginationInfo.textContent =
            `Showing ${start}-${end} of ${total} items`;

        elements.previousPage.disabled = currentPage <= 1;
        elements.nextPage.disabled = currentPage >= totalPages;

    } catch (error) {
        console.error("Load products:", error);

        elements.tableBody.innerHTML = `
            <tr>
                <td colspan="8" class="table-error">
                    ${escapeHTML(error.message)}
                </td>
            </tr>
        `;

        showProductMessage(error.message);
    }
}

// =========================================
// LOAD INVENTORY STATISTICS
// =========================================

async function loadStatistics() {
    try {
        const firstResult = await apiRequest(
            `${PRODUCTS_API}?page=1&limit=100`
        );

        const allProducts = [...(firstResult.data || [])];

        const pages =
            Number(firstResult.pagination?.totalPages) || 1;

        for (let page = 2; page <= pages; page++) {
            const result = await apiRequest(
                `${PRODUCTS_API}?page=${page}&limit=100`
            );

            allProducts.push(...(result.data || []));
        }

        const total = allProducts.length;

        const active = allProducts.filter(
            product => Number(product.is_active) === 1
        );

        const lowStock = active.filter(product => {
            if (product.item_type === "SERVICE") return false;

            return Number(product.stock_quantity) <=
                Number(product.low_stock_threshold);
        });

        const inventoryValue = allProducts.reduce((sum, product) => {
            if (product.item_type !== "PRODUCT") return sum;

            return sum +
                Number(product.cost_price) *
                Number(product.stock_quantity);
        }, 0);

        elements.totalProducts.textContent =
            total.toLocaleString("en-ZA");

        elements.activeProducts.textContent =
            active.length.toLocaleString("en-ZA");

        elements.lowStockProducts.textContent =
            lowStock.length.toLocaleString("en-ZA");

        elements.inventoryValue.textContent =
            formatCurrency(inventoryValue);

    } catch (error) {
        console.error("Load statistics:", error);
    }
}

// =========================================
// REFRESH PAGE DATA
// =========================================

async function refreshData() {
    await Promise.all([
        loadProducts(),
        loadStatistics()
    ]);
}

// =========================================
// MODAL MANAGEMENT
// =========================================

function openModal(product = null) {
    editingProductId = product ? product.id : null;

    elements.form.reset();
    clearFormMessage();

    if (product) {
        elements.modalTitle.textContent = "Edit item";
        elements.saveButton.textContent = "Update item";

        elements.type.value = product.item_type || "PRODUCT";
        elements.name.value = product.name || "";
        elements.description.value = product.description || "";
        elements.sku.value = product.sku || "";
        elements.costPrice.value = product.cost_price ?? "0.00";
        elements.sellingPrice.value = product.selling_price ?? "0.00";
        elements.stock.value = product.stock_quantity ?? 0;
        elements.lowStock.value = product.low_stock_threshold ?? 5;

    } else {
        elements.modalTitle.textContent = "Add new item";
        elements.saveButton.textContent = "Save item";

        elements.type.value = "PRODUCT";
        elements.costPrice.value = "0.00";
        elements.sellingPrice.value = "0.00";
        elements.stock.value = "0";
        elements.lowStock.value = "5";
    }

    updateStockFields();

    elements.modal.classList.add("show");
    elements.modal.setAttribute("aria-hidden", "false");

    document.body.style.overflow = "hidden";

    setTimeout(() => elements.name.focus(), 100);
}

function closeModal() {
    elements.modal.classList.remove("show");
    elements.modal.setAttribute("aria-hidden", "true");

    document.body.style.overflow = "";

    elements.form.reset();
    clearFormMessage();

    editingProductId = null;

    elements.saveButton.disabled = false;
    elements.saveButton.textContent = "Save item";
}

// =========================================
// CREATE AND UPDATE PRODUCTS
// =========================================

async function saveProduct(event) {
    event.preventDefault();

    clearFormMessage();

    const itemType = elements.type.value;

    const payload = {
        name: elements.name.value.trim(),
        description: elements.description.value.trim() || null,
        sku: elements.sku.value.trim() || null,
        item_type: itemType,
        cost_price: elements.costPrice.value,
        selling_price: elements.sellingPrice.value,
        stock_quantity: itemType === "SERVICE"
            ? 0
            : Number(elements.stock.value),
        low_stock_threshold: itemType === "SERVICE"
            ? 0
            : Number(elements.lowStock.value)
    };

    if (!payload.name) {
        showFormMessage("Please enter an item name.");
        return;
    }

    if (
        payload.cost_price === "" ||
        payload.selling_price === "" ||
        !Number.isFinite(Number(payload.cost_price)) ||
        !Number.isFinite(Number(payload.selling_price)) ||
        Number(payload.cost_price) < 0 ||
        Number(payload.selling_price) < 0
    ) {
        showFormMessage("Please enter valid cost and selling prices.");
        return;
    }

    if (
        !Number.isInteger(payload.stock_quantity) ||
        payload.stock_quantity < 0 ||
        !Number.isInteger(payload.low_stock_threshold) ||
        payload.low_stock_threshold < 0
    ) {
        showFormMessage("Stock values must be non-negative whole numbers.");
        return;
    }

    const isEditing = Boolean(editingProductId);

    const url = isEditing
        ? `${PRODUCTS_API}/${editingProductId}`
        : PRODUCTS_API;

    elements.saveButton.disabled = true;
    elements.saveButton.textContent = isEditing
        ? "Updating..."
        : "Saving...";

    try {
        const result = await apiRequest(url, {
            method: isEditing ? "PUT" : "POST",
            body: JSON.stringify(payload)
        });

        closeModal();

        showToast(
            result.message ||
            (isEditing
                ? "Item updated successfully."
                : "Item created successfully.")
        );

        await refreshData();

    } catch (error) {
        console.error("Save product:", error);

        showFormMessage(error.message);

        elements.saveButton.disabled = false;
        elements.saveButton.textContent = isEditing
            ? "Update item"
            : "Save item";
    }
}

// =========================================
// EDIT PRODUCT
// =========================================

async function editProduct(id) {
    try {
        const result = await apiRequest(`${PRODUCTS_API}/${id}`);

        openModal(result.data);

    } catch (error) {
        showToast(error.message);
    }
}

// =========================================
// DELETE PRODUCT
// =========================================

async function deleteProduct(id) {
    const product = currentProducts.find(
        item => Number(item.id) === Number(id)
    );

    if (!product) return;

    const confirmed = window.confirm(
        `Are you sure you want to delete "${product.name}"?\n\nThis action cannot be undone.`
    );

    if (!confirmed) return;

    try {
        const result = await apiRequest(`${PRODUCTS_API}/${id}`, {
            method: "DELETE"
        });

        showToast(result.message || "Item deleted successfully.");

        if (currentProducts.length === 1 && currentPage > 1) {
            currentPage--;
        }

        await refreshData();

    } catch (error) {
        console.error("Delete product:", error);
        showToast(error.message);
    }
}

// =========================================
// ACTIVATE / DEACTIVATE PRODUCT
// =========================================

async function toggleProductStatus(id) {
    const product = currentProducts.find(
        item => Number(item.id) === Number(id)
    );

    if (!product) return;

    const isActive = Number(product.is_active) === 1;

    try {
        const result = await apiRequest(
            `${PRODUCTS_API}/${id}/status`,
            {
                method: "PATCH",
                body: JSON.stringify({
                    is_active: !isActive
                })
            }
        );

        showToast(
            result.message ||
            (isActive ? "Item deactivated." : "Item activated.")
        );

        await refreshData();

    } catch (error) {
        console.error("Update product status:", error);
        showToast(error.message);
    }
}

// =========================================
// TABLE ACTIONS
// =========================================

elements.tableBody.addEventListener("click", event => {
    const button = event.target.closest("[data-action]");

    if (!button) return;

    const action = button.dataset.action;
    const id = button.dataset.id;

    if (!id) return;

    if (action === "edit") {
        editProduct(id);
    } else if (action === "delete") {
        deleteProduct(id);
    } else if (action === "toggle") {
        toggleProductStatus(id);
    }
});

// =========================================
// SEARCH AND FILTERS
// =========================================

elements.search.addEventListener("input", () => {
    clearTimeout(searchTimeout);

    searchTimeout = setTimeout(() => {
        currentPage = 1;
        loadProducts();
    }, 350);
});

elements.typeFilter.addEventListener("change", () => {
    currentPage = 1;
    loadProducts();
});

elements.statusFilter.addEventListener("change", () => {
    currentPage = 1;
    loadProducts();
});

// =========================================
// PAGINATION
// =========================================

elements.previousPage.addEventListener("click", () => {
    if (currentPage > 1) {
        currentPage--;
        loadProducts();
    }
});

elements.nextPage.addEventListener("click", () => {
    if (currentPage < totalPages) {
        currentPage++;
        loadProducts();
    }
});

// =========================================
// MODAL EVENTS
// =========================================

elements.addProductButton.addEventListener("click", () => {
    openModal();
});

elements.closeModal.addEventListener("click", closeModal);
elements.cancelButton.addEventListener("click", closeModal);
elements.form.addEventListener("submit", saveProduct);
elements.type.addEventListener("change", updateStockFields);

elements.modal.addEventListener("click", event => {
    if (event.target === elements.modal) {
        closeModal();
    }
});

document.addEventListener("keydown", event => {
    if (
        event.key === "Escape" &&
        elements.modal.classList.contains("show")
    ) {
        closeModal();
    }
});

// =========================================
// MOBILE SIDEBAR
// =========================================

if (elements.mobileMenuButton && elements.sidebar) {
    elements.mobileMenuButton.addEventListener("click", () => {
        elements.sidebar.classList.toggle("open");
    });

    // Close the mobile sidebar after choosing a navigation link.
    elements.sidebar.querySelectorAll(".nav-link").forEach(link => {
        link.addEventListener("click", () => {
            elements.sidebar.classList.remove("open");
        });
    });
}

// =========================================
// LOGOUT
// =========================================

if (elements.logoutButton) {
    elements.logoutButton.addEventListener("click", () => {
        const confirmed = window.confirm(
            "Are you sure you want to sign out?"
        );

        if (!confirmed) return;

        removeToken();
        window.location.href = "login.html";
    });
}

// =========================================
// PLACEHOLDER NAVIGATION
// =========================================

document.querySelectorAll(
    '.dashboard-nav a[href="#"], .sidebar-nav a[href="#"]'
).forEach(link => {
    link.addEventListener("click", event => {
        event.preventDefault();

        const label =
            link.querySelector("span:last-child")?.textContent ||
            "This module";

        showToast(`${label} module is coming soon.`);
    });
});

// =========================================
// INITIALISE PAGE
// =========================================

async function initialisePage() {
    if (elements.currentDate) {
        elements.currentDate.textContent =
            new Date().toLocaleDateString("en-ZA", {
                weekday: "short",
                day: "numeric",
                month: "short",
                year: "numeric"
            });
    }

    await verifySession();
    await refreshData();
        const parameters = new URLSearchParams(window.location.search);

    if (parameters.get("action") === "add") {
        openModal();
        window.history.replaceState({}, document.title, window.location.pathname);
    }
}

initialisePage();
