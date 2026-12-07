
/* =========================================
   1. TMDB IMPORTS
========================================= */

import {
    searchMovies,
    getPosterUrl
} from "./tmdb.js";


/* =========================================
   2. CONFIGURATION
========================================= */

const SEARCH_DELAY = 300;
const MIN_SEARCH_LENGTH = 2;
const MAX_SUGGESTIONS = 5;

const FALLBACK_POSTER = "assets/no-poster.svg";


/* =========================================
   3. APPLICATION STATE
========================================= */

let searchTimeout;
let searchRequestId = 0;
let initialized = false;


/* =========================================
   4. DOM REFERENCES
========================================= */

const searchForm =
    document.getElementById("searchForm");

const searchInput =
    document.getElementById("searchInput");

const searchSuggestions =
    document.getElementById("searchSuggestions");

const searchSuggestionTemplate =
    document.getElementById("searchSuggestionTemplate");

const searchWrapper =
    document.querySelector(".search-wrapper");


/* =========================================
   5. HELPER FUNCTIONS
========================================= */

function getReleaseYear(releaseDate) {

    return releaseDate

        ? releaseDate.substring(0, 4)

        : "Unknown";

}


function getMovieDetailsUrl(movieId) {

    return `movie.html?id=${encodeURIComponent(movieId)}`;

}


function getSearchResultsUrl(query) {

    return `search.html?query=${encodeURIComponent(query)}`;

}


/* =========================================
   6. SEARCH DROPDOWN VISIBILITY
========================================= */

function openSearchSuggestions() {

    searchSuggestions.hidden = false;

    searchInput.setAttribute(
        "aria-expanded",
        "true"
    );

}


function closeSearchSuggestions() {

    clearTimeout(searchTimeout);

    // Invalidate any pending API requests.

    searchRequestId++;

    searchSuggestions.hidden = true;

    searchSuggestions.replaceChildren();

    searchSuggestions.setAttribute(
        "aria-busy",
        "false"
    );

    searchInput.setAttribute(
        "aria-expanded",
        "false"
    );

}


/* =========================================
   7. SEARCH STATUS MESSAGES
========================================= */

function renderSearchMessage(message) {

    searchSuggestions.replaceChildren();

    const paragraph = document.createElement("p");

    paragraph.className = "suggestion-message";

    paragraph.textContent = message;

    paragraph.setAttribute("role", "status");

    searchSuggestions.appendChild(paragraph);

    openSearchSuggestions();

}


/* =========================================
   8. CREATE MOVIE SUGGESTION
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


    // Movie details link.

    link.href = getMovieDetailsUrl(movie.id);


    // Movie poster.

    poster.alt = "";

    poster.addEventListener("error", () => {

        poster.src = FALLBACK_POSTER;

    }, { once: true });

    poster.src =

        getPosterUrl(movie.poster_path, "w92")

        || FALLBACK_POSTER;


    // Movie information.

    title.textContent = movie.title;

    title.title = movie.title;

    year.textContent =
        getReleaseYear(movie.release_date);

    return suggestion;

}


/* =========================================
   9. CREATE VIEW ALL RESULTS LINK
========================================= */

function createViewAllLink(query) {

    const link = document.createElement("a");

    link.className = "suggestion-view-all";

    link.href = getSearchResultsUrl(query);

    link.textContent = "View all search results →";

    return link;

}


/* =========================================
   10. RENDER SEARCH SUGGESTIONS
========================================= */

function renderSearchSuggestions(movies, query) {

    searchSuggestions.replaceChildren();

    if (!movies || movies.length === 0) {

        renderSearchMessage("No movies found.");

        return;

    }

    const fragment =
        document.createDocumentFragment();

    movies

        .slice(0, MAX_SUGGESTIONS)

        .forEach(movie => {

            fragment.appendChild(
                createSearchSuggestion(movie)
            );

        });

    fragment.appendChild(
        createViewAllLink(query)
    );

    searchSuggestions.appendChild(fragment);

    openSearchSuggestions();

}


/* =========================================
   11. FETCH SEARCH SUGGESTIONS
========================================= */

async function loadSearchSuggestions(query, requestId) {

    // Prevent outdated requests from starting.

    if (requestId !== searchRequestId) {

        return;

    }

    renderSearchMessage("Searching movies...");

    searchSuggestions.setAttribute(
        "aria-busy",
        "true"
    );

    try {

        const data = await searchMovies(query);


        // Ignore outdated API responses.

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

        renderSearchMessage(

            "Unable to retrieve search suggestions."

        );

    } finally {

        if (requestId === searchRequestId) {

            searchSuggestions.setAttribute(
                "aria-busy",
                "false"
            );

        }

    }

}


/* =========================================
   12. HANDLE SEARCH INPUT
========================================= */

function handleSearchInput() {

    closeSearchSuggestions();

    const query = searchInput.value.trim();

    if (query.length < MIN_SEARCH_LENGTH) {

        return;

    }

    const requestId = searchRequestId;


    // Wait until the user stops typing.

    searchTimeout = setTimeout(() => {

        loadSearchSuggestions(query, requestId);

    }, SEARCH_DELAY);

}


/* =========================================
   13. HANDLE SEARCH FORM SUBMISSION
========================================= */

function handleSearchSubmit(event) {

    event.preventDefault();

    const query = searchInput.value.trim();

    if (!query) {

        closeSearchSuggestions();

        searchInput.focus();

        return;

    }

    closeSearchSuggestions();

    window.location.href =
        getSearchResultsUrl(query);

}


/* =========================================
   14. CLICK OUTSIDE SEARCH
========================================= */

function handleOutsideClick(event) {

    if (!searchWrapper.contains(event.target)) {

        closeSearchSuggestions();

    }

}


/* =========================================
   15. HANDLE ESCAPE KEY
========================================= */

function handleEscapeKey(event) {

    if (

        event.key === "Escape" &&

        searchWrapper.contains(document.activeElement)

    ) {

        const wasOpen = !searchSuggestions.hidden;

        closeSearchSuggestions();

        if (wasOpen) {

            searchInput.focus();

        }

    }

}


/* =========================================
   16. SEARCH INPUT KEYBOARD NAVIGATION
========================================= */

function handleInputKeydown(event) {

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

}


/* =========================================
   17. SUGGESTION KEYBOARD NAVIGATION
========================================= */

function handleSuggestionKeydown(event) {

    const links = Array.from(

        searchSuggestions.querySelectorAll("a")

    );

    const currentIndex =
        links.indexOf(document.activeElement);

    if (currentIndex === -1) {

        return;

    }


    // Move down through the results.

    if (event.key === "ArrowDown") {

        event.preventDefault();

        const nextIndex = Math.min(

            currentIndex + 1,

            links.length - 1

        );

        links[nextIndex].focus();

    }


    // Move up through the results.

    if (event.key === "ArrowUp") {

        event.preventDefault();

        if (currentIndex === 0) {

            searchInput.focus();

        } else {

            links[currentIndex - 1].focus();

        }

    }

}


/* =========================================
   18. RESTORE SEARCH QUERY
========================================= */

function restoreSearchQuery() {

    const params = new URLSearchParams(
        window.location.search
    );

    const query = params.get("query");

    if (query) {

        searchInput.value = query;

    }

}


/* =========================================
   19. INITIALIZE PREDICTIVE SEARCH
========================================= */

export function initializePredictiveSearch() {

    // Prevent duplicate event listeners.

    if (initialized) {

        return;

    }


    // Ensure the current page supports search.

    if (

        !searchForm ||

        !searchInput ||

        !searchSuggestions ||

        !searchSuggestionTemplate ||

        !searchWrapper

    ) {

        console.warn(

            "Predictive search elements are missing."

        );

        return;

    }

    initialized = true;


    // Initial accessibility attributes.

    searchInput.setAttribute(
        "aria-expanded",
        "false"
    );

    searchInput.setAttribute(
        "aria-controls",
        "searchSuggestions"
    );

    searchSuggestions.hidden = true;


    // Restore query when visiting search.html.

    restoreSearchQuery();


    // Register event listeners.

    searchInput.addEventListener(

        "input",

        handleSearchInput

    );

    searchInput.addEventListener(

        "keydown",

        handleInputKeydown

    );

    searchForm.addEventListener(

        "submit",

        handleSearchSubmit

    );

    searchSuggestions.addEventListener(

        "keydown",

        handleSuggestionKeydown

    );

    document.addEventListener(

        "click",

        handleOutsideClick

    );

    document.addEventListener(

        "keydown",

        handleEscapeKey

    );


    // Close suggestions when keyboard focus
    // leaves the search area.

    searchWrapper.addEventListener("focusout", event => {

        if (

            event.relatedTarget &&

            !searchWrapper.contains(event.relatedTarget)

        ) {

            closeSearchSuggestions();

        }

    });

    console.log("CineScope predictive search initialized.");

}


/* =========================================
   20. START SHARED SEARCH MODULE
========================================= */

initializePredictiveSearch();
