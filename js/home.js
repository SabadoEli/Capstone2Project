

/* =========================================
   1. TMDB IMPORTS
========================================= */

import {
    getTrendingMovies,
    getPopularMovies,
    getNowPlayingMovies,
    getTopRatedMovies,
    getUpcomingMovies,
    getPosterUrl,
    getBackdropUrl
} from "./tmdb.js";

import { auth } from "./firebase.js";

import {
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";

import {
    toggleFavorite,
    subscribeToFavorites,
    updateFavoriteButton
} from "./favorites.js";

let favoriteMovieIds = new Set();

let unsubscribeFavorites = null;

let favoritesReady = false;

const pendingFavoriteIds = new Set();

/* =========================================
   2. CONFIGURATION
========================================= */

const MOVIES_PER_SECTION = 6;


/* =========================================
   3. DOM REFERENCES
========================================= */

const movieCardTemplate =
    document.getElementById("movieCardTemplate");

const featuredMovie =
    document.getElementById("featuredMovie");

const featuredTitle =
    document.getElementById("featuredTitle");

const featuredMeta =
    document.getElementById("featuredMeta");

const featuredDescription =
    document.getElementById("featuredDescription");

const featuredDetailsButton =
    document.getElementById("featuredDetailsButton");

const featuredFavoriteButton =
    document.getElementById("featuredFavoriteButton");

const appStatus =
    document.getElementById("appStatus");

const mobileMenuButton =
    document.getElementById("mobileMenuButton");

const navLinks =
    document.getElementById("navLinks");


/* =========================================
   4. MOVIE COLLECTION CONFIGURATION
========================================= */

const movieCollections = [
    {
        containerId: "trendingMovies",
        fetchMovies: getTrendingMovies
    },
    {
        containerId: "popularMovies",
        fetchMovies: getPopularMovies
    },
    {
        containerId: "nowPlayingMovies",
        fetchMovies: getNowPlayingMovies
    },
    {
        containerId: "topRatedMovies",
        fetchMovies: getTopRatedMovies
    },
    {
        containerId: "upcomingMovies",
        fetchMovies: getUpcomingMovies
    }
];


/* =========================================
   5. HELPER FUNCTIONS
========================================= */

function getReleaseYear(releaseDate) {

    if (!releaseDate) {
        return "Unknown";
    }

    return releaseDate.substring(0, 4);

}


function formatRating(rating) {

    if (!Number.isFinite(rating) || rating <= 0) {
        return "N/A";
    }

    return rating.toFixed(1);

}


function getMovieDetailsUrl(movieId) {

    return `movie.html?id=${encodeURIComponent(movieId)}`;

}


/* =========================================
   6. APPLICATION NOTIFICATIONS
========================================= */

let notificationTimeout;

function showNotification(message, type = "") {

    clearTimeout(notificationTimeout);

    appStatus.textContent = message;

    appStatus.className = "app-status";

    if (type) {
        appStatus.classList.add(type);
    }

    notificationTimeout = setTimeout(() => {

        appStatus.textContent = "";

        appStatus.className = "app-status";

    }, 3500);

}


/* =========================================
   7. FAVORITE BUTTON PLACEHOLDER
========================================= */


async function handleFavorite(movie) {

    await auth.authStateReady();

    const user = auth.currentUser;

    if (!user) {

        showNotification(
            "Sign in to save movies to your favorites.",
            "error"
        );

        return;

    }

    const movieId = Number(movie.id);

    if (pendingFavoriteIds.has(movieId)) {

        return;

    }

    if (!favoritesReady) {

        showNotification(
            "Your favorites are still loading. Please try again.",
            "error"
        );

        return;

    }

    pendingFavoriteIds.add(movieId);

    synchronizeFavoriteButtons();

    try {

        const saved = await toggleFavorite(movie);

        // Ignore results from a previous user session.

        if (auth.currentUser?.uid !== user.uid) {

            return;

        }

        if (saved) {

            favoriteMovieIds.add(movieId);

            showNotification(

                `${movie.title} added to favorites.`,

                "success"

            );

        } else {

            favoriteMovieIds.delete(movieId);

            showNotification(

                `${movie.title} removed from favorites.`,

                "success"

            );

        }

    } catch (error) {

        console.error(
            "Unable to update favorite:",
            error
        );

        if (auth.currentUser?.uid === user.uid) {

            showNotification(

                "Unable to update favorites. Please try again.",

                "error"

            );

        }

    } finally {

        pendingFavoriteIds.delete(movieId);

        synchronizeFavoriteButtons();

    }

}


/* =========================================
   SYNCHRONIZE FAVORITE BUTTONS
========================================= */

function synchronizeFavoriteButtons() {

    const favoriteButtons = document.querySelectorAll(

        ".favorite-button[data-movie-id], " +
        "#featuredFavoriteButton[data-movie-id]"

    );

    favoriteButtons.forEach(button => {

        const movieId = Number(button.dataset.movieId);

        const saved = favoriteMovieIds.has(movieId);

        updateFavoriteButton(button, saved);

        button.disabled =

            pendingFavoriteIds.has(movieId)
            || Boolean(auth.currentUser && !favoritesReady);

    });

}


/* =========================================
   INITIALIZE FAVORITES OBSERVER
========================================= */

function initializeFavoritesObserver() {

    onAuthStateChanged(auth, user => {

        // Stop listening to the previous user's favorites.

        if (unsubscribeFavorites) {

            unsubscribeFavorites();

            unsubscribeFavorites = null;

        }

        favoriteMovieIds.clear();

        pendingFavoriteIds.clear();

        favoritesReady = !user;

        synchronizeFavoriteButtons();


        // Signed-out visitors have no saved movies.

        if (!user) {

            return;

        }


        // Listen for real-time Firestore changes.

        unsubscribeFavorites = subscribeToFavorites(

            user.uid,

            movies => {

                if (auth.currentUser?.uid !== user.uid) {

                    return;

                }

                favoriteMovieIds = new Set(

                    movies.map(movie => Number(movie.id))

                );

                favoritesReady = true;

                synchronizeFavoriteButtons();

                console.log(

                    `Synchronized ${movies.length} favorite movies.`

                );

            },

            error => {

                if (auth.currentUser?.uid !== user.uid) {

                    return;

                }

                console.error(

                    "Unable to synchronize favorites:",

                    error

                );

                favoritesReady = false;

                synchronizeFavoriteButtons();

                showNotification(

                    "Unable to load your saved favorites. Try refreshing the page.",

                    "error"

                );

            }

        );

    });

}




/* =========================================
   8. CREATE MOVIE CARD
========================================= */

function createMovieCard(movie) {

    const card =
        movieCardTemplate.content.cloneNode(true);

    const movieLink =
        card.querySelector(".movie-link");

    const poster =
        card.querySelector(".movie-poster");

    const rating =
        card.querySelector(".movie-rating");

    const title =
        card.querySelector(".movie-title-link");

    const year =
        card.querySelector(".movie-year");

    const favoriteButton =
        card.querySelector(".favorite-button");


    // Movie details links

    const detailsUrl = getMovieDetailsUrl(movie.id);

    movieLink.href = detailsUrl;

    title.href = detailsUrl;


    // Movie poster

    poster.alt = `${movie.title} poster`;

    const posterUrl = getPosterUrl(movie.poster_path);

    if (posterUrl) {

        poster.src = posterUrl;

    } else {

        poster.src = "assets/no-poster.svg";

    }

    poster.addEventListener("error", () => {

        poster.src = "assets/no-poster.svg";

    }, { once: true });


    // Movie information

    title.textContent = movie.title;

    title.title = movie.title;

    year.textContent =
        getReleaseYear(movie.release_date);

    rating.textContent =
        formatRating(movie.vote_average);


    // Favorite button

    favoriteButton.dataset.movieId = movie.id;

    updateFavoriteButton(

        favoriteButton,

        favoriteMovieIds.has(Number(movie.id))

    );

    favoriteButton.disabled =

        pendingFavoriteIds.has(Number(movie.id))
        || Boolean(auth.currentUser && !favoritesReady);

    favoriteButton.addEventListener(

        "click",

        () => handleFavorite(movie)

    );

    return card;

}



/* =========================================
   9. RENDER MOVIE COLLECTION
========================================= */

function renderMovies(containerId, movies) {

    const container =
        document.getElementById(containerId);

    container.replaceChildren();

    if (!movies || movies.length === 0) {

        renderEmptyState(
            containerId,
            "No movies found."
        );

        return;

    }

    const fragment = document.createDocumentFragment();

    movies.slice(0, MOVIES_PER_SECTION).forEach(movie => {

        const movieCard = createMovieCard(movie);

        fragment.appendChild(movieCard);

    });

    container.appendChild(fragment);

}


/* =========================================
   10. FEATURED MOVIE
========================================= */

function renderFeaturedMovie(movie) {

    if (!movie) {
        return;
    }


    // Background artwork

    const backdropUrl =
        getBackdropUrl(movie.backdrop_path);

    if (backdropUrl) {

        featuredMovie.style.backgroundImage =
            `url("${backdropUrl}")`;

    }


    // Title

    featuredTitle.textContent = movie.title;


    // Description

    featuredDescription.textContent =
        movie.overview || "No description available.";


    // Metadata

    featuredMeta.replaceChildren();

    const year = document.createElement("span");

    year.textContent =
        getReleaseYear(movie.release_date);

    const rating = document.createElement("span");

    rating.className = "rating";

    rating.textContent =
        `★ ${formatRating(movie.vote_average)}`;

    featuredMeta.append(year, rating);


    // Details button

    featuredDetailsButton.href =
        getMovieDetailsUrl(movie.id);

    featuredDetailsButton.textContent =
        "View Details";


    // Favorite button

    // Configure featured movie favorite button.

    featuredFavoriteButton.dataset.movieId = movie.id;

    featuredFavoriteButton.hidden = false;

    updateFavoriteButton(

        featuredFavoriteButton,

        favoriteMovieIds.has(Number(movie.id))

    );

    featuredFavoriteButton.disabled =

        pendingFavoriteIds.has(Number(movie.id))
        || Boolean(auth.currentUser && !favoritesReady);

    featuredFavoriteButton.onclick = () => {

        handleFavorite(movie);

    };

}


/* =========================================
   11. SELECT FEATURED MOVIE
========================================= */

function selectFeaturedMovie(movies) {

    if (!movies || movies.length === 0) {
        return null;
    }

    // Prefer a movie with background artwork
    // and a description.

    return movies.find(movie =>
        movie.backdrop_path && movie.overview
    ) || movies[0];

}


/* =========================================
   12. LOADING SKELETONS
========================================= */

function renderLoadingSkeletons(containerId) {

    const container =
        document.getElementById(containerId);

    container.replaceChildren();

    container.setAttribute("aria-busy", "true");

    for (let i = 0; i < MOVIES_PER_SECTION; i++) {

        const card = document.createElement("div");

        card.className = "movie-card";

        card.setAttribute("aria-hidden", "true");

        card.innerHTML = `
            <div class="skeleton skeleton-poster"></div>
            <div class="skeleton skeleton-title"></div>
            <div class="skeleton skeleton-text"></div>
        `;

        container.appendChild(card);

    }

}


/* =========================================
   13. EMPTY STATE
========================================= */

function renderEmptyState(containerId, message) {

    const container =
        document.getElementById(containerId);

    const emptyState = document.createElement("div");

    emptyState.className = "empty-state";

    const paragraph = document.createElement("p");

    paragraph.textContent = message;

    emptyState.appendChild(paragraph);

    container.replaceChildren(emptyState);

}


/* =========================================
   14. ERROR STATE
========================================= */

function renderErrorState(containerId, fetchMovies) {

    const container =
        document.getElementById(containerId);

    const errorState = document.createElement("div");

    errorState.className = "error-state";

    const heading = document.createElement("h3");

    heading.textContent = "Unable to Load Movies";

    const paragraph = document.createElement("p");

    paragraph.textContent =
        "Something went wrong while retrieving movie data.";

    const retryButton = document.createElement("button");

    retryButton.type = "button";

    retryButton.className = "btn btn-outline";

    retryButton.textContent = "Try Again";

    retryButton.addEventListener("click", () => {

        loadMovieCollection(containerId, fetchMovies);

    });

    errorState.append(
        heading,
        paragraph,
        retryButton
    );

    container.replaceChildren(errorState);

}


/* =========================================
   15. LOAD INDIVIDUAL MOVIE COLLECTION
========================================= */

async function loadMovieCollection(
    containerId,
    fetchMovies
) {

    const container =
        document.getElementById(containerId);

    renderLoadingSkeletons(containerId);

    try {

        const data = await fetchMovies();

        const movies = data.results || [];

        renderMovies(containerId, movies);


        // Use trending movies for the hero banner.

        if (containerId === "trendingMovies") {

            const featured = selectFeaturedMovie(movies);

            renderFeaturedMovie(featured);

        }

        return movies;

    } catch (error) {

        console.error(
            `Failed to load ${containerId}:`,
            error
        );

        renderErrorState(containerId, fetchMovies);

        return [];

    } finally {

        container.setAttribute("aria-busy", "false");

    }

}


/* =========================================
   16. MOBILE NAVIGATION
========================================= */

function initializeMobileNavigation() {

    mobileMenuButton.addEventListener("click", () => {

        const isOpen = navLinks.classList.toggle("open");

        mobileMenuButton.setAttribute(
            "aria-expanded",
            String(isOpen)
        );

    });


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
   17. INITIALIZE HOMEPAGE
========================================= */

async function initializeHomepage() {

    console.log("Initializing CineScope...");

    initializeMobileNavigation();

    initializeFavoritesObserver();

    await Promise.all(

        movieCollections.map(collection =>

            loadMovieCollection(

                collection.containerId,

                collection.fetchMovies

            )

        )

    );

    synchronizeFavoriteButtons();

    console.log("CineScope homepage loading complete.");

}


/* =========================================
   18. START APPLICATION
========================================= */

initializeHomepage();
