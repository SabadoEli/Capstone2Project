
import { getTrendingMovies } from "./tmdb.js";

async function testAPI() {

    try {

        const data = await getTrendingMovies();

        console.log("TMDB Connection Successful!");
        console.log(data);
        console.table(data.results);

    } catch (error) {

        console.error("Connection Failed:", error);

    }

}

testAPI();
