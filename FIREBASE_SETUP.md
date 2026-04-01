# Firebase Setup Guide - Chess Global

To get your real-time multiplayer chess game working, follow these steps to set up a Firebase backend.

## 1. Create a Firebase Project
1. Go to the [Firebase Console](https://console.firebase.google.com/).
2. Click **"Add project"** and name it (e.g., `chess-global`).
3. (Optional) Disable Google Analytics for this project.
4. Click **"Create project"**.

## 2. Register Your Web App
1. On the project overview page, click the **Web icon (</>)**.
2. Give your app a nickname (e.g., `Chess-App`).
3. Click **"Register app"**.
4. **Copy the `firebaseConfig` object** from the screen. You'll need this for `app.js`.

## 3. Enable Realtime Database
1. In the left sidebar, click **"Build"** -> **"Realtime Database"**.
2. Click **"Create Database"**.
3. Choose a location (e.g., `us-central1`).
4. Select **"Start in test mode"**.
5. Click **"Enable"**.

## 4. Configure Your App
1. Open `app.js` in your editor.
2. Locate the `const firebaseConfig = { ... }` block at the top.
3. Replace the placeholder values with the ones you copied in Step 2.

## 5. Quick Test
1. Create a room!
2. Copy the Room ID and join from another tab.
3. Start the game!
