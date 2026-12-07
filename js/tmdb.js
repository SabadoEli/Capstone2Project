
/* =========================================
   TMDB API CONFIGURATION
========================================= */

const API_KEY = "f147872b2ab904620dad479c5d3a14c7";

const BASE_URL = "https://api.themoviedb.org/3";
const IMAGE_BASE_URL = "https://image.tmdb.org/t/p";


/* =========================================
   CENTRALIZED API REQUEST
========================================= */

async function fetchFromTMDB(endpoint, params = {}) {

    const url = new URL(`${BASE_URL}${endpoint}`);

    url.searchParams.set("api_key", API_KEY);
    url.searchParams.set("language", "en-US");

    Object.entries(params).forEach(([key, value]) => {
        url.searchParams.set(key, value);
    });

    try {

        const response = await fetch(url);

        if (!response.ok) {

            const errorData = await response.json();

            console.error("TMDB Error Details:", errorData);

            throw new Error(
                `TMDB API Error: ${response.status} - ${errorData.status_message}`
            );

        }

        return await response.json();

    } catch (error) {

        console.error("TMDB Request Failed:", error);

        throw error;

    }

}


/* =========================================
   TRENDING MOVIES
========================================= */

export async function getTrendingMovies(
    timeWindow = "week",
    page = 1
) {

    return fetchFromTMDB(
        `/trending/movie/${timeWindow}`,
        { page }
    );

}


/* =========================================
   POPULAR MOVIES
========================================= */

export async function getPopularMovies(page = 1) {

    return fetchFromTMDB("/movie/popular", {
        page
    });

}


/* =========================================
   NOW PLAYING MOVIES
========================================= */

export async function getNowPlayingMovies(page = 1) {

    return fetchFromTMDB("/movie/now_playing", {
        page,
        region: "US"
    });

}


/* =========================================
   TOP RATED MOVIES
========================================= */

export async function getTopRatedMovies(page = 1) {

    return fetchFromTMDB("/movie/top_rated", {
        page
    });

}


/* =========================================
   UPCOMING MOVIES
========================================= */

export async function getUpcomingMovies(page = 1) {

    return fetchFromTMDB("/movie/upcoming", {
        page,
        region: "US"
    });

}


/* =========================================
   SEARCH MOVIES
========================================= */

export async function searchMovies(query, page = 1) {

    if (!query || !query.trim()) {
        return {
            results: [],
            total_pages: 0,
            total_results: 0
        };
    }

    return fetchFromTMDB("/search/movie", {
        query: query.trim(),
        page,
        include_adult: false
    });

}


/* =========================================
   INDIVIDUAL MOVIE DETAILS
========================================= */

export async function getMovieDetails(movieId) {

    return fetchFromTMDB(`/movie/${movieId}`, {
        append_to_response:
            "credits,videos,similar,recommendations,release_dates"
    });

}


/* =========================================
   MOVIE GENRES
========================================= */

export async function getMovieGenres() {

    return fetchFromTMDB("/genre/movie/list");

}


/* =========================================
   DISCOVER MOVIES
========================================= */

export async function discoverMovies(filters = {}) {

    return fetchFromTMDB("/discover/movie", {
        sort_by: "popularity.desc",
        include_adult: false,
        page: 1,
        ...filters
    });

}


/* =========================================
   POSTER IMAGE URL
========================================= */

export function getPosterUrl(path, size = "w500") {

    if (!path) {
        return null;
    }

    return `${IMAGE_BASE_URL}/${size}${path}`;

}


/* =========================================
   BACKDROP IMAGE URL
========================================= */

export function getBackdropUrl(path, size = "w1280") {

    if (!path) {
        return null;
    }

    return `${IMAGE_BASE_URL}/${size}${path}`;

}


/* =========================================
   ACTOR PROFILE IMAGE URL
========================================= */

export function getProfileUrl(path, size = "w185") {

    if (!path) {
        return null;
    }

    return `${IMAGE_BASE_URL}/${size}${path}`;

}
