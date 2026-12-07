
/* =========================================
   1. FIREBASE IMPORTS
========================================= */

import { auth, db } from "./firebase.js";

import {
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    signOut,
    onAuthStateChanged,
    updateProfile,
    sendPasswordResetEmail,
    setPersistence,
    browserLocalPersistence,
    browserSessionPersistence
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";

import {
    doc,
    getDoc,
    setDoc,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";


/* =========================================
   2. APPLICATION STATE
========================================= */

let currentUser = null;
let authProcessing = false;


/* =========================================
   3. DOM REFERENCES
========================================= */

const registerForm =
    document.getElementById("registerForm");

const loginForm =
    document.getElementById("loginForm");

const authControls =
    document.getElementById("authControls");

const accountBanner =
    document.getElementById("accountBanner");

const forgotPasswordButton =
    document.getElementById("forgotPasswordButton");


/* =========================================
   4. AUTHENTICATION ERROR MESSAGES
========================================= */

function getAuthErrorMessage(error) {

    switch (error.code) {

        case "auth/email-already-in-use":

            return "An account already exists with this email address.";

        case "auth/invalid-email":

            return "Please enter a valid email address.";

        case "auth/weak-password":

            return "Your password does not meet the minimum security requirements.";

        case "auth/password-does-not-meet-requirements":

            return "Your password does not meet the required password policy.";

        case "auth/user-not-found":
        case "auth/wrong-password":
        case "auth/invalid-credential":
        case "auth/invalid-login-credentials":

            return "Incorrect email address or password.";

        case "auth/user-disabled":

            return "This account has been disabled.";

        case "auth/too-many-requests":

            return "Too many attempts. Please try again later.";

        case "auth/network-request-failed":

            return "Network error. Please check your internet connection.";

        case "auth/operation-not-allowed":

            return "Email and password authentication is not enabled.";

        case "auth/unauthorized-domain":

            return "This website is not authorized to use Firebase Authentication.";

        case "permission-denied":

            return "Unable to access your account data. Please check the database permissions.";

        default:

            return "Something went wrong. Please try again.";

    }

}


/* =========================================
   5. AUTHENTICATION STATUS MESSAGES
========================================= */

function clearMessages(page) {

    const errorElement =
        document.getElementById(`${page}Error`);

    const successElement =
        document.getElementById(`${page}Success`);

    if (errorElement) {

        errorElement.textContent = "";
        errorElement.hidden = true;

    }

    if (successElement) {

        successElement.textContent = "";
        successElement.hidden = true;

    }

}


function showError(page, message) {

    clearMessages(page);

    const errorElement =
        document.getElementById(`${page}Error`);

    if (errorElement) {

        errorElement.textContent = message;
        errorElement.hidden = false;

    }

}


function showSuccess(page, message) {

    clearMessages(page);

    const successElement =
        document.getElementById(`${page}Success`);

    if (successElement) {

        successElement.textContent = message;
        successElement.hidden = false;

    }

}


/* =========================================
   6. LOADING STATE
========================================= */

function setLoading(page, isLoading, loadingText = "") {

    const button =
        document.getElementById(`${page}Button`);

    const buttonText =
        document.getElementById(`${page}ButtonText`);

    const spinner =
        document.getElementById(`${page}Spinner`);

    const form =
        document.getElementById(`${page}Form`);

    const defaultText = page === "register"

        ? "Create Account"

        : "Sign In";

    if (button) {

        button.disabled = isLoading;

    }

    if (buttonText) {

        buttonText.textContent = isLoading

            ? loadingText

            : defaultText;

    }

    if (spinner) {

        spinner.hidden = !isLoading;

    }

    if (form) {

        form.setAttribute(
            "aria-busy",
            String(isLoading)
        );

        form.querySelectorAll("input").forEach(input => {

            input.disabled = isLoading;

        });

        form.querySelectorAll(".password-toggle")
            .forEach(button => {

                button.disabled = isLoading;

            });

    }

    if (page === "login" && forgotPasswordButton) {

        forgotPasswordButton.disabled = isLoading;

    }

}


/* =========================================
   7. PASSWORD VISIBILITY
========================================= */

function initializePasswordToggle(buttonId, inputId) {

    const button =
        document.getElementById(buttonId);

    const input =
        document.getElementById(inputId);

    if (!button || !input) {

        return;

    }

    button.addEventListener("click", () => {

        const isPasswordHidden =
            input.type === "password";

        input.type = isPasswordHidden

            ? "text"

            : "password";

        button.textContent = isPasswordHidden

            ? "Hide"

            : "Show";

        button.setAttribute(
            "aria-pressed",
            String(isPasswordHidden)
        );

        button.setAttribute(

            "aria-label",

            isPasswordHidden
                ? "Hide password"
                : "Show password"

        );

    });

}


/* =========================================
   8. CREATE FIRESTORE USER PROFILE
========================================= */

async function createUserProfile(user, fullName) {

    const userReference = doc(

        db,

        "users",

        user.uid

    );

    const userSnapshot = await getDoc(userReference);

    // Do not overwrite an existing user profile.

    if (userSnapshot.exists()) {

        return;

    }

    await setDoc(userReference, {

        displayName:
            fullName || user.displayName || "",

        email:
            user.email || "",

        createdAt:
            serverTimestamp()

    });

}


/* =========================================
   9. REGISTRATION VALIDATION
========================================= */

function validateRegistration(
    fullName,
    email,
    password,
    confirmPassword
) {

    if (!fullName) {

        return "Please enter your full name.";

    }

    if (!email) {

        return "Please enter your email address.";

    }

    if (password.length < 6) {

        return "Your password must contain at least 6 characters.";

    }

    if (password !== confirmPassword) {

        return "Passwords do not match.";

    }

    return null;

}


/* =========================================
   10. REGISTER USER
========================================= */

async function handleRegistration(event) {

    event.preventDefault();

    if (authProcessing) {

        return;

    }

    clearMessages("register");

    const fullName =
        document.getElementById("registerName")
            .value.trim();

    const email =
        document.getElementById("registerEmail")
            .value.trim();

    const password =
        document.getElementById("registerPassword")
            .value;

    const confirmPassword =
        document.getElementById("registerConfirmPassword")
            .value;


    // Validate registration information.

    const validationError = validateRegistration(

        fullName,

        email,

        password,

        confirmPassword

    );

    if (validationError) {

        showError("register", validationError);

        return;

    }

    authProcessing = true;

    setLoading(
        "register",
        true,
        "Creating Account..."
    );

    let accountCreated = false;

    try {

        // Persist authentication across browser sessions.

        await setPersistence(

            auth,

            browserLocalPersistence

        );


        // Create the Firebase Authentication account.

        const userCredential =
            await createUserWithEmailAndPassword(

                auth,

                email,

                password

            );

        const user = userCredential.user;

        accountCreated = true;


        // Update the Firebase Authentication profile.

        await updateProfile(user, {

            displayName: fullName

        });


        // Create the Firestore user document.

        await createUserProfile(user, fullName);

        console.log("CineScope account created.");


        // Display success and redirect.

        showSuccess(

            "register",

            "Account created successfully. Redirecting..."

        );

        window.location.replace("index.html");

    } catch (error) {

        console.error(
            "Registration failed:",
            error.code
        );

        if (accountCreated) {

            // Authentication succeeded, but profile setup failed.

            showError(

                "register",

                "Your account was created, but your profile could not be saved. Please sign in to complete your account setup."

            );

            try {

                await signOut(auth);

            } catch (signOutError) {

                console.error(
                    "Sign-out failed:",
                    signOutError.code
                );

                window.location.replace("index.html");

                return;

            }

            registerForm.reset();

            const button =
                document.getElementById("registerButton");

            setLoading("register", false);

            button.disabled = true;

            return;

        }

        showError(

            "register",

            getAuthErrorMessage(error)

        );

        setLoading("register", false);

    } finally {

        authProcessing = false;

    }

}


/* =========================================
   11. LOGIN USER
========================================= */

async function handleLogin(event) {

    event.preventDefault();

    if (authProcessing) {

        return;

    }

    clearMessages("login");

    const email =
        document.getElementById("loginEmail")
            .value.trim();

    const password =
        document.getElementById("loginPassword")
            .value;

    const rememberMe =
        document.getElementById("rememberMe")
            .checked;

    if (!email || !password) {

        showError(

            "login",

            "Please enter your email address and password."

        );

        return;

    }

    authProcessing = true;

    setLoading(
        "login",
        true,
        "Signing In..."
    );

    let signedIn = false;

    try {

        // Configure session persistence.

        await setPersistence(

            auth,

            rememberMe

                ? browserLocalPersistence

                : browserSessionPersistence

        );


        // Authenticate the user.

        const userCredential =
            await signInWithEmailAndPassword(

                auth,

                email,

                password

            );

        const user = userCredential.user;

        signedIn = true;


        // Ensure the user's Firestore profile exists.

        await createUserProfile(

            user,

            user.displayName

        );

        console.log("CineScope user signed in.");

        showSuccess(

            "login",

            "Signed in successfully. Redirecting..."

        );

        window.location.replace("index.html");

    } catch (error) {

        console.error(
            "Login failed:",
            error.code
        );

        if (signedIn) {

            // Prevent a partially completed login.

            try {

                await signOut(auth);

            } catch (signOutError) {

                console.error(
                    "Sign-out failed:",
                    signOutError.code
                );

                window.location.replace("index.html");

                return;

            }

            showError(

                "login",

                "Your credentials were accepted, but your account data could not be loaded. Please try again."

            );

        } else {

            showError(

                "login",

                getAuthErrorMessage(error)

            );

        }

        setLoading("login", false);

    } finally {

        authProcessing = false;

    }

}


/* =========================================
   12. PASSWORD RECOVERY
========================================= */

async function handlePasswordReset() {

    if (authProcessing) {

        return;

    }

    clearMessages("login");

    const emailInput =
        document.getElementById("loginEmail");

    const email = emailInput.value.trim();

    if (!email || !emailInput.checkValidity()) {

        showError(

            "login",

            "Enter a valid email address before requesting a password reset."

        );

        emailInput.focus();

        return;

    }

    authProcessing = true;

    forgotPasswordButton.disabled = true;

    const loginButton =
        document.getElementById("loginButton");

    loginButton.disabled = true;

    forgotPasswordButton.textContent = "Sending...";

    const successMessage =

        "If an account exists with this email address, a password reset link will be sent to your inbox.";

    try {

        await sendPasswordResetEmail(auth, email);

        showSuccess("login", successMessage);

    } catch (error) {

        console.error(
            "Password reset failed:",
            error.code
        );

        if (error.code === "auth/user-not-found") {

            // Avoid exposing whether an account exists.

            showSuccess("login", successMessage);

        } else {

            showError(

                "login",

                getAuthErrorMessage(error)

            );

        }

    } finally {

        authProcessing = false;

        forgotPasswordButton.disabled = false;

        loginButton.disabled = false;

        forgotPasswordButton.textContent =
            "Forgot password?";

    }

}


/* =========================================
   13. LOGOUT USER
========================================= */

export async function logoutUser() {

    await signOut(auth);

    console.log("CineScope user signed out.");

    window.location.replace("index.html");

}


/* =========================================
   14. CREATE NAVIGATION LINK
========================================= */

function createNavigationLink(text, href, className) {

    const link = document.createElement("a");

    link.textContent = text;

    link.href = href;

    link.className = className;

    return link;

}


/* =========================================
   15. SIGNED-OUT NAVIGATION
========================================= */

function renderSignedOutNavigation() {

    if (!authControls) {

        return;

    }

    authControls.replaceChildren();

    const loginLink = createNavigationLink(

        "Sign In",

        "login.html",

        "btn btn-outline"

    );

    const registerLink = createNavigationLink(

        "Sign Up",

        "register.html",

        "btn btn-primary"

    );

    authControls.append(

        loginLink,

        registerLink

    );

}


/* =========================================
   16. SIGNED-IN NAVIGATION
========================================= */

function renderSignedInNavigation(user) {

    if (!authControls) {

        return;

    }

    authControls.replaceChildren();

    const username = document.createElement("span");

    username.className = "auth-user-name";

    const displayName =

        user.displayName?.trim()

        || user.email?.split("@")[0]

        || "User";

    const firstName = displayName.split(/\s+/)[0];

    username.textContent = `Hi, ${firstName}`;

    username.title = displayName;


    // Create logout button.

    const logoutButton =
        document.createElement("button");

    logoutButton.type = "button";

    logoutButton.className = "btn btn-outline";

    logoutButton.id = "logoutButton";

    logoutButton.textContent = "Sign Out";

    logoutButton.addEventListener("click", async () => {

        logoutButton.disabled = true;

        logoutButton.textContent = "Signing Out...";

        try {

            await logoutUser();

        } catch (error) {

            console.error(
                "Logout failed:",
                error.code
            );

            window.alert(
                "Unable to sign out. Please try again."
            );

            logoutButton.disabled = false;

            logoutButton.textContent = "Sign Out";

        }

    });

    authControls.append(

        username,

        logoutButton

    );

}


/* =========================================
   17. UPDATE AUTHENTICATION INTERFACE
========================================= */

function updateAuthenticationInterface(user) {

    if (user) {

        renderSignedInNavigation(user);

        if (accountBanner) {

            accountBanner.hidden = true;

        }

    } else {

        renderSignedOutNavigation();

        if (accountBanner) {

            accountBanner.hidden = false;

        }

    }

}


/* =========================================
   18. GET CURRENT USER
========================================= */

export function getCurrentUser() {

    return currentUser;

}


/* =========================================
   19. AUTHENTICATION STATE OBSERVER
========================================= */

function initializeAuthObserver() {

    onAuthStateChanged(auth, user => {

        currentUser = user;

        updateAuthenticationInterface(user);


        // Do not interrupt registration or login
        // while Firestore profile setup is running.

        if (authProcessing) {

            return;

        }


        // Redirect authenticated users away
        // from login and registration pages.

        if (user && (loginForm || registerForm)) {

            window.location.replace("index.html");

            return;

        }


        // Enable authentication controls after
        // the initial authentication state is known.

        if (!user) {

            if (registerForm) {

                document.getElementById(
                    "registerButton"
                ).disabled = false;

            }

            if (loginForm) {

                document.getElementById(
                    "loginButton"
                ).disabled = false;

                forgotPasswordButton.disabled = false;

            }

        }

        console.log(

            user

                ? "CineScope authentication: Signed in."

                : "CineScope authentication: Signed out."

        );

    }, error => {

        console.error(
            "Authentication observer failed:",
            error.code
        );

        if (registerForm) {

            showError(
                "register",
                getAuthErrorMessage(error)
            );

        }

        if (loginForm) {

            showError(
                "login",
                getAuthErrorMessage(error)
            );

        }

    });

}


/* =========================================
   20. INITIALIZE REGISTRATION PAGE
========================================= */

function initializeRegistrationPage() {

    if (!registerForm) {

        return;

    }

    registerForm.addEventListener(

        "submit",

        handleRegistration

    );

    initializePasswordToggle(

        "toggleRegisterPassword",

        "registerPassword"

    );

    initializePasswordToggle(

        "toggleConfirmPassword",

        "registerConfirmPassword"

    );

}


/* =========================================
   21. INITIALIZE LOGIN PAGE
========================================= */

function initializeLoginPage() {

    if (!loginForm) {

        return;

    }

    loginForm.addEventListener(

        "submit",

        handleLogin

    );

    initializePasswordToggle(

        "toggleLoginPassword",

        "loginPassword"

    );

    if (forgotPasswordButton) {

        forgotPasswordButton.addEventListener(

            "click",

            handlePasswordReset

        );

    }

}


/* =========================================
   22. INITIALIZE AUTHENTICATION
========================================= */

function initializeAuthentication() {

    initializeRegistrationPage();

    initializeLoginPage();

    initializeAuthObserver();

    console.log(
        "CineScope authentication initialized."
    );

}


/* =========================================
   23. START AUTHENTICATION MODULE
========================================= */

initializeAuthentication();
