# Translator (iPhone / Android app)

Vietnamese ⇄ English and Spanish ⇄ English interpreter built with Expo (React Native).

- **Talk once, then just talk**: one tap starts listening; AI transcription (OpenAI or ElevenLabs) detects who is speaking which language, and each line lands on the right side of the screen.
- Face-to-face mode with the other person's half upside down, Flip, read-aloud toggle and Alternatives.
- Regional styles: Hà Nội / Đà Nẵng / Sài Gòn, México / España / Latinoamérica, plus who-you're-talking-to politeness.
- API keys are stored in the iPhone Keychain.

## Try it on your iPhone (Mac + free Expo Go app)

1. On the Mac, install **Node.js** (LTS) from nodejs.org.
2. On the iPhone, install **Expo Go** from the App Store.
3. In the Mac's Terminal:
   ```bash
   git clone https://github.com/agarciaosorio95/translator.git
   cd translator
   git checkout claude/native-app
   cd mobile
   npm install
   npx expo start
   ```
4. Scan the QR code with the iPhone camera (Mac and iPhone on the same Wi-Fi). The app opens in Expo Go.
5. Tap the gear icon and add your **Anthropic** key (translation) and **OpenAI** key (voice).

## Later: your own app icon, TestFlight and the App Store

- `npx expo run:ios --device` builds the real app onto your iPhone with Xcode (a free Apple ID works for testing).
- `npx eas-cli@latest build -p ios` then `npx eas-cli@latest submit -p ios` builds in the cloud and sends it to TestFlight / the App Store (needs an Apple Developer account, $99/year).
- Before selling: move API calls to your own server (see `src/lib/claude.ts` and `src/lib/stt.ts`) so no keys ship in the app, and add subscriptions.

## Code map

- `src/lib/langs.ts` – languages, regional styles, politeness, the translation instructions
- `src/lib/claude.ts` – translation and alternatives (Claude API)
- `src/lib/stt.ts` – AI transcription with language detection
- `src/lib/useListener.ts` – microphone recording, cut at pauses
- `src/screens/` – ConversationScreen (the black talk screen the app opens to: hold the blue mic, let go, read the lyrics; the screen turns to face whoever answers), TranslateScreen (typing), SettingsSheet
- `assets/sounds/` – the start and stop chimes
