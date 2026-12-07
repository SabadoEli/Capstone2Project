
/* =========================================
   1. FIREBASE SDK IMPORTS
========================================= */

import {
    initializeApp
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";

import {
    getAuth
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";

import {
    getFirestore
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";


/* =========================================
   2. FIREBASE CONFIGURATION
========================================= */

const firebaseConfig = {
  apiKey: "AIzaSyAi97mA3SJ7ceMMUxUTDtcFFJZ4yIJH-WE",
  authDomain: "capstoneii-fbb2d.firebaseapp.com",
  projectId: "capstoneii-fbb2d",
  storageBucket: "capstoneii-fbb2d.firebasestorage.app",
  messagingSenderId: "907730341281",
  appId: "1:907730341281:web:2b93082d2937a291a40fe0"
};


/* =========================================
   3. INITIALIZE FIREBASE
========================================= */

const app = initializeApp(firebaseConfig);


/* =========================================
   4. INITIALIZE FIREBASE AUTHENTICATION
========================================= */

const auth = getAuth(app);


/* =========================================
   5. INITIALIZE CLOUD FIRESTORE
========================================= */

const db = getFirestore(app);


/* =========================================
   6. EXPORT FIREBASE SERVICES
========================================= */

export {
    app,
    auth,
    db
};


/* =========================================
   7. INITIALIZATION CONFIRMATION
========================================= */

console.log("CineScope Firebase initialized successfully.");
