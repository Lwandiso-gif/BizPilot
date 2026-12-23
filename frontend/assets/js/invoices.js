
/* =========================================
   BIZPILOT - INVOICE MANAGEMENT
========================================= */

document.addEventListener("DOMContentLoaded", initializeInvoices);

let currentPage = 1;
const pageLimit = 10;
let searchTimeout = null;

let availableCustomers = [];
let availableProducts = [];


/* =========================================
   INITIALIZE PAGE
========================================= */

async function initializeInvoices() {
    if (!getToken()) {
        window.location.href = "login.html";
        return;
    }

    setCurrentDate();
    setupInvoiceEvents();

    const authenticated = await verifyUser();

    if (!authenticated) return;

    await loadInvoices();

    // Open the form when coming from the dashboard quick action.
    const params = new URLSearchParams(window.location.search);

    if (params.get("action") === "add") {
        openInvoiceModal();
        window.history.replaceState({}, document.title, window.location.pathname);
    }
}


/* =========================================
   VERIFY USER
========================================= */

async function verifyUser() {
    try {
        const response = await fetch(API_ENDPOINTS.me, {
            headers: getAuthHeaders()
        });

        const data = await response.json();

        if (!response.ok || !data.success) {
            removeToken();
            window.location.href = "login.html";
            return false;
        }

        const user = data.user || {};
        const name = user.full_name || user.name || user.email || "User";
        const email = user.email || "";
        const initial = name.charAt(0).toUpperCase();

        updateElement("profile-name", name);
        updateElement("profile-email", email);
        updateElement("topbar-name", name);
        updateElement(
            "sidebar-business-name",
            user.businessName || user.business_name || "My Business"
        );

        updateElement("profile-avatar", initial);
        updateElement("topbar-avatar", initial);

        return true;

    } catch (error) {
        console.error("Authentication error:", error);
        showInvoiceMessage("Unable to verify your session.", "error");
        return false;
    }
}


/* =========================================
   PAGE EVENTS
========================================= */

function setupInvoiceEvents() {
    document.getElementById("invoice-search").addEventListener("input", () => {
        clearTimeout(searchTimeout);

        searchTimeout = setTimeout(() => {
            currentPage = 1;
            loadInvoices();
        }, 350);
    });

    document.getElementById("invoice-status-filter").addEventListener("change", () => {
        currentPage = 1;
        loadInvoices();
    });

    document.getElementById("previous-page").addEventListener("click", () => {
        if (currentPage > 1) {
            currentPage--;
            loadInvoices();
        }
    });

    document.getElementById("next-page").addEventListener("click", () => {
        currentPage++;
        loadInvoices();
    });

    document.getElementById("create-invoice-button").addEventListener("click", openInvoiceModal);

    document.getElementById("close-invoice-modal").addEventListener("click", closeInvoiceModal);
    document.getElementById("cancel-invoice").addEventListener("click", closeInvoiceModal);

    document.getElementById("invoice-modal").addEventListener("click", event => {
        if (event.target.id === "invoice-modal") {
            closeInvoiceModal();
        }
    });

    document.getElementById("logout-button").addEventListener("click", logout);

    document.getElementById("add-invoice-item").addEventListener("click", addInvoiceItem);

    document.getElementById("invoice-form").addEventListener("submit", saveInvoice);

    document.getElementById("invoice-items-container").addEventListener("input", calculateInvoice);
    document.getElementById("invoice-items-container").addEventListener("change", handleItemChange);

    document.getElementById("invoice-items-container").addEventListener("click", event => {
        const removeButton = event.target.closest(".remove-invoice-item");

        if (removeButton) {
            const rows = document.querySelectorAll(".invoice-item-row");

            if (rows.length > 1) {
                removeButton.closest(".invoice-item-row").remove();
                calculateInvoice();
            } else {
                showInvoiceMessage("An invoice must have at least one item.", "info");
            }
        }
    });

    document.getElementById("invoice-discount").addEventListener("input", calculateInvoice);

    document.addEventListener("keydown", event => {
        if (event.key === "Escape") {
            closeInvoiceModal();
        }
    });
}


/* =========================================
   OPEN AND CLOSE MODAL
========================================= */

async function openInvoiceModal() {
    const modal = document.getElementById("invoice-modal");

    modal.classList.add("active");
    document.body.style.overflow = "hidden";

    await loadInvoiceFormOptions();

    resetInvoiceForm();
}

function closeInvoiceModal() {
    const modal = document.getElementById("invoice-modal");

    if (!modal) return;

    modal.classList.remove("active");
    document.body.style.overflow = "";
}


/* =========================================
   LOAD CUSTOMERS AND PRODUCTS
========================================= */

async function loadInvoiceFormOptions() {
    const customerSelect = document.getElementById("invoice-customer");

    customerSelect.innerHTML = `<option value="">Loading customers...</option>`;

    try {
        const [customerResponse, productResponse] = await Promise.all([
            fetch(`${API_ENDPOINTS.customers}?page=1&limit=50`, {
                headers: getAuthHeaders()
            }),
            fetch(`${API_ENDPOINTS.products}?page=1&limit=100&status=active`, {
                headers: getAuthHeaders()
            })
        ]);

        const customerData = await customerResponse.json();
        const productData = await productResponse.json();

        if (!customerResponse.ok || !customerData.success) {
            throw new Error(customerData.message || "Unable to load customers.");
        }

        if (!productResponse.ok || !productData.success) {
            throw new Error(productData.message || "Unable to load products.");
        }

        availableCustomers = customerData.customers || [];
        availableProducts = productData.data || [];

        customerSelect.innerHTML = `
            <option value="">Select customer</option>
            ${availableCustomers.map(customer => `
                <option value="${Number(customer.id)}">
                    ${escapeHTML(customer.full_name)}
                </option>
            `).join("")}
        `;

        populateProductDropdowns();

        if (!availableCustomers.length) {
            showInvoiceMessage("Add a customer before creating an invoice.", "info");
        }

        if (!availableProducts.length) {
            showInvoiceMessage("Add a product or service before creating an invoice.", "info");
        }

    } catch (error) {
        console.error("Invoice form loading error:", error);

        customerSelect.innerHTML = `<option value="">Unable to load customers</option>`;

        showInvoiceMessage(error.message, "error");
    }
}


/* =========================================
   PRODUCT DROPDOWNS
========================================= */

function populateProductDropdowns() {
    document.querySelectorAll(".item-product").forEach(select => {
        const currentValue = select.value;

        select.innerHTML = `
            <option value="">Select product or service</option>
            ${availableProducts.map(product => `
                <option value="${Number(product.id)}">
                    ${escapeHTML(product.name)} - ${formatCurrency(product.selling_price)}
                </option>
            `).join("")}
        `;

        if (currentValue) {
            select.value = currentValue;
        }
    });
}


/* =========================================
   ADD INVOICE ITEM
========================================= */

function addInvoiceItem() {
    const container = document.getElementById("invoice-items-container");

    const row = document.createElement("div");
    row.className = "invoice-item-row";

    row.innerHTML = `
        <div class="invoice-form-group item-description">
            <label>Description *</label>
            <select class="item-product" required>
                <option value="">Select product or service</option>
            </select>
        </div>

        <div class="invoice-form-group item-quantity">
            <label>Quantity *</label>
            <input
                type="number"
                class="item-quantity-input"
                min="0.01"
                step="0.01"
                value="1"
                required
            >
        </div>

        <div class="invoice-form-group item-price">
            <label>Unit Price (R) *</label>
            <input
                type="number"
                class="item-price-input"
                min="0"
                step="0.01"
                value="0"
                required
            >
        </div>

        <div class="invoice-form-group item-tax">
            <label>Tax (%)</label>
            <input
                type="number"
                class="item-tax-input"
                min="0"
                max="100"
                step="0.01"
                value="0"
            >
        </div>

        <button type="button" class="remove-invoice-item" title="Remove item">
            &times;
        </button>
    `;

    container.appendChild(row);

    populateProductDropdowns();
    calculateInvoice();
}


/* =========================================
   HANDLE PRODUCT SELECTION
========================================= */

function handleItemChange(event) {
    if (!event.target.classList.contains("item-product")) return;

    const row = event.target.closest(".invoice-item-row");
    const productId = event.target.value;

    const product = availableProducts.find(
        item => String(item.id) === String(productId)
    );

    const priceInput = row.querySelector(".item-price-input");

    if (product) {
        priceInput.value = Number(product.selling_price || 0).toFixed(2);
    } else {
        priceInput.value = "0";
    }

    calculateInvoice();
}


/* =========================================
   CALCULATE INVOICE TOTALS
========================================= */

function calculateInvoice() {
    let subtotal = 0;
    let taxTotal = 0;

    document.querySelectorAll(".invoice-item-row").forEach(row => {
        const quantity = Number(row.querySelector(".item-quantity-input").value) || 0;
        const price = Number(row.querySelector(".item-price-input").value) || 0;
        const taxRate = Number(row.querySelector(".item-tax-input").value) || 0;

        const lineSubtotal = quantity * price;
        const lineTax = lineSubtotal * (taxRate / 100);

        subtotal += lineSubtotal;
        taxTotal += lineTax;
    });

    subtotal = Number(subtotal.toFixed(2));
    taxTotal = Number(taxTotal.toFixed(2));

    const discount = Math.max(
        0,
        Number(document.getElementById("invoice-discount").value) || 0
    );

    const total = Math.max(0, subtotal + taxTotal - discount);

    updateElement("invoice-subtotal", formatCurrency(subtotal));
    updateElement("invoice-tax", formatCurrency(taxTotal));
    updateElement("invoice-discount-display", formatCurrency(discount));
    updateElement("invoice-total", formatCurrency(total));
}


/* =========================================
   RESET FORM
========================================= */

function resetInvoiceForm() {
    const form = document.getElementById("invoice-form");

    form.reset();

    const today = getLocalDateString();

    document.getElementById("invoice-issue-date").value = today;
    document.getElementById("invoice-due-date").value = "";

    const container = document.getElementById("invoice-items-container");

    container.innerHTML = `
        <div class="invoice-item-row">
            <div class="invoice-form-group item-description">
                <label>Description *</label>
                <select class="item-product" required>
                    <option value="">Select product or service</option>
                </select>
            </div>

            <div class="invoice-form-group item-quantity">
                <label>Quantity *</label>
                <input
                    type="number"
                    class="item-quantity-input"
                    min="0.01"
                    step="0.01"
                    value="1"
                    required
                >
            </div>

            <div class="invoice-form-group item-price">
                <label>Unit Price (R) *</label>
                <input
                    type="number"
                    class="item-price-input"
                    min="0"
                    step="0.01"
                    value="0"
                    required
                >
            </div>

            <div class="invoice-form-group item-tax">
                <label>Tax (%)</label>
                <input
                    type="number"
                    class="item-tax-input"
                    min="0"
                    max="100"
                    step="0.01"
                    value="0"
                >
            </div>

            <button type="button" class="remove-invoice-item" title="Remove item">
                &times;
            </button>
        </div>
    `;

    populateProductDropdowns();
    calculateInvoice();
}


/* =========================================
   SAVE INVOICE
========================================= */

async function saveInvoice(event) {
    event.preventDefault();

    const saveButton = document.getElementById("save-invoice");

    const customerId = document.getElementById("invoice-customer").value;
    const issueDate = document.getElementById("invoice-issue-date").value;
    const dueDate = document.getElementById("invoice-due-date").value;

    const discount = Number(document.getElementById("invoice-discount").value) || 0;
    const notes = document.getElementById("invoice-notes").value.trim();

    if (!customerId) {
        showInvoiceMessage("Please select a customer.", "error");
        return;
    }

    if (!issueDate) {
        showInvoiceMessage("Please select an issue date.", "error");
        return;
    }

    if (dueDate && dueDate < issueDate) {
        showInvoiceMessage("Due date cannot be before the issue date.", "error");
        return;
    }

    if (!Number.isFinite(discount) || discount < 0) {
        showInvoiceMessage("Please enter a valid discount.", "error");
        return;
    }

    const rows = Array.from(document.querySelectorAll(".invoice-item-row"));

    if (!rows.length) {
        showInvoiceMessage("Add at least one invoice item.", "error");
        return;
    }

    const items = [];

    for (const row of rows) {
        const productSelect = row.querySelector(".item-product");
        const productId = productSelect.value;

        const product = availableProducts.find(
            item => String(item.id) === String(productId)
        );

        const quantity = Number(row.querySelector(".item-quantity-input").value);
        const unitPrice = Number(row.querySelector(".item-price-input").value);
        const taxRate = Number(row.querySelector(".item-tax-input").value || 0);

        if (!product) {
            showInvoiceMessage("Please select a product or service for every item.", "error");
            return;
        }

        if (!Number.isFinite(quantity) || quantity <= 0) {
            showInvoiceMessage("Every item needs a valid quantity.", "error");
            return;
        }

        if (!Number.isFinite(unitPrice) || unitPrice < 0) {
            showInvoiceMessage("Every item needs a valid unit price.", "error");
            return;
        }

        if (!Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100) {
            showInvoiceMessage("Tax must be between 0 and 100 percent.", "error");
            return;
        }

        items.push({
            product_id: Number(product.id),
            description: product.name,
            quantity,
            unit_price: unitPrice,
            tax_rate: taxRate
        });
    }

    const calculatedSubtotal = items.reduce(
        (sum, item) => sum + item.quantity * item.unit_price,
        0
    );

    const calculatedTax = items.reduce(
        (sum, item) => sum + (
            item.quantity * item.unit_price * item.tax_rate / 100
        ),
        0
    );

    if (discount > calculatedSubtotal + calculatedTax) {
        showInvoiceMessage("Discount cannot exceed the invoice total.", "error");
        return;
    }

    const payload = {
        customer_id: Number(customerId),
        issue_date: issueDate,
        due_date: dueDate || null,
        discount_amount: discount,
        notes,
        items
    };

    saveButton.disabled = true;
    saveButton.textContent = "Creating Invoice...";

    try {
        const response = await fetch(API_ENDPOINTS.invoices, {
            method: "POST",
            headers: {
                ...getAuthHeaders(),
                "Content-Type": "application/json"
            },
            body: JSON.stringify(payload)
        });

        const data = await response.json();

        if (!response.ok || !data.success) {
            throw new Error(data.message || "Unable to create invoice.");
        }

        closeInvoiceModal();

        showInvoiceMessage(
            `Invoice ${data.invoice.invoice_number} created successfully!`,
            "success"
        );

        currentPage = 1;

        document.getElementById("invoice-search").value = "";
        document.getElementById("invoice-status-filter").value = "";

        await loadInvoices();

    } catch (error) {
        console.error("Create invoice error:", error);
        showInvoiceMessage(error.message, "error");

    } finally {
        saveButton.disabled = false;
        saveButton.textContent = "Create Invoice";
    }
}


/* =========================================
   LOAD INVOICES
========================================= */

async function loadInvoices() {
    const tableBody = document.getElementById("invoice-table-body");

    tableBody.innerHTML = `
        <tr>
            <td colspan="7" class="table-loading">Loading invoices...</td>
        </tr>
    `;

    const search = document.getElementById("invoice-search").value.trim();
    const status = document.getElementById("invoice-status-filter").value;

    const parameters = new URLSearchParams({
        page: currentPage,
        limit: pageLimit
    });

    if (search) parameters.append("search", search);
    if (status) parameters.append("status", status);

    try {
        const response = await fetch(
            `${API_ENDPOINTS.invoices}?${parameters.toString()}`,
            { headers: getAuthHeaders() }
        );

        const data = await response.json();

        if (!response.ok || !data.success) {
            throw new Error(data.message || "Could not load invoices.");
        }

        renderInvoices(data.invoices || []);
        updatePagination(data.pagination || {});

        await loadInvoiceSummary();

    } catch (error) {
        console.error("Invoice loading error:", error);

        tableBody.innerHTML = `
            <tr>
                <td colspan="7" class="table-loading">
                    Unable to load invoices. Please refresh the page.
                </td>
            </tr>
        `;

        showInvoiceMessage(error.message, "error");
    }
}


/* =========================================
   DISPLAY INVOICES
========================================= */

function renderInvoices(invoices) {
    const tableBody = document.getElementById("invoice-table-body");

    if (!invoices.length) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="7" class="table-loading">No invoices found.</td>
            </tr>
        `;
        return;
    }

    tableBody.innerHTML = invoices.map(invoice => {
        const invoiceNumber = escapeHTML(invoice.invoice_number || "N/A");
        const customer = escapeHTML(invoice.customer_name || "Unknown customer");

        const issueDate = formatDate(invoice.issue_date);
        const dueDate = formatDate(invoice.due_date);
        const amount = formatCurrency(invoice.total_amount);

        const status = invoice.status || "DRAFT";
        const statusLabel = status.replaceAll("_", " ");
        const statusClass = status.toLowerCase().replaceAll("_", "-");

        return `
            <tr>
                <td><strong>${invoiceNumber}</strong></td>
                <td>${customer}</td>
                <td>${issueDate}</td>
                <td>${dueDate}</td>
                <td><strong>${amount}</strong></td>
                <td>
                    <span class="invoice-status ${statusClass}">
                        ${escapeHTML(statusLabel)}
                    </span>
                </td>
                <td>
                    <button
                        class="invoice-view-button"
                        data-invoice-id="${Number(invoice.id)}"
                        type="button"
                    >View</button>
                </td>
            </tr>
        `;
    }).join("");

    tableBody.querySelectorAll(".invoice-view-button").forEach(button => {
        button.addEventListener("click", () => {
            viewInvoice(button.dataset.invoiceId);
        });
    });
}


/* =========================================
   INVOICE SUMMARY
========================================= */

async function loadInvoiceSummary() {
    try {
        const response = await fetch(
            `${API_ENDPOINTS.invoices}?page=1&limit=100`,
            { headers: getAuthHeaders() }
        );

        const data = await response.json();

        if (!response.ok || !data.success) {
            throw new Error(data.message || "Could not calculate invoice summary.");
        }

        const invoices = data.invoices || [];

        const totalInvoices = Number(data.pagination?.total ?? invoices.length);

        const paidInvoices = invoices.filter(
            invoice => invoice.status === "PAID"
        ).length;

        const overdueInvoices = invoices.filter(
            invoice => invoice.status === "OVERDUE"
        ).length;

        const outstandingAmount = invoices
            .filter(invoice =>
                ["SENT", "PARTIALLY_PAID", "OVERDUE"].includes(invoice.status)
            )
            .reduce((total, invoice) => {
                return total + Number(invoice.total_amount || 0);
            }, 0);

        updateElement("total-invoices", totalInvoices);
        updateElement("paid-invoices", paidInvoices);
        updateElement("outstanding-invoices", formatCurrency(outstandingAmount));
        updateElement("overdue-invoices", overdueInvoices);

    } catch (error) {
        console.error("Invoice summary error:", error);
    }
}


/* =========================================
   PAGINATION
========================================= */

function updatePagination(pagination) {
    const total = Number(pagination.total || 0);
    const totalPages = Number(pagination.totalPages || 0);

    updateElement(
        "invoice-results-count",
        `Showing ${total} invoice${total === 1 ? "" : "s"}`
    );

    updateElement(
        "current-page",
        `Page ${currentPage}${totalPages ? ` of ${totalPages}` : ""}`
    );

    document.getElementById("previous-page").disabled = currentPage <= 1;

    document.getElementById("next-page").disabled =
        !totalPages || currentPage >= totalPages;
}


/* =========================================
   VIEW INVOICE
========================================= */

async function viewInvoice(invoiceId) {
    try {
        const response = await fetch(
            `${API_ENDPOINTS.invoices}/${invoiceId}`,
            {
                method: "GET",
                headers: {
                    ...getAuthHeaders()
                }
            }
        );

        const result = await response.json();

        if (!response.ok || !result.success) {
            throw new Error(result.message || "Could not load invoice details.");
        }

        const invoice = result.invoice;

        let modal = document.getElementById("invoice-details-modal");

        if (!modal) {
            modal = document.createElement("div");
            modal.id = "invoice-details-modal";
            modal.className = "invoice-modal-overlay";

            modal.innerHTML = `
                <div class="invoice-modal">
                    <div class="invoice-modal-header">
                        <div>
                            <h2>Invoice Details</h2>
                            <p id="details-invoice-number"></p>
                        </div>
                        <button type="button"
                                class="invoice-modal-close"
                                id="close-details-modal">&times;</button>
                    </div>

                    <div id="invoice-details-content"></div>
                </div>
            `;

            document.body.appendChild(modal);

            modal.querySelector("#close-details-modal")
                .addEventListener("click", () => {
                    modal.classList.remove("active");
                });

            modal.addEventListener("click", event => {
                if (event.target === modal) {
                    modal.classList.remove("active");
                }
            });
        }

        const items = invoice.items || [];

        const itemsHTML = items.map(item => `
            <tr>
                <td>${escapeHTML(item.description || "")}</td>
                <td>${Number(item.quantity || 0)}</td>
                <td>${formatCurrency(item.unit_price)}</td>
                <td>${Number(item.tax_rate || 0)}%</td>
                <td>${formatCurrency(item.line_total)}</td>
            </tr>
        `).join("");

        const status = String(invoice.status || "DRAFT")
            .toLowerCase()
            .replaceAll("_", " ");

        document.getElementById("details-invoice-number").textContent =
            invoice.invoice_number || `Invoice #${invoice.id}`;

        document.getElementById("invoice-details-content").innerHTML = `
            <div class="invoice-details-section">
                <div>
                    <small>STATUS</small>
                    <h3>${escapeHTML(status.toUpperCase())}</h3>
                </div>
                <div>
                    <small>ISSUE DATE</small>
                    <p>${formatDate(invoice.issue_date)}</p>
                </div>
                <div>
                    <small>DUE DATE</small>
                    <p>${invoice.due_date ? formatDate(invoice.due_date) : "Not set"}</p>
                </div>
            </div>

            <div class="invoice-details-customer">
                <h3>Bill To</h3>
                <strong>${escapeHTML(invoice.customer_name || "Customer")}</strong>
                <p>${escapeHTML(invoice.customer_email || "")}</p>
                <p>${escapeHTML(invoice.customer_phone || "")}</p>
                <p>${escapeHTML(invoice.customer_address || "")}</p>
                <p>${escapeHTML(invoice.customer_city || "")}</p>
            </div>

            <div class="table-responsive">
                <table class="invoice-table">
                    <thead>
                        <tr>
                            <th>DESCRIPTION</th>
                            <th>QTY</th>
                            <th>UNIT PRICE</th>
                            <th>TAX</th>
                            <th>TOTAL</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${itemsHTML || `
                            <tr><td colspan="5">No invoice items found.</td></tr>
                        `}
                    </tbody>
                </table>
            </div>

            <div class="invoice-calculation">
                <div class="invoice-total-row">
                    <span>Subtotal</span>
                    <strong>${formatCurrency(invoice.subtotal)}</strong>
                </div>
                <div class="invoice-total-row">
                    <span>Tax</span>
                    <strong>${formatCurrency(invoice.tax_amount)}</strong>
                </div>
                <div class="invoice-total-row">
                    <span>Discount</span>
                    <strong>${formatCurrency(invoice.discount_amount)}</strong>
                </div>
                <div class="invoice-total-row grand-total">
                    <span>Total</span>
                    <strong>${formatCurrency(invoice.total_amount)}</strong>
                </div>
            </div>

            ${invoice.notes ? `
                <div class="invoice-details-notes">
                    <strong>Notes</strong>
                    <p>${escapeHTML(invoice.notes)}</p>
                </div>
            ` : ""}
        `;

        modal.classList.add("active");

    } catch (error) {
        console.error("View invoice error:", error);
        showInvoiceMessage(error.message || "Unable to open invoice.", "error");
    }
}


/* =========================================
   FORMATTING
========================================= */

function formatCurrency(amount) {
    return new Intl.NumberFormat("en-ZA", {
        style: "currency",
        currency: "ZAR"
    }).format(Number(amount || 0));
}

function formatDate(dateValue) {
    if (!dateValue) return "—";

    const date = new Date(dateValue);

    if (Number.isNaN(date.getTime())) return "—";

    return date.toLocaleDateString("en-ZA", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    });
}

function getLocalDateString() {
    const date = new Date();
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

function setCurrentDate() {
    updateElement(
        "current-date",
        new Date().toLocaleDateString("en-ZA", {
            weekday: "short",
            day: "2-digit",
            month: "short",
            year: "numeric"
        })
    );
}


/* =========================================
   HTML SAFETY
========================================= */

function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, character => {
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


/* =========================================
   PAGE UTILITIES
========================================= */

function updateElement(id, value) {
    const element = document.getElementById(id);

    if (element) {
        element.textContent = value;
    }
}

function showInvoiceMessage(message, type = "info") {
    let notification = document.getElementById("invoice-notification");

    if (!notification) {
        notification = document.createElement("div");
        notification.id = "invoice-notification";
        document.body.appendChild(notification);
    }

    notification.textContent = message;
    notification.className = `invoice-notification ${type}`;
    notification.style.display = "block";

    clearTimeout(notification.hideTimeout);

    notification.hideTimeout = setTimeout(() => {
        notification.style.display = "none";
    }, 4000);
}


/* =========================================
   LOGOUT
========================================= */

function logout() {
    removeToken();
    window.location.href = "login.html";
}
