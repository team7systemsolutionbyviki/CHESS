// Import the functions you need from the SDKs you need
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getDatabase, ref, set, onValue, update, get } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js";

// Your web app's Firebase configuration
const firebaseConfig = {
    databaseURL: "https://chess-global-default-rtdb.firebaseio.com",
    projectId: "chess-global",
    storageBucket: "chess-global.firebasestorage.app",
    messagingSenderId: "994055019190",
    appId: "1:994055019190:web:871a14650f8a9f59b82417"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
export const database = getDatabase(app);
export { ref, set, onValue, update, get };
