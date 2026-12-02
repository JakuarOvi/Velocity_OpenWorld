# Velocity Rush 3D — Android Edition

An open-world 3D action & driving game built for Android (Kotlin, Jetpack Compose, hardware-accelerated WebGL2/Three.js-style 3D engine).

## Features
- **Open World:** Interconnected 2400x2400m city with Downtown skyscrapers, Residential suburbs, Shopping Mall, Industrial warehouses, International Airport, Fort Vance Military Base, Police HQ, Hospital, Gas stations, Restaurants, Gun shops, Garages, Bridges, Highways, Eagle Peak mountains, Forests, Beaches, Harbor, Shipyard, Ocean, and 3 Islands.
- **Player & Controls:** Third-person character with walk, run, sprint, jump, crouch, swim, underwater dive, aim, shoot, reload, and full Android landscape multi-touch controls (plus keyboard & mouse support).
- **Vehicles & Boats:** 11 vehicle classes (Sedan, Sports, SUV, Supercar, Luxury, Police, Pickup, Motorcycle, Bus, Truck, Off-Road) with customization/garage + 3 boats (Speedboat, Fishing Boat, Yacht).
- **Weapons, NPCs & 5-Star Police:** 8 weapons including Frag Grenades, living traffic & pedestrian AI, gang territories, and a 5-star police chase & escape system.
- **Missions, Interiors & Economy:** 10 story and side missions, explorable building interiors, properties, weather/day-night cycle, procedural audio, and persistent local saves.

## Building & Signed Release APK Workflow

### Debug APK
```bash
gradle assembleDebug
```
Output: `app/build/outputs/apk/debug/app-debug.apk`

### Signed Release APK
1. Create a release keystore (if you do not already have one):
   ```bash
   keytool -genkeypair -v -keystore release.keystore -alias velocityrush -keyalg RSA -keysize 2048 -validity 10000
   ```
2. Configure signing credentials via `keystore.properties` in the project root (do not commit secrets) or environment variables (`RELEASE_STORE_FILE`, `RELEASE_STORE_PASSWORD`, `RELEASE_KEY_ALIAS`, `RELEASE_KEY_PASSWORD`):
   ```properties
   storeFile=release.keystore
   storePassword=YOUR_STORE_PASSWORD
   keyAlias=velocityrush
   keyPassword=YOUR_KEY_PASSWORD
   ```
3. Build the release APK:
   ```bash
   gradle assembleRelease
   ```
Output: `app/build/outputs/apk/release/app-release.apk`

### Installing on Android (Android 8.0 – 15 / API 26–36)
Enable **Install unknown apps** on your Android device (or transfer via USB with `adb install app/build/outputs/apk/release/app-release.apk`).
