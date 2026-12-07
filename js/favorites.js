
/* =========================================
   1. IMPORTS
========================================= */

import { auth, db } from "./firebase.js";

import { getPosterUrl } from "./tmdb.js";

import {
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";

import {
    collection,
    doc,
    getDocs,
    getDoc,
    setDoc,
    deleteDoc,
    onSnapshot,
    runTransaction,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";


/* =========================================
   2. CONSTANTS AND APPLICATION STATE
========================================= */

const FALLBACK_POSTER = "assets/no-poster.svg";

let favoriteMovies = [];

let unsubscribeFavorites = null;

let notificationTimeout = null;

let activeUserId = null;


/* =========================================
   3. DOM REFERENCES
========================================= */

const favoritesPage =
    document.getElementById("favoritesPage");

const favoritesLoading =
    document.getElementById("favoritesLoading");

const favoritesAuthRequired =
    document.getElementById("favoritesAuthRequired");

const favoritesError =
    document.getElementById("favoritesError");

const favoritesErrorMessage =
    document.getElementById("favoritesErrorMessage");

const favoritesEmpty =
    document.getElementById("favoritesEmpty");

const favoritesContent =
    document.getElementById("favoritesContent");

const favoritesGrid =
    document.getElementById("favoritesGrid");

const favoritesCount =
    document.getElementById("favoritesCount");

const favoritesCountLabel =
    document.getElementById("favoritesCountLabel");

const favoritesSort =
    document.getElementById("favoritesSort");

const retryFavoritesButton =
    document.getElementById("retryFavoritesButton");

const movieCardTemplate =
    document.getElementById("movieCardTemplate");

const appStatus =
    document.getElementById("appStatus");


/* =========================================
   4. AUTHENTICATION VALIDATION
========================================= */

async function requireAuthenticatedUser() {

    await auth.authStateReady();

    const user = auth.currentUser;

    if (!user) {

        const error = new Error(
            "You must sign in to manage favorites."
        );

        error.code = "favorites/auth-required";

        throw error;

    }

    return user;

}


/* =========================================
   5. VALIDATE MOVIE ID
========================================= */

function normalizeMovieId(movieId) {

    const id = Number(movieId);

    if (!Number.isSafeInteger(id) || id <= 0) {

        throw new Error("Invalid movie ID.");

    }

    return id;

}


/* =========================================
   6. FIRESTORE REFERENCES
========================================= */

function getFavoritesCollection(userId) {

    return collection(

        db,

        "users",

        userId,

        "favorites"

    );

}


function getFavoriteDocument(userId, movieId) {

    return doc(

        db,

        "users",

        userId,

        "favorites",

        String(normalizeMovieId(movieId))

    );

}


/* =========================================
   7. PREPARE MOVIE DATA
========================================= */

function prepareMovieData(movie) {

    const rating = Number(movie.vote_average);

    return {

        id: normalizeMovieId(movie.id),

        title:
            movie.title
            || movie.original_title
            || "Unknown Movie",

        poster_path:
            movie.poster_path || null,

        release_date:
            movie.release_date || "",

        vote_average:
            Number.isFinite(rating) ? rating : 0,

        addedAt:
            serverTimestamp()

    };

}


/* =========================================
   8. ADD MOVIE TO FAVORITES
========================================= */

export async function addFavorite(movie) {

    const user = await requireAuthenticatedUser();

    const favoriteReference =
        getFavoriteDocument(user.uid, movie.id);

    // Preserve the original date if already saved.

    await runTransaction(db, async transaction => {

        const snapshot =
            await transaction.get(favoriteReference);

        if (!snapshot.exists()) {

            transaction.set(

                favoriteReference,

                prepareMovieData(movie)

            );

        }

    });

    return true;

}


/* =========================================
   9. REMOVE MOVIE FROM FAVORITES
========================================= */

export async function removeFavorite(movieId) {

    const user = await requireAuthenticatedUser();

    const favoriteReference =
        getFavoriteDocument(user.uid, movieId);

    await deleteDoc(favoriteReference);

    return true;

}


/* =========================================
   10. CHECK FAVORITE STATUS
========================================= */

export async function isFavorite(movieId) {

    await auth.authStateReady();

    const user = auth.currentUser;

    if (!user) {

        return false;

    }

    const favoriteReference =
        getFavoriteDocument(user.uid, movieId);

    const favoriteSnapshot =
        await getDoc(favoriteReference);

    return favoriteSnapshot.exists();

}


/* =========================================
   11. TOGGLE FAVORITE STATUS
========================================= */

export async function toggleFavorite(movie) {

    const user = await requireAuthenticatedUser();

    const favoriteReference =
        getFavoriteDocument(user.uid, movie.id);

    return await runTransaction(

        db,

        async transaction => {

            const favoriteSnapshot =
                await transaction.get(favoriteReference);

            if (favoriteSnapshot.exists()) {

                transaction.delete(favoriteReference);

                return false;

            }

            transaction.set(

                favoriteReference,

                prepareMovieData(movie)

            );

            return true;

        }

    );

}


/* =========================================
   12. CONVERT FIRESTORE SNAPSHOT
========================================= */

function convertFavoritesSnapshot(snapshot) {

    return snapshot.docs.map(document => ({

        ...document.data(),

        id: Number(document.id)

    }));

}


/* =========================================
   13. RETRIEVE ALL FAVORITES
========================================= */

export async function getFavorites() {

    await auth.authStateReady();

    const user = auth.currentUser;

    if (!user) {

        return [];

    }

    const favoritesReference =
        getFavoritesCollection(user.uid);

    const favoritesSnapshot =
        await getDocs(favoritesReference);

    return convertFavoritesSnapshot(
        favoritesSnapshot
    );

}


/* =========================================
   14. REAL-TIME FAVORITES OBSERVER
========================================= */

export function subscribeToFavorites(
    userId,
    onUpdate,
    onError
) {

    const favoritesReference =
        getFavoritesCollection(userId);

    return onSnapshot(

        favoritesReference,

        snapshot => {

            onUpdate(

                convertFavoritesSnapshot(snapshot)

            );

        },

        error => {

            if (onError) {

                onError(error);

            } else {

                console.error(
                    "Favorites observer failed:",
                    error
                );

            }

        }

    );

}


/* =========================================
   15. UPDATE FAVORITE BUTTON APPEARANCE
========================================= */

export function updateFavoriteButton(
    button,
    saved
) {

    if (!button) {

        return;

    }

    button.classList.toggle(

        "is-favorite",

        saved

    );

    button.setAttribute(

        "aria-pressed",

        String(saved)

    );

    button.setAttribute(

        "aria-label",

        saved
            ? "Remove from favorites"
            : "Add to favorites"

    );

    button.title = saved

        ? "Remove from favorites"

        : "Add to favorites";


    // Individual movie page button.

    const icon =
        button.querySelector("#movieFavoriteIcon");

    const text =
        button.querySelector("#movieFavoriteText");

    if (icon && text) {

        icon.textContent = saved ? "♥" : "♡";

        text.textContent = saved

            ? "Remove from Favorites"

            : "Add to Favorites";

        return;

    }


    // Homepage featured movie button.

    if (button.id === "featuredFavoriteButton") {

        button.textContent = saved

            ? "♥ Remove from Favorites"

            : "♡ Add to Favorites";

        return;

    }


    // Standard movie card button.

    button.textContent = saved ? "♥" : "♡";

}


/* =========================================
   16. FORMAT MOVIE INFORMATION
========================================= */

function getReleaseYear(releaseDate) {

    if (!releaseDate) {

        return "Unknown Year";

    }

    return releaseDate.substring(0, 4);

}


function formatRating(rating) {

    const numericRating = Number(rating);

    if (
        !Number.isFinite(numericRating)
        || numericRating <= 0
    ) {

        return "N/A";

    }

    return numericRating.toFixed(1);

}


function getMovieDetailsUrl(movieId) {

    return `movie.html?id=${encodeURIComponent(movieId)}`;

}


function getAddedTimestamp(movie) {

    if (
        movie.addedAt
        && typeof movie.addedAt.toMillis === "function"
    ) {

        return movie.addedAt.toMillis();

    }

    return 0;

}


/* =========================================
   17. APPLICATION NOTIFICATIONS
========================================= */

function showNotification(
    message,
    type = "success"
) {

    if (!appStatus) {

        return;

    }

    clearTimeout(notificationTimeout);

    appStatus.textContent = message;

    appStatus.className = `app-status ${type}`;

    notificationTimeout = setTimeout(() => {

        appStatus.textContent = "";

        appStatus.className = "app-status";

    }, 3500);

}


/* =========================================
   18. FAVORITES ERROR MESSAGES
========================================= */

function getFavoritesErrorMessage(error) {

    switch (error.code) {

        case "favorites/auth-required":

            return "Sign in to manage your favorite movies.";

        case "permission-denied":

            return "You do not have permission to access these favorites.";

        case "unavailable":

            return "Unable to connect to the database. Please try again.";

        case "unauthenticated":

            return "Your session has expired. Please sign in again.";

        default:

            return "Something went wrong. Please try again.";

    }

}


/* =========================================
   19. FAVORITES PAGE STATES
========================================= */

function showPageState(state) {

    const states = {

        loading: favoritesLoading,

        authRequired: favoritesAuthRequired,

        error: favoritesError,

        empty: favoritesEmpty,

        content: favoritesContent

    };

    Object.values(states).forEach(element => {

        if (element) {

            element.hidden = true;

        }

    });

    if (states[state]) {

        states[state].hidden = false;

    }

}


/* =========================================
   20. DISPLAY FAVORITES ERROR
========================================= */

function showFavoritesError(error) {

    console.error(

        "Unable to load favorites:",

        error

    );

    favoritesErrorMessage.textContent =
        getFavoritesErrorMessage(error);

    showPageState("error");

}


/* =========================================
   21. SORT FAVORITE MOVIES
========================================= */

function sortFavoriteMovies(movies) {

    const sortedMovies = [...movies];

    const sortOption =
        favoritesSort?.value || "recent";

    switch (sortOption) {

        case "oldest":

            sortedMovies.sort((a, b) =>

                getAddedTimestamp(a)
                - getAddedTimestamp(b)

            );

            break;


        case "title-asc":

            sortedMovies.sort((a, b) =>

                a.title.localeCompare(b.title)

            );

            break;


        case "title-desc":

            sortedMovies.sort((a, b) =>

                b.title.localeCompare(a.title)

            );

            break;


        case "rating":

            sortedMovies.sort((a, b) =>

                Number(b.vote_average || 0)
                - Number(a.vote_average || 0)

            );

            break;


        case "release-date":

            sortedMovies.sort((a, b) =>

                (b.release_date || "").localeCompare(
                    a.release_date || ""
                )

            );

            break;


        case "recent":
        default:

            sortedMovies.sort((a, b) =>

                getAddedTimestamp(b)
                - getAddedTimestamp(a)

            );

            break;

    }

    return sortedMovies;

}


/* =========================================
   22. UPDATE FAVORITES COUNT
========================================= */

function updateFavoritesCount() {

    const count = favoriteMovies.length;

    favoritesCount.textContent = count;

    favoritesCountLabel.textContent = count === 1

        ? "saved movie"

        : "saved movies";

}


/* =========================================
   23. HANDLE MOVIE REMOVAL
========================================= */

async function handleFavoriteRemoval(
    movie,
    card,
    button
) {

    if (button.disabled) {

        return;

    }

    const removalUserId = auth.currentUser?.uid;

    button.disabled = true;

    card.classList.add("is-removing");

    try {

        await removeFavorite(movie.id);

        if (auth.currentUser?.uid === removalUserId) {

            showNotification(

                `${movie.title} removed from favorites.`,

                "success"

            );

        }

        // The Firestore observer automatically
        // updates the collection and movie count.

    } catch (error) {

        console.error(

            "Unable to remove favorite:",

            error

        );

        if (auth.currentUser?.uid === removalUserId) {

            showNotification(

                getFavoritesErrorMessage(error),

                "error"

            );

        }

    } finally {

        button.disabled = false;

        card.classList.remove("is-removing");

    }

}


/* =========================================
   24. CREATE FAVORITE MOVIE CARD
========================================= */

function createFavoriteMovieCard(movie) {

    const fragment =
        movieCardTemplate.content.cloneNode(true);

    const card =
        fragment.querySelector(".movie-card");

    const movieLink =
        fragment.querySelector(".movie-link");

    const moviePoster =
        fragment.querySelector(".movie-poster");

    const movieRating =
        fragment.querySelector(".movie-rating");

    const movieTitle =
        fragment.querySelector(".movie-title-link");

    const movieYear =
        fragment.querySelector(".movie-year");

    const favoriteButton =
        fragment.querySelector(".favorite-button");

    const detailsUrl =
        getMovieDetailsUrl(movie.id);


    // Movie identification.

    card.dataset.movieId = movie.id;

    favoriteButton.dataset.movieId = movie.id;


    // Movie links.

    movieLink.href = detailsUrl;

    movieTitle.href = detailsUrl;


    // Movie poster.

    moviePoster.src =

        getPosterUrl(movie.poster_path)

        || FALLBACK_POSTER;

    moviePoster.alt = `${movie.title} poster`;

    moviePoster.addEventListener(

        "error",

        () => {

            moviePoster.src = FALLBACK_POSTER;

        },

        { once: true }

    );


    // Movie information.

    movieTitle.textContent = movie.title;

    movieYear.textContent =
        getReleaseYear(movie.release_date);

    movieRating.textContent =
        formatRating(movie.vote_average);


    // Favorite button.

    updateFavoriteButton(

        favoriteButton,

        true

    );

    favoriteButton.addEventListener(

        "click",

        () => {

            handleFavoriteRemoval(

                movie,

                card,

                favoriteButton

            );

        }

    );

    return fragment;

}


/* =========================================
   25. RENDER FAVORITES COLLECTION
========================================= */

function renderFavorites() {

    favoritesGrid.replaceChildren();

    updateFavoritesCount();

    if (favoriteMovies.length === 0) {

        showPageState("empty");

        return;

    }

    const sortedMovies =
        sortFavoriteMovies(favoriteMovies);

    const fragment =
        document.createDocumentFragment();

    sortedMovies.forEach(movie => {

        fragment.appendChild(

            createFavoriteMovieCard(movie)

        );

    });

    favoritesGrid.appendChild(fragment);

    showPageState("content");

}


/* =========================================
   26. STOP EXISTING FAVORITES OBSERVER
========================================= */

function stopFavoritesObserver() {

    if (unsubscribeFavorites) {

        unsubscribeFavorites();

        unsubscribeFavorites = null;

    }

}


/* =========================================
   27. LOAD USER FAVORITES
========================================= */

function loadUserFavorites(user) {

    stopFavoritesObserver();

    activeUserId = user.uid;

    favoriteMovies = [];

    favoritesGrid.replaceChildren();

    updateFavoritesCount();

    showPageState("loading");

    unsubscribeFavorites = subscribeToFavorites(

        user.uid,

        movies => {

            // Ignore updates from a previous session.

            if (activeUserId !== user.uid) {

                return;

            }

            favoriteMovies = movies;

            renderFavorites();

            console.log(

                `Loaded ${movies.length} favorite movies.`

            );

        },

        error => {

            if (activeUserId !== user.uid) {

                return;

            }

            showFavoritesError(error);

        }

    );

}


/* =========================================
   28. OBSERVE AUTHENTICATION STATE
========================================= */

function initializeFavoritesAuthObserver() {

    onAuthStateChanged(auth, user => {

        stopFavoritesObserver();

        activeUserId = null;

        favoriteMovies = [];

        favoritesGrid.replaceChildren();

        updateFavoritesCount();

        if (!user) {

            showPageState("authRequired");

            return;

        }

        loadUserFavorites(user);

    }, error => {

        showFavoritesError(error);

    });

}


/* =========================================
   29. INITIALIZE SORTING CONTROLS
========================================= */

function initializeSortingControls() {

    favoritesSort.addEventListener(

        "change",

        () => {

            if (favoriteMovies.length > 0) {

                renderFavorites();

            }

        }

    );

}


/* =========================================
   30. INITIALIZE RETRY BUTTON
========================================= */

function initializeRetryButton() {

    retryFavoritesButton.addEventListener(

        "click",

        () => {

            const user = auth.currentUser;

            if (!user) {

                showPageState("authRequired");

                return;

            }

            loadUserFavorites(user);

        }

    );

}


/* =========================================
   31. MOBILE NAVIGATION
========================================= */

function initializeMobileNavigation() {

    const mobileMenuButton =
        document.getElementById("mobileMenuButton");

    const navLinks =
        document.getElementById("navLinks");

    if (!mobileMenuButton || !navLinks) {

        return;

    }

    mobileMenuButton.addEventListener(

        "click",

        () => {

            const isOpen =
                navLinks.classList.toggle("open");

            mobileMenuButton.setAttribute(

                "aria-expanded",

                String(isOpen)

            );

        }

    );

    navLinks.querySelectorAll("a").forEach(link => {

        link.addEventListener("click", () => {

            navLinks.classList.remove("open");

            mobileMenuButton.setAttribute(

                "aria-expanded",

                "false"

            );

        });

    });

}


/* =========================================
   32. INITIALIZE FAVORITES PAGE
========================================= */

function initializeFavoritesPage() {

    // This module can also be imported by
    // home.js and movie.js without initializing
    // the Favorites page interface.

    if (!favoritesPage) {

        return;

    }

    initializeMobileNavigation();

    initializeSortingControls();

    initializeRetryButton();

    initializeFavoritesAuthObserver();

    console.log(

        "CineScope favorites page initialized."

    );

}


/* =========================================
   33. START FAVORITES MODULE
========================================= */

initializeFavoritesPage();
