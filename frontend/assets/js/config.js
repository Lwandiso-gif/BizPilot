
const API_BASE_URL = window.location.origin;

const API_ENDPOINTS = {
    register: `${API_BASE_URL}/api/auth/register`,
    login: `${API_BASE_URL}/api/auth/login`,
    me: `${API_BASE_URL}/api/auth/me`,

    customers: `${API_BASE_URL}/api/customers`,
    products: `${API_BASE_URL}/api/products`,
    invoices: `${API_BASE_URL}/api/invoices`,

    dashboardStats: `${API_BASE_URL}/api/dashboard/stats`
};

const AUTH_STORAGE_KEY = "bizpilot_token";

function saveToken(token) {
    localStorage.setItem(AUTH_STORAGE_KEY, token);
}

function getToken() {
    return localStorage.getItem(AUTH_STORAGE_KEY);
}

function removeToken() {
    localStorage.removeItem(AUTH_STORAGE_KEY);
}

function getAuthHeaders() {
    return {
        Authorization: `Bearer ${getToken()}`
    };
}
