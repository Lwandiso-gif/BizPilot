
document.addEventListener("DOMContentLoaded", () => {
    const authForm = document.querySelector("[data-auth-form]");

    if (!authForm) return;

    const formType = authForm.dataset.authForm;
    const messageBox = document.getElementById("form-message");
    const submitButton = authForm.querySelector("button[type='submit']");

    function showMessage(message, type) {
        messageBox.textContent = message;
        messageBox.className = `message ${type}`;
    }

    authForm.addEventListener("submit", async (event) => {
        event.preventDefault();

        messageBox.className = "message";
        messageBox.textContent = "";

        const formData = new FormData(authForm);
        const data = Object.fromEntries(formData.entries());

        submitButton.disabled = true;
        submitButton.textContent = "Please wait...";

        try {
            const endpoint = formType === "login"
                ? API_ENDPOINTS.login
                : API_ENDPOINTS.register;

            const response = await fetch(endpoint, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(data)
            });

            const result = await response.json();

            if (!response.ok || !result.success) {
                throw new Error(result.message || "Something went wrong.");
            }

            saveToken(result.token);

            showMessage(result.message, "success");

            setTimeout(() => {
                window.location.href = "dashboard.html";
            }, 700);

        } catch (error) {
            showMessage(
                error.message || "Unable to connect to BizPilot. Please try again.",
                "error"
            );

            submitButton.disabled = false;
            submitButton.textContent = formType === "login"
                ? "Sign in to BizPilot"
                : "Create your account";
        }
    });
});
