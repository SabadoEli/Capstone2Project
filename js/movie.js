
/* =========================================
   1. TMDB IMPORTS
========================================= */

import {
    getMovieDetails,
    searchMovies,
    getPosterUrl,
    getBackdropUrl,
    getProfileUrl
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

/* =========================================
   2. CONFIGURATION
========================================= */

const INITIAL_CAST_COUNT = 6;
const RELATED_MOVIE_COUNT = 6;
const SEARCH_SUGGESTION_COUNT = 5;
const SEARCH_DELAY = 300;

const FALLBACK_POSTER = "assets/no-poster.svg";
const FALLBACK_PROFILE = "assets/no-profile.svg";


/* =========================================
   3. APPLICATION STATE
========================================= */

let currentMovie = null;
let currentCast = [];
let castExpanded = false;

let searchTimeout;
let searchRequestId = 0;
let notificationTimeout;

let favoriteMovieIds = new Set();

let unsubscribeFavorites = null;

let favoritesReady = false;

const pendingFavoriteIds = new Set();
/* =========================================
   4. DOM REFERENCES
========================================= */

const movieLoading =
    document.getElementById("movieLoading");

const movieError =
    document.getElementById("movieError");

const movieContent =
    document.getElementById("movieContent");

const castCardTemplate =
    document.getElementById("castCardTemplate");

const movieCardTemplate =
    document.getElementById("movieCardTemplate");

const showMoreCastButton =
    document.getElementById("showMoreCastButton");

const movieFavoriteButton =
    document.getElementById("movieFavoriteButton");

const appStatus =
    document.getElementById("appStatus");


/* =========================================
   5. GENERAL HELPER FUNCTIONS
========================================= */

function setText(elementId, value) {

    const element = document.getElementById(elementId);

    if (element) {

        element.textContent =
            value === null ||
            value === undefined ||
            value === ""
                ? "Not available"
                : value;

    }

}


function getMovieId() {

    const params = new URLSearchParams(
        window.location.search
    );

    const movieId = params.get("id");

    if (!movieId || !/^[1-9]\d*$/.test(movieId)) {

        return null;

    }

    return movieId;

}


function getMovieDetailsUrl(movieId) {

    return `movie.html?id=${encodeURIComponent(movieId)}`;

}


function getReleaseYear(releaseDate) {

    return releaseDate
        ? releaseDate.substring(0, 4)
        : "Unknown";

}


function formatRating(rating) {

    if (!Number.isFinite(rating) || rating <= 0) {

        return "N/A";

    }

    return rating.toFixed(1);

}


function formatRuntime(minutes) {

    if (!Number.isFinite(minutes) || minutes <= 0) {

        return "Not available";

    }

    const hours = Math.floor(minutes / 60);

    const remainingMinutes = minutes % 60;

    if (hours === 0) {

        return `${remainingMinutes}m`;

    }

    if (remainingMinutes === 0) {

        return `${hours}h`;

    }

    return `${hours}h ${remainingMinutes}m`;

}


function formatDate(dateString) {

    if (!dateString) {

        return "Not available";

    }

    const date = new Date(`${dateString}T00:00:00`);

    if (Number.isNaN(date.getTime())) {

        return "Not available";

    }

    return date.toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric"
    });

}


function formatCurrency(amount) {

    if (!Number.isFinite(amount) || amount <= 0) {

        return "Not available";

    }

    return new Intl.NumberFormat("en-US", {

        style: "currency",
        currency: "USD",
        maximumFractionDigits: 0

    }).format(amount);

}


function formatLanguage(languageCode) {

    if (!languageCode) {

        return "Not available";

    }

    try {

        const languages = new Intl.DisplayNames(
            ["en"],
            { type: "language" }
        );

        return languages.of(languageCode)
            || languageCode;

    } catch {

        return languageCode.toUpperCase();

    }

}


/* =========================================
   6. IMAGE HANDLING
========================================= */

function setImage(image, url, fallback, altText) {

    image.alt = altText;

    image.addEventListener("error", () => {

        image.src = fallback;

    }, { once: true });

    image.src = url || fallback;

}


/* =========================================
   7. MOVIE CERTIFICATION
========================================= */

function getMovieCertification(movie) {

    const releaseDates =
        movie.release_dates?.results || [];

    const usRelease = releaseDates.find(
        country => country.iso_3166_1 === "US"
    );

    if (!usRelease) {

        return null;

    }

    const theatricalRelease =
        usRelease.release_dates.find(release =>

            release.type === 3 &&
            release.certification

        );

    const certifiedRelease =
        theatricalRelease ||
        usRelease.release_dates.find(
            release => release.certification
        );

    return certifiedRelease?.certification || null;

}


/* =========================================
   8. DIRECTOR INFORMATION
========================================= */

function getMovieDirector(movie) {

    const crew = movie.credits?.crew || [];

    const directors = crew.filter(
        member => member.job === "Director"
    );

    const directorNames = [
        ...new Set(
            directors.map(director => director.name)
        )
    ];

    return directorNames.length > 0
        ? directorNames.join(", ")
        : "Not available";

}


/* =========================================
   9. APPLICATION NOTIFICATIONS
========================================= */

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
   10. FAVORITE MOVIE PLACEHOLDER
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
        "#movieFavoriteButton[data-movie-id]"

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

        if (unsubscribeFavorites) {

            unsubscribeFavorites();

            unsubscribeFavorites = null;

        }

        favoriteMovieIds.clear();

        pendingFavoriteIds.clear();

        favoritesReady = !user;

        synchronizeFavoriteButtons();

        if (!user) {

            return;

        }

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
   11. APPLICATION STATES
========================================= */

function showLoadingState() {

    movieLoading.hidden = false;

    movieError.hidden = true;

    movieContent.hidden = true;

}


function showErrorState(message) {

    movieLoading.hidden = true;

    movieContent.hidden = true;

    movieError.hidden = false;

    setText("movieErrorMessage", message);

}


function showMovieContent() {

    movieLoading.hidden = true;

    movieError.hidden = true;

    movieContent.hidden = false;

}


/* =========================================
   12. MOVIE BACKDROP
========================================= */

function renderBackdrop(movie) {

    const backdrop =
        document.getElementById("movieBackdrop");

    const backdropUrl =
        getBackdropUrl(movie.backdrop_path);

    backdrop.style.backgroundImage = backdropUrl

        ? `url("${backdropUrl}")`

        : "none";

}


/* =========================================
   13. MOVIE POSTER AND RATING
========================================= */

function renderMovieSidebar(movie) {

    const poster =
        document.getElementById("moviePoster");

    setImage(

        poster,

        getPosterUrl(movie.poster_path),

        FALLBACK_POSTER,

        `${movie.title} poster`

    );

    setText(
        "movieRating",
        formatRating(movie.vote_average)
    );

    const voteCount = movie.vote_count || 0;

    setText(

        "movieVoteCount",

        voteCount > 0

            ? `${voteCount.toLocaleString()} votes`

            : "No ratings yet"

    );

// Configure main movie favorite button.

movieFavoriteButton.dataset.movieId = movie.id;

updateFavoriteButton(

    movieFavoriteButton,

    favoriteMovieIds.has(Number(movie.id))

);

movieFavoriteButton.disabled =

    pendingFavoriteIds.has(Number(movie.id))
    || Boolean(auth.currentUser && !favoritesReady);

movieFavoriteButton.onclick = () => {

    handleFavorite(movie);

};

}


/* =========================================
   14. MOVIE HEADING
========================================= */

function renderMovieHeading(movie) {

    document.title = `${movie.title} | CineScope`;

    setText("movieTitle", movie.title);

    setText("breadcrumbMovieTitle", movie.title);

    setText(
        "movieYear",
        getReleaseYear(movie.release_date)
    );

    setText(
        "movieRuntime",
        formatRuntime(movie.runtime)
    );


    // Movie tagline

    const tagline =
        document.getElementById("movieTagline");

    tagline.textContent = movie.tagline || "";

    tagline.hidden = !movie.tagline;


    // Movie certification

    const certification =
        document.getElementById("movieCertification");

    const movieCertification =
        getMovieCertification(movie);

    certification.textContent =
        movieCertification || "";

    certification.hidden = !movieCertification;


    // Movie genres

    const genreContainer =
        document.getElementById("movieGenres");

    genreContainer.replaceChildren();

    const genres = movie.genres || [];

    genres.forEach(genre => {

        const genreElement =
            document.createElement("span");

        genreElement.className = "genre-tag";

        genreElement.textContent = genre.name;

        genreContainer.appendChild(genreElement);

    });

}


/* =========================================
   15. MOVIE DETAILS
========================================= */

function renderMovieDetails(movie) {

    setText(

        "movieDirector",

        getMovieDirector(movie)

    );

    setText(

        "movieReleaseDate",

        formatDate(movie.release_date)

    );

    setText(

        "movieRuntimeDetail",

        movie.runtime > 0

            ? `${movie.runtime} minutes`

            : "Not available"

    );

    setText(

        "movieGenreDetail",

        (movie.genres || [])
            .map(genre => genre.name)
            .join(", ")

    );

    setText(

        "movieLanguage",

        formatLanguage(movie.original_language)

    );

    setText("movieStatus", movie.status);

    setText(

        "movieBudget",

        formatCurrency(movie.budget)

    );

    setText(

        "movieRevenue",

        formatCurrency(movie.revenue)

    );

    setText(

        "movieProduction",

        (movie.production_companies || [])
            .map(company => company.name)
            .join(", ")

    );

}


/* =========================================
   16. CREATE ACTOR CARD
========================================= */

function createCastCard(actor) {

    const card =
        castCardTemplate.content.cloneNode(true);

    const image =
        card.querySelector(".cast-image");

    const name =
        card.querySelector(".cast-name");

    const character =
        card.querySelector(".cast-character");

    setImage(

        image,

        getProfileUrl(actor.profile_path),

        FALLBACK_PROFILE,

        `${actor.name} profile`

    );

    name.textContent = actor.name;

    character.textContent =
        actor.character || "Character unavailable";

    return card;

}


/* =========================================
   17. RENDER MOVIE CAST
========================================= */

function renderCast() {

    const castContainer =
        document.getElementById("movieCast");

    castContainer.replaceChildren();

    if (currentCast.length === 0) {

        const message = document.createElement("p");

        message.className = "cast-empty";

        message.textContent =
            "Cast information is unavailable.";

        castContainer.appendChild(message);

        showMoreCastButton.hidden = true;

        return;

    }

    const visibleCast = castExpanded

        ? currentCast

        : currentCast.slice(0, INITIAL_CAST_COUNT);

    const fragment =
        document.createDocumentFragment();

    visibleCast.forEach(actor => {

        fragment.appendChild(
            createCastCard(actor)
        );

    });

    castContainer.appendChild(fragment);

    showMoreCastButton.hidden =
        currentCast.length <= INITIAL_CAST_COUNT;

    showMoreCastButton.textContent = castExpanded

        ? "Show Less Cast"

        : `Show More Cast (${currentCast.length})`;

    showMoreCastButton.setAttribute(

        "aria-expanded",

        String(castExpanded)

    );

}


/* =========================================
   18. INITIALIZE CAST CONTROLS
========================================= */

function initializeCastControls() {

    showMoreCastButton.setAttribute(
        "aria-controls",
        "movieCast"
    );

    showMoreCastButton.addEventListener("click", () => {

        castExpanded = !castExpanded;

        renderCast();

    });

}


/* =========================================
   19. MOVIE OVERVIEW
========================================= */

function renderOverview(movie) {

    setText(

        "movieOverview",

        movie.overview ||
            "No movie description available."

    );

}


/* =========================================
   20. MOVIE TRAILER
========================================= */

function renderTrailer(movie) {

    const trailerSection =
        document.getElementById("movieTrailerSection");

    const trailerContainer =
        document.getElementById("movieTrailer");

    trailerContainer.replaceChildren();

    trailerSection.hidden = true;

    const videos = movie.videos?.results || [];

    const youtubeTrailers = videos.filter(video =>

        video.site === "YouTube" &&

        video.type === "Trailer" &&

        /^[A-Za-z0-9_-]{11}$/.test(video.key)

    );

    const trailer =

        youtubeTrailers.find(video => video.official)

        || youtubeTrailers[0];

    if (!trailer) {

        return;

    }

    const iframe = document.createElement("iframe");

    iframe.src =
        `https://www.youtube-nocookie.com/embed/${trailer.key}`;

    iframe.title = `${movie.title} trailer`;

    iframe.loading = "lazy";

    iframe.allow =
        "accelerometer; autoplay; clipboard-write; " +
        "encrypted-media; gyroscope; picture-in-picture; " +
        "web-share";

    iframe.allowFullscreen = true;

    iframe.referrerPolicy =
        "strict-origin-when-cross-origin";

    trailerContainer.appendChild(iframe);

    setText(

        "trailerHeading",

        trailer.official
            ? "Official Trailer"
            : "Movie Trailer"

    );

    trailerSection.hidden = false;

}



/* =========================================
   CREATE RELATED MOVIE CARD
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


    // Movie details links.

    const detailsUrl = getMovieDetailsUrl(movie.id);

    movieLink.href = detailsUrl;

    title.href = detailsUrl;


    // Movie poster.

    setImage(

        poster,

        getPosterUrl(movie.poster_path),

        FALLBACK_POSTER,

        `${movie.title} poster`

    );


    // Movie information.

    title.textContent = movie.title;

    title.title = movie.title;

    year.textContent =
        getReleaseYear(movie.release_date);

    rating.textContent =
        formatRating(movie.vote_average);


    // Favorite button.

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
   22. RELATED MOVIES
========================================= */

function renderRelatedMovies(movie) {

    const section =
        document.getElementById("relatedMoviesSection");

    const container =
        document.getElementById("relatedMovies");

    container.replaceChildren();

    section.hidden = true;

    const recommendations =
        movie.recommendations?.results || [];

    const similarMovies =
        movie.similar?.results || [];

    const combinedMovies = [

        ...recommendations,

        ...similarMovies

    ];


    // Remove duplicate movies.

    const seenIds = new Set([movie.id]);

    const uniqueMovies = combinedMovies.filter(item => {

        if (seenIds.has(item.id)) {

            return false;

        }

        seenIds.add(item.id);

        return true;

    });

    if (uniqueMovies.length === 0) {

        return;

    }

    const fragment =
        document.createDocumentFragment();

    uniqueMovies

        .slice(0, RELATED_MOVIE_COUNT)

        .forEach(relatedMovie => {

            fragment.appendChild(
                createMovieCard(relatedMovie)
            );

        });

    container.appendChild(fragment);

    section.hidden = false;

}


/* =========================================
   23. CREATE SEARCH SUGGESTION
========================================= */

function createSearchSuggestion(movie) {

    const suggestion =
        searchSuggestionTemplate.content.cloneNode(true);

    const link =
        suggestion.querySelector(".search-suggestion");

    const poster =
        suggestion.querySelector(".suggestion-poster");

    const title =
        suggestion.querySelector(".suggestion-title");

    const year =
        suggestion.querySelector(".suggestion-year");

    link.href = getMovieDetailsUrl(movie.id);

    title.textContent = movie.title;

    year.textContent =
        getReleaseYear(movie.release_date);

    setImage(

        poster,

        getPosterUrl(movie.poster_path, "w92"),

        FALLBACK_POSTER,

        ""

    );

    return suggestion;

}


/* =========================================
   24. CLOSE SEARCH SUGGESTIONS
========================================= */

function closeSearchSuggestions() {

    clearTimeout(searchTimeout);

    searchRequestId++;

    searchSuggestions.hidden = true;

    searchSuggestions.replaceChildren();

}


/* =========================================
   25. RENDER SEARCH SUGGESTIONS
========================================= */

function renderSearchSuggestions(movies, query) {

    searchSuggestions.replaceChildren();

    if (movies.length === 0) {

        const message = document.createElement("p");

        message.className = "suggestion-message";

        message.textContent = "No movies found.";

        searchSuggestions.appendChild(message);

        searchSuggestions.hidden = false;

        return;

    }

    const fragment =
        document.createDocumentFragment();

    movies

        .slice(0, SEARCH_SUGGESTION_COUNT)

        .forEach(movie => {

            fragment.appendChild(
                createSearchSuggestion(movie)
            );

        });

    const viewAllLink = document.createElement("a");

    viewAllLink.className = "suggestion-view-all";

    viewAllLink.href =
        `search.html?query=${encodeURIComponent(query)}`;

    viewAllLink.textContent =
        "View all search results →";

    fragment.appendChild(viewAllLink);

    searchSuggestions.appendChild(fragment);

    searchSuggestions.hidden = false;

}


/* =========================================
   26. PREDICTIVE SEARCH REQUEST
========================================= */

async function loadSearchSuggestions(query, requestId) {

    try {

        const data = await searchMovies(query);

        // Ignore outdated search requests.

        if (requestId !== searchRequestId) {

            return;

        }

        renderSearchSuggestions(

            data.results || [],

            query

        );

    } catch (error) {

        if (requestId !== searchRequestId) {

            return;

        }

        console.error(
            "Predictive search failed:",
            error
        );

        searchSuggestions.replaceChildren();

        const message = document.createElement("p");

        message.className = "suggestion-message";

        message.textContent =
            "Unable to retrieve search suggestions.";

        searchSuggestions.appendChild(message);

        searchSuggestions.hidden = false;

    }

}


/* =========================================
   27. INITIALIZE PREDICTIVE SEARCH
========================================= */

function initializePredictiveSearch() {

    searchInput.addEventListener("input", () => {

        closeSearchSuggestions();

        const query = searchInput.value.trim();

        if (query.length < 2) {

            return;

        }

        const requestId = searchRequestId;

        searchTimeout = setTimeout(() => {

            loadSearchSuggestions(query, requestId);

        }, SEARCH_DELAY);

    });


    // Close when clicking outside the search area.

    document.addEventListener("click", event => {

        const searchWrapper =
            document.querySelector(".search-wrapper");

        if (!searchWrapper.contains(event.target)) {

            closeSearchSuggestions();

        }

    });


    // Close with Escape.

    document.addEventListener("keydown", event => {

        if (event.key === "Escape") {

            const wasOpen = !searchSuggestions.hidden;

            closeSearchSuggestions();

            if (wasOpen) {

                searchInput.focus();

            }

        }

    });


    // Keyboard navigation through suggestions.

    searchInput.addEventListener("keydown", event => {

        if (

            event.key === "ArrowDown" &&

            !searchSuggestions.hidden

        ) {

            const firstSuggestion =
                searchSuggestions.querySelector("a");

            if (firstSuggestion) {

                event.preventDefault();

                firstSuggestion.focus();

            }

        }

    });


    searchSuggestions.addEventListener(
        "keydown",
        event => {

            const links = Array.from(
                searchSuggestions.querySelectorAll("a")
            );

            const currentIndex =
                links.indexOf(document.activeElement);

            if (currentIndex === -1) {

                return;

            }

            if (event.key === "ArrowDown") {

                event.preventDefault();

                const nextIndex = Math.min(

                    currentIndex + 1,

                    links.length - 1

                );

                links[nextIndex].focus();

            }

            if (event.key === "ArrowUp") {

                event.preventDefault();

                if (currentIndex === 0) {

                    searchInput.focus();

                } else {

                    links[currentIndex - 1].focus();

                }

            }

        }

    );


    // Prevent whitespace-only searches.

    searchForm.addEventListener("submit", event => {

        const query = searchInput.value.trim();

        if (!query) {

            event.preventDefault();

            return;

        }

        searchInput.value = query;

        closeSearchSuggestions();

    });

}


/* =========================================
   28. MOBILE NAVIGATION
========================================= */

function initializeMobileNavigation() {

    const mobileMenuButton =
        document.getElementById("mobileMenuButton");

    const navLinks =
        document.getElementById("navLinks");

    mobileMenuButton.addEventListener("click", () => {

        const isOpen =
            navLinks.classList.toggle("open");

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
   29. RENDER COMPLETE MOVIE
========================================= */

function renderMovie(movie) {

    currentMovie = movie;

    currentCast = movie.credits?.cast || [];

    castExpanded = false;

    renderBackdrop(movie);

    renderMovieSidebar(movie);

    renderMovieHeading(movie);

    renderMovieDetails(movie);

    renderCast();

    renderOverview(movie);

    renderTrailer(movie);

    renderRelatedMovies(movie);

}


/* =========================================
   30. LOAD MOVIE INFORMATION
========================================= */

async function loadMovie() {

    showLoadingState();

    const movieId = getMovieId();

    if (!movieId) {

        showErrorState(

            "No valid movie was selected. " +

            "Please return to the homepage " +

            "and select a movie."

        );

        return;

    }

    try {

        console.log(`Loading movie ID: ${movieId}`);

        const movie = await getMovieDetails(movieId);

        renderMovie(movie);

        showMovieContent();

        console.log("Movie loaded successfully:", movie);

    } catch (error) {

        console.error("Movie loading failed:", error);

        showErrorState(

            "Unable to retrieve this movie. " +

            "Please verify your connection or " +

            "select another movie."

        );

    }

}



/* =========================================
   INITIALIZE MOVIE PAGE
========================================= */

async function initializeMoviePage() {

    console.log("Initializing CineScope movie page...");

    initializeMobileNavigation();

    initializeCastControls();

    initializeFavoritesObserver();

    await loadMovie();

    synchronizeFavoriteButtons();

    console.log("CineScope movie page loading complete.");

}


/* =========================================
   START APPLICATION
========================================= */

initializeMoviePage();
